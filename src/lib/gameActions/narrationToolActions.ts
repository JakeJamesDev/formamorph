import type { TTSProgress } from '@/lib/gameViewState';
import { diaryPassInput, digestTarget, type DiaryTarget, type DigestTarget } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { turnPickList, type CardCorrection } from '@/components/game/MentionCards';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { completeSentenceCount, completeSentencePrefix } from '@/lib/aiRequest/narrationStream';

import { keepSameRows, parseChoices, parseStreamingChoices } from '@/lib/choices';
import { knownNameFor, memoryNarrationFor } from '@/lib/coref/mentionMemory';
import { applyCardCorrection, correctedMentionReadings } from '@/lib/coref/mentionCorrections';
import type { ReadQuotes } from '@/lib/coref/streamingQuotes';
import { speakerQuotesPassage } from '@/lib/devFixtures';
import { presentInState } from '@/lib/entityPresence';
import type { GameViewStore } from '@/lib/gameViewState';
import { MARKDOWN_SAMPLE } from '@/lib/markdownSample';
import { introducedIds, strangersInPlay, withMet } from '@/lib/presence';
import * as followerBook from '@/lib/followerBook';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { CHOICES_TEST_CHOICES, CHOICES_TEST_NARRATION, REVEAL_TEST_NARRATION, REVEAL_TEST_PROFILES, type RevealArrivalEvent } from '@/lib/revealTestScripts';
import { parseSlashCommand } from '@/lib/slashCommands';
import { narrationOf } from '@/lib/aiResponse';
import { isIntroducedAfter } from '@/lib/adoptedIds';
import { onlyHolderIn, storedUnder } from '@/lib/characterIds';
import { normalizeVisibleEntities, sceneRowsUnder } from '@/lib/sceneEntities';
import { pageAssistantIndex, pageCount, placeSnapshot } from '@/lib/turnHistory';
import { parseTurnContent, parsedTurnById, serializeTurnContent, turnMemory } from '@/lib/turnDigest';
import { pageTurnId, turnPage } from '@/lib/actionAttachments';
import type { CandidateExclusions } from '@/lib/characterCandidates';
import type { Entity } from '@/types';
import { readEditedNarration } from '@/lib/turnPipeline/narrationReading';
import type { OldNames } from '@/lib/oldNames';
import { oldNamesFrom } from './oldNamesFrom';
import type { FamilyShape } from './familyShape';
import type { TurnTransport } from './turnTransport';
import type { PlayContext } from './playContext';
import type { PlayReads } from '@/lib/playReads';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';

/** Narration tools: memory, diary and read-aloud regenerate, slash commands and preview, rescan, mention pick and correction. */
export interface NarrationToolActions {
  onRegenerateMemory: (turnId: string, signal: AbortSignal) => Promise<string | null | undefined>;
  onRegenerateDiary: (turnId: string, name: string, signal: AbortSignal) => Promise<string | null | undefined>;
  onRegenerateTTS: (text?: string) => Promise<void> | void;
  onRescanNarration: (page: number, narration: string) => string[];
  onDismissCommandPreview: () => void;
  runSlashCommand: (input: string) => boolean;
  pickable: (turnId: string) => ReadonlySet<string>;
  correctMention: (correction: CardCorrection) => void;
}

export const NARRATION_TOOL_SHAPE: FamilyShape<NarrationToolActions> = {
  onRegenerateMemory: true, onRegenerateDiary: true, onRegenerateTTS: true, onRescanNarration: true,
  onDismissCommandPreview: true, runSlashCommand: true, pickable: true, correctMention: true,
};

/** The reveal a command preview drives. The fade path takes whole sentences; the crawl takes the text so far. */
export interface PreviewReveal {
  /** True when the paced fade path drives narration. */
  active: () => boolean;
  fadePush: (text: string, sentences: number) => void;
  crawlPush: (text: string) => void;
  /** Ends the stream on the active path. */
  finish: (text: string) => void;
  /** Clears both paths. */
  reset: () => void;
  isDrained: () => boolean;
  drained: () => Promise<void>;
}

/** The quote reader a preview feeds. `begin` with no reader starts a preview that reads no quotes. */
export interface PreviewQuotes {
  begin: (read: ReadQuotes | null) => void;
  update: (text: string, done: boolean) => void;
  cancel: () => void;
}

