import type { useSettings } from '@/contexts/SettingsContext';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import type { AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import type { GameViewStore } from '@/lib/gameViewState';
import { buildImageRequest, takesCharacterPrompts, type generateImage } from '@/lib/imageGen';
import type { buildImagePrompt } from '@/lib/imagePrompt';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { logTo } from '@/lib/playthroughWrites';
import { resolveEntityTexts } from '@/lib/resolveWorldNames';
import { addSceneImage, removeSceneImage, sceneDrawTags, setSceneTags } from '@/lib/sceneImages';
import { composeSceneTags, pickSceneCast, splitTags, stripPlaces, type SceneCharacter } from '@/lib/sceneTags';
import { pageAssistantIndex, pageOn, MESSAGES_PER_PAGE } from '@/lib/turnHistory';
import { parseTurnContent, participantsNow } from '@/lib/turnDigest';
import { sceneTagsPass } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnPlanInput } from '@/lib/turnPipeline/turnPlan';
import type { FamilyShape } from './familyShape';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';
import type { TurnReads } from './turnReads';

/** Scene image actions: draw, tag, cancel, delete. */
export interface SceneImageActions {
  onSceneImage: (tags?: string, page?: number) => void;
  onSceneTags: (page?: number) => void;
  onCancelSceneImage: () => void;
  onDeleteSceneImage: (turnId: string, index: number) => void;
}

export const SCENE_IMAGE_SHAPE: FamilyShape<SceneImageActions> = {
  onSceneImage: true, onSceneTags: true, onCancelSceneImage: true, onDeleteSceneImage: true,
};

type Settings = ReturnType<typeof useSettings>;

/** The settings the family reads: the image provider's own and the tag pass's. */
export type SceneImageSettings = Parameters<typeof buildImageRequest>[0] & Pick<
  Settings,
  'imageGenDisabled' | 'imageTagPrompt' | 'imageTagUserPrompt' | 'imageCleanTags' | 'imageProvider' | 'imageModel' | 'imageLandscapeWidth' | 'imageLandscapeHeight'
>;

/** A request the tag pass sends. */
export type SceneTagsRequest = ReturnType<typeof sceneTagsPass.buildRequest> & { signal: AbortSignal };

/** What the player is told. The game view words each one. */
export type SceneNotice =
  | { kind: 'noScene' }
  | { kind: 'queued'; tagsOnly: boolean }
  | { kind: 'subjectTagsFailed'; error: unknown }
  | { kind: 'failed'; tagsOnly: boolean; error: unknown };

/** The effects the family needs outside the stores. */
export interface SceneImagePort {
  settings: () => SceneImageSettings;
  aiSnapshot: () => AiSettingsSnapshot;
  sendAiRequest: (request: SceneTagsRequest) => Promise<string>;
  generateImage: typeof generateImage;
  buildImagePrompt: typeof buildImagePrompt;
  /** The shipped tag vocabulary. */
  loadKnownTags: () => Promise<readonly string[]>;
  notify: (notice: SceneNotice) => void;
}

export interface SceneImageDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  port: SceneImagePort;
  /** The turn reads the tag pass builds its request from. */
  reads: Pick<TurnReads, 'standalonePassInput' | 'contextValues'>;
  play: PlayContext;
  run: Pick<RunControl, 'sceneImageAbort' | 'pendingSceneImage' | 'derivedSceneTags' | 'knownSceneTags' | 'runningTurn'>;
}

/** One draw of one turn. `tags` skips the tag pass; `tagsOnly` stops after it. */
export interface SceneJob {
  turnId: string;
  narration: string;
  participants: string[];
  locationId?: string;
  playerInFrame?: boolean;
  tags?: string;
  tagsOnly?: boolean;
  /** The tag pass's standalone input as a turn's send read it; absent, the store now. */
  passInput?: TurnPlanInput;
  signal: AbortSignal;
}

export interface SceneImageFamily {
  actions: SceneImageActions;
  /** Runs one job to its end. The turn's landing calls it; panels never do. */
  run: (job: SceneJob) => Promise<void>;
  /** Draws a click that waited for a turn; the queue watch calls it. */
  replayQueued: () => void;
}

