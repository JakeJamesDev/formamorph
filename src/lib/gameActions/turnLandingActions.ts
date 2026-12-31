import { countCardTurn } from '@/components/road/useDemoAIOffer';
import type { useSettings } from '@/contexts/SettingsContext';
import { actionListOver } from '@/lib/actionListLanding';
import { pruneAttachments } from '@/lib/actionAttachments';
import { pickedAtStart } from '@/lib/runtimeCharacters';
import { renamedCharacters } from '@/lib/castNames';
import { customPersonaEntity } from '@/lib/blueprints';
import { resolveDrawnOpening, sandboxOpeningOf } from '@/lib/drawnOpening';
import type { FollowerState } from '@/lib/entityFollowing';
import * as followerBook from '@/lib/followerBook';
import { advancedStatClock, clockHours, storyMinute } from '@/lib/gameClock';
import type { GameViewStore } from '@/lib/gameViewState';
import { NO_ITEM_REDOS } from '@/lib/inventory/edit';
import { resolveOpeningText } from '@/lib/libraryPlaceholders';
import { closedTurns } from '@/lib/memoryView';
import { pruneByNarration } from '@/lib/coref/mentionReadings';
import { pruneNamedMemories } from '@/lib/namedMemories';
import { laterDiscovered } from '@/lib/ownedTraitsInPlay';
import { personaNameOf } from '@/lib/playPins';
import type { PlayState } from '@/lib/playReads';
import { inSceneIdsOf } from '@/lib/playScene';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { logTo } from '@/lib/playthroughWrites';
import { scriptPlaces } from '@/lib/positionPlay';
import { partOf, playedEntityIds } from '@/lib/scope';
import { isNameAmong } from '@/lib/entityMatch';
import { formerRowsIn } from '@/lib/oldNames';
import { pruneScriptPins } from '@/lib/scriptPins';
import type { ScriptPromptHost } from '@/lib/scriptPrompts';
import { addTell, NO_SHOWS, pruneTells } from '@/lib/scriptTells';
import { playedSideAt, type PlayedSideStats } from '@/lib/starvation';
import type { SandboxOpening, SandboxTurn, StatClock, WorldWrites } from '@/lib/statCodeExecutor';
import type { RunTiming } from '@/lib/statCodeTiming';
import { actionTotals, type ScriptTrigger, type StatCodeTurn, type StatCodeTurnResult } from '@/lib/statCodeTurn';
import { statsOffFor } from '@/lib/traitEffects';
import type { TraitWorld } from '@/lib/traitRuntime';
import { parseTurnContent, pruneTurnMap, survivingTurnIds } from '@/lib/turnDigest';
import { viewedSnapshotOf } from '@/lib/turnHistory';
import { authoredDataOf } from '@/lib/turnPipeline/authoredData';
import type { TurnCommit, TurnCommitContext } from '@/lib/turnPipeline/computeTurnCommit';
import { inventoryPassOf, type InventoryPassEffects } from '@/lib/turnPipeline/inventoryPassLanding';
import type { LandTarget } from '@/lib/turnPipeline/landTarget';
import type { PlayEffects } from '@/lib/turnPipeline/playEffects';
import { skillUsesOf } from '@/lib/turnPipeline/skillUseLanding';
import {
  discardRunningTurn, endRunningTurn, isDiscarded, NOTHING_BACK, turnLandTarget,
  type RunningTurn, type RunningTurnEnd, type TurnPutBack,
} from '@/lib/turnPipeline/runningTurn';
import {
  assembleScriptRun, followed, landAndFollow, playthroughReadOf, runScriptRun, withReplayView,
  type AuthoredData, type LandedScriptRun, type PlaythroughRead, type PreTurnCodeState, type ScriptAssembly,
  type ScriptLanding, type ScriptLandingContext, type ScriptLandingMode, type TurnCodeState,
} from '@/lib/turnPipeline/scriptLanding';
import { runItemEventRuns, runSkillUseRuns, startSwitchRuns, type BetweenTurnsEffects } from '@/lib/turnPipeline/scriptLandingBetweenTurns';
import {
  turnScripts as turnScriptsOver, type LiveOutputSource, type ReplayedOutputSource, type TurnScripts, type TurnScriptsLanding,
  type TurnScriptsPort,
} from '@/lib/turnPipeline/scriptLandingTurn';
import { turnReply } from '@/lib/turnPipeline/storedTurn';
import { landTurn, type TurnLanding } from '@/lib/turnPipeline/turnLanding';
import { underChoicesSetting, type LandingRunReads, type ReplayRunReads } from '@/lib/turnPipeline/turnReplay';
import { mergeWorldWrites } from '@/lib/worldWrites';
import { randomUUID } from '@/lib/uuid';
import { isWaiting, outcomeOf, type ActionList, type ListedAction, type ToldAction } from '@/lib/actionList';
import { withCooldown } from '@/lib/skillCooldowns';
import type { SentUse } from '@/lib/skillOutcomes';
import { joinChanges, type SkillChanges } from '@/lib/skillRepeats';
import type { EntityStatValues, GameLocation, PlayerStat } from '@/types';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import { oldNamesFrom } from './oldNamesFrom';
import { playSignalOf, type RunControl } from './runControl';
import type { SceneImageFamily } from './sceneImageActions';
import type { TurnReads } from './turnReads';
import type { ChainPace } from '@/lib/scriptChainPace';

