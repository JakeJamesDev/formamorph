import { changeLocationOver } from './changeLocation';
import type { FamilyShape } from './familyShape';
import { meetNamedOver } from './narrationToolActions';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import { adoptingCastFrom } from './heldCastFrom';
import { onceIdsFilled } from './loadIds';
import { oldNamesFrom, replacedFor } from './oldNamesFrom';
import { turnParticipantsFrom } from './turnParticipantsFrom';
import { playSignalOf, type RunControl } from './runControl';
import { type LandedQueue, type TurnLandingDeps, type TurnLandingFamily, turnLandingOver } from './turnLandingActions';
import { type HistoryTurnView, type TurnReadBook, type TurnReadsDeps, narrationBudgetOf, presentEntitiesOf, turnReadsOver } from './turnReads';
import { type OpeningRedraw, turnRerollsOver } from './turnRerollActions';
import { type TurnStart, type TurnStartValues, frozenPlay, withPort } from './turnStart';
import type { TurnTransport } from './turnTransport';
import { endViewTurn } from './viewLifetimes';
import { activeCharacterGuidance } from '@/components/game/GamePrompts';
import { i18n } from '@/i18n/instance';
import { setTurnAttachments } from '@/lib/actionAttachments';
import { type ActionSnapshot, clockOffsetOf, closeList, isWaiting, recordSent, sendsEmptyBox, tellsList, toldActions, usedSkillsOf } from '@/lib/actionList';
import { narrationOf } from '@/lib/aiResponse';
import {
  castNamesAtSend, followCast, formsOf, joinExclusions, nameAcross, nameNow, placeNamed, type CastNames,
} from '@/lib/castNames';
import { entityStatsField, playerEffectLines } from '@/lib/chipValues/chipValues';
import type { SceneWrites } from '@/lib/chipValues/liveScene';
import { type FollowerState, NO_ENTITY_MOVES, entityMoveRequests, joinEntityMoves } from '@/lib/entityFollowing';
import { namedHidden, withShown, withStateHides } from '@/lib/entityHides';
import { matchNames, sameCharacterName } from '@/lib/entityMatch';
import { positionedCast } from '@/lib/entityPresence';
import { splitLimit } from '@/lib/entrySplit';
import { storyMinute } from '@/lib/gameClock';
import type { GameViewStore } from '@/lib/gameViewState';
import { setGameplayText } from '@/lib/gameplayTextStore';
import { type HistoryPicks, freeUnsentScenes } from '@/lib/historyRecall';
import { budgetFit } from '@/lib/hostedAi/hostedFit';
import { statEffectItems } from '@/lib/inventory';
import { farDestinationNames, walkableDestinationEntries } from '@/lib/locationContext';
import { playthroughBooks, withLoreToggles } from '@/lib/loreToggles';
import { estimateTokens } from '@/lib/memoryUtils';
import { closedTurns } from '@/lib/memoryView';
import { formerRowsIn } from '@/lib/oldNames';
import type { PersonaPick } from '@/lib/persona';
import type { PlayNames, PlayReads, PlayState } from '@/lib/playReads';
import { NO_BOX_SHARE, NO_EARLY_GO, type PlaythroughStore } from '@/lib/playthroughState';
import { logTo } from '@/lib/playthroughWrites';
import { placeAll } from '@/lib/positionPlay';
import { IN_SCENE_TURNS, strangerAliasesFromCast, strangersInPlay } from '@/lib/presence';
import { setLiveReasoning } from '@/lib/reasoningStreamStore';
import { openingBeforeOf } from '@/lib/saveCodec';
import { type ScriptPromptHost, cancelOpenPrompts, scriptPrompts } from '@/lib/scriptPrompts';
import { sceneRowsNow } from '@/lib/sceneEntities';
import { latestTurnId, NO_SHOWS } from '@/lib/scriptTells';
import { namesAtEnd, withAdoptedIds } from '@/lib/adoptedIds';
import { scriptsChangeChoices } from '@/lib/scriptedChoices';
import { selectDiary } from '@/lib/semanticDiary';
import { rollSkillOutcomes, skillHolderName } from '@/lib/skillOutcomes';
import { entityOwner } from '@/lib/skillUse';
import { rolledSkillStats, usedSkillStats } from '@/lib/skillPass';
import { type DirectorCastMember, type ParsedDirector, buildStagedPlan, classifyCast, matchCastToEntities, sanitizePlanForReveal } from '@/lib/stagedPlanning';
import { EMPTY_REPLY, type WorldWrites } from '@/lib/statCodeExecutor';
import type { RunTiming } from '@/lib/statCodeTiming';
import { onCallRunner } from '@/lib/tools/onCallRunner';
import { snapshotToolExecutor } from '@/lib/tools/toolOffer';
import { type ToolMemorySource, type ToolScriptSource, buildToolSnapshot } from '@/lib/tools/toolSnapshot';
import { openWorldToolTurn } from '@/lib/tools/worldToolTurn';
import { enabledStats } from '@/lib/traitEffects';
import { collectCharacterDiary, parseTurnContent, recentParticipants, survivingTurnIds } from '@/lib/turnDigest';
import { MESSAGES_PER_PAGE, placeSnapshot, snapshotPageIndex } from '@/lib/turnHistory';
import { type TurnCommitContext, computeTurnCommit, entityMovesOf } from '@/lib/turnPipeline/computeTurnCommit';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { presentSceneEntities, readNarration, splitParticipants } from '@/lib/turnPipeline/narrationReading';
import { recordParityTurn } from '@/lib/turnPipeline/parityRecorder';
import { createPendingRequests } from '@/lib/turnPipeline/pendingRequests';
import { planHasPass, planTurn } from '@/lib/turnPipeline/planTurn';
import { type PlannerBandInput, buildPlannerBand, plannerBandFit } from '@/lib/turnPipeline/plannerBand';
import { type RunningTurn, landDiscard, startRunningTurn, turnCodeBase } from '@/lib/turnPipeline/runningTurn';
import type { TurnCodeState } from '@/lib/turnPipeline/scriptLanding';
import { startedTurn, withLatestTurnPatched } from '@/lib/turnPipeline/storedTurn';
import { classifyTurnError } from '@/lib/turnPipeline/turnErrors';
import { scriptActionFor } from '@/lib/turnPipeline/turnPasses';
import { type TurnMaterial, type TurnPassSubject, type TurnPlan, type TurnWeatherInput, emptyTurnMaterial } from '@/lib/turnPipeline/turnPlan';
import { type TurnAdvance, type TurnRequestAdapter, runTurn } from '@/lib/turnPipeline/turnRunner';
import { randomUUID } from '@/lib/uuid';
import { type WeatherChange, isDaylight, offeredWeatherKinds, savedWeather, weatherChanges } from '@/lib/weather';
import { resolveWorldPrompt } from '@/lib/worldPrompt';
import { advancedClock, mergeWorldWrites } from '@/lib/worldWrites';
import type { ChatMessage, ChatRole, Entity, EntityHides, GameLocation, GameState, ImageAttachment } from '@/types';
import type { KeyboardEvent } from 'react';
import * as followerBook from '@/lib/followerBook';

/** Turn actions: send, abort, regenerate, rollback, regenerate choices and stats. */
export interface TurnActions {
  handleSendAction: () => void;
  handleKeyPress: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  handleRollback: (page?: number) => void;
  handleRegenerate: (page?: number) => void;
  handleRegenerateChoices: () => void;
  handleRegenerateStats: (page?: number) => void;
  abortGeneration: () => void;
}

export const TURN_SHAPE: FamilyShape<TurnActions> = {
  handleSendAction: true, handleKeyPress: true, handleRollback: true, handleRegenerate: true,
  handleRegenerateChoices: true, handleRegenerateStats: true, abortGeneration: true,
};


/** A scripted turn's stand-in replies: its narration and choices streams. */
export interface TurnScript {
  narration: typeof fetch;
  choices: typeof fetch;
}

/** The passes a scripted turn runs; every other one would ask a real endpoint. */
// eslint-disable-next-line no-restricted-syntax -- pass ids, not text
const SCRIPTED_PASSES = new Set(['narration', 'choices']);

/** What a send carries besides its action. */
export interface SendOptions {
  writtenNarration?: string;
  /** This turn replaces the latest one. */
  regenerate?: boolean;
  attachments?: ImageAttachment[];
  /** The re-sent turn's images. They are kept even when the turn may not send them. */
  resentAttachments?: ImageAttachment[];
  /** Plays the turn on canned narration and choices streams, with no other pass. */
  script?: TurnScript;
  /** Set on the send that follows the action's own names ending Hides. */
  hidesBefore?: Readonly<EntityHides>;
}

/** The effects a send and a Stop need outside the stores. */
export interface TurnActionsPort {
  /** The settings and switches a send keeps for its whole turn. */
  startValues: () => TurnStartValues;
  saveGameState: () => GameState;
  /** Writes the autosave after a turn's snapshot, when the setting is on. */
  autosave: () => void;
  drainStatDeltas: () => void;
  dropStatDeltas: () => void;
  /** Stops a slash-command preview, its quotes and its timer. */
  stopCommandPreview: () => void;
  /** Empties the narration reveal, so nothing of it is typed out later. */
  resetReveal: () => void;
  /** Reads `text` aloud and resolves once the audio is ready. */
  voiceOver: (text: string) => Promise<void>;
  /** The prompt host of one run. */
  prompts: (timing: RunTiming | 'call') => ScriptPromptHost;
  reportWeather: (change: WeatherChange | null) => void;
  /** The drawn Opening or the world authored the start weather. */
  startWeatherSet: () => boolean;
  /** What a user Tool's script reads, from the turn's start as code has left it. */
  toolScriptSource: (base: TurnCodeState | null) => ToolScriptSource | undefined;
  showHostedNotices: (switchBack: () => void) => void;
  mounted: () => boolean;
  /** Restores `state` into the store, keeping the live narration and notes; false when it failed. */
  restoreState: (state: GameState) => boolean;
  /** Stops a scene render aimed at a turn about to go. */
  cancelSceneImage: () => void;
  /** Page one's next unseen Opening, played as `persona`, null when its entity is gone. A null answer re-sends page one as
   *  it was. */
  redrawOpening: (persona: PersonaPick | null) => OpeningRedraw | null;
  /** Sends once the next render committed, for a restore or redraw that changed what the play context reads. */
  sendAfterRender: (action: string, options: SendOptions) => void;
}