/** The effects the family needs outside the stores. */
export interface NarrationToolsPort {
  mounted: () => boolean;
  digestRequest: (target: DigestTarget) => Parameters<TurnTransport['sendAiRequest']>[0];
  diaryRequest: (target: DiaryTarget) => Parameters<TurnTransport['sendAiRequest']>[0];
  /** Speaks `text`, or the current text when absent; false when no voice model is loaded. */
  regenerateVoice: (text: string | undefined, onProgress: (progress: TTSProgress) => void) => Promise<boolean>;
  openVoiceModal: () => void;
  info: (text: string) => void;
  reveal: PreviewReveal;
  quotes: PreviewQuotes;
  /** Runs a real turn on canned replies, paced by the named profile. */
  runTurnTest: (profile?: string) => void;
}

/** What the family reads and writes. */
export interface NarrationToolDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  port: NarrationToolsPort;
  /** The turn transport, which sends every AI request. */
  transport: Pick<TurnTransport, 'sendAiRequest'>;
  play: PlayContext;
  run: Pick<RunControl, 'runningTurn' | 'commandTimer' | 'commandRun' | 'keptNames'>;
}

/** Speaks `text` with the busy flag and chunk progress set; false when no voice model is loaded. */
export const generateVoiceOver = async (deps: Pick<NarrationToolDeps, 'viewStore' | 'port'>, text?: string): Promise<boolean> => {
  const { viewStore, port } = deps;
  viewStore.set('voiceGenerating', true);
  viewStore.set('voiceProgress', { done: 0, total: 1 });
  try {
    return await port.regenerateVoice(text, (progress) => viewStore.set('voiceProgress', progress));
  } finally {
    viewStore.set('voiceGenerating', false);
    viewStore.set('voiceProgress', null);
  }
};

/** Meets each entity at `locationId` that `narration` names. Followers count as here before their move renders. `at` reads the cast and positions as of an earlier moment, such as a turn's start. */
export const meetNamedOver = (
  deps: Pick<NarrationToolDeps, 'playStore' | 'play' | 'run'>, narration: string, locationId: string | null | undefined, at?: PlayReads,
  /** The cast to find names in, in place of `at`'s own. */
  named?: readonly Entity[],
) => {
  const { playStore, play, run } = deps;
  const reads = at ?? playReadsFrom(playStore.snapshot(), play, run);
  const ids = introducedIds(narration, named ?? reads.allEntities(), [...reads.presentIdsAt(locationId), ...followerBook.currentFollowers(playStore)]);
  if (ids.length) playStore.set('metEntities', (met) => withMet(met, ids));
};

/**
 * Rebuilds the edited page's scene list in that page's snapshot, and in the live list when the page is the latest,
 * and returns the turn's participants. A turn with saved ids gets an id for each name the edit adds, and both lists use
 * its names. Discovered entities are left alone: a name the edit removed only leaves the list.
 */
export const rescanSceneOver = (
  playStore: PlaythroughStore, names: { entities: Entity[]; exclusions: CandidateExclusions; old?: OldNames }, page: number, narration: string,
): string[] => {
  const history = playStore.get('fullMessageHistory');
  const assistant = pageAssistantIndex(page, 2);
  const { turnId, hiddenEntityIds, characterIds: ids } = parseTurnContent(history[assistant]?.content ?? '') ?? {};
  const priorNarration = history.slice(0, assistant).filter((m) => m.role === 'assistant').map((m) => narrationOf(m.content) ?? '').join('\n');
  const latest = page === pageCount(history.length);
  const idx = page - 1;
  const previousScene = latest ? playStore.get('visibleEntities') : normalizeVisibleEntities(playStore.get('gameStates')[idx]?.visibleEntities);
  const reading = readEditedNarration({ narration, priorNarration, ...names, previousScene, hiddenEntityIds });
  if (ids) {
    const introduced = playStore.get('discoveredEntities').filter(({ sourceTurnId }) => isIntroducedAfter(history, turnId, sourceTurnId));
    const holderOf = onlyHolderIn(names.entities.filter(({ id }) => !introduced.some(({ entity }) => entity.id === id)));
    const took = storedUnder(ids, reading.participants, holderOf);
    // A row that stayed has the turn's name already; the prose can add its character again under the name of now.
    const scene = sceneRowsUnder(took.ids, reading.visibleEntities, (name) => (previousScene.some((row) => row.name === name) ? undefined : holderOf(name)));
    reading.participants = took.names;
    reading.visibleEntities = scene.rows;
    playStore.set('fullMessageHistory', (prev) => prev.map((message, at) => {
      const turn = at === assistant ? parseTurnContent(message.content) : null;
      return turn ? { ...message, content: serializeTurnContent({ ...turn, characterIds: scene.ids }) } : message;
    }));
  }
  // A page with no captured snapshot is left without one.
  playStore.set('gameStates', (prev) => (idx < prev.length ? placeSnapshot(prev, idx, { ...prev[idx], visibleEntities: reading.visibleEntities }) : prev));
  if (latest) playStore.set('visibleEntities', reading.visibleEntities);
  return reading.participants;
};