/** A landing that takes the runs its land steps fire. */
type FollowedLanding = TurnScriptsLanding & Pick<ScriptLanding, 'follow'>;

/** A stat-code run set up but not yet executed: its turn, and the step that lays the result onto live state. */
export interface PreparedStatCode {
  turn: StatCodeTurn;
  assembly: ScriptAssembly;
  /** Lands the run and waits for the runs its land fires. `heard` takes each of their results. */
  finish: (result: StatCodeTurnResult, heard?: (result: StatCodeTurnResult) => void) => Promise<LandedScriptRun>;
  /** What the run left, with nothing landed: `finish`'s `written`. */
  writtenBy: (result: StatCodeTurnResult) => TurnCodeState | null;
  /** Runs the turn and lands it; null when the run failed or a replay's `signal` or the play's stop fired while it ran. */
  runAndLand: (signal?: AbortSignal) => Promise<LandedScriptRun | null>;
}

/** What one stat-code run reads beyond its stats and clock. */
export type StatCodeReads = ReplayRunReads & {
  /** Where the run lands; a Running Turn's own runs pass its target. Absent ⇒ the view's. */
  landing?: TurnScriptsLanding;
  /** World Tool calls that run ahead of the timing's scripts. */
  triggers?: readonly ScriptTrigger[];
  /** The entities' values after this turn's AI asks, and the asks, by owner. */
  entityTurn?: { values: EntityStatValues; asks: Record<string, StatCodeTurn['asks']> };
  /** The played side's pre-turn stats the regen tick's starvation check reads. Absent ⇒ no penalty lands beside the run. */
  thresholdStats?: PlayedSideStats;
  /** The world the run's traits hold under, when it differs from the state's own. Absent ⇒ the state's. */
  traitWorld?: TraitWorld;
  /** A stat re-roll's. Aborted while the run executes, the run lands nothing. */
  signal?: AbortSignal;
};

/** The turn's own locals that one Turn Commit lands with. */
export interface CommitTurn {
  signal: AbortSignal;
  location: GameLocation | null;
  participants: string[];
  /** The place a move answer names, among those the player could go to. */
  destinationNamed: (name: string) => GameLocation | undefined;
  /** Page one came from an Opening Narration, so no reveal ran and there is none to wait out. */
  written: boolean;
  /** The turn adds to the story, rather than replacing the latest turn or playing a canned test. */
  isNewTurn: boolean;
  /** What the commit was computed from, which the later code writes lay over. */
  context: TurnCommitContext;
  /** Where tracked entities stood and who followed when the turn began, where the player stood, and what
   *  the turn already applied when its move committed. */
  entityMove: { start: FollowerState; from: string | undefined; applied: FollowerState };
  /** The narration outside its dialogue, which pulls the characters it names into the final place. */
  prose: string;
  /** The shown Listed Actions the turn was sent with, which the Inventory pass must not repeat (Q7). */
  told: readonly ToldAction[];
  /** What the queued Skills did to stats before the narration, which the stat changes must not repeat (R51). */
  queuedChanges?: SkillChanges;
  /** The action as the Inventory pass was sent it. */
  action: string;
  /** What the turn's On Call runs wrote. */
  onCallWorld?: WorldWrites;
  running: RunningTurn;
  /** The store as the send found it: the cast, places, threshold stats and sent gates the turn lands under. */
  start: PlayState;
  /** The turn's snapshot step, once its landing's last write is down and before its scene image. */
  landed: () => void;
}

/** What the queued Skills did at Send. */
export interface LandedQueue<S> {
  /** The list with each queued Skill's outcome. */
  list: ListedAction<S>[];
  uses: SentUse[];
  /** What the uses' own rows did to stats, their scripts' writes left out (R51). */
  changes: SkillChanges;
}

/** The effects the landing needs outside the stores. */
export interface TurnLandingPort {
  settings: () => ReturnType<typeof useSettings>;
  mounted: () => boolean;
  callouts: PlayEffects['callouts'];
  /** The response's changes show on the stat chips, which start their clear timer. */
  chipsShown: () => void;
  weatherChange: BetweenTurnsEffects['weatherChange'];
  /** The prompt host of one run. */
  prompts: (timing: RunTiming | 'call') => ScriptPromptHost;
  /** Waits for the narration to settle and its action row to open; `written` had no reveal. */
  landNarration: (written: boolean) => Promise<void>;
  /** A list restore could not read its snapshot. */
  restoreFailed: (error: unknown) => void;
}