/** The family over both stores. Each action reads the stores, the play context and the run handles when it runs. */
export const sceneImageOver = (deps: SceneImageDeps): SceneImageFamily => {
  const { playStore, viewStore, port, reads: turnReads, play, run } = deps;
  const reads = () => playReadsFrom(playStore.snapshot(), play, run);
  const logSystem = (text: string) => logTo(playStore, text, 'system', playStore.get('gameTime'));

  const loadKnownTags = async (): Promise<ReadonlySet<string>> => {
    if (!run.knownSceneTags.current) {
      try {
        run.knownSceneTags.current = new Set((await port.loadKnownTags()).map((t) => t.toLowerCase()));
      } catch {
        run.knownSceneTags.current = new Set(); // SFW/offline build ships none, so every place name is stripped
      }
    }
    return run.knownSceneTags.current;
  };

  /** Authored image tags for a subject, else a one-off derived line from its description (cached for the game). '' leaves the layer out. */
  const resolveSubjectTags = async (
    subject: { id: string; name: string; imageTags?: string; aiDescription?: string; playerDescription?: string; description?: string },
    kind: 'character' | 'location',
    signal: AbortSignal,
    /** Applied to a derived line only: a description usually says the place's name, and that would pass the scrub. */
    scrub?: (line: string) => string,
    /** Derive again, ignoring the cache. */
    fresh = false,
  ): Promise<string> => {
    // Authored tags are world text, so a chip in them resolves against the same frozen rolls the narration uses.
    const authored = reads().resolvers().resolvePH(subject.imageTags ?? '').trim();
    if (authored) return authored;
    const derived = run.derivedSceneTags.current;
    const cached = derived.get(subject.id);
    if (cached !== undefined && !fresh) return cached;
    const description = (subject.aiDescription || subject.playerDescription || subject.description || '').trim();
    if (!description) return '';
    const settings = port.settings();
    // An empty tag prompt sends nothing. Nothing is cached, so a filled prompt tags this subject later.
    if (!settings.imageTagPrompt) return cached ?? '';
    try {
      // The name is left out: sent one, the model answers with it, and no image model knows a person's name.
      const tags = await port.buildImagePrompt(
        { description, kind },
        { snapshot: port.aiSnapshot(), tagPrompt: settings.imageTagPrompt, userPrompt: settings.imageTagUserPrompt, cleanTags: settings.imageCleanTags, signal },
      );
      const cleaned = scrub ? scrub(tags) : tags;
      derived.set(subject.id, cleaned);
      return cleaned;
    } catch (error) {
      // A background pass: any failure leaves the subject untagged.
      port.notify({ kind: 'subjectTagsFailed', error });
      return '';
    }
  };

  /** The cast in frame: the persona when the player is in the picture, then this turn's participants (see pickSceneCast). */
  const resolveSceneCast = async (
    participants: string[], playerInFrame: boolean | undefined, signal: AbortSignal, scrub?: (line: string) => string, fresh = false,
  ): Promise<SceneCharacter[]> => {
    const at = reads();
    const found = pickSceneCast({
      participants, entities: at.allEntities(), persona: at.cast().persona?.entity ?? null, playerInFrame,
    });
    const named = resolveEntityTexts(found, at.resolvers().resolveEntityText);
    const cast: SceneCharacter[] = [];
    for (const entity of named) {
      cast.push({ name: entity.name, aliases: entity.aliases, tags: await resolveSubjectTags(entity, 'character', signal, scrub, fresh) });
    }
    return cast;
  };

  /** Runs the tag pass for a turn and stores the composed line. Returns it, or '' when aborted. */
  const runSceneTags = async (job: SceneJob & { fresh?: boolean }): Promise<string> => {
    const { turnId, narration, participants, locationId, playerInFrame, fresh, signal } = job;
    viewStore.set('sceneImageJob', 'tags');
    // Every place the world knows: the narration names places the player is not in, and those make poor tags too.
    const knownTags = await loadKnownTags();
    const { locations } = reads().places();
    const places = locations.map((l) => l.name);
    const scrubPlaces = (line: string) => splitTags(line).map((t) => stripPlaces(t, places, knownTags)).filter(Boolean).join(', ');
    const cast = await resolveSceneCast(participants, playerInFrame, signal, scrubPlaces, fresh);
    const location = locations.find((l) => l.id === locationId) ?? reads().location();
    const locationTags = location ? await resolveSubjectTags(location, 'location', signal, scrubPlaces, fresh) : '';
    if (signal.aborted) return '';
    // Silent and attached to this turn, so the AI-context viewer shows it under the scene it describes.
    const request = sceneTagsPass.buildRequest(job.passInput ?? turnReads.standalonePassInput(playStore.snapshot()), {
      ...emptyTurnMaterial({ action: '', effectiveAction: '', turnId, baseCtx: {}, destinations: [] }),
      ctx: turnReads.contextValues(),
      narration,
      sceneCast: cast.map((c) => c.name),
    });
    const actionTags = await port.sendAiRequest({ ...request, signal });
    if (signal.aborted) return '';
    const settings = port.settings();
    const line = composeSceneTags({
      characters: cast, locationTags, actionTags, places, knownTags, cleanTags: settings.imageCleanTags,
      segmented: takesCharacterPrompts(settings.imageProvider, settings.imageModel),
    });
    // Stored whether or not an image follows, so the player can read and edit what would be sent.
    if (line) playStore.set('fullMessageHistory', (prev) => setSceneTags(prev, turnId, line) ?? prev);
    return line;
  };

  /** Draws one turn. Tag writes go through the turn id; the image write is guarded by the abort signal. */
  const runJob = async (job: SceneJob): Promise<void> => {
    const { turnId, signal } = job;
    // A load or a newer draw takes the card over; a provider can still report after its abort.
    const holdsCard = () => run.sceneImageAbort.current?.signal === signal;
    viewStore.set('sceneImageProgress', null);
    viewStore.set('sceneImagePreview', null);
    try {
      const line = (job.tags ?? '').trim() || await runSceneTags({ ...job, fresh: job.tagsOnly });
      if (signal.aborted) return;
      if (!line) throw new Error('Nothing to draw for this scene.');
      if (job.tagsOnly) return;
      if (job.tags) playStore.set('fullMessageHistory', (prev) => setSceneTags(prev, turnId, line) ?? prev);

      viewStore.set('sceneImageJob', 'image');
      // The turn's number as the player counts them, for the file name.
      const turn = playStore.get('fullMessageHistory')
        .filter((m) => m.role === 'assistant')
        .findIndex((m) => parseTurnContent(m.content)?.turnId === turnId) + 1 || undefined;
      const settings = port.settings();
      // A scene is landscape; the rest of the request is the player's image preset, shared with the editor's Generate dialog.
      const { provider, params, opts } = buildImageRequest(settings, {
        prompt: line,
        width: settings.imageLandscapeWidth,
        height: settings.imageLandscapeHeight,
        file: { world: play.read().playWorld.worldOverview?.name, subject: turn ? `turn-${turn}-scene` : fixedEnglish('scene'), turn },
      });
      const dataUrl = await port.generateImage(provider, params, {
        ...opts,
        signal,
        onProgress: (p) => {
          if (!holdsCard()) return;
          viewStore.set('sceneImageProgress', p.progress);
          // The live frame the local providers stream, so the picture is visibly forming.
          if (p.preview) viewStore.set('sceneImagePreview', p.preview);
        },
      });
      if (signal.aborted) return;
      playStore.set('sceneImages', (prev) => addSceneImage(prev, turnId, dataUrl));
    } catch (error) {
      if (signal.aborted || (error instanceof Error && error.name === 'AbortError')) return;
      port.notify({ kind: 'failed', tagsOnly: !!job.tagsOnly, error });
      logSystem(job.tagsOnly ? i18n.t(($) => $.play.gameView.log.sceneTagsFailed) : i18n.t(($) => $.play.gameView.log.sceneImageFailed));
    } finally {
      if (holdsCard()) {
        viewStore.set('sceneImageJob', null);
        viewStore.set('sceneImageProgress', null);
        viewStore.set('sceneImagePreview', null);
      }
    }
  };

  /** The job for a stored turn, or null when the turn is gone. */
  const jobFor = (turnId: string, opts: { tags?: string; tagsOnly?: boolean }): Omit<SceneJob, 'signal'> | null => {
    const stored = playStore.get('fullMessageHistory').find((m) => m.role === 'assistant' && parseTurnContent(m.content)?.turnId === turnId);
    const turn = stored ? parseTurnContent(stored.content) : null;
    if (!turn) return null;
    const past = reads().participants();
    return {
      turnId, narration: turn.narration ?? '', participants: participantsNow(turn, past), locationId: turn.locationId, playerInFrame: turn.playerInFrame,
      tagsOnly: opts.tagsOnly, tags: sceneDrawTags(opts, turn.sceneTags),
    };
  };

  const begin = (job: Omit<SceneJob, 'signal'>) => {
    const controller = new AbortController();
    run.sceneImageAbort.current = controller;
    void runJob({ ...job, signal: controller.signal });
  };

  /** Runs the pipeline against `page` (default: the page on screen). Queues behind a turn in flight rather than competing with it. */
  const start = ({ page, ...opts }: { tags?: string; tagsOnly?: boolean; page?: number } = {}) => {
    if (port.settings().imageGenDisabled || viewStore.get('sceneImageJob')) return;
    const history = playStore.get('fullMessageHistory');
    const on = page ?? pageOn(history.length, viewStore.get('userPage'));
    const turn = parseTurnContent(history[pageAssistantIndex(on, MESSAGES_PER_PAGE)]?.content ?? '');
    if (!turn?.turnId) {
      port.notify({ kind: 'noScene' });
      return;
    }
    if (playStore.get('isWaitingForAI')) {
      run.pendingSceneImage.current = { turnId: turn.turnId, ...opts };
      port.notify({ kind: 'queued', tagsOnly: !!opts.tagsOnly });
      return;
    }
    const job = jobFor(turn.turnId, opts);
    if (job) begin(job);
  };

  /** Draws the queued click once no turn or job holds the card. */
  const replayQueued = () => {
    const queued = run.pendingSceneImage.current;
    if (!queued || playStore.get('isWaitingForAI') || viewStore.get('sceneImageJob')) return;
    run.pendingSceneImage.current = null;
    const job = jobFor(queued.turnId, queued);
    if (job) begin(job); // else rolled back while queued
  };

  return {
    run: runJob,
    replayQueued,
    actions: {
      onSceneImage: (tags, page) => start({ tags, page }),
      onSceneTags: (page) => start({ tagsOnly: true, page }),
      // Stops the render in flight; the provider interrupts its server where it can.
      onCancelSceneImage: () => {
        run.pendingSceneImage.current = null;
        run.sceneImageAbort.current?.abort();
      },
      onDeleteSceneImage: (turnId, index) => playStore.set('sceneImages', (prev) => removeSceneImage(prev, turnId, index)),
    },
  };
};

/**
 * Replays a click made mid-turn once the turn's requests are done (one GPU runs one thing at a time).
 * It watches both stores and returns its unsubscribe.
 */
export const watchSceneImageQueue = (deps: Pick<SceneImageDeps, 'playStore' | 'viewStore' | 'run'> & { family: () => SceneImageFamily }): (() => void) => {
  const { playStore, viewStore, run, family } = deps;
  let scheduled = false;
  const replay = () => {
    scheduled = false;
    family().replayQueued();
  };
  // A microtask lets the write that cleared the turn finish its batch first.
  const check = () => {
    if (scheduled || !run.pendingSceneImage.current) return;
    scheduled = true;
    queueMicrotask(replay);
  };
  const offPlay = playStore.subscribe(check);
  const offView = viewStore.subscribe(check);
  return () => { offPlay(); offView(); };
};