/** The rescan a narration edit runs on save. An edit to the latest page can name someone too. */
export const rescanNarrationOver = (deps: Pick<NarrationToolDeps, 'playStore' | 'play' | 'run'>, page: number, narration: string): string[] => {
  const { playStore, play, run } = deps;
  const reads = playReadsFrom(playStore.snapshot(), play, run);
  const state = playStore.snapshot();
  const turnId = pageTurnId(state.fullMessageHistory, page);
  const kept = turnId ? run.keptNames.current.get(turnId) : undefined;
  const old = oldNamesFrom(state, play, run, reads.allEntities(), state.fullMessageHistory, kept);
  const participants = rescanSceneOver(
    playStore,
    { entities: reads.allEntities(), exclusions: { ...reads.exclusions(), suppressed: playStore.get('suppressedCharacterNames') }, old },
    page, narration,
  );
  if (page === pageCount(playStore.get('fullMessageHistory').length)) {
    meetNamedOver(deps, narration, playStore.get('currentLocation')?.id, undefined, [...reads.allEntities(), ...old.rowsIn(narration)]);
  }
  return participants;
};

/** Stops a running command preview and clears what it showed. */
export const stopCommandPreviewOver = (deps: Pick<NarrationToolDeps, 'viewStore' | 'port' | 'run'>) => {
  const { viewStore, port, run } = deps;
  run.commandRun.current++;
  if (run.commandTimer.current !== null) {
    clearTimeout(run.commandTimer.current);
    run.commandTimer.current = null;
  }
  port.quotes.cancel();
  viewStore.set('liveQuotes', null);
  viewStore.set('commandPreview', false);
  viewStore.set('commandChoices', null);
};