export interface TurnLandingDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  play: PlayContext;
  run: RunControl;
  /** The store, or the stat re-roll's draft while it is open. */
  target: LandTarget & { pinned(): LandTarget };
  reads: Pick<TurnReads, 'positionWorldAt' | 'standalonePassInput'>;
  /** The Script Chains' yield port. Absent ⇒ the browser's. */
  chainPace?: () => ChainPace;
  /** The scene image family the commit starts the auto job through. */
  sceneImage: Pick<SceneImageFamily, 'run'>;
  port: TurnLandingPort;
  /** The store a send started from. A turn's own family reads its clock, cast, opening and authored slice there. */
  start?: PlayState;
}

/**
 * The turn's landing: the Turn Landing builder, the Turn Commit, the stat-code prepare and run, the runs before the
 * AI, and the cleanup between turns. Each reads the stores, the play context and the run handles when it runs.
 */
export const turnLandingOver = (deps: TurnLandingDeps) => {
  const { playStore, viewStore, play, run, target, reads: turnReads, sceneImage, port, start: sent } = deps;
  const readsOf = (state: PlayState) => playReadsFrom(state, play, run);
  const readsNow = () => readsOf(target.state());
  const pinsNow = () => readsNow().resolvers();
  const world = () => play.read().playWorld;
  const playSignal = () => playSignalOf(run);
  /** A story log line, stamped at `at` story hours: the send's, or the clock now. */
  const log = (line: string, at: number = sent?.gameTime ?? playStore.get('gameTime')) => logTo(playStore, line, 'world', at);
  /** The state a turn's start values come from: its send, else the store now. */
  const startState = () => sent ?? playStore.snapshot();
  const logSystem = (line: string) => logTo(playStore, line, 'system', playStore.get('gameTime'));
  const startTotals = () => actionTotals((line) => log(line));
  const choicesEnabled = () => port.settings().choicesEnabled;

  /** Ends `turn` as `how` names. When it was the current one, runs read the live game again. */
  const endTurn = (turn: RunningTurn | null, how: RunningTurnEnd) => {
    if (!turn) return;
    endRunningTurn(turn, how);
    if (run.runningTurn.current === turn) run.runningTurn.current = null;
  };
  /** Discards `turn` and hands back what to put back. */
  const discardTurn = (turn: RunningTurn | null): TurnPutBack => {
    if (!turn) return NOTHING_BACK;
    if (run.runningTurn.current === turn) run.runningTurn.current = null;
    return discardRunningTurn(turn);
  };

  /** The `turn` a run between turns reads: no action, and the last finished turn. While a turn runs, its page
   *  and choices read empty until its reply lands (Q22). */
  const betweenTurnsRead = (): SandboxTurn => {
    const history = playStore.get('fullMessageHistory');
    const turnRead = run.runningTurn.current?.reads.turn;
    const reply = turnRead
      ? { narration: turnRead.narration, choices: turnRead.choices }
      : turnReply(parseTurnContent(history.findLast((message) => message.role === 'assistant')?.content ?? ''));
    return underChoicesSetting({ action: '', number: closedTurns(history), ...reply }, choicesEnabled());
  };
  /** The turn in progress as a run reads it, else the between-turns read. */
  const currentTurnRead = (): SandboxTurn => {
    const turnRead = run.runningTurn.current?.reads.turn;
    return turnRead ? underChoicesSetting(turnRead, choicesEnabled()) : betweenTurnsRead();
  };

  /** The places a script reads now. */
  const scriptPlacesNow = () => {
    const turnBook = run.runningTurn.current?.reads.book;
    const state = playStore.snapshot();
    const clock = sent ?? state;
    const now = turnBook?.now ?? storyMinute(clock.gameTime, readsOf(clock).calendar());
    return scriptPlaces(turnBook?.book ?? followerBook.currentBook(playStore), turnReads.positionWorldAt(state, now, undefined));
  };

  /** The Drawn Opening as scripts read it, its text filled in as the opening's own resolve fills it. */
  const scriptOpening = (): SandboxOpening | null => {
    const state = startState();
    const r = readsOf(state);
    const inputs = play.read();
    const held = r.cast();
    const pins = r.resolvers().pinSet.world;
    const personaName = personaNameOf(state.personaRef, inputs.playWorld.playEntities, inputs.libraryPersona.libraryPersona, inputs.playSession, pins);
    const customPersona = customPersonaEntity(held.traitEntities);
    return sandboxOpeningOf(
      resolveDrawnOpening(state.drawnOpening, {
        overview: inputs.playWorld.worldOverview ?? undefined, locations: r.places().locations,
        entities: [
          ...held.entities, ...pickedAtStart(r.discovered()), ...(held.persona ? [held.persona.entity] : []),
          ...(customPersona ? [customPersona] : []),
        ],
      }),
      (text, owner) => resolveOpeningText(text, inputs.playSession, pins, personaName, { owner }),
    );
  };

  /** The authored slice every run reads, under the pins in force now. */
  const authored = (): AuthoredData => authoredDataOf(sent ? readsOf(sent) : readsNow(), world(), play.read().gameData.worldScripts);

  /** Every value one run reads, taken now: the store as it stands, and the pins, presence and places it holds. */
  const playthroughRead = (
    preTurn: PreTurnCodeState | undefined,
    { source, gates, traitWorld, items, optionValues, pinsAt, replayView }: ReplayRunReads & { traitWorld?: TraitWorld },
  ): PlaythroughRead => {
    const turn = run.runningTurn.current?.reads;
    // A run reads the store, or the stat re-roll's draft, so it sees earlier runs' writes at once (Q26, Q27).
    const state = target.state();
    const reads = readsOf(state);
    const { pinSet: _pinSet, ...resolvers } = reads.resolvers();
    const read = playthroughReadOf(state, reads, {
      pins: reads.pinsFor(state.codePins).world, location: turn?.location ?? state.currentLocation,
      inSceneIds: turn?.scene ?? inSceneIdsOf(reads.presence()),
      memories: turn?.memories ?? reads.scriptMemories(), notes: state.playerNotes, turn: currentTurnRead(),
      opening: scriptOpening(), places: scriptPlacesNow(),
      generics: (turn?.book?.book ?? followerBook.currentBook(playStore)).generics, copiesBefore: turn?.copiesBefore ?? undefined,
      discovered: laterDiscovered(reads.discovered()),
      ignoresDiscover: (name) => {
        const { replaced, names } = run.runningTurn.current?.reads ?? {};
        // A rename in this turn can reach no stored turn, so the followed cast answers for it.
        return isNameAmong(name, (names?.former.characters ?? []).map((former) => former.name))
          || oldNamesFrom(state, play, run, reads.allEntities(), state.fullMessageHistory, replaced).isTaken(name);
      },
      pinsFor: reads.pinsFor, ...resolvers, prompts: port.prompts,
    }, {
      source, ...(preTurn && { base: preTurn }), ...(traitWorld && { worldOverride: traitWorld }), items, gates, optionValues, pinsAt,
    }, () => target.state().effectTime);
    return withReplayView(read, replayView);
  };

  // The Script Landing's play inputs and effects. Each member reads when it is called.
  const scriptContext: ScriptLandingContext = {
    mounted: () => port.mounted(),
    playSignal,
    turnRead: currentTurnRead,
    assemble: (stats, base, timing, clock, traitWorld) => prepareStatCode(
      stats, stats, [], clock, base, timing, { source: 'liveBase', ...(traitWorld && { traitWorld }) },
    )?.assembly ?? null,
    turnRunning: () => !!run.abortController.current,
    reroll: () => run.reroll.current,
    get items() { return world().items; },
    get effects() { return world().effects; },
    get skills() { return world().skills; },
    holderOf: (holderId) => {
      const personaRef = (sent ?? playStore.snapshot()).personaRef;
      const played = holderId === 'you' || (!!personaRef && playedEntityIds(personaRef, (sent ? readsOf(sent) : readsNow()).cast().traitEntities).includes(holderId));
      return played ? { kind: 'you' } : { kind: 'entity', id: holderId };
    },
    resolvePH: (text) => pinsNow().resolvePH(text),
    itemRunGeneration: () => run.itemRunGeneration.current,
    runningTurn: () => run.runningTurn.current,
    holdActions: (stops) => run.outsideActions.hold(stops),
    ...(deps.chainPace && { chainPace: deps.chainPace }),
    get diaryNames() {
      const r = sent ? readsOf(sent) : readsNow();
      const turnNames = run.runningTurn.current?.reads.names;
      return {
        ...Object.fromEntries([...r.cast().traitLibrary, ...r.allEntities()].map((entity) => [entity.id, entity.name])),
        ...(turnNames && renamedCharacters(turnNames)),
      };
    },
  };
  const scriptPort: TurnScriptsPort = {
    log: (line) => log(line),
    callouts: (events) => port.callouts(events),
    startTotals,
    statDiagnostics: (requestId, diagnostics) => viewStore.set('debugTurns', (turns) => turns.map((turn) => ({
      ...turn, requests: turn.requests.map((request) => (request.statRequestId === requestId ? { ...request, statDiagnostics: [...diagnostics] } : request)),
    }))),
    // The chips show the changes for 10 s; the bands take them over the per-turn reset, so AI changes and regen
    // combine into one turn delta.
    chipsShown: () => port.chipsShown(),
    weatherChange: (change) => port.weatherChange(change),
  };
  /** What every script run lands through: the store or the open draft, its reads, and the effects. */
  const scriptLanding: TurnScriptsLanding = { target, reads: readsOf, context: scriptContext, port: scriptPort };

  /**
   * Sets up one timing's scripts over this turn, regen included: the run's turn, and `finish`, which folds the
   * result into live state and the delta feedback. A re-roll passes the pre-turn state, so code reads placeholders
   * and traits as the turn it replaces did. Null when the set-up failed. During AI Output executes apart from its
   * landing, so it uses the two halves itself.
   */
  const prepareStatCode = (
    before: PlayerStat[], afterAsks: PlayerStat[], asks: StatCodeTurn['asks'], clock: StatClock,
    preTurn?: PreTurnCodeState,
    // eslint-disable-next-line no-restricted-syntax -- a timing id, not text
    timing: RunTiming = 'after',
    { entityTurn, thresholdStats, triggers, landing = scriptLanding, ...reads }: StatCodeReads = {},
  ): PreparedStatCode | null => {
    try {
      const read = playthroughRead(preTurn, reads);
      const mode: ScriptLandingMode = reads.replayView ? 'replay' : 'live';
      const assembly = assembleScriptRun(authored(), read, { before, afterAsks, asks, clock, timing, triggers, entityTurn, thresholdStats });
      const { turn, writtenBy } = assembly;
      const finish: PreparedStatCode['finish'] = (result, heard) => landAndFollow({ ...landing, heard }, assembly, result, { mode });
      return {
        turn, assembly, finish, writtenBy,
        runAndLand: (signal) => runScriptRun(landing, assembly, { mode, signal }),
      };
    } catch (error) {
      console.error('Error processing stat code:', error);
      return null;
    }
  };

  /** Runs one timing's scripts over this turn and lays the result. Null when the run failed. */
  const runStatCode = async (...args: Parameters<typeof prepareStatCode>): Promise<LandedScriptRun | null> => {
    const prepared = prepareStatCode(...args);
    return prepared ? prepared.runAndLand(args[6]?.signal) : null;
  };

  /** A run over the turn's start as code has left it: `base`, else the live state; no asks, no regen. */
  const prepareTurnStartCode = (
    // eslint-disable-next-line no-restricted-syntax -- a timing id, not text
    base: TurnCodeState | null, timing: RunTiming = 'before', landing?: TurnScriptsLanding,
  ) => {
    const stats = base?.globalStats ?? playStore.get('globalStats');
    const clock = startState();
    const elapsedHours = run.runningTurn.current?.reads.clock ?? clock.gameTime;
    const calendar = readsOf(clock).calendar();
    return prepareStatCode(stats, stats, [], { deltaHours: 0, elapsedHours, calendar }, base ?? undefined, timing, { landing });
  };

  /**
   * The runs before the AI, over a turn's starting stats: on an opening that runs the start scripts, the start
   * scripts first, then the before box over the state they left. Hands back what the runs left, null when neither
   * wrote, and their world writes.
   */
  const runBeforeAI = async (
    stats: PlayerStat[], clock: StatClock, preTurn: PreTurnCodeState | undefined, opening: boolean,
    replay: ReplayRunReads & { signal?: AbortSignal; landing?: TurnScriptsLanding } = {},
  ): Promise<{
    written: TurnCodeState | null; world?: WorldWrites; optionWrites?: StatCodeTurnResult['optionWrites']; settled?: TurnCodeState;
  }> => {
    const start = opening ? await runStatCode(stats, stats, [], clock, preTurn, 'start', replay) : null;
    if (replay.signal?.aborted) return { written: null };
    const started = start?.written ?? null;
    const base = started?.globalStats ?? stats;
    const minutes = start?.world?.minutes;
    const startedClock = minutes === undefined ? clock : { ...clock, elapsedHours: clockHours(advancedStatClock(clock, minutes)) };
    const before = await runStatCode(base, base, [], startedClock, started ?? preTurn, 'before', replay);
    return {
      written: before?.written ?? started, world: mergeWorldWrites(start?.world, before?.world),
      optionWrites: [...start?.optionWrites ?? [], ...before?.optionWrites ?? []],
      settled: before?.settled ?? (before?.written ? undefined : start?.settled),
    };
  };

  const passInputs = { strangerAliases: () => playStore.get('strangerAliases'), newId: randomUUID };
  /** A pass's effects, its switch runs landing through `at`, which follows them. */
  const passEffects = (at: FollowedLanding = scriptLanding): InventoryPassEffects => ({
    log: (line) => log(line), callouts: (events) => port.callouts(events),
    systemLog: logSystem,
    switchRuns: (before, after, traitWorld, totals) => {
      const started = startSwitchRuns(at, before, after, traitWorld, totals);
      if (started) at.follow?.(started);
    },
  });
  /** The Inventory pass over the store or the open draft (Q53, Q62). */
  const inventoryPass = (effects = passEffects()) => inventoryPassOf(target, readsOf, world(), passInputs, effects);
  /** The story's Skill Uses over the store or the open draft. */
  const skillUses = (effects = passEffects()) => skillUsesOf(target, readsOf, world(), passInputs, effects);

  /** The Script Landing for the Turn Landing to call. */
  const turnScripts = (
    { signal, source, replayView }: LandingRunReads,
    /** The live turn's held output run, or a stat re-roll's replay of the saved one. */
    output: { live: LiveOutputSource } | { replayed: ReplayedOutputSource },
    /** Where the runs land; a stat re-roll passes its draft. */
    runsTarget: LandTarget = scriptLanding.target,
  ): TurnScripts<TurnCodeState> => turnScriptsOver({
    landing: { ...scriptLanding, target: runsTarget },
    // The starvation check reads the same stats as the regen tick's, so the run's stat snapshot holds the penalty.
    assemblerOver: (base) => {
      const reads = { source, replayView: replayView?.() };
      return ({ before, afterAsks, asks, clock, timing, entityTurn, thresholdStats, gates, triggers }) => prepareStatCode(
        before, afterAsks, asks, clock, base ?? undefined, timing, { ...reads, entityTurn, thresholdStats, gates, triggers },
      )?.assembly ?? null;
    },
    signal,
    resolvePH: (text) => pinsNow().resolvePH(text),
    ...('live' in output ? { mode: 'live', live: output.live } : { mode: 'replay', replayed: output.replayed }),
  });

  /** Where `running`'s own runs land, so a discard puts back what they wrote (Q17). A run that ends after the discard
   *  lands nothing. */
  const ownRuns = (running: RunningTurn): TurnScriptsLanding => {
    const own = turnLandTarget(scriptLanding.target, running);
    return { ...scriptLanding, target: { ...own, land: (fn) => (isDiscarded(running) ? undefined : own.land(fn)) } };
  };

  /** The live turn's During AI Output run, whose writes land once, ahead of the After batch. */
  const liveOutputSource = (running: RunningTurn): LiveOutputSource => ({
    takeOutputRun: () => {
      const held = running.carried.output;
      running.carried.output = null;
      // The reply landed, so its images join the turn's saved list.
      const shows = held?.run.shows() ?? [];
      const turnId = run.currentTurnId.current;
      if (shows.length) playStore.set('scriptTells', (prev) => shows.reduce((map, show) => addTell(map, turnId, show), prev));
      viewStore.set('liveShows', NO_SHOWS);
      return held && { landing: () => held.run.landing(), assembly: held.assembly };
    },
    readOnCallState: () => running.carried.onCall,
    assembleOutput: (base) => prepareTurnStartCode(base, 'output')?.assembly ?? null,
    target: ownRuns(running).target,
  });


  /**
   * The queued Skills of `list` at Send, in list order: each one's cost, cooldown and rows, then its script. Each reads
   * the state the last one left. A Skill that can't be used anymore lands nothing. Null once the turn stopped.
   */
  const landQueuedSkills = async <S>(
    running: RunningTurn, list: ActionList<S>, roll: { seed: string; turn: number }, presentNow: () => readonly string[], signal: AbortSignal,
  ): Promise<LandedQueue<S> | null> => {
    const at = ownRuns(running);
    let switches: Promise<void>[] = [];
    const queue = skillUsesOf(at.target, readsOf, world(), passInputs, passEffects({ ...at, follow: (started) => { switches.push(started); } }));
    const playAt = playSignal();
    const stopped = () => signal.aborted || playAt.aborted || !port.mounted();
    const done: LandedQueue<S> = { list: [], uses: [], changes: joinChanges() };
    for (const entry of list) {
      if (!isWaiting(entry)) {
        done.list.push(entry);
        continue;
      }
      const use = queue.resolveWaiting(entry.facts, presentNow(), roll);
      done.list.push({ ...entry, facts: { ...entry.facts, outcome: outcomeOf(use) } });
      done.uses.push({ skillId: entry.facts.skill.id, use, hidden: entry.hidden });
      if (!use) continue;
      const totals = startTotals();
      switches = [];
      const stored = [{ user: use.user, skillId: use.skill.id, targets: use.targets, hit: use.hit }];
      const { kept, cooldowns, landed } = queue.land(
        { stored }, null, { ...readsNow().liveItems(), runtimeItems: target.state().runtimeItems }, totals,
      );
      at.target.land((step) => step.set('skillCooldowns', (held) => cooldowns.reduce(
        (all, { hours, ...start }) => withCooldown(all, { ...start, readyAt: step.state.gameTime + hours }), held,
      )));
      done.changes = joinChanges(done.changes, landed?.changes);
      await followed(at, switches);
      if (stopped()) return null;
      await runItemEventRuns(at, landed?.events ?? [], totals);
      if (stopped()) return null;
      await runSkillUseRuns(at, kept, 'player', totals);
      if (stopped()) return null;
    }
    // The bars keep what the uses and their scripts moved when the turn's own changes land.
    at.target.land((step) => step.set('beforeBoxShare', partOf(step.state.statDeltas.held, null) ?? {}));
    return done;
  };

  /** The Turn Landing over the store: the play inputs and effects, for the landing to call in its order. */
  const landingOf = (
    /** The turn the landing writes: its cast and its turn read. Null for a clock edit, which starts none. */
    running: RunningTurn | null,
    afterTriggers: () => readonly ScriptTrigger[],
    runtimeItemsBefore: PlayState['runtimeItems'],
    playAt = playSignal(),
    /** The state the turn was sent from; a replay and a clock edit start from the store as it stands. */
    start: PlayState = target.state(),
  ): TurnLanding<TurnCodeState> => {
    const switches: Promise<void>[] = [];
    // Pinned, so a run that ends after a re-roll's drop lands nothing (Q31).
    const following = passEffects({ ...scriptLanding, target: target.pinned(), follow: (started) => { switches.push(started); } });
    const pass = inventoryPass(following);
    // The entity stats land under the gates the turn was sent from (Q36).
    const sentOff = readsOf(start).inPlay().offStats;
    return {
      target,
      reads: readsOf,
      context: {
        turnReads: running?.reads ?? null,
        get effects() { return world().effects ?? []; },
        get items() { return world().items; },
        choicesHeldForScripts: () => run.choicesScripted.current,
        turnSeq: () => run.turnSeq.current,
        choicesEnabled,
        afterTriggers,
        inventoryOwnersAt: pass.ownersAt,
        landInventoryPass: (ops, location, owners, base, totals, told, gates, story, sent) =>
          pass.land(ops, location, owners, base, { ...readsNow().liveItems(), runtimeItems: runtimeItemsBefore }, totals, told, gates, story, sent),
        landSkillUses: (source, base, totals, sent) =>
          skillUses(following).land(source, base, { ...readsNow().liveItems(), runtimeItems: target.state().runtimeItems }, totals, sent),
        switchRuns: () => (switches.length ? followed(scriptLanding, switches) : null),
        statGates: () => ({ player: statsOffFor(readsNow().inPlay().offStats, null), sent: sentOff }),
        resolvePH: (text) => pinsNow().resolvePH(text),
        hasLeft: () => !port.mounted() || playAt.aborted,
      },
      port: {
        log: (line) => log(line, start.gameTime),
        callouts: (events) => port.callouts(events),
        startTotals,
        weatherChange: (change) => port.weatherChange(change),
        releaseHeldChoices: (ready) => {
          run.choicesHeld.current = false;
          run.heldChoices.current = null;
          if (ready) viewStore.set('choicesReady', true);
        },
        clearMoveOffer: () => viewStore.set('suggestedLocation', null),
        offerEntityMoves: (offer) => { run.entityOffer.current = offer; },
        // The commit takes the live turn's snapshot itself, after the opening flag.
        armSnapshot: () => {},
        // The turn committed, so it ends as landed and its writes stand (R5).
        turnLanded: () => endTurn(running, 'landed'),
      },
    };
  };

  /**
   * Applies one Turn Commit: the move offer and the reveal hold, then the Turn Landing, then the turn count and
   * the scene image.
   */
  const commit = async (turnCommit: TurnCommit, turn: CommitTurn) => {
    const { signal, running, start } = turn;
    // The move offer lands before the reveal is held below: it is the one result that has always appeared while the
    // narration was still fading. A During AI Output move already beats the offer, so it never shows.
    const toolCalls = running.carried.worldTools;
    running.carried.worldTools = null;
    const outputMoved = running.carried.output?.run.result()?.worldWrites?.location !== undefined;
    if (turnCommit.suggestedLocation && !outputMoved) {
      const offered = turn.destinationNamed(turnCommit.suggestedLocation);
      if (offered) {
        playStore.set('earlyGo', { pending: true });
        viewStore.set('suggestedLocation', offered);
      }
    }

    // The turn's results wait for its end to land, so the choices and stat changes never appear over a fading narration.
    await port.landNarration(turn.written);
    // Stop pressed while the reveal was still draining: the abort already kept the narration.
    if (signal.aborted) return;
    run.landingController.current = run.abortController.current;
    // The cast, places and threshold stats are the ones the turn was sent from, under the names its scripts left.
    const r = readsOf(start);
    const names = readsOf(target.state()).names();
    const landedTurn = await landTurn({
      mode: 'live', commit: turnCommit, signal, location: turn.location, thresholdStats: playedSideAt(r, start), context: turn.context,
      entityMove: turn.entityMove, prose: turn.prose, told: turn.told, queuedChanges: turn.queuedChanges, action: turn.action, onCallWorld: turn.onCallWorld,
      entities: r.cast(undefined, names).entities, allEntities: r.allEntities(undefined, names), locations: r.places(undefined, names).locations,
      former: [...formerRowsIn(turn.prose, running.reads.names?.former.characters ?? []), ...turn.context.oldNames?.rowsIn(turn.prose) ?? []],
    }, landingOf(running, () => toolCalls?.armed('after') ?? [], start.runtimeItems, undefined, start),
    turnScripts({}, { live: liveOutputSource(running) }));
    if (run.landingController.current?.signal === signal) run.landingController.current = null;
    if (!landedTurn) return;
    const { final, location } = landedTurn;
    const settings = port.settings();
    countCardTurn({
      narrationIsDemoAI: settings.narrationIsDemoAI,
      narrationIsBuiltInEngine: settings.narrationIsBuiltInEngine,
      isOpeningTurn: turnCommit.isOpeningTurn,
      isNewTurn: turn.isNewTurn,
    });
    if (turnCommit.isOpeningTurn) playStore.set('isGameStarted', true);
    turn.landed();

    // The scene image is drawn last and awaited inside the turn: the input stays blocked until it is done, because a
    // diffusion pass beside the model on one graphics card spills both to system memory.
    if (!settings.sceneImageAuto || settings.imageGenDisabled) return;
    // Its own controller, chained to the turn's: the panel's Stop aborts the job, and the turn's Stop still reaches it.
    const imageController = new AbortController();
    const onAbort = () => imageController.abort();
    if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true });
    run.sceneImageAbort.current = imageController;
    try {
      await sceneImage.run({
        turnId: run.currentTurnId.current,
        narration: final.turn.narration,
        participants: turn.participants,
        locationId: location?.id,
        playerInFrame: final.turn.playerInFrame,
        ...(sent && { passInput: turnReads.standalonePassInput(sent) }),
        signal: imageController.signal,
      });
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  };

  /**
   * Images, tells, sent lists and script pins belong to turns in the history. Between turns, drops the ones whose
   * turn failed, rolled back or was regenerated, and gives a turn that never landed its list and box back.
   */
  const cleanupBetweenTurns = () => {
    const history = playStore.get('fullMessageHistory');
    const unlanded = run.unlandedList.current;
    run.unlandedList.current = null;
    if (unlanded && !survivingTurnIds(history).has(unlanded.turnId)) {
      playStore.set('actionList', unlanded.list);
      playStore.set('sentActions', unlanded.sent);
      if (unlanded.hides) playStore.set('entityHides', unlanded.hides);
      // Anything typed or attached during the wait wins over the unsent turn's own.
      const { box } = unlanded;
      if (box) {
        viewStore.set('playerInput', (now) => now || box.text);
        if (box.images.length) viewStore.set('pendingAttachments', (now) => (now.length ? now : box.images));
      }
    }
    const sentTurn = run.redoTurn.current;
    run.redoTurn.current = null;
    if (sentTurn && survivingTurnIds(history).has(sentTurn)) playStore.set('itemRedos', NO_ITEM_REDOS);
    playStore.set('actionAttachments', (prev) => pruneAttachments(prev, history));
    playStore.set('scriptTells', (prev) => pruneTells(prev, history));
    playStore.set('mentionReadings', (prev) => pruneByNarration(prev, history));
    playStore.set('mentionCorrections', (prev) => pruneByNarration(prev, history));
    playStore.set('sentActions', (prev) => pruneTurnMap(prev, history));
    playStore.set('memoryNotes', (prev) => pruneNamedMemories(pruneScriptPins(prev, history), history));
  };

  /** The Action List Runner's landing (ADR-0022): its handlers read the stores and the play context when they run. */
  const listLanding = actionListOver({
    scripts: { ...scriptLanding, target, reads: readsOf },
    context: {
      get world() { return world(); },
      libraryPersona: () => play.read().libraryPersona.libraryPersona,
      viewingPast: () => {
        const state = playStore.snapshot();
        return viewedSnapshotOf(state.fullMessageHistory.length, state.gameStates, viewStore.get('userPage')) !== null;
      },
      clockLanding: (playAt) => landingOf(null, () => [], playStore.get('runtimeItems'), playAt),
      outsideActions: run.outsideActions,
    },
    port: {
      systemLog: logSystem,
      // The ambient follow writes the sound; the landing still names the move.
      ambientSound: () => {},
      restoreFailed: (error) => port.restoreFailed(error),
      // Item script runs still in flight belong to the undone action.
      itemRunsEnded: () => { run.itemRunGeneration.current += 1; },
      newId: randomUUID,
    },
  });

  return {
    scriptLanding, landingOf, commit, playthroughRead, authored, prepareStatCode, runStatCode, prepareTurnStartCode, runBeforeAI,
    inventoryPass, skillUses, turnScripts, ownRuns, liveOutputSource, currentTurnRead, betweenTurnsRead, scriptPlacesNow,
    landQueuedSkills, cleanupBetweenTurns, listLanding, endTurn, discardTurn, startTotals,
  };
};

export type TurnLandingFamily = ReturnType<typeof turnLandingOver>;