export interface TurnActionsDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  play: PlayContext;
  run: RunControl;
  /** The store, or the stat re-roll's draft while it is open. */
  target: TurnLandingDeps['target'];
  book: TurnReadBook;
  /** What the game's reads are built over; each send binds its own to its start. */
  reads: TurnReadsDeps;
  /** What the game's landing is built over; each send binds its own to its start. */
  landing: TurnLandingDeps;
  /** The game's landing, for what outlives one send. */
  family: TurnLandingFamily;
  transport: TurnTransport;
  port: TurnActionsPort;
}

/**
 * The turn actions. A send reads the stores when it runs, and keeps the store, the play inputs and the settings it
 * started with for every build of its turn (Q12, Q34).
 */
export const turnActionsOver = (deps: TurnActionsDeps) => {
  const { playStore, viewStore, play, run, target, book, family, transport, port } = deps;
  const { endTurn } = family;
  const readsFrom = (state: PlayState, over: PlayContext) => playReadsFrom(state, over, run);
  const playSignal = () => playSignalOf(run);
  // The game's reads over the store as it stands when called.
  const liveReads = turnReadsOver(deps.reads);
  const logSystem = (line: string) => logTo(playStore, line, 'system', playStore.get('gameTime'));

  /** The send's start: the store, the play inputs and the settings, with reads and a landing bound to them. */
  const startTurn = () => {
    const values = port.startValues();
    const inputs = play.read();
    const fixed = frozenPlay(inputs, play);
    const state = playStore.snapshot();
    const turnReads = turnReadsOver({ ...deps.reads, play: fixed, port: withPort(deps.reads.port, { settings: () => values.reads }) });
    const landing = turnLandingOver({
      ...deps.landing, play: fixed, reads: turnReads, start: state,
      port: withPort(deps.landing.port, {
        settings: () => values.reads.settings,
        landNarration: (written: boolean) => transport.landNarration(written, values.paced),
      }),
    });
    const start: TurnStart = { ...values, state, inputs, voiceLoaded: viewStore.get('voiceLoaded'), turnReads, landing };
    return { ...start, play: fixed };
  };

  /** Places the store's snapshot, changed by `adjust`, on the page its history length falls on. */
  const placePageSnapshot = (adjust: (snapshot: GameState) => GameState = (snapshot) => snapshot) => {
    const snapshot = adjust(port.saveGameState());
    const pageIndex = snapshotPageIndex(snapshot.fullMessageHistory?.length ?? 0, MESSAGES_PER_PAGE);
    playStore.set('gameStates', (prev) => placeSnapshot(prev, pageIndex, snapshot));
  };

  /** The turn's page snapshot, the committed-turn count and the autosave, once its landing's writes are down. */
  const snapshotTurn = (adjust?: (snapshot: GameState) => GameState) => {
    placePageSnapshot(adjust);
    viewStore.set('committedTurns', (n) => n + 1);
    port.autosave();
  };

  /**
   * Opens the turn a send starts, over the store as `state` holds it: its record and controller, the last turn's
   * leftovers cleared, and the box and list taken in. `box` is what a turn that never lands gives back.
   */
  const openTurn = (state: PlayState, action: string, box: { text: string; images: ImageAttachment[] } | null, keepsAttachments: boolean, hides?: Readonly<EntityHides>) => {
    // One AbortController for the whole turn, so Stop aborts every sub-request — not just the active one.
    const controller = new AbortController();
    run.abortController.current = controller;
    // The turn's runs read this record until its landing ends or it is discarded.
    const turn = startRunningTurn('live');
    run.runningTurn.current = turn;
    playStore.set('isWaitingForAI', true);
    // The last turn's thought would otherwise sit on this pending turn until its narration stream opens. The
    // committed turn keeps its own instance in its saved message.
    setLiveReasoning({ text: "", ms: 0, active: false });
    // A new turn end to land: its action row stays closed and its choices wait until then.
    run.turnSeq.current++;
    run.choicesHeld.current = true;
    viewStore.set('narrationSettled', false);
    // Drain last turn's stat-bar colors and fade any lingering delta text now (they clear during the AI
    // wait), so this turn's changes animate onto clean bars.
    port.drainStatDeltas();
    playStore.set('beforeBoxShare', NO_BOX_SHARE);
    // This turn's entity deltas count from here, before a queued Skill or the before box moves anything.
    playStore.set('entityStatBaseline', playStore.get('entityStats'));
    // Clear the box now (the action is captured in `action`), so anything the player types
    // after choices unlock the box isn't wiped when the turn finishes.
    viewStore.set('playerInput', "");
    playStore.set('choices', []);
    playStore.set('earlyGo', NO_EARLY_GO);
    // Stamp a stable id for this turn, written into its assistant JSON (powers the digest apply-guard).
    const turnId = randomUUID();
    run.currentTurnId.current = turnId;
    run.tellTurn.current = turnId;
    // In one render with the new id, so no earlier reply's images ever show on this turn.
    viewStore.set('liveTurnId', turnId);
    // The attachments leave the action box with the text. A regenerate leaves the box alone.
    if (!keepsAttachments) viewStore.set('pendingAttachments', []);
    run.unlandedList.current = { turnId, list: state.actionList, sent: state.sentActions, box, hides };
    run.redoTurn.current = turnId;
    playStore.set('actionList', (list) => closeList(list).live);
    // Start a new turn in the AI-context history (cap to the last 50 turns).
    viewStore.set('debugTurns', (prev) => [...prev, { action, requests: [], turnId }].slice(-50));
    return { controller, turn, turnId };
  };

  type OpenedTurn = ReturnType<typeof openTurn>;
  /** What the send hands the turn it runs. `opened` and `queued` are set when queued Skills landed first. */
  interface SentTurn {
    box: { text: string; images: ImageAttachment[] } | null;
    stateAtSend: () => GameState;
    opened?: OpenedTurn;
    queued?: LandedQueue<ActionSnapshot> & { before: ActionSnapshot };
  }

  /** Closes a turn that landed, failed or was stopped. */
  const closeTurn = (controller: AbortController, turn: RunningTurn) => {
    // A turn that neither landed nor was stopped puts nothing back.
    endTurn(turn, 'dropped');
    if (run.landingController.current === controller) run.landingController.current = null;
    // A turn the player stopped or loaded over ends late, and a newer turn can hold these by then.
    if (run.abortController.current === null || run.abortController.current === controller) {
      playStore.set('effectTime', null);
      playStore.set('isWaitingForAI', false);
      viewStore.set('isRevealingNarration', false);
      // A turn that ended without landing (stopped, failed) still opens its row and lets choices through.
      viewStore.set('narrationSettled', true);
      transport.releaseChoices();
      viewStore.set('aiRequestType', null);
    }
    // Release the turn's controller (unless a newer turn already replaced it).
    if (run.abortController.current === controller) {
      run.abortController.current = null;
      run.tellTurn.current = null;
      viewStore.set('liveTurnId', undefined);
      viewStore.set('liveShows', NO_SHOWS);
    }
    if (!playStore.get('isWaitingForAI') && !run.abortController.current) family.cleanupBetweenTurns();
  };

  /** Lands the queued Skills of the turn `opened`, over the store as `state` holds it. Null when the turn was stopped. */
  const landQueue = ({ controller, turn, turnId }: OpenedTurn, { actionList, fullMessageHistory, playthroughSeed }: PlayState) => {
    const number = closedTurns(fullMessageHistory) + 1;
    turn.reads.turn = { action: '', number, id: turnId, ...EMPTY_REPLY };
    const presentNow = () => liveReads.liveScene(readsFrom(target.state(), play).location(), null).presentIds;
    return family.landQueuedSkills(turn, actionList, { seed: playthroughSeed ?? '', turn: number }, presentNow, controller.signal);
  };

  /** Sends a turn: shows whom the action names, lands the queued Skills, then runs the turn over the state they left (R11). */
  const sendNow = async (action: string, options: SendOptions = {}): Promise<void> => {
    const { writtenNarration, attachments, resentAttachments, script, hidesBefore } = options;
    // A named entity is shown first, and the turn is sent again over the Hides that shows it.
    const atNamed = playStore.snapshot();
    const namedReads = readsFrom(atNamed, play);
    const namedPlace = namedReads.location();
    const namedCast = namedReads.allEntities();
    const named = namedPlace && !script
      ? namedHidden(action, atNamed.entityHides, namedPlace.id, namedCast, namedReads.strangerLabels(namedCast)) : [];
    if (named.length) {
      playStore.set('entityHides', withShown(atNamed.entityHides, named));
      return sendNow(action, { ...options, hidesBefore: atNamed.entityHides });
    }
    port.stopCommandPreview(); // a real turn supersedes any command preview
    // The last turn's leftovers go before this one sets its own. Ending the page resumes following.
    endViewTurn(viewStore, run);
    // A state kept for a restore holds the Hides from before the action's names ended some.
    const stateAtSend = () => (hidesBefore ? withStateHides(port.saveGameState(), hidesBefore) : port.saveGameState());
    const recordOpening = () => {
      const before = openingBeforeOf(stateAtSend(), playStore.get('personaRef') ?? null);
      playStore.set('openingRecord', (record) => ({ ...record, before }));
    };
    // A written page one was never the player's text, and a scripted turn's action is canned.
    const box = !writtenNarration?.trim() && !script ? { text: action, images: resentAttachments ?? attachments ?? [] } : null;
    // On the opening turn, snapshot the pre-game state so page 1 can be regenerated later.
    const atSend = playStore.snapshot();
    if (atSend.fullMessageHistory.length === 0) recordOpening();
    if (!atSend.actionList.some(isWaiting)) return runSent(action, options, { box, stateAtSend });
    const before = { state: stateAtSend(), persona: atSend.personaRef ?? null };
    const opened = openTurn(atSend, action, box, !!resentAttachments, hidesBefore);
    const playStop = playSignal();
    try {
      const landed = await landQueue(opened, atSend);
      if (landed) await runSent(action, options, { box, stateAtSend, opened, queued: { ...landed, before } });
    } catch (error) {
      if (!playStop.aborted) {
        transport.reportTurnFailure(classifyTurnError(error), error, false, !atSend.isGameStarted, () => discardUnpaired(opened.turn, atSend.fullMessageHistory));
      }
    } finally {
      // Closing twice changes nothing: a turn that ran closed itself.
      closeTurn(opened.controller, opened.turn);
    }
  };

  /**
   * Runs one turn: plans it, executes the plan through the Turn Pipeline, and applies what it produced. The
   * pipeline owns the turn's control flow; the `advance` derivations below feed it and the Turn Commit receives it.
   */
  const runSent = async (action: string, options: SendOptions, { box, stateAtSend, opened, queued }: SentTurn): Promise<void> => {
    const { writtenNarration, attachments, resentAttachments, regenerate = false, script, hidesBefore } = options;
    // Every build of the turn reads the store, the play inputs and the settings as the send found them.
    const start = startTurn();
    const { state: sentStore, turnReads, landing } = start;
    const startReads = readsFrom(sentStore, start.play);
    const actionList = queued?.list ?? sentStore.actionList;
    const {
      discoveredEntities, fullMessageHistory, gameTime, isGameStarted, metEntities, personaRef,
      playerNotes, startHour, strangerAliases, suppressedCharacterNames,
    } = sentStore;
    const { settings, aiSnapshot, declinedWorldPrompts } = start.reads;
    const {
      activeCharacterLimit, activeSectionStyle, characterDiaries, diaryEntryLimit, diaryPriority, fixedTurnHours, language,
      limitActiveCharacters, limitDiaryEntries, markdownOutput, memoryDigests, memoryPriority, narrationVerbatimTurns, paragraphLimit,
      recapUserPrompt, resolveEndpointForKind, semanticLore, streamNarrationAudio, stripLinksAndImages: stripMedia, thinkingMode,
      thinkingPrompt, thinkingVerbatimTurns,
    } = settings;
    const { gameData } = start.inputs;
    const calendar = startReads.calendar();
    const currentLocation = startReads.location();
    const inPlay = startReads.inPlay();
    const discoveredInPlay = startReads.discovered();
    /** The cast and the places in play at the send, under `names`. */
    const castUnder = (names: PlayNames) => {
      const { entities, playerNames, traitLibrary, codeEntities } = startReads.cast(inPlay, names);
      const allEntities = startReads.allEntities(inPlay, names);
      const { locations, connections } = startReads.places(inPlay, names);
      return {
        entities, playerNames, codeEntities, allEntities, locations, connections, exclusions: startReads.exclusions(inPlay, names),
        here: locations.find((loc) => loc.id === currentLocation?.id) ?? currentLocation,
        diaryNames: Object.fromEntries([...traitLibrary, ...allEntities].map((entity) => [entity.id, entity.name])),
      };
    };
    // Who is in play stays as sent. The names follow what Before the AI and the On Call runs left.
    let named = castUnder(startReads.names(inPlay));
    const dictionary = turnReads.dictionaryAt(sentStore);
    const participants = recentParticipants(fullMessageHistory, IN_SCENE_TURNS, startReads.participants());
    const storyNow = storyMinute(gameTime, calendar);
    const systemPrompt = resolveWorldPrompt(gameData.worldOverview, 'narration', settings.systemPrompt, declinedWorldPrompts);
    const narrationAnswerCap = narrationBudgetOf({ settings, aiSnapshot }).answerCap;
    const memoryLimit = settings.limitMemories ? settings.memoryLimit : null;
    const tellsActionList = tellsList(thinkingMode, settings.actionListPrompt);
    const effectiveNotes = turnReads.effectiveNotes(sentStore);
    const worldScriptsChangeChoices = scriptsChangeChoices({
      scripts: gameData.worldScripts, stats: gameData.stats, statGroups: gameData.statGroups, traits: gameData.traits,
      traitGroups: gameData.traitGroups, entities: [...named.codeEntities.world, ...named.codeEntities.library], placeholders: gameData.placeholders,
    });
    const worldTools = gameData.worldTools;
    const ttsLoaded = start.voiceLoaded;
    /** The reads over the store or the open draft as it stands, under the send's play inputs. */
    const readsLive = () => readsFrom(target.state(), start.play);
    const metCheckFor = startReads.metTest;
    /** Recall searches the history the turn was sent with; digests off, no memory. */
    const toolMemorySource = (): ToolMemorySource | null => (memoryDigests ? {
      history: fullMessageHistory, overrides: turnReads.memoryOverrides(sentStore), participants: startReads.participants(), verbatimFloor: narrationVerbatimTurns, stripMedia,
      meaning: { embed: turnReads.embedQuery, vectors: book.embedVectors.current, diaries: characterDiaries },
    } : null);
    /** The present items whose stat effects the game applies, which the stat request names (Q53). */
    const statItemNames = (location: GameLocation | null): string[] =>
      statEffectItems(target.state().itemInstances, gameData.items, { locationId: location?.id, entityIds: turnReads.liveScene(location, null).presentIds })
        .map((item) => readsLive().resolvers().resolvePH(item.name));
    /** What the Weather Pass reads this turn, or nothing while the world's weather cannot change. Daylight is read at
     *  the turn's start; on page one with the hour still unread, Bright Sun stays offered and the nightfall rule corrects it. */
    const turnWeather = (): TurnWeatherInput | undefined => {
      const worldWeather = gameData.worldOverview.weather;
      if (!weatherChanges(worldWeather)) return undefined;
      const openingHourPending = settings.aiClock && startHour === null && !isGameStarted;
      const daylight = openingHourPending || isDaylight(gameTime, calendar);
      return { current: sentStore.weather, offered: offeredWeatherKinds(worldWeather, daylight), startWeatherSet: port.startWeatherSet() };
    };
    const addLogEntry = (line: string) => logTo(playStore, line, 'world', gameTime);
    const changeLocation = (to: GameLocation) => changeLocationOver({ playStore, play: start.play, run, reportWeather: port.reportWeather }, to);
    const meetNamed = (narration: string, locationId: string | undefined, at: PlayReads, among: readonly Entity[]) =>
      meetNamedOver({ playStore, play: start.play, run }, narration, locationId, at, among);
    const addMessageToHistory = (role: ChatRole, content: string) => playStore.set('fullMessageHistory', (prev) => [...prev, { role, content }]);
    // A written page one that stands after a later failure is snapshot once the turn's resets are down.
    let pageOneSnapshot = false;
    // The state after the list's newest entry, which a regenerate of this turn restores (Q52). It holds the weather a
    // queued Skill set, which is not live until the commit.
    const queuedWeather = opened?.turn.reads.weather;
    const sentState: ActionSnapshot | undefined = actionList.length
      ? { state: { ...stateAtSend(), ...(queuedWeather && { weather: savedWeather(queuedWeather) }) }, persona: personaRef ?? null } : undefined;

    // Places a move can reach from here. Nowhere to go means nothing to route: the router's reply is matched
    // against this exact list, so with it empty the call cannot produce a move however the model answers.
    const reachNow = () =>
      walkableDestinationEntries(named.here, named.locations, named.connections, (id) => inPlay.canEnter(currentLocation?.id, id));
    let reach = reachNow();
    // A scripted turn plays canned narration. The narration pass rides the entries in the thinking-off lane only (Q10).
    const told = script ? [] : toldActions(actionList);
    const planInput = {
      action,
      isGameStarted,
      destinationCount: reach.length,
      locationCount: named.locations.length,
      hasCurrentLocation: !!currentLocation,
      startHourSet: startHour !== null,
      weather: turnWeather(),
      writtenNarration,
      attachments: resentAttachments ?? attachments,
      toldActions: told,
      calendar,
      // eslint-disable-next-line i18next/no-literal-string -- a setting value, not text
      settings: script ? { ...turnReads.turnSettings(sentStore), thinkingMode: "off" as const, choicesEnabled: true } : turnReads.turnSettings(sentStore),
      prompts: turnReads.turnPrompts(),
    };
    const scripted = (planned: TurnPlan): TurnPlan =>
      script ? { ...planned, passes: planned.passes.filter((pass) => SCRIPTED_PASSES.has(pass.id)) } : planned;
    let plan = scripted(planTurn(planInput));
    // Only narration sees the real opening text; every other consumer (stats, planner, choices, dictionary
    // triggers, stored history) sees the terse "START GAME" proxy — the full cue is a narrator directive
    // that derails those prompts. The player's own text lives on in run.openingAction.
    const { isOpeningTurn, effectiveAction } = plan;
    if (isOpeningTurn) {
      // A written page one was never the player's text, so there is no edit to bring back.
      run.openingAction.current = plan.writtenNarration === null ? action : "";
    }

    const { controller, turn, turnId } = opened ?? openTurn(sentStore, effectiveAction, box, !!resentAttachments, hidesBefore);
    const { signal } = controller;
    const playStop = playSignal();
    turn.reads.replaced = replacedFor(run.replacedNames.current, fullMessageHistory);
    if (turn.reads.replaced.length) run.keptNames.current.set(turnId, turn.reads.replaced);
    turn.reads.options = () => playStore.get('worldOptionValues');
    /** Drops the failed turn's unpaired user message, with the choices of the history it was sent from. */
    const discardSent = () => {
      // A partial reply keeps its page, which says what the queued Skills came to, so what they did stays too.
      if (queued && survivingTurnIds(playStore.get('fullMessageHistory')).has(turnId)) family.endTurn(turn, 'kept');
      discardUnpaired(turn, fullMessageHistory);
    };
    run.choicesScripted.current = worldScriptsChangeChoices && planHasPass(plan, "choices");

    // What the turn's own derivations carry between passes. The pipeline's material holds everything the
    // requests render from; these are the view-side reads that outlive a single pass.
    let turnLocation = currentLocation;
    // What the runs before the AI and the On Call runs wrote to the location, the clock and the cast.
    let turnWorldWrites: WorldWrites | undefined;
    // The On Call runs' share of those, which a stat re-roll does not run again.
    let onCallWorld: WorldWrites | undefined;
    let actionVec: Float32Array | null = null;
    let priorNarration = "";
    // Who the player has met as the turn starts: the plan's backstop hides each unmet stranger's name.
    const isMetAtStart = metCheckFor(metEntities);
    let strangers = strangersInPlay(named.allEntities, isMetAtStart, strangerAliases);
    // Staged/precall candidates the narration confirms afterward: ad-hoc = planner-invented (no entity
    // record, strict match); director = defined entities the planner cast (loose match, since it already
    // vouched they're present — "the tank" can confirm a "Battle Tank").
    let directorCandidates: string[] = [];
    let adHocCandidates: string[] = [];
    // The turn's planner cast, which the live scene list is sourced from — so a merely-mentioned character
    // never appears. Null when no planner ran (Off/Inline), where the list falls back to the narration parse.
    let sceneCast: DirectorCastMember[] | null = null;
    // The same cast with the player flagged: the staged plan's grounding block lists everyone, not just NPCs.
    let flaggedCast: DirectorCastMember[] = [];
    // The planner's call on whether the player is in the picture; undefined until a planner has cast the turn.
    let playerInFrame: boolean | undefined;
    let turnParticipants: string[] = [];
    // Where tracked entities stood and who followed when the turn began; every join this turn starts here.
    // Placed for now, so a character met since the last commit has its engine state before it is asked or pulled.
    const moveStart = placeAll(followerBook.currentBook(playStore), turnReads.positionWorldAt(sentStore, storyNow, currentLocation?.id));
    const moveFrom = currentLocation?.id;
    // Whom the player hid when the narration was requested: they take no part in the turn, wherever it ends.
    let hiddenAtNarration: string[] = [];
    let entityIntents = NO_ENTITY_MOVES;
    // The join the narration is written over: followers already beside the player. Null when it moves nobody.
    let turnJoin: FollowerState | null = null;
    // The narration and its prose outside dialogue, once read; the commit pulls from the prose.
    let turnNarration = "";
    let turnProse = "";
    let placeSettled = false;
    /** The engine's view of the turn: the routines at the turn's start, at `now`. */
    const turnWorld = (now = storyNow) => turnReads.positionWorldAt(sentStore, now, moveFrom);
    // The runtime characters the scene list names, the only ones asked unless they already follow.
    const runtimeInScene = new Set(discoveredInPlay
      .filter((d) => participants.some((name) => sameCharacterName(name, d.entity.name)))
      .map((d) => d.entity.id));
    /** Each entity the turn asks whether it moves, with the replies it is offered. */
    const moveSubjects = (): TurnPassSubject[] => entityMoveRequests(
      positionedCast(named.allEntities, personaRef), named.entities, moveStart, moveFrom, turnWorld(), named.locations, named.connections, { runtime: discoveredInPlay, inScene: runtimeInScene },
    );

    // The list on screen is this turn's from here on, so it takes the names of now.
    turn.carried.sceneBefore = playStore.get('visibleEntities');
    playStore.set('visibleEntities', (rows) => sceneRowsNow(rows, latestTurnId(fullMessageHistory), startReads.participants()));
    let castNames = castNamesAtSend(turnId, { characters: named.allEntities, places: named.locations });
    /** The narration was requested, so its stream reads this turn's scene list context. */
    let narrationSent = false;
    // A rename since the material's destinations and start context were built, which later prompts must read.
    let namesStale = false;
    /** Moves the landed turn's names to the ones its After the AI scripts left, and gives an id to each stored name that
     *  a character of now has. */
    const storeNamesAtEnd = () => {
      const state = playStore.snapshot();
      const cast = adoptingCastFrom(state, start.play, run, castUnder(readsLive().names()).allEntities);
      const names = namesAtEnd(
        { history: state.fullMessageHistory, edits: state.turnTextEdits, rows: state.visibleEntities }, castNames.current.characters, cast.named,
      );
      playStore.set('fullMessageHistory', withAdoptedIds(names.history, { ...cast, edits: names.edits }));
      playStore.set('turnTextEdits', names.edits);
      playStore.set('visibleEntities', names.rows);
    };
    /** Follows the names the last run left. What the turn already read moves to the new names; later reads find both. */
    const followNames = () => {
      const { playerNames, exclusions } = named;
      const next = castUnder(readsLive().names());
      named = {
        ...next, playerNames: [...new Set([...next.playerNames, ...playerNames])], exclusions: joinExclusions(next.exclusions, exclusions),
      };
      const names = followCast(castNames, { characters: next.allEntities, places: next.locations });
      if (names === castNames) return;
      const before = castNames.current.characters;
      const renamed = <T extends { name: string }>(row: T): T => ({ ...row, name: nameAcross(before, next.allEntities, row.name) });
      castNames = names;
      turn.reads.names = names;
      namesStale = true;
      reach = reachNow();
      turnLocation = next.locations.find((loc) => loc.id === turnLocation?.id) ?? turnLocation;
      turn.reads.location = turnLocation;
      strangers = strangersInPlay(next.allEntities, isMetAtStart, strangerAliases);
      directorCandidates = directorCandidates.map((name) => nameAcross(before, next.allEntities, name));
      turnParticipants = turnParticipants.map((name) => nameAcross(before, next.allEntities, name));
      flaggedCast = flaggedCast.map(renamed);
      sceneCast = sceneCast && sceneCast.map(renamed);
      playStore.set('visibleEntities', (rows) => rows.map(renamed));
      if (narrationSent) run.sceneListContext.current = { ...run.sceneListContext.current, cast: sceneCast, names };
    };
    /** The places a move answer can name, by their names now and those from before a rename. */
    const destinationNames = () => {
      const withFormer = (names: string[]) => {
        const ids = new Set(reach.filter((entry) => names.includes(entry.location.name)).map((entry) => entry.location.id));
        return [...names, ...castNames.former.places.filter((place) => ids.has(place.id)).map((place) => place.name)];
      };
      return {
        destinations: withFormer(reach.map((entry) => entry.location.name)), farDestinations: withFormer(farDestinationNames(reach)), here: named.here?.name,
      };
    };

    const reportFailure = (error: unknown) =>
      transport.reportTurnFailure(classifyTurnError(error), error, false, isOpeningTurn, discardSent);

    try {
      // The turn keeps the attachments it may carry; a regenerate keeps its turn's own.
      const carried = resentAttachments ?? plan.attachments;
      playStore.set('actionAttachments', (prev) => setTurnAttachments(prev, turnId, carried));
      playStore.set('sentActions', (map) => recordSent(map, turnId, actionList, tellsActionList && !script, sentState, queued));
      if (opened) {
        viewStore.set('debugTurns', (prev) => prev.map((one) => (one.turnId === turnId ? { ...one, action: effectiveAction } : one)));
      }
      // Open this turn in the Turn Pipeline parity recording (inert unless the harness armed it).
      recordParityTurn(effectiveAction, run.currentTurnId.current);

      // The before-the-AI box, on the turn's starting state: no asks and no regen yet, and the clock still
      // reading turn start. Its writes reach live state at once and ride into every prompt below through
      // `codeView`, which React has not re-rendered for.
      const ownRuns = landing.ownRuns(turn);
      // The At Game Start scripts shape the opening of a playthrough that recorded its setup, ahead of the before box.
      const turnRead = { action: scriptActionFor(planInput), number: closedTurns(fullMessageHistory) + 1, id: turnId, ...EMPTY_REPLY };
      Object.assign(turn.reads, { location: turnLocation, memories: readsLive().scriptMemories(), turn: turnRead });
      if (isOpeningTurn) playStore.set('openingAction', turnRead.action);
      const { written: beforeBox, world: beforeWorld } = await landing.runBeforeAI(
        playStore.get('globalStats'), { deltaHours: 0, elapsedHours: gameTime, calendar }, undefined, isOpeningTurn && !!sentStore.openingRecord.setup,
        { signal, landing: ownRuns },
      );
      // A loaded save took the turn's place, or the player stopped it.
      if (playStop.aborted || signal.aborted) return;
      turnWorldWrites = beforeWorld;
      followNames();
      namesStale = false;
      // A move before the AI lands before routing, so the narration is written where code put the turn.
      const beforeTarget = beforeWorld?.location === undefined ? undefined : named.locations.find((loc) => loc.id === beforeWorld.location);
      if (beforeTarget) {
        turnLocation = beforeTarget;
        turn.reads.location = beforeTarget;
      }
      // Any code move beats the router and the suggest pass, so neither request is sent.
      if (beforeWorld?.location !== undefined) plan = scripted(planTurn({ ...planInput, destinationCount: 0, locationCount: 0 }));
      turn.carried.beforeBox = beforeBox;
      const beforeClock = advancedClock(gameTime, beforeWorld);
      let codeView = readsLive().sceneWrites(beforeBox, beforeClock);
      let lore = turnReads.turnLore(sentStore, beforeBox, codeView);
      /** The world the turn's prompts read: the code view, with the followers at the player's side. */
      const sceneBox = (): SceneWrites | null => {
        if (!turnJoin) return codeView;
        return { ...(codeView ?? {}), positions: turnJoin.positions, uniques: turnJoin.uniques, generics: turnJoin.generics, hides: turnJoin.hides };
      };
      // An On Call write since the narration's context values were built, which later prompts must read (Q52).
      let narrationBuilt = false;
      let ctxStale = false;
      // The same, for the staged planning passes still to come (Q55).
      let planCtxStale = false;
      let relevanceScores: Map<string, number> | null = null;
      let historyPicks: HistoryPicks | undefined;

      /**
       * The narration's context values, system prompt and trimmed history, under the turn's code view and
       * clock. `picks` re-renders with the memories the first trim chose. `refit` rebuilds the same history
       * within a smaller budget.
       */
      const renderNarration = (picks?: HistoryPicks) => {
        // The shared context base (incl. all three Stats-chip variants), scoped to this turn's location;
        // every system-prompt render below spreads it and adds its own tokens.
        const lastAssistant = fullMessageHistory.findLast((m) => m.role === "assistant");
        const lastNarration = lastAssistant ? narrationOf(lastAssistant.content) ?? "" : "";
        const ctx = turnReads.contextValues(turnLocation, sceneBox(), undefined, { action: effectiveAction, narration: lastNarration });
        const { prompt, runs, dictionaryDebug } = buildNarrationPrompt({
          template: systemPrompt,
          ctx,
          action: effectiveAction,
          history: fullMessageHistory,
          dictionary: lore,
          actionVec,
          semanticLore,
          embedVectors: book.embedVectors.current,
          language,
          paragraphLimit,
          maxTokens: narrationAnswerCap,
          markdownOutput,
          sectionStyle: activeSectionStyle,
          resolvePH: codeView?.resolve ?? readsFrom(sentStore, start.play).resolvers().resolvePH,
        });
        run.pendingDictionaryDebug.current = dictionaryDebug;
        // Get trimmed history before adding new action (history fills the window left by the prompt).
        // Pass the action so banding can rehydrate older turns it references.
        const promptTokens = estimateTokens(prompt.length);
        // A turn its code left alone keeps the live now-line, byte for byte.
        const turnView: HistoryTurnView = { nowHours: codeView?.elapsed, values: codeView ? ctx : undefined, ...(lore !== dictionary && { dictionary: lore }) };
        const history = turnReads.trimmedHistory(sentStore, promptTokens, effectiveAction, relevanceScores, actionVec, !picks, { ...turnView, picks });
        const recallBook = { lastFired: book.rehydrateLastFired.current };
        freeUnsentScenes(recallBook, picks, history.picks);
        // Track the assembled system-prompt size for the memory-usage breakdown
        viewStore.set('lastPromptChars', prompt.length);
        const fit = budgetFit(
          (budgetCap) => turnReads.trimmedHistory(sentStore, promptTokens, effectiveAction, relevanceScores, actionVec, false, { ...turnView, picks: picks ?? historyPicks, budgetCap }),
          (built) => built.tokens,
          history,
        );
        const refit: TurnMaterial['refitHistory'] = (over) => {
          const smaller = fit(over);
          freeUnsentScenes(recallBook, history.picks, smaller?.picks);
          return smaller && { trimmedHistory: smaller.messages, historyRuns: smaller.runs };
        };
        const scene = turnReads.liveScene(turnLocation, sceneBox());
        return { ctx, prompt, runs, history, refit, playerEffects: playerEffectLines(scene), skills: outcomesOver(scene) };
      };

      /** How each Skill of the player and everyone present would turn out over `scene`, and who that is. A written page one has none. */
      const outcomesOver = (scene: ReturnType<typeof turnReads.liveScene>): Pick<TurnMaterial, 'skillOutcomes' | 'skillScene'> => {
        if (plan.writtenNarration !== null) return {};
        const roll = { seed: sentStore.playthroughSeed ?? '', turn: turnRead.number };
        return {
          skillOutcomes: rollSkillOutcomes(readsLive().skillPlay(scene.presentIds, codeView?.elapsed), roll, scene, queued?.uses),
          skillScene: {
            ...(turnLocation && { locationId: turnLocation.id }), present: scene.presentIds.map((id) => ({ id, name: skillHolderName(entityOwner(id), scene) })),
          },
        };
      };

      /**
       * Everything the narration rides on, assembled once the up-front router has settled where the turn
       * takes place: the context values, the dictionary scan, the system prompt, and the trimmed history
       * this turn's user message is appended to.
       */
      const assembleNarration = async (): Promise<Partial<TurnMaterial>> => {
        // One action embedding for every semantic consumer this turn (lore activation, band relevance,
        // diary retrieval). Null = no semantic lore or band relevance this turn, and diaries send their newest entries.
        actionVec = await turnReads.embedActionVec(effectiveAction);
        // A Stop or a load during the wait ended the turn, so its action stays out of the history.
        if (signal.aborted) return {};
        // Relevance scores are computed once here and shared with the planner rebuild below so both stages
        // trim identically. The context meter re-trims with the same scores + action vector so its counts
        // mirror this turn.
        relevanceScores = turnReads.relevanceScores(sentStore, actionVec);
        book.lastRelevanceScores.current = relevanceScores;
        book.lastActionVec.current = actionVec;
        const { ctx, prompt, runs, history, refit, playerEffects, skills } = renderNarration();
        const { messages: trimmedHistory, runs: historyRuns } = history;
        historyPicks = history.picks;
        narrationBuilt = true;

        // After the trim; the opening turn stores the proxy, and its real text lives in run.openingAction.
        addMessageToHistory("user", effectiveAction);
        run.userTurnAdded.current = true;

        // All past narration the player has read — the corpus for "has this name been revealed yet?" (drives
        // both the plan sanitizer and each scene-list row's reveal state).
        priorNarration = fullMessageHistory
          .filter((m) => m.role === "assistant")
          .map((m) => narrationOf(m.content) ?? "")
          .join("\n");

        // Banded turns ride as condensed pairs, so the last assistant message is the real last narration.
        const lastStory = [...trimmedHistory].reverse().find((m) => m.role === "assistant")?.content || "";
        const plannerTurns = thinkingMode === "precall" && memoryDigests ? turnReads.parseEffectiveTurns(sentStore, fullMessageHistory) : null;
        const plannerEndpoint = resolveEndpointForKind('thinking');
        const plannerInput: PlannerBandInput | null = plannerTurns && {
          turns: plannerTurns,
          template: thinkingPrompt,
          ctx,
          contextWindow: plannerEndpoint.contextWindow,
          verbatimFloor: thinkingVerbatimTurns,
          milestoneDrop: turnReads.milestoneDrop(sentStore, plannerTurns),
          pinnedIds: turnReads.pinnedMemories(sentStore, plannerTurns),
          recapPrompt: recapUserPrompt,
          relevanceScores,
          minorIds: relevanceScores && turnReads.minorMemoryIds(plannerTurns),
          memoryLimit,
          memoryPriority,
          memoryFloor: narrationVerbatimTurns,
          stickyIds: book.lastBandIds.current,
          notes: effectiveNotes,
          fallbackLastStory: lastStory,
          stripMedia,
          hosted: plannerEndpoint.hosted === true,
        };
        const band = plannerInput && buildPlannerBand(plannerInput);
        const refitPlanner = plannerInput && band ? plannerBandFit(plannerInput, band) : undefined;

        return {
          ctx,
          narrationSystemPrompt: prompt,
          narrationSystemPromptRuns: runs,
          playerEffects,
          ...skills,
          trimmedHistory,
          historyRuns,
          refitHistory: refit,
          lastStory: band?.lastStory ?? lastStory,
          plannerRecap: band?.recap ?? "",
          refitPlanner,
          activeCharacterGuidance: activeCharacterGuidance(limitActiveCharacters, activeCharacterLimit),
        };
      };

      /** The Turn Participants of earlier turns, named from `names`. */
      const participantsIn = ({ current }: CastNames) => turnParticipantsFrom(sentStore, start.play, run, current.characters);

      /** One character's own diary, as their motivation pass is fed it. */
      const diaryFor = (name: string): string[] => {
        if (!characterDiaries) return [];
        const { newest, relevant } = limitDiaryEntries
          ? splitLimit('diaryEntries', diaryEntryLimit, diaryPriority)
          : { newest: Infinity, relevant: 0 };
        return selectDiary(collectCharacterDiary(fullMessageHistory, { id: named.allEntities.find((entity) => entity.name === name)?.id, name }, -1, target.state().turnTextEdits, participantsIn(castNames)), {
          newest,
          relevant: { queryVec: actionVec, vectorsByKey: book.embedVectors.current, count: relevant },
        });
      };

      /** The old and deleted names, for reading this turn's replies. */
      const oldNames = () =>
        oldNamesFrom(sentStore, start.play, run, castNames.current.characters, fullMessageHistory, turn.reads.replaced);

      /** Fold one planner answer's cast into the turn's candidate sets and live scene cast. */
      const classifyPlannerCast = (cast: DirectorCastMember[]) => {
        const castNow = cast.map((member) => ({ ...member, name: nameNow(castNames, member.name) }));
        // The grounding block keeps the planner's own words. The cast on stage takes each old name's character and no deleted one.
        const { flaggedCast: flagged } = classifyCast(castNow, named.allEntities, named.playerNames);
        const old = oldNames();
        const classified = classifyCast(castNow.map((member) => ({ ...member, name: old.nameNow(member.name) })), named.allEntities, named.playerNames);
        flaggedCast = flagged;
        playerInFrame = classified.flaggedCast.some((c) => c.isPlayer);
        directorCandidates = classified.directorCandidates;
        adHocCandidates = classified.adHocCandidates;
        const npcCast = classified.npcCast.filter(({ name }) => !old.isDeleted(name));
        sceneCast = npcCast;
        return { npcCast };
      };

      /** What the narration confirms: who took part and who is on screen. Where the player ends the turn
       *  settles once any narrated move has answered. */
      const applyNarrationReading = (narration: string): Partial<TurnMaterial> => {
        const old = oldNames();
        const reading = readNarration({
          narration,
          priorNarration,
          entities: named.allEntities,
          former: castNames.former.characters,
          old,
          directorCandidates,
          adHocCandidates,
          exclusions: { ...named.exclusions, suppressed: suppressedCharacterNames },
          sceneCast,
          hiddenEntityIds: hiddenAtNarration,
        });
        turnParticipants = reading.participants;
        turnNarration = narration;
        turnProse = reading.prose;
        // Apply the authoritative scene list now (narration is done). Independent of turnParticipants, which
        // still feeds stored participation and choices.
        playStore.set('visibleEntities', reading.visibleEntities);
        const plannedCast = sceneCast;
        if (plannedCast) {
          playStore.set('strangerAliases', (prev) => strangerAliasesFromCast(prev, plannedCast, named.allEntities, isMetAtStart));
        }
        return planHasPass(plan, "narratedMove") ? {} : settlePlace();
      };

      /** Commit where the player ends the turn, once: the move, who came along, who the player met there,
       *  and who the choices may act for. */
      const settlePlace = (): Partial<TurnMaterial> => {
        if (placeSettled) return {};
        placeSettled = true;
        // The narration succeeded, so an aborted or empty turn leaves the location unchanged.
        if (turnJoin) {
          followerBook.applyFollowerState(playStore, turnJoin);
        }
        if (turnLocation && turnLocation.id !== currentLocation?.id) {
          changeLocation(turnLocation);
          addLogEntry(i18n.t(($) => $.play.gameView.log.movedTo, { location: turnLocation.name }));
        }
        meetNamed(turnNarration, (turnLocation ?? currentLocation)?.id, startReads, [...named.allEntities, ...formerRowsIn(turnNarration, castNames.former.characters), ...oldNames().rowsIn(turnNarration)]);
        const sceneEntities = presentSceneEntities(
          named.allEntities,
          turnParticipants,
          recentParticipants(fullMessageHistory, IN_SCENE_TURNS - 1, participantsIn(castNames)),
        );
        return {
          sceneEntityTokens: turnReads.sceneEntityOverride(turnLocation, sceneEntities, { action: effectiveAction, narration: turnNarration }, sceneBox()),
        };
      };

      /** The destination a location request's answer names, if any. */
      const destinationNamed = (parsed: unknown) =>
        typeof parsed === "string" ? placeNamed(reach.map((entry) => entry.location), castNames.former.places, parsed) : undefined;

      /** Where a router or narrated move takes the turn. Scripts and Tool calls read it from here on. */
      const moveTurnTo = (target: GameLocation) => {
        turnLocation = target;
        turn.reads.location = target;
        executeTool = turnToolExecutor();
      };

      /**
       * The turn's derivation step: where this view's knowledge (the world, the history, the context
       * values) enters the pipeline's material. Never where a request enters — the adapter below is the
       * only seam for those.
       */
      // One Tool Snapshot for the turn, built at its first Tool call and read by every later one. A move by
      // the router starts it over, so the narration reads the scene it is written for.
      // The turn's own World Tool calls (R6). An On Call run reads the turn as code left it so far and lands at
      // once, so later prompts read it through `codeView` (Q38, Q40); a turn that never commits puts it back.
      const onCall = onCallRunner(() => {
        const prepared = landing.prepareTurnStartCode(turnCodeBase(turn), 'before', ownRuns);
        if (!prepared) throw new Error("The Tool's script could not start");
        return {
          // Its tells keep the On Call timing, so a re-roll, which lays its writes on with no run, keeps them (Q33).
          turn: { ...prepared.turn, prompts: port.prompts('call'), stop: () => !port.mounted() || playStop.aborted || signal.aborted },
          holdActions: () => run.outsideActions.hold([playStop, signal]),
          land: async (result) => {
            if (playStop.aborted || signal.aborted) return;
            const heard = (ran: typeof result) => turn.carried.output?.run.onCallLanded(ran);
            const landed = prepared.finish(result, heard);
            // Before the wait, so During AI Output hears this run ahead of the runs it fired.
            heard(result);
            const { written, world, optionWrites } = await landed;
            if (playStop.aborted || signal.aborted) return;
            // Scene writes join the before box's (Q44): a move sets where later prompts and Tool calls stand.
            turnWorldWrites = mergeWorldWrites(turnWorldWrites, world);
            onCallWorld = mergeWorldWrites(onCallWorld, world);
            followNames();
            const target = world?.location === undefined ? undefined : named.locations.find((loc) => loc.id === world.location);
            if (target) {
              turnLocation = target;
              turn.reads.location = target;
            }
            // An advance moves the time later prompts, Tool calls and scripts read (Q45); any write, what a user Tool reads.
            const setOptions = !!optionWrites?.length;
            if (target || world?.minutes !== undefined || world?.weather || written || setOptions) executeTool = turnToolExecutor();
            if (written) turn.carried.onCall = written;
            if (written || world || setOptions) {
              const clock = advancedClock(gameTime, turnWorldWrites);
              codeView = readsLive().sceneWrites(turnCodeBase(turn), clock);
              lore = turnReads.turnLore(sentStore, turnCodeBase(turn), codeView);
              if (narrationBuilt) ctxStale = planCtxStale = true;
            }
          },
        };
      });
      const worldToolTurn = openWorldToolTurn(worldTools, onCall);
      turn.carried.worldTools = worldToolTurn;
      const turnToolExecutor = () => worldToolTurn.executor(
        snapshotToolExecutor(() => {
          const base = turnCodeBase(turn);
          return buildToolSnapshot(
            turnReads.liveScene(turnLocation, sceneBox()), withLoreToggles(playthroughBooks(sentStore.runtimeDictionaries, gameData.dictionaries), base?.loreToggles ?? playStore.get('loreToggles')),
            toolMemorySource(), port.toolScriptSource(base),
          );
        }),
      );
      let executeTool = turnToolExecutor();

      /** The context values and the outcomes for the staged passes after a planning answer: fresh only when an On Call write landed. */
      const takeStagedCtx = (): Partial<TurnMaterial> => {
        if (!planCtxStale) return {};
        planCtxStale = false;
        return { ctx: turnReads.contextValues(turnLocation, sceneBox()), ...outcomesOver(turnReads.liveScene(turnLocation, sceneBox())) };
      };

      /** The places and the context values for the passes after a rename: fresh only when an On Call run renamed some. */
      const takeNames = (): Partial<TurnMaterial> => {
        if (!namesStale) return {};
        namesStale = false;
        return {
          ...destinationNames(), baseCtx: turnReads.contextValues(named.here, codeView), ctx: turnReads.contextValues(turnLocation, sceneBox()),
        };
      };

      const advance: TurnAdvance = async (event, material) => {
        if (event.at === "written") {
          // Page one as the author wrote it, stored the way a streamed narration's first write stores it,
          // so the page renders it through the normal path and Stop keeps it like any narration.
          playStore.set('fullMessageHistory', (prev) => [...prev, {
            role: "assistant",
            content: JSON.stringify(startedTurn(event.narration, run.currentTurnId.current)),
          }]);
          // No reveal runs here, so page one sets the live text that Text to Speech and saves read.
          setGameplayText(event.narration);
          const patch = applyNarrationReading(event.narration);
          if (ttsLoaded) await port.voiceOver(event.narration);
          return patch;
        }
        if (event.at === "stage") {
          // Assembled once the up-front router has settled the location, and before the planner reads it.
          if (event.stage === "preNarration" && planHasPass(plan, "entityLocationAuto")) {
            return { subjects: { ...material.subjects, entityLocationAuto: moveSubjects() } };
          }
          if (event.stage === "planning") {
            // The router has settled the move, so the followers and "come along" can stand beside the player.
            if (moveFrom) {
              const joined = joinEntityMoves(moveStart, { from: moveFrom, to: turnLocation?.id }, entityIntents, turnWorld());
              turnJoin = joined === moveStart ? null : joined;
              turn.reads.book = turnJoin && { book: turnJoin, now: storyNow };
            }
            return assembleNarration();
          }
          if (event.stage === "narration") {
            // The Hides as the prompt reads them. A move before this request has ended the Hides at the place left.
            hiddenAtNarration = Object.entries(sceneBox()?.hides ?? moveStart.hides)
              .flatMap(([id, place]) => (place === turnLocation?.id ? [id] : []));
            // Hand the streaming narration (inside sendAiRequest) this turn's scene-list inputs so it can
            // keep the Entities tab live per sentence.
            narrationSent = true;
            run.sceneListContext.current = { cast: sceneCast, prior: priorNarration, hidden: hiddenAtNarration, names: castNames, old: oldNames() };
            if (!ctxStale) return;
            ctxStale = false;
            // A Planning On Call write landed after the prompt was built, so the narration reads it (Q44, Q52).
            const { ctx, prompt, runs, history, refit, playerEffects, skills } = renderNarration(historyPicks);
            return {
              ctx,
              narrationSystemPrompt: prompt,
              narrationSystemPromptRuns: runs,
              playerEffects,
              ...skills,
              trimmedHistory: history.messages,
              historyRuns: history.runs,
              refitHistory: refit,
            };
          }
          if (event.stage === "narratedMove") {
            // A Tool call's move this turn is its one move too.
            return turnLocation && turnLocation.id !== moveFrom ? { moved: true } : undefined;
          }
          if (event.stage === "postNarration") {
            // A narrated move that never ran, or failed, still leaves the place to settle.
            const names = takeNames();
            const place = settlePlace();
            // With no choices pass there is nothing to wait on, so the input unblocks right away.
            if (!planHasPass(plan, "choices")) viewStore.set('choicesReady', true);
            // The scene's cast, whose text resolved with each owner: the diary pass sends it as is.
            const fanOut = splitParticipants(turnParticipants, turnReads.liveScene(null, codeView).entities, suppressedCharacterNames);
            // The stat request follows the same confirmed participants: those who took part bring their stats.
            const statsNow = readsLive().traitState();
            const statStats = enabledStats(statsNow.stats, readsFrom(playStore.snapshot(), start.play).statEnabled());
            const statPresent = presentEntitiesOf(fanOut.diary);
            const statValues = statsNow.entityStats ?? {};
            const statRequest = turnReads.statRequestFor(sentStore, statStats, statPresent, statValues);
            // A call during the narration never rebuilds its text; the passes after it read the change (Q44).
            const ctx = ctxStale ? { ctx: turnReads.contextValues(turnLocation, sceneBox()) } : {};
            ctxStale = false;
            const statPlace = turnLocation;
            const statBox = sceneBox();
            return {
              ...names,
              ...place,
              ...ctx,
              subjects: {
                ...material.subjects, ...fanOut,
                ...(planHasPass(plan, "entityLocationSuggest") && { entityLocationSuggest: moveSubjects() }),
              },
              statRequest,
              statCtx: turnReads.contextValues(statPlace, statBox, statRequest),
              pickedStatRequest: (picked) => {
                const narrowed = turnReads.statRequestFor(sentStore, statStats, statPresent, statValues, { picked });
                return { statRequest: narrowed, statCtx: turnReads.contextValues(statPlace, statBox, narrowed) };
              },
              statItemNames: statItemNames(turnLocation),
              // With no pass to find the story's uses, the game changes nothing for them itself.
              skillStats: [
                ...usedSkillStats(usedSkillsOf(actionList), start.inputs.playWorld, turnReads.liveScene(turnLocation, statBox)),
                ...(planHasPass(plan, "skillUses") ? rolledSkillStats(material.skillOutcomes, gameData.effects ?? []) : []),
              ],
            };
          }
          return;
        }

        const [first] = event.outcomes;
        switch (first.id) {
          case "locationAuto": {
            const target = destinationNamed(first.parsed);
            if (target && currentLocation && target.id !== currentLocation.id) moveTurnTo(target);
            return;
          }
          case "narratedMove": {
            const target = destinationNamed(first.parsed);
            if (target && moveFrom && target.id !== moveFrom) {
              moveTurnTo(target);
              const joined = joinEntityMoves(moveStart, { from: moveFrom, to: target.id }, entityIntents, turnWorld());
              turnJoin = joined === moveStart ? null : joined;
              turn.reads.book = turnJoin && { book: turnJoin, now: storyNow };
              // The passes after the narration read the place the story took the player.
              ctxStale = true;
            }
            return settlePlace();
          }
          case "entityLocationAuto":
            entityIntents = entityMovesOf(event.outcomes);
            return;
          case "thinking": {
            if (!first.raw) return;
            classifyPlannerCast((first.parsed as ParsedDirector).cast);
            // Keep a name the player has not yet heard out of the plan the narrator reads (code backstop for
            // the prompt's alias rule). A stranger is revealed once met; anyone else once past narration names them.
            return {
              turnPlan: sanitizePlanForReveal(
                first.raw,
                (name) => {
                  const now = nameNow(castNames, name);
                  return strangers.reveal(now)?.met ?? matchNames(priorNarration, formsOf(now, named.allEntities, castNames.former.characters)).length > 0;
                },
                {
                  labelFor: (name) => strangers.reveal(nameNow(castNames, name))?.label,
                  otherNames: [...named.allEntities.map((e) => e.name), ...named.playerNames],
                },
              ),
            };
          }
          case "director": {
            const { scene, cast } = first.parsed as ParsedDirector;
            const { npcCast } = classifyPlannerCast(cast);
            // With nobody in the cast there is nothing to reconcile: the storyboard skips itself, and the
            // plan is the director's staging alone.
            if (npcCast.length === 0) {
              return { ...takeStagedCtx(), directorScene: scene, npcCastSize: 0, turnPlan: buildStagedPlan({ scene, stances: flaggedCast, beats: "" }) };
            }
            // The scene's cast, whose text resolved with each owner: the character pass sends it as is.
            const castScene = turnReads.liveScene(turnLocation, sceneBox());
            const { chosen, overflow } = matchCastToEntities(
              npcCast,
              castScene.entities.filter((e) => castScene.presentIds.includes(e.id)),
              limitActiveCharacters ? activeCharacterLimit : Infinity,
            );
            return {
              ...takeStagedCtx(),
              directorScene: scene,
              npcCastSize: npcCast.length,
              overflow,
              subjects: {
                ...material.subjects,
                character: chosen.map((member) => ({
                  name: member.name,
                  stance: member.stance,
                  entity: member.entity,
                  stats: entityStatsField(castScene, member.entity),
                  diary: diaryFor(member.name),
                })),
              },
            };
          }
          case "character":
            // Intents keep cast order, which the storyboard message relies on.
            return {
              ...takeStagedCtx(),
              intents: event.outcomes.flatMap((outcome) =>
                outcome.subject && outcome.raw ? [{ name: nameNow(castNames, outcome.subject.name), text: outcome.raw }] : [],
              ),
            };
          case "storyboard":
            // Ground the narration in the director's scene + cast stances alongside the storyboard beats.
            return { turnPlan: buildStagedPlan({ scene: material.directorScene, stances: flaggedCast, beats: first.raw }) };
          case "narration": {
            const patch = { ...takeNames(), ...applyNarrationReading(first.raw) };
            // Auto-narrate the new game text if a TTS model is loaded. When streaming is off, hold the
            // post-narration passes until the audio has finished generating (avoids GPU contention). When
            // streaming is on, narration was already synthesized sentence-by-sentence during the request.
            if (ttsLoaded && !streamNarrationAudio) await port.voiceOver(first.raw);
            return patch;
          }
          default:
            return;
        }
      };

      // The status label names the first request still running, so a batch shows what it really waits on.
      const pendingRequests = createPendingRequests((type) => { if (port.mounted() && !signal.aborted) viewStore.set('aiRequestType', type); });

      /** The pipeline's request seam, filled by the Request Transport. */
      // Each call reads the executor at call time, so a later call in the same request sees an earlier one's move.
      const request: TurnRequestAdapter = (spec, context) => pendingRequests.track(spec.type, () => transport.sendAiRequest({
        ...spec, start, signal: context.signal, executeTool: (tool, args) => executeTool(tool, args), turnKey: turnId,
        fetchImpl: spec.type === "narration" ? script?.narration : spec.type === "choices" ? script?.choices : undefined,
      }));

      const result = await runTurn({
        plan,
        material: emptyTurnMaterial({
          action,
          effectiveAction,
          turnId: run.currentTurnId.current,
          // The location the turn began in: what the up-front router routes from, and what the digest and
          // diary passes record against.
          baseCtx: turnReads.contextValues(null, codeView),
          ...destinationNames(),
        }),
        request,
        signal,
        advance,
        // Choices are the interactive part: unblock the input the moment they show rather than when the rest
        // of their batch settles. They show once the turn end lands, so Continue joins after them. Held
        // choices unblock it at the commit instead.
        onPassSettled: (id, outcome) => {
          if (id !== "choices" || !outcome.ok || signal.aborted || run.choicesScripted.current) return;
          void transport.landNarration(plan.writtenNarration !== null, start.paced).then(() => { if (!signal.aborted) viewStore.set('choicesReady', true); });
        },
      });

      // The user stopping is an expected, silent exit (the `finally` resets waiting state).
      if (result.status === "aborted") return;
      if (result.status === "failed") {
        // A written page one is already the story, whatever failed after it: keep the turn as Stop keeps a
        // narration that came through, so the next submit is a normal turn and not a second opening.
        const pageOneStands = plan.writtenNarration !== null && result.run.material.narration !== "";
        transport.reportTurnFailure(result.kind, result.error, result.request ? !result.request.silent : false, isOpeningTurn && !pageOneStands, discardSent);
        if (pageOneStands) {
          playStore.set('isGameStarted', true);
          viewStore.set('choicesReady', true);
          pageOneSnapshot = true;
        }
        return;
      }

      const commitContext: TurnCommitContext = {
        participants: turnParticipants,
        locationId: turnLocation?.id,
        currentLocationName: named.here?.name,
        discoveryLocationId: turnLocation?.id ?? currentLocation?.id,
        knownDiscoveredNames: discoveredEntities.map((d) => d.entity.name),
        // Freeze this turn's player notes and reasoning (both additive save-shape fields).
        notes: playerNotes,
        reasoning: run.turnReasoning.current,
        playerInFrame,
        gameTime,
        clockOffset: clockOffsetOf(actionList),
        fixedTurnHours,
        calendar,
        codeWrites: turnWorldWrites,
        heldNames: named.entities.map((entity) => entity.name),
        formerNames: castNames.former.characters.map((entity) => entity.name),
        cast: named.allEntities,
        oldNames: oldNames(),
        diaryNames: named.diaryNames,
        hiddenEntityIds: hiddenAtNarration,
        toolCalls: worldToolTurn.calls(),
      };
      const commit = computeTurnCommit({ result, plan, context: commitContext });
      if (!commit) return;
      await landing.commit(commit, {
        signal,
        location: turnLocation,
        participants: turnParticipants,
        destinationNamed,
        written: plan.writtenNarration !== null,
        isNewTurn: !regenerate && !script,
        context: commitContext,
        entityMove: { start: moveStart, from: moveFrom, applied: turnJoin ?? moveStart },
        prose: turnProse,
        told,
        ...(queued && { queuedChanges: queued.changes }),
        action: effectiveAction,
        onCallWorld,
        start: sentStore,
        running: turn,
        landed: () => {
          storeNamesAtEnd();
          snapshotTurn();
          viewStore.set('landedTurns', (n) => n + 1);
        },
      });
      // The allowance notice comes after the commit, never while the stream runs.
      port.showHostedNotices(settings.switchBackFromHostedAi);
    } catch (error) {
      // The pipeline's own failures come back as a typed result above; what lands here is a derivation
      // throwing — context assembly, the read-aloud pass, or applying the commit.
      if (!playStop.aborted) reportFailure(error);
    } finally {
      closeTurn(controller, turn);
      if (pageOneSnapshot) snapshotTurn();
    }
  };


  // Discard a turn's dangling, unpaired user message. The failure exits (empty narration, request error)
  // and user-initiated Stop can all leave the user message with no assistant reply; left in place it
  // corrupts history pairing — page math and parseTurns both walk strict index pairs — and silently drops
  // every later turn from the model's context. Guarded on the tail actually being a lone user message, so a
  // partially-streamed assistant turn is kept intact. Also restores the choices cleared at turn start.
  const discardUnpaired = (running: RunningTurn | null, history: readonly ChatMessage[] = playStore.get('fullMessageHistory')) => {
    // Half a turn leaves no trace: the slices its runs wrote go back. The bar deltas clear outright, since the
    // turn drained the previous ones before it ran.
    const back = family.discardTurn(running);
    const lastAssistant = [...history].reverse().find((m) => m.role === "assistant");
    const lastTurn = lastAssistant ? parseTurnContent(lastAssistant.content) : null;
    const names = running?.reads.names;
    const sceneBefore = running?.carried.sceneBefore;
    const tail = playStore.get('fullMessageHistory').at(-1);
    // A failed turn that streamed some text keeps its page, and the list with it.
    const keepsPage = tail?.role === 'assistant' && parseTurnContent(tail.content)?.turnId !== lastTurn?.turnId;
    if (back.wrote) {
      playStore.set('beforeBoxShare', NO_BOX_SHARE);
      port.dropStatDeltas();
    }
    // Restore the previous turn's choices from the caller's history: the send's start for a failed turn, the
    // press for a Stop. Reverse-find lands on the prior assistant whether or not this turn's user message is in it.
    const restored = lastTurn?.choices;
    playStore.land((step) => {
      landDiscard(step, back, Array.isArray(restored) ? [...restored] : []);
      if (sceneBefore && !keepsPage) step.set('visibleEntities', [...sceneBefore]);
      else if (names) step.set('visibleEntities', (rows) => rows.map((row) => ({ ...row, name: nameAcross(names.current.characters, names.sent.characters, row.name) })));
    });
    // This turn never made it into the context; flag it so the AI-context viewer can hide it.
    viewStore.set('debugTurns', (prev) => {
      if (!prev.length) return prev;
      const next = prev.slice();
      next[next.length - 1] = { ...next[next.length - 1], aborted: true };
      return next;
    });
  };

  /** Stops the turn: keeps a narration that came through, or drops the unpaired action. */
  const abortGeneration = () => {
    const controller = run.abortController.current;
    if (!controller) return;
    const stopped = controller.signal.aborted;
    controller.abort();
    // A script waiting on the player fails as canceled, so the stopped turn's run ends.
    cancelOpenPrompts(scriptPrompts);
    // A second press cancels only the questions the landing asked since the first.
    if (stopped) return;
    run.tellTurn.current = null;
    viewStore.set('liveTurnId', undefined);
    // A scene-image click queued behind this turn dies with it — Stop means stop, not "draw later".
    run.pendingSceneImage.current = null;

    // A landing that started still lands whole (Q30), so the next turn waits for it.
    if (run.landingController.current !== controller) {
      run.abortController.current = null;
      playStore.set('isWaitingForAI', false);
    }
    viewStore.set('aiRequestType', null);
    viewStore.set('choicesReady', false);

    // The turn under a re-roll landed before it, so its page snapshot stands and only its state goes back.
    const reroll = run.reroll.current ?? run.choicesReroll.current;
    if (reroll) {
      reroll.restore();
      logSystem(i18n.t(($) => $.play.gameView.log.stoppedAi));
      return;
    }

    const fullMessageHistory = playStore.get('fullMessageHistory');
    const last = fullMessageHistory[fullMessageHistory.length - 1];
    if (run.userTurnAdded.current && last?.role === "assistant") {
      // Narration came through — keep this turn so the player can stop here and edit it manually. A kept
      // narration means the game is underway (covers aborting the opening turn). Save a snapshot so
      // gameStates stays aligned with history (rollback / regenerate key off the page count). The
      // userTurnAdded guard matters: without it, aborting during the up-front location request (before this
      // turn's user message is added, so the tail is still the *previous* turn's assistant) would land here
      // and overwrite that previous turn's snapshot with the current, choices-cleared state.
      playStore.set('isGameStarted', true);
      // The turn is kept, so the before box's writes are kept with it. A landing under way ends it itself.
      const running = run.runningTurn.current;
      if (run.landingController.current !== controller) endTurn(running, 'kept');
      // Its Tool calls are kept too, so a re-roll replays the On Call writes the kept text was written with (Q43).
      const toolCalls = running?.carried.worldTools?.calls() ?? [];
      if (toolCalls.length) playStore.set('fullMessageHistory', (history) => withLatestTurnPatched(history, { toolCalls }));
      // The snapshot reads the store, which already holds the writes above.
      placePageSnapshot();
    } else {
      // Either this turn's user message is the unpaired tail (nothing came back), or we aborted before it
      // was added at all (the up-front location request). discardUnpaired handles both via its
      // guards: it drops only a lone user tail, flags this turn's debug entry, and restores the prior turn's
      // choices — without re-snapshotting anything.
      discardUnpaired(run.runningTurn.current);
    }

    logSystem(i18n.t(($) => $.play.gameView.log.stoppedAi));
  };


  /** Runs one turn, after a load gave its turns their ids and after the panel actions a Script Landing holds (Q6). A
   *  loaded save drops it with them. */
  const send = (action: string, options: SendOptions = {}): Promise<void> => {
    if (viewStore.get('idsPending')) {
      return new Promise<void>((resolve, reject) => {
        onceIdsFilled(viewStore, () => {
          if (!port.mounted() || playStore.get('isWaitingForAI') || viewStore.get('sceneImageJob')) return resolve();
          send(action, options).then(resolve, reject);
        }, resolve);
      });
    }
    const outside = run.outsideActions;
    if (!outside.waiting()) return sendNow(action, options);
    return new Promise<void>((resolve, reject) => {
      outside.run(() => {
        if (!port.mounted() || playStore.get('isWaitingForAI')) return resolve();
        sendNow(action, options).then(resolve, reject);
      });
      void outside.idle().then((drained) => { if (!drained) resolve(); });
    });
  };

  /** Sends the action box, or the shown list entries when thinking off tells them (Q11, Q32). */
  const handleSendAction = () => {
    const input = viewStore.get('playerInput').trim();
    const { thinkingMode, actionListPrompt } = port.startValues().reads.settings;
    const sendsEmpty = sendsEmptyBox(playStore.get('actionList'), thinkingMode, actionListPrompt);
    // A scene render holds the turn as well as the input: the model and the image server share one card.
    if ((!input && !sendsEmpty) || playStore.get('isWaitingForAI') || viewStore.get('sceneImageJob')) return;
    void send(input, { attachments: viewStore.get('pendingAttachments') });
  };

  // Enter submits; Shift+Enter inserts a newline (the action box is a multi-line textarea).
  const handleKeyPress = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !playStore.get('isWaitingForAI') && !viewStore.get('sceneImageJob')) {
      e.preventDefault();
      handleSendAction();
    }
  };

  const rerolls = turnRerollsOver(deps, { send, snapshotTurn });

  return { ...rerolls, send, handleSendAction, handleKeyPress, abortGeneration };
};