/** The family over both stores. Each action reads them, the play context and the run-control handles when it runs. */
export const narrationToolsOver = (deps: NarrationToolDeps): NarrationToolActions => {
  const { playStore, viewStore, port, transport, play, run } = deps;
  const reads = () => playReadsFrom(playStore.snapshot(), play, run);
  const corrected = () => correctedMentionReadings(playStore.get('mentionReadings'), playStore.get('mentionCorrections'));
  // The diary pass reads each name as the player knows it.
  const memoryNarration = () => {
    const at = reads();
    const isMet = at.metTest();
    const { labels } = strangersInPlay(at.allEntities(), isMet, playStore.get('strangerAliases'));
    return memoryNarrationFor(play.read().characterMentions, corrected(), knownNameFor(at.allEntities(), isMet, labels));
  };

  // Replays `text` at `schedule`'s wall-clock times through `onArrive`, then calls `onEnd`.
  const replaySchedule = (text: string, schedule: RevealArrivalEvent[], onArrive: (slice: string) => void, onEnd: () => void) => {
    const id = run.commandRun.current;
    const startedAt = performance.now();
    let i = 0;
    const step = () => {
      if (id !== run.commandRun.current) return;
      // Fire every arrival event that's due, then reschedule for the next.
      while (i < schedule.length && performance.now() - startedAt >= schedule[i].atMs) {
        onArrive(text.slice(0, schedule[i].chars));
        i++;
      }
      if (i >= schedule.length) {
        run.commandTimer.current = null;
        onEnd();
        return;
      }
      run.commandTimer.current = setTimeout(step, Math.max(0, schedule[i].atMs - (performance.now() - startedAt)));
    };
    step();
  };
  const pushPreviewNarration = (slice: string) => {
    // The reader sees each arrival before the pacer, so a new quote is gated before it can show.
    port.quotes.update(slice, false);
    // Whole sentences only, so the fade never shows a late trim of the unfinished tail.
    if (port.reveal.active()) port.reveal.fadePush(completeSentencePrefix(slice), completeSentenceCount(slice));
    else port.reveal.crawlPush(slice);
  };
  const finishPreviewNarration = (text: string) => {
    port.quotes.update(text, true);
    port.reveal.finish(text);
  };
  // `read` reads a preview's quotes early; without it the preview reads none.
  const startCommandPreview = (choices: { list: ReturnType<typeof parseChoices>; settled: boolean } | null, read: ReadQuotes | null = null) => {
    stopCommandPreviewOver({ viewStore, port, run });
    viewStore.set('commandRunId', run.commandRun.current);
    viewStore.set('commandPreview', true);
    viewStore.set('commandChoices', choices);
    port.quotes.begin(port.reveal.active() ? read : null);
    port.reveal.reset();
  };
  const unknownProfile = (key: 'unknownProfileOrRender' | 'unknownProfile') =>
    port.info(i18n.t(($) => $.play.gameView.slashCommand[key], { profiles: formatList(Object.keys(REVEAL_TEST_PROFILES), 'unit') }));

  // Replays a fixed narration through the real reveal path at a scripted arrival timing.
  const runMarkdownTest = (profileName?: string, variant?: string, runArg?: string) => {
    // No profile (and the explicit `render`) previews the markdown sample at a steady pace; naming an
    // arrival-timing profile replays the prose narration to test the reveal pacer.
    const isRender = profileName === undefined || profileName === 'render';
    const profile = isRender ? REVEAL_TEST_PROFILES.steady : REVEAL_TEST_PROFILES[profileName];
    if (!profile) {
      unknownProfile('unknownProfileOrRender');
      return;
    }
    if (import.meta.env.DEV && variant === 'quotes') {
      // Dev only: the speakerQuotes fixture's passage, with its speakers read back after a fake run time.
      const passage = speakerQuotesPassage();
      const runMs = Number(runArg ?? 1250);
      const read: ReadQuotes = (slice) => new Promise((resolve) => {
        setTimeout(() => resolve(passage.quotes.filter((q) => q.end <= slice.length)), runMs);
      });
      startCommandPreview(null, read);
      replaySchedule(passage.text, profile.schedule(passage.text.length), pushPreviewNarration, () => finishPreviewNarration(passage.text));
      return;
    }
    const text = isRender ? MARKDOWN_SAMPLE : REVEAL_TEST_NARRATION;
    startCommandPreview(null);
    replaySchedule(text, profile.schedule(text.length), pushPreviewNarration, () => finishPreviewNarration(text));
  };

  // A scripted turn: one paragraph, then a choices reply streamed through the live turn's rules.
  // eslint-disable-next-line no-restricted-syntax -- a profile id, not text
  const runChoicesTest = (profileName = 'steady') => {
    const profile = REVEAL_TEST_PROFILES[profileName];
    if (!profile) {
      unknownProfile('unknownProfile');
      return;
    }
    startCommandPreview({ list: [], settled: false });
    const id = run.commandRun.current;
    const narration = CHOICES_TEST_NARRATION;
    const streamChoices = () => replaySchedule(
      CHOICES_TEST_CHOICES,
      REVEAL_TEST_PROFILES.steady.schedule(CHOICES_TEST_CHOICES.length),
      (slice) => {
        const list = parseStreamingChoices(slice);
        if (list.length > 0 && !(port.reveal.active() && !port.reveal.isDrained())) {
          viewStore.set('commandChoices', (prev) => (prev && !prev.settled && keepSameRows(prev.list, list) === prev.list ? prev : { list, settled: false }));
        }
      },
      () => {
        void (port.reveal.active() ? port.reveal.drained() : Promise.resolve()).then(() => {
          if (id === run.commandRun.current) viewStore.set('commandChoices', { list: parseChoices(CHOICES_TEST_CHOICES), settled: true });
        });
      },
    );
    replaySchedule(narration, profile.schedule(narration.length), pushPreviewNarration, () => {
      finishPreviewNarration(narration);
      streamChoices();
    });
  };

  return {
    // Re-runs the digest prompt on one turn as a foreground queue job: null when nothing to summarize or the call fails, undefined when canceled.
    onRegenerateMemory: async (turnId, signal) => {
      const queue = play.read().passQueue;
      if (!queue) return null;
      try {
        const result = await queue.runForeground(async (queueSignal): Promise<string | null> => {
          // Read at start: a pass that ran first may have written this turn's digest.
          const target = digestTarget(playStore.get('fullMessageHistory'), turnId);
          if (!target) return null;
          const digest = await transport.sendAiRequest({ ...port.digestRequest(target), signal: queueSignal });
          const trimmed = (digest ?? '').trim();
          if (!trimmed || queueSignal.aborted || !port.mounted()) return null;
          // The fresh digest replaces the AI's text only; the turn's `memories.append` lines still follow it.
          const codeMemory = parsedTurnById(playStore.get('fullMessageHistory'), turnId)?.codeMemory;
          return turnMemory({ summary: trimmed, codeMemory }) ?? trimmed;
        }, signal);
        return result ? result.value : undefined;
      } catch {
        return null;
      }
    },
    // The background diary pass's request for that turn and name, as a foreground queue job.
    onRegenerateDiary: async (turnId, name, signal) => {
      const queue = play.read().passQueue;
      if (!queue) return null;
      try {
        const result = await queue.runForeground(async (queueSignal): Promise<string | null> => {
          const input = diaryPassInput(playStore.get('fullMessageHistory'), turnId, name, memoryNarration());
          if (!input) return null;
          const reply = await transport.sendAiRequest({ ...port.diaryRequest(input.target), signal: queueSignal });
          const entry = input.scrub(reply ?? '').trim();
          if (!entry || queueSignal.aborted || !port.mounted()) return null;
          return entry;
        }, signal);
        return result ? result.value : undefined;
      } catch {
        return null;
      }
    },
    // Opens the voice modal when no model is loaded.
    onRegenerateTTS: async (text) => {
      if (!(await generateVoiceOver({ viewStore, port }, text))) port.openVoiceModal();
    },
    onRescanNarration: (page, narration) => rescanNarrationOver({ playStore, play, run }, page, narration),
    onDismissCommandPreview: () => stopCommandPreviewOver({ viewStore, port, run }),
    // True when the input was a command (the caller then skips the AI).
    runSlashCommand: (input) => {
      const parsed = parseSlashCommand(input);
      if (!parsed) return false;
      if (parsed.command === 'markdown' && parsed.args[0] === 'test') {
        // /markdown test [render|burst|steady|slow|fast|erratic]; in dev, `<profile> quotes [run ms]` streams quote colors.
        runMarkdownTest(parsed.args[1], parsed.args[2], parsed.args[3]);
        return true;
      }
      if (parsed.command === 'choices' && parsed.args[0] === 'test') {
        // /choices test [burst|steady|slow|fast|erratic]: the profile paces the narration.
        runChoicesTest(parsed.args[1]);
        return true;
      }
      if (parsed.command === 'turn' && parsed.args[0] === 'test') {
        // /turn test [burst|steady|slow|fast|erratic]: a real turn on canned replies; the profile paces the narration.
        port.runTurnTest(parsed.args[1]);
        return true;
      }
      port.info(i18n.t(($) => $.play.gameView.slashCommand.unknownCommand, { command: parsed.command }));
      return true;
    },
    // The mention cards' pick list: the host's base, narrowed to who is here on that turn's page.
    pickable: (turnId) => {
      const history = playStore.get('fullMessageHistory');
      const at = reads();
      // An older page reads its saved state, as Look Around does; the newest reads the live one.
      const page = turnPage(history, turnId);
      const saved = page !== undefined && page < pageCount(history.length) ? playStore.get('gameStates')[page - 1] : undefined;
      const currentId = playStore.get('currentLocation')?.id;
      const here = saved ? presentInState(at.allEntities(), saved, currentId) : at.presentIdsAt(currentId);
      return turnPickList(viewStore.get('mentionPickBase'), corrected()[turnId]?.reading, here);
    },
    correctMention: (correction) => {
      playStore.set('mentionCorrections', (prev) => applyCardCorrection(prev, playStore.get('mentionReadings'), correction));
    },
  };
};

