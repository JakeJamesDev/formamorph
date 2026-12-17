/**
 * The Turn Replay (ADR-0021): re-makes a turn's script runs in the live turn's order, through the Script Landing.
 * The scripted choices rerun is a quiet replay, which writes nothing to the game.
 */
import { withoutTraitCopies } from '@/lib/traitCopies';
import { namedHidden, withShown } from '@/lib/entityHides';
import { placeAll, scriptPlaces, type PositionWorld } from '@/lib/positionPlay';
import { daypartAt, storyMinute, type WorldCalendar } from '@/lib/gameClock';
import { liveSnapshotOf, type LiveSnapshot } from '@/lib/globalSaveFields';
import { NO_WORLD_OPTION_VALUES, withOptionWrites } from '@/lib/worldOptions';
import { worldWithRecords } from '@/lib/ownedTraitState';
import { closedTurns } from '@/lib/memoryView';
import { addScriptPins, isScriptPinOf } from '@/lib/scriptPins';
import { addNamedWrites } from '@/lib/namedMemories';
import { advancedClock, mergeWorldWrites } from '@/lib/worldWrites';
import type { ScriptPromptHost } from '@/lib/scriptPrompts';
import { withoutScriptMemory, type PlayerChanges } from '@/lib/scriptMemory';
import { latestTurnId, REROLLED_TIMINGS, withoutTimings, type ScriptTell, type TellMap } from '@/lib/scriptTells';
import { memoryRow, stoppedRows, withLeftRows, type MemoryRowChange, type RerollMemory, type RowState } from '@/lib/memoryUndo';
import { NO_ITEM_REDOS, type ItemRedos } from '@/lib/inventory/edit';
import type { StatDeltasCapture } from '@/lib/useStatDeltas';
import type { MemoryNote } from '@/lib/memoryOverrides';
import type { TraitCascade } from '@/lib/cascadeReason';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { replayedStatResponse, type StatResponse } from '@/lib/statRequest';
import { replayedToolEffects } from '@/lib/tools/worldToolTurn';
import { EMPTY_REPLY, type SandboxMemory, type SandboxTurn, type MemoryWrite, type StatClock, type WorldWrites } from '@/lib/statCodeExecutor';
import type { ScriptTrigger, StatCodeTurnResult } from '@/lib/statCodeTurn';
import type { RunTiming } from '@/lib/statCodeTiming';
import type { PlayedSideStats } from '@/lib/starvation';
import type { MemoryFields } from '@/lib/memoryUndo';
import type { TraitWorld } from '@/lib/traitRuntime';
import type { GateMoment, TurnStatGates } from '@/lib/statGates';
import type { StatGatesOff } from '@/lib/traitEffects';
import type { InventorySettleWorld } from '@/lib/inventory/settle';
import {
  assembleScriptRun, castAtStart, executeReplayRun, heldItemsOf, landScriptRun, replayQuietly, runScriptRun, worldHolding,
  type AuthoredData, type HeldItems, type PlaythroughRead, type PreTurnCodeState, type QuietReplayInput, type ReplayView, type RunReads,
  type ScriptAssembly, type ScriptLanding, type ScriptRunInput, type TurnCodeState,
} from './scriptLanding';
import { askedOver, type ReplayedOutputSource, type TurnScripts } from './scriptLandingTurn';
import { aiChoicesOf, turnReply } from './storedTurn';
import { scriptBookDifference, snapshotBook, withScriptBook } from './scriptBook';
import { codeHoursOf, landTurn, statRerollInput, type ScriptBook, type TurnLanding } from './turnLanding';
import type { RunningTurn, RunningTurnEnd } from './runningTurn';
import type {
  AITurnResult, ChatMessage, Entity, EntityStatValues, GameLocation, GameState, InventoryOwner, InventoryPassOp, ItemInstance, PlayerStat,
  RuntimeItem, WeatherKind, WorldOptionValues,
} from '@/types';

/** The turn's values a replay's runs read in place of the live ones (Q26). */
interface ReplayFrame {
  location?: GameLocation | null;
  scene?: string[];
  book?: ScriptBook;
  turn?: SandboxTurn;
  memories?: SandboxMemory[];
  met?: readonly string[];
  effectTime?: number;
  /** The turn's start weather; no record holds it, so later runs read the landed one (Q14). */
  weather?: WeatherKind;
  /** The stat re-roll's record, which the frame's reads also fill. Absent in the quiet replay. */
  record?: RunningTurn;
  /** The discovered characters' ids at the turn's start. */
  discoveredIds?: readonly string[];
}

/** What a replayed run reads in place of the live values. */
export type ReplayRunReads = RunReads & { replayView?: ReplayView };

/** What a Regenerate Choices rerun of the After the AI batch answers: not started, no change, or the scripts' list. */
export type ChoicesRerun = { ran: false } | { ran: true; changed: false } | { ran: true; changed: true; choices: readonly string[] };

/** The trusted callbacks a replay reads the playthrough through (ADR-0021). */
export interface TurnReplayPort {
  /** What the Script Landing lands through. The quiet replay reads the trait state through it and commits nothing. */
  script: ScriptLanding;
  /** Resolves once the writes the reset queued have rendered. */
  awaitLandedWrites: () => Promise<void>;
  /** A fresh playthrough read for one run, over `preTurn`. */
  read: (preTurn: PreTurnCodeState, reads: ReplayRunReads) => PlaythroughRead;
  authored: () => AuthoredData;
  calendar: () => WorldCalendar | undefined;
  /** The latest history. */
  history: () => readonly ChatMessage[];
  /** The history up to the latest turn's pair. */
  priorHistory: () => ChatMessage[];
  /** The playthrough as it stands. */
  liveState: () => GameState;
  /** The state a page holds. */
  pageState: (page: number) => GameState | undefined;
  /** The state a re-roll of the turn on `page` starts from. */
  preTurnState: (page: number) => GameState | null | undefined;
  heldMemory: () => MemoryFields;
  scriptMemories: (history: ChatMessage[], fields: MemoryFields) => SandboxMemory[];
  metEntities: () => readonly string[];
  metIdsOf: (met: readonly string[]) => string[];
  discovered: () => Entity[];
  cast: () => Entity[];
  currentLocation: () => GameLocation | null | undefined;
  choicesEnabled: () => boolean;
  /** Fresh playthrough whose opening turn runs the At Game Start scripts. */
  newPlaythrough: () => boolean;
  rerolledAction: (action: string) => string;
  inSceneBeforeTurn: (locationId: string | undefined, book: ScriptBook['book']) => string[];
  strangerLabels: (cast: Entity[], met: readonly string[], aliases: NonNullable<GameState['strangerAliases']>) => Parameters<typeof namedHidden>[4];
  positionWorldAt: (now: number, playerAt: string | undefined) => PositionWorld;
  worldTools: () => Parameters<typeof replayedToolEffects>[0];
  statGatesOffAt: (moment: GateMoment) => StatGatesOff;
  gatedWorld: () => TraitWorld;
  settleWorldOf: (world: TraitWorld) => InventorySettleWorld;
  runtimeItems: () => readonly RuntimeItem[];
  gameTime: () => number;
  /** The clock a run outside the replay's own timings reads. */
  runClock: () => number;
  /** The Inventory pass over `from`, which commits nothing; null when it moved nothing. */
  inventoryPass: (
    ops: readonly InventoryPassOp[], location: GameLocation | null, owners: readonly InventoryOwner[], base: TurnCodeState,
    from: HeldItems & { runtimeItems: readonly RuntimeItem[] }, world: TraitWorld, gates: TurnStatGates,
  ) => { state: TurnCodeState; settled: Parameters<typeof heldItemsOf>[0] } | null;
  playedSideFor: (
    global: readonly PlayerStat[], owned: NonNullable<LiveSnapshot['entityStats']>, resolveName: (entity: Entity, text: string) => string,
  ) => PlayedSideStats;
  pinsFor: PlaythroughRead['pinsFor'];
  resolvePH: (text: string) => string;
  resolveFor: (pins: Record<string, string>, text: string) => string;
  resolveEntityFor: PlaythroughRead['resolveEntityFor'];
  reroll: StatRerollPort;
}

/** The stat re-roll's reads of the live playthrough, its put-back setters in put-back order, its Running Turn and the
 *  slot that holds the running re-roll (Q15). */
export interface StatRerollPort {
  read: {
    stats: () => PlayerStat[];
    code: () => RerollCode;
    ownerStats: () => EntityStatValues;
    ownerBaseline: () => EntityStatValues;
    optionValues: () => WorldOptionValues;
    items: () => HeldItems;
    runtimeItems: () => readonly RuntimeItem[];
    redos: () => ItemRedos;
    tells: (turnId: string | undefined) => readonly ScriptTell[];
    bars: () => StatDeltasCapture;
    boxBars: () => Record<string, number>;
    choices: () => string[];
    cascade: () => TraitCascade | null;
    heldWrites: () => WorldWrites | undefined;
    met: () => readonly string[];
    notes: () => MemoryNote[];
    clock: () => number;
  };
  back: {
    clock: (value: number) => void;
    stats: (value: PlayerStat[]) => void;
    code: (value: RerollCode) => void;
    ownerStats: (value: EntityStatValues) => void;
    ownerBaseline: (value: EntityStatValues) => void;
    optionValues: (value: WorldOptionValues) => void;
    items: (items: HeldItems, runtime: readonly RuntimeItem[]) => void;
    redos: (value: ItemRedos) => void;
    tells: (turnId: string, tells: readonly ScriptTell[]) => void;
    bars: (value: StatDeltasCapture) => void;
    boxBars: (value: Record<string, number>) => void;
    choices: (value: string[]) => void;
    cascade: (value: TraitCascade | null) => void;
    /** Also drops the player's changes the held writes came with. */
    heldWrites: (value: WorldWrites | undefined) => void;
    met: (value: readonly string[]) => void;
    memoryRows: (rows: readonly RowState[]) => void;
    /** Puts the turn's notes back over the live ones: `then` as captured, `reset` as the re-roll laid them. */
    turnNotes: (then: readonly MemoryNote[], reset: readonly MemoryNote[], turnId: string) => void;
    storedTurn: (patch: Partial<AITurnResult>) => void;
    /** Runs read the live clock again. */
    clearEffectTime: () => void;
  };
  /** The setters that lay the pre-turn state under the replay. */
  lay: {
    code: (value: PreTurnCodeState) => void;
    stats: (value: PlayerStat[]) => void;
    /** Sets the entities' stats and their baseline. */
    ownerStats: (value: EntityStatValues) => void;
    items: (items: HeldItems, runtime: readonly RuntimeItem[]) => void;
    redos: (value: ItemRedos) => void;
    optionValues: (value: WorldOptionValues) => void;
    /** Empties the bar deltas. */
    emptyBars: () => void;
    boxBars: (value: Record<string, number>) => void;
    tells: (update: (now: TellMap) => TellMap) => void;
    notes: (value: MemoryNote[]) => void;
    memoryRows: (rows: readonly RowState[]) => void;
    heldMemory: (fields: MemoryFields) => void;
    /** Also sets what the runs read ahead of the render. */
    met: (value: readonly string[]) => void;
  };
  /** What the replay's landed runs and the Turn Landing read and write. */
  land: {
    /** The code state the live game holds now, which a landed run starts from when no run before it wrote one. */
    liveCode: () => TurnCodeState;
    /** The answers an On Call run's prompts replay. */
    callPrompts: ScriptPromptHost;
    marks: ReplayMarks;
    /** The live Turn Landing over `running`, which the re-roll adds its own effects to. */
    turnLanding: (
      running: RunningTurn, afterTriggers: () => readonly ScriptTrigger[], runtimeItemsBefore: readonly RuntimeItem[],
    ) => TurnLanding<TurnCodeState>;
    /** The Script Landing the Turn Landing calls, over `reads`, with the saved output writes replayed through `replayed`. */
    turnScripts: (reads: LandingRunReads, replayed: ReplayedOutputSource) => TurnScripts<TurnCodeState>;
    /** Builds the stat request over `reads` and sends it. */
    statRequest: (reads: RerollStatRequest) => Promise<StatResponse>;
    /** Lands the turn's memory verbs under the reset the re-roll laid. */
    landMemoryWrites: (writes: readonly MemoryWrite[]) => void;
    setClock: (value: number) => void;
    /** Arms the page snapshot, which keeps the turn's location, weather and cast. */
    armSnapshot: () => void;
    /** Sets the notes the runs read ahead of the render. */
    holdNotes: (notes: MemoryNote[]) => void;
    notes: (update: (now: MemoryNote[]) => MemoryNote[]) => void;
    deletedIds: () => readonly string[];
    diaryNames: () => Readonly<Record<string, string>> | undefined;
    /** Lands the live list again between turns. */
    relandLiveList: () => Promise<void>;
  };
  startRunningTurn: () => RunningTurn;
  endTurn: (turn: RunningTurn, how: RunningTurnEnd) => void;
  discardTurn: (turn: RunningTurn) => void;
  /** The running stat re-roll, which the Stop button and the runs that start during it read. */
  current: () => StatRerollHandle | null;
  hold: (handle: StatRerollHandle | null) => void;
}

/** How the Turn Landing's script runs read. A stat re-roll's runs land nothing once `signal` aborts. */
export interface LandingRunReads {
  signal?: AbortSignal;
  /** The After the AI batch's `latestOptions` over a base. */
  latestOptions?: (base: TurnCodeState | null) => WorldOptionValues | undefined;
  /** The script runs' read source. Absent ⇒ `live`. */
  source?: RunReads['source'];
  /** A stat re-roll's After the AI batch: its replay fields, read as it starts. */
  replayView?: () => ReplayView;
}

/** What a stat re-roll's stat request reads (Q12). */
export interface RerollStatRequest {
  prev: AITurnResult;
  action: string;
  /** The state ahead of the output writes and the runs' settles, as the turn's own request read it (Q42). */
  asked: TurnCodeState;
  /** The entity stats the request asks about. */
  owners: EntityStatValues;
  /** The clock the live request read: the turn's start plus the runs' advances. */
  clock: number;
  /** The Options the replay left; absent for a turn saved before the record, which reads the live ones. */
  optionValues?: WorldOptionValues;
  gates: TurnStatGates;
  signal: AbortSignal;
}

/** The trait, pin, lore and media state a stat re-roll captures. */
export type RerollCode = Omit<PreTurnCodeState, 'entityStats'>;

/** A running stat re-roll: what the Stop button and the runs that start during it reach. */
export interface StatRerollHandle {
  readonly signal: AbortSignal;
  /** What the player changed of the turn's memory; the runs during the re-roll land their writes under it. */
  readonly changes?: PlayerChanges;
  /** Takes memory rows a write changed during the re-roll, so that the put-back covers them. */
  takeRows: (changes: readonly MemoryRowChange[]) => void;
  /** Stops the re-roll and leaves the game as it stands. */
  abandon: () => void;
  /** Stops the re-roll and puts the turn back as it stood at the start. */
  restore: () => void;
}

/** Everything a stat re-roll can move on the latest turn, as it stands at the start. */
function captureTurn(read: StatRerollPort['read'], turnId: string | undefined, stored: AITurnResult, resetNotes?: MemoryNote[]) {
  return {
    stats: read.stats(),
    code: read.code(),
    ownerStats: read.ownerStats(),
    ownerBaseline: read.ownerBaseline(),
    optionValues: read.optionValues(),
    items: read.items(),
    runtime: read.runtimeItems(),
    redos: read.redos(),
    tells: read.tells(turnId),
    bars: read.bars(),
    boxBars: read.boxBars(),
    shownChoices: read.choices(),
    cascade: read.cascade(),
    heldWrites: read.heldWrites(),
    met: read.met(),
    notes: resetNotes && { then: read.notes(), reset: resetNotes },
    clock: read.clock(),
    turnId,
    // Only what the re-roll writes, so a background pass that added to the turn meanwhile keeps its part.
    stored: {
      stat_changes: stored.stat_changes, statAsks: stored.statAsks, choices: stored.choices, aiChoices: stored.aiChoices,
      codeMemory: stored.codeMemory, codeDiaries: stored.codeDiaries, scriptMemory: stored.scriptMemory, scriptBook: stored.scriptBook,
    },
  };
}

function restoreTurn(port: Pick<TurnReplayPort, 'heldMemory'>, back: StatRerollPort['back'], turn: ReturnType<typeof captureTurn>, memory: RerollMemory) {
  const {
    stats, code, ownerStats, ownerBaseline, optionValues, items, runtime, redos, tells, bars, boxBars, shownChoices, cascade,
    heldWrites, met, notes, clock, turnId, stored, ...missed
  } = turn;
  // A field the capture gains must be put back below.
  missed satisfies Record<string, never>;
  back.clock(clock);
  back.stats(stats);
  back.code(code);
  back.ownerStats(ownerStats);
  back.ownerBaseline(ownerBaseline);
  back.optionValues(optionValues);
  back.items(items, runtime);
  back.redos(redos);
  if (turnId) back.tells(turnId, tells);
  back.bars(bars);
  back.boxBars(boxBars);
  back.choices(shownChoices);
  back.cascade(cascade);
  back.heldWrites(heldWrites);
  back.met(met);
  // The rows first, so a note the re-roll rewrote reads as its reset left it.
  back.memoryRows(stoppedRows(port.heldMemory(), memory.then, memory.left));
  if (notes && turnId) back.turnNotes(notes.then, notes.reset, turnId);
  back.storedTurn(stored);
  back.clearEffectTime();
}

/** Runs `body` under a captured turn: a `body` that lands nothing, or throws, puts the capture back. Answers whether it landed. */
async function withStatReroll(
  port: Pick<TurnReplayPort, 'heldMemory' | 'reroll'>,
  { prev, turnId, controller, remade }: {
    prev: AITurnResult; turnId: string | undefined; controller: AbortController; remade: TurnMemoryStart | null;
  },
  body: (running: RunningTurn) => Promise<boolean>,
): Promise<boolean> {
  const { reroll } = port;
  const turn = captureTurn(reroll.read, turnId, prev, remade?.fields.notes);
  const memoryThen = port.heldMemory();
  const undone = (remade?.rows ?? []).map(({ id, row }) => ({ id, before: memoryRow(memoryThen, id), after: row }));
  const memory: RerollMemory = { then: memoryThen, left: withLeftRows({}, undone, memoryThen) };
  // The runs outside the replay read the re-rolled turn from this record, which the replay fills.
  const running = reroll.startRunningTurn();
  const handle: StatRerollHandle = {
    signal: controller.signal,
    ...(remade && { changes: remade.changes }),
    takeRows: (changes) => { memory.left = withLeftRows(memory.left, changes, memory.then); },
    abandon: () => {
      controller.abort();
      reroll.hold(null);
      reroll.endTurn(running, 'dropped');
    },
    restore: () => {
      reroll.discardTurn(running);
      handle.abandon();
      restoreTurn(port, reroll.back, turn, memory);
    },
  };
  reroll.hold(handle);
  let landed = false;
  try {
    landed = await body(running);
    if (landed) {
      // The turn stands, so a Stop from here leaves it.
      if (reroll.current() === handle) reroll.hold(null);
      reroll.endTurn(running, 'landed');
    }
  } finally {
    // A Stop restored at the press, and can have a newer turn after it by now.
    if (!landed && reroll.current() === handle) handle.restore();
    if (reroll.current() === handle) reroll.hold(null);
  }
  return landed;
}

/** `turn` as a run reads it now: no choices while the player has them off (Q24). */
export const underChoicesSetting = (turn: SandboxTurn, choicesOn: boolean): SandboxTurn => (choicesOn ? turn : { ...turn, choices: [], choicesOff: true });

/** The World Option values a re-roll's scripts and gates read: those the turn was sent with. Undefined reads live, for a
 *  turn saved before the script memory record: its Options stay as they are (Q17, Q44). */
const turnOptionValues = (prev: AITurnResult, preTurnState: GameState): WorldOptionValues | undefined =>
  (prev.scriptMemory ? preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES : undefined);

/** Where a frame's patch also lands: the stat re-roll's record and the Effect clock, while that re-roll runs. */
export interface ReplayMarks {
  runningTurn: () => RunningTurn | null;
  effectTime: (value: number | null) => void;
}

/** Sets `patch` on a replay's frame, and on the stat re-roll's record, which the runs outside the replay read.
 *  Met ids stay the caller's. */
function setReplayFrame(frame: ReplayFrame, patch: Omit<ReplayFrame, 'met' | 'weather' | 'record'>, marks?: ReplayMarks): void {
  Object.assign(frame, patch);
  // A stopped or ended re-roll's replay writes nothing outside its frame.
  if (!marks || !frame.record || marks.runningTurn() !== frame.record) return;
  const { reads } = frame.record;
  if ('location' in patch) reads.location = patch.location ?? null;
  if ('scene' in patch) reads.scene = patch.scene ?? null;
  if ('book' in patch) reads.book = patch.book ?? null;
  if ('turn' in patch) reads.turn = patch.turn ?? null;
  if ('memories' in patch) reads.memories = patch.memories ?? null;
  if ('effectTime' in patch) marks.effectTime(patch.effectTime ?? null);
}

/** The read fields `frame` sets, less those `landingWrites` names: the Turn Landing writes them to the refs. Text
 *  resolves at the run's base. */
function replayViewOf(
  port: Pick<TurnReplayPort, 'currentLocation' | 'positionWorldAt' | 'choicesEnabled' | 'metIdsOf' | 'discovered'>,
  frame: ReplayFrame, landingWrites: { book?: boolean; effectTime?: boolean } = {},
): ReplayView {
  return {
    textAtBase: true,
    ...(frame.location !== undefined && { location: frame.location ?? port.currentLocation() ?? null }),
    ...(frame.weather && { weather: frame.weather }),
    ...(frame.scene && { inSceneIds: frame.scene }),
    ...(frame.book && !landingWrites.book && {
      places: scriptPlaces(frame.book.book, port.positionWorldAt(frame.book.now, undefined)), generics: frame.book.book.generics,
    }),
    ...(frame.turn && { turn: underChoicesSetting(frame.turn, port.choicesEnabled()) }),
    ...(frame.memories && { memories: frame.memories }),
    ...(frame.met && { metIds: port.metIdsOf(frame.met) }),
    ...(frame.effectTime !== undefined && !landingWrites.effectTime && { effectNow: frame.effectTime }),
    ...(frame.discoveredIds && { discovered: castAtStart(port.discovered(), frame.discoveredIds) }),
  };
}

/** The cast the latest turn's After the AI batch and item scripts read (Q13), and that cast as the stored turn keeps
 *  it once a re-roll's snapshot of the live game, with any Go since, replaces the page's. */
export function turnCast(port: Pick<TurnReplayPort, 'liveState' | 'pageState'>, prev: AITurnResult, page: number) {
  const liveBook = snapshotBook(port.liveState(), prev.turnId);
  const landed = port.pageState(page - 1);
  const book = withScriptBook(landed ? snapshotBook(landed, prev.turnId) : liveBook, prev.scriptBook);
  return { book, bookDifference: scriptBookDifference(book, liveBook) };
}

/** Where the latest turn's scripts stood and the cast they read (Q13): at its start, and from its Inventory pass on. */
function turnScriptView(
  port: Pick<TurnReplayPort, 'authored' | 'calendar' | 'cast' | 'currentLocation' | 'liveState' | 'pageState' | 'positionWorldAt' | 'rerolledAction' | 'strangerLabels'>,
  prev: AITurnResult, action: string, page: number, preTurnState: GameState,
) {
  const startId = prev.startLocationId ?? prev.locationId ?? port.currentLocation()?.id;
  // The turn's start is the clock at send, whatever moved the live clock since.
  const sentAt = preTurnState.gameTime;
  const startNow = storyMinute(sentAt, port.calendar());
  const held = snapshotBook(preTurnState);
  // The action's names end Hides before the turn's scripts run, so a re-roll shows them too (D9).
  const cast = port.cast();
  const labels = port.strangerLabels(cast, preTurnState.metEntities ?? [], preTurnState.strangerAliases ?? {});
  const preTurnBook = startId
    ? { ...held, hides: withShown(held.hides, namedHidden(port.rerolledAction(action), held.hides, startId, cast, labels)) } : held;
  const placeOf = (id: string | undefined) => port.authored().locations.find((loc) => loc.id === id) ?? null;
  return {
    sentAt,
    startLocation: placeOf(startId),
    // A Go since the page before moved the player and whoever followed.
    startBook: preTurnState.locationId === startId ? preTurnBook : placeAll(preTurnBook, port.positionWorldAt(startNow, startId)),
    startNow,
    location: placeOf(prev.scriptLocationId ?? prev.locationId),
    ...turnCast(port, prev, page),
  };
}

type TurnScriptView = ReturnType<typeof turnScriptView>;

type TurnMemoryStart = NonNullable<ReturnType<typeof turnMemoryStart>>;

/** The latest turn's memory without what its scripts wrote, and what the player changed of it. `memories` and `met` are
 *  what its scripts read at its start. Null for a turn saved before the record, which keeps its memory (Q17). */
function turnMemoryStart(
  port: Pick<TurnReplayPort, 'history' | 'heldMemory' | 'metEntities' | 'scriptMemories' | 'priorHistory'>, prev: AITurnResult,
) {
  const turnId = latestTurnId(port.history());
  const start = turnId === undefined ? null : withoutScriptMemory(port.heldMemory(), turnId, prev);
  if (turnId === undefined || !start) return null;
  // A pin the player changed stays, and the turn's start had none.
  const read = { ...start.fields, notes: start.fields.notes.filter((note) => !isScriptPinOf(note.id, turnId)) };
  const scriptMet = new Set(prev.scriptMemory?.meets);
  return {
    ...start, met: port.metEntities().filter((id) => !scriptMet.has(id)),
    memories: port.scriptMemories(port.priorHistory(), read),
  };
}

/** The played side's pre-turn stats a re-roll's starvation check reads, with names resolved under the pre-turn pins at `locationId`. */
function thresholdStatsOf(
  port: Pick<TurnReplayPort, 'pinsFor' | 'resolveFor' | 'resolveEntityFor' | 'playedSideFor'>,
  preTurn: LiveSnapshot, locationId: string | undefined, optionValues: WorldOptionValues | undefined,
): PlayedSideStats {
  const prePins = port.pinsFor(preTurn.codePins ?? {}, {
    optionValues,
    traits: preTurn.globalTraits, disabledTraitIds: preTurn.disabledTraitIds ?? [], ownedTraits: preTurn.ownedTraits ?? {},
    stats: preTurn.globalStats, entityStats: preTurn.entityStats ?? {}, locationId,
  });
  return port.playedSideFor(
    resolveStatNames(preTurn.globalStats, (text) => port.resolveFor(prePins.world, text)), preTurn.entityStats ?? {},
    (entity, text) => port.resolveEntityFor(prePins, entity, text),
  );
}

/** The Stat Enabled gates a replay's runs up to the After the AI batch read: those the turn was sent with (Q14, Q36). */
function replayStartGates(
  port: Pick<TurnReplayPort, 'statGatesOffAt'>, preTurnState: GameState, preTurn: LiveSnapshot, sentOptions: WorldOptionValues,
) {
  const weather: WeatherKind = preTurnState.weather ?? 'clear';
  const offAt = (over: LiveSnapshot | TurnCodeState, instances: readonly ItemInstance[], optionValues: WorldOptionValues) => port.statGatesOffAt({
    traits: over.globalTraits ?? [], disabledTraitIds: over.disabledTraitIds ?? [], ownedTraits: over.ownedTraits ?? {},
    stats: over.globalStats ?? preTurn.globalStats, entityStats: over.entityStats ?? {},
    daypart: daypartAt(preTurnState.gameTime, preTurnState.startHour != null ? { startHour: preTurnState.startHour } : undefined),
    weather, itemInstances: instances, optionValues,
  });
  const sent = offAt(preTurn, preTurnState.itemInstances ?? [], sentOptions);
  const sentGates: TurnStatGates = { player: sent.global, sent };
  return {
    weather, sentGates,
    /** The gates over what the replay's runs left, under the Options they wrote (Q44). */
    gatesOver: (over: TurnCodeState, instances: readonly ItemInstance[], optionValues: WorldOptionValues): TurnStatGates => (
      { player: offAt(over, instances, optionValues).global, sent }),
  };
}

/** One run assembled from a fresh read; null when the set-up failed. */
function assembleReplayRun(
  port: Pick<TurnReplayPort, 'authored' | 'read'>, over: PreTurnCodeState, reads: ReplayRunReads,
  input: ScriptRunInput,
): ScriptAssembly | null {
  try {
    return assembleScriptRun(port.authored(), port.read(over, reads), input);
  } catch (error) {
    console.error('Error processing stat code:', error);
    return null;
  }
}

/** A run over `over` with no asks and no regen. */
const startRun = (over: TurnCodeState, stats: PlayerStat[], timing: RunTiming, clock: StatClock): ScriptRunInput => ({
  before: stats, afterAsks: stats, asks: [], clock, timing,
});

/**
 * The quiet replay up to the After the AI batch: the start scripts on a fresh game's first page, the before box, each
 * On Call write, then the During AI Output writes. Every `player` call answers silent (Q20), the runs chain from
 * `items`, and `signal` stops it (null then). Each run reads `frame`, which moves on as the live turn moved its refs.
 */
async function replayQuietlyToAfter(
  port: TurnReplayPort,
  { prev, action, page, preTurnState, preTurn, view, drawn, signal, preTurnItems, frame }: {
    prev: AITurnResult; action: string; page: number; preTurnState: GameState; preTurn: LiveSnapshot; view: TurnScriptView;
    drawn: readonly string[]; signal: AbortSignal; preTurnItems: HeldItems; frame: ReplayFrame;
  },
) {
  let items = preTurnItems;
  // How far the runs advanced the clock.
  let advancedMinutes = 0;
  // Every run reads the Options the turn was sent with, as the live runs did; the gates count the runs' writes too (Q44).
  const sentOptions = preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES;
  let optionValues = sentOptions;
  // The live output runs read the sent values and the On Call writes.
  let outputOptions = sentOptions;
  const { weather, sentGates, gatesOver } = replayStartGates(port, preTurnState, preTurn, sentOptions);
  // The runs up to the After batch read the weather the turn started with, as its gates do (Q14).
  frame.weather = weather;
  /** What `run` over `over` leaves; null when it changed nothing or failed. Its item and Body writes settle over the
   *  held items, so the next stage reads them. */
  const quietly = async (
    run: ScriptAssembly | null, over: TurnCodeState, input: Omit<QuietReplayInput, 'over' | 'held'> = {},
    onWrites?: (writes: StatCodeTurnResult['optionWrites']) => void,
  ): Promise<TurnCodeState | null> => {
    const ran = run && await replayQuietly(port.script, run, {
      ...input, over,
      held: {
        items, runtimeItems: port.runtimeItems(), now: frame.effectTime ?? port.gameTime(),
        settleWorld: (held: HeldItems) => port.settleWorldOf(worldHolding(port.gatedWorld(), held, sentOptions)),
      },
    });
    if (!ran) return null;
    optionValues = withOptionWrites(optionValues, ran.result.optionWrites);
    onWrites?.(ran.result.optionWrites);
    advancedMinutes += ran.result.worldWrites?.minutes ?? 0;
    items = ran.items ?? items;
    return ran.left;
  };
  const { startLocation } = view;
  const pinsAt = startLocation?.id;
  const history = port.history();
  const rerolledId = latestTurnId(history);
  setReplayFrame(frame, {
    location: startLocation,
    book: { book: view.startBook, now: view.startNow },
    // Every run of the live turn read who was in scene as the turn was sent.
    scene: port.inSceneBeforeTurn(pinsAt, view.startBook),
    turn: { action: port.rerolledAction(action), number: closedTurns(history), ...(rerolledId && { id: rerolledId }), ...EMPTY_REPLY },
    // Every run before the discoveries step read the cast the turn started with (Q15).
    discoveredIds: (preTurnState.discoveredEntities ?? []).map((d) => d.entity.id),
  });
  const calendar = port.calendar();
  const clock: StatClock = { deltaHours: 0, elapsedHours: view.sentAt, calendar };
  const stats = preTurn.globalStats ?? [];
  const sentRun = (over: TurnCodeState, sentStats: PlayerStat[], timing: RunTiming) => assembleReplayRun(
    port, over, { source: 'preTurn', replayView: replayViewOf(port, frame), items, pinsAt, gates: sentGates, optionValues: sentOptions },
    startRun(over, sentStats, timing, clock),
  );
  const opening = page === 1 && port.newPlaythrough();
  const started = opening ? await quietly(sentRun(preTurn, stats, 'start'), preTurn) : null;
  if (signal.aborted) return null;
  const boxStats = started?.globalStats ?? stats;
  const written = await quietly(sentRun(started ?? preTurn, boxStats, 'before'), started ?? preTurn) ?? started;
  // A turn sent after the Stop can hold the turn read by now.
  if (signal.aborted) return null;
  // Past the before box, the batch reads the turn's own page and the new draw.
  if (frame.turn) setReplayFrame(frame, { turn: { ...frame.turn, ...turnReply(prev), choices: [...drawn] } });
  const { onCallWrites, afterTriggers } = replayedToolEffects(port.worldTools(), prev.toolCalls ?? []);
  // A run with no code state under it starts from `over`'s stats, which the pre-turn state always holds.
  const turnStartRun = (over: TurnCodeState, timing: RunTiming, reads: ReplayRunReads, elapsedHours: number) => assembleReplayRun(
    port, over, reads, startRun(over, over.globalStats ?? stats, timing, { deltaHours: 0, elapsedHours, calendar }),
  );
  // Each call lands on its own, as it did live, so a later call's saved value lands over an earlier call's Effect.
  let onCalled: TurnCodeState | null = null;
  for (const write of onCallWrites) {
    if (signal.aborted) return null;
    const over: TurnCodeState = onCalled ?? written ?? preTurn;
    const call = turnStartRun(over, 'before', {
      source: 'preTurn', replayView: replayViewOf(port, frame), items, pinsAt, gates: gatesOver(over, items.instances, optionValues), optionValues: outputOptions,
    }, port.runClock());
    onCalled = await quietly(call, over, { replayed: [write], triggersOnly: true }, (writes) => {
      outputOptions = withOptionWrites(outputOptions, writes);
    }) ?? onCalled;
  }
  if (signal.aborted) return null;
  // The output run opened over what the runs wrote.
  const outputBase: TurnCodeState = onCalled ?? written ?? preTurn;
  setReplayFrame(frame, { location: view.location });
  // The gates the turn landed under leave its During AI Output writes out (Q36).
  const gates = gatesOver(outputBase, items.instances, optionValues);
  let base = outputBase;
  let overCode = onCalled !== null;
  const { outputWrites } = prev;
  if (outputWrites?.length) {
    // Their Effects start at the turn's first end, as they did live.
    setReplayFrame(frame, { effectTime: view.sentAt + codeHoursOf(prev) });
    const outputs = turnStartRun(
      outputBase, 'output', { source: 'preTurn', replayView: replayViewOf(port, frame), items, gates, optionValues: outputOptions },
      view.sentAt + advancedMinutes / 60,
    );
    const left = await quietly(outputs, outputBase, { outputWrites });
    overCode ||= left !== null;
    if (signal.aborted) return null;
    base = left ?? outputBase;
  }
  return { base, afterTriggers, gates, optionValues, overCode, items };
}

/**
 * The After the AI batch rerun over a new draw, on the turn's replay state (Q19): the pre-turn state, the before box,
 * the turn's On Call writes, its Inventory pass and its saved asks. Writes nothing to the game. Answers `ran: false`
 * when the rerun cannot start or `signal` stops its replay, else whether the scripts changed the choices.
 */
export async function rerunChoiceScripts(
  port: TurnReplayPort,
  { prev, action, drawn, page, signal }: { prev: AITurnResult; action: string; drawn: readonly string[]; page: number; signal: AbortSignal },
): Promise<ChoicesRerun> {
  const preTurnState = port.preTurnState(page);
  if (!preTurnState?.globalStats) return { ran: false };
  const preTurn = liveSnapshotOf(preTurnState);
  // The batch is charged what the live one was, before its own clock writes.
  const codeHours = codeHoursOf(prev);
  const preTurnItems = heldItemsOf({
    instances: preTurnState.itemInstances ?? [], ledger: preTurnState.itemEffects ?? {}, modifiers: withoutTraitCopies(preTurnState.modifiers), bodies: preTurnState.bodies ?? {},
  });
  const frame: ReplayFrame = {};
  const view = turnScriptView(port, prev, action, page, preTurnState);
  // Effects read the turn's start through the replay, then its first end, as in the live turn.
  setReplayFrame(frame, { effectTime: view.sentAt });
  // A turn saved before the record reads the live memory.
  const start = turnMemoryStart(port, prev);
  if (start) {
    frame.met = start.met;
    setReplayFrame(frame, { memories: start.memories });
  }
  const replay = await replayQuietlyToAfter(port, { prev, action, page, preTurnState, preTurn, view, drawn, signal, preTurnItems, frame });
  if (!replay) return { ran: false };
  const calendar = port.calendar();
  const codeEnd = view.sentAt + codeHours;
  setReplayFrame(frame, {
    effectTime: codeEnd, book: { book: view.book, now: view.startLocation ? storyMinute(codeEnd, calendar) : view.startNow },
  });
  const { afterTriggers, gates } = replay;
  const optionValues = turnOptionValues(prev, preTurnState);
  const authored = port.authored();
  const pass = port.inventoryPass(
    prev.inventoryOps ?? [], authored.locations.find((loc) => loc.id === prev.inventoryLocationId) ?? null, prev.inventoryOwners ?? [], replay.base,
    { ...replay.items, runtimeItems: preTurnState.runtimeItems ?? [] },
    worldHolding(worldWithRecords(port.gatedWorld(), replay.base.ownedTraits), replay.items, optionValues), gates,
  );
  const base = pass?.state ?? replay.base;
  const items = pass ? heldItemsOf(pass.settled) : replay.items;
  const baseStats = base.globalStats ?? [];
  const response = replayedStatResponse(prev, resolveStatNames(baseStats, port.resolvePH));
  const { applied, asks, entityTurn } = askedOver(response, baseStats, base.entityStats ?? {}, gates);
  const run = assembleReplayRun(
    port, base,
    {
      source: 'preTurn', replayView: replayViewOf(port, frame), gates, items, optionValues,
      ...(optionValues && !replay.overCode && !pass && { latestOptions: replay.optionValues }),
    },
    {
      before: baseStats, afterAsks: applied.stats, asks, clock: { deltaHours: codeHours, elapsedHours: codeEnd, calendar }, timing: 'after',
      entityTurn, thresholdStats: thresholdStatsOf(port, preTurn, view.startLocation?.id, optionValues), triggers: afterTriggers,
    },
  );
  const ran = run && await replayQuietly(port.script, run, { over: base, choicesOnly: true });
  if (!ran) return { ran: false };
  return ran.result.choices ? { ran: true, changed: true, choices: ran.result.choices } : { ran: true, changed: false };
}

/** Runs `run` and lands it through the Script Landing; null when it failed or a stop input fired. */
const landReplayRun = (port: TurnReplayPort, run: ScriptAssembly | null, signal: AbortSignal) =>
  (run ? runScriptRun(port.script, run, { mode: 'replay', signal }) : Promise.resolve(null));

/** What the land replay left for the Turn Landing. */
interface LandedReplay {
  /** What the turn's results start from: what the On Call runs wrote, else the live state, Effects included. */
  base: TurnCodeState;
  /** What the During AI Output writes land over, and the stat request reads: the runs' writes ahead of their settles. */
  outputBase: TurnCodeState;
  afterTriggers: ReturnType<typeof replayedToolEffects>['afterTriggers'];
  /** The Stat Enabled gates the turn's results landed under (Q36). */
  gates: TurnStatGates;
  /** The World Option values the replay left. */
  optionValues: WorldOptionValues;
  /** The World Option values its During AI Output writes land under. */
  outputOptions: WorldOptionValues;
  /** An On Call run left code state, which the live batch started from in place of the live state. */
  overCode: boolean;
  /** What the runs before the AI wrote to the world. */
  world?: WorldWrites;
}

/**
 * The land replay up to the After the AI batch, for the stat re-roll: the start scripts on a fresh game's first page,
 * the before box, then the turn's On Call writes, each landed on the game. The During AI Output writes are the Turn
 * Landing's (ADR-0019). `signal` stops it (null then). Each run reads `frame`, which moves on as the live turn moved its refs.
 */
async function replayLandedToAfter(
  port: TurnReplayPort,
  { prev, action, page, preTurnState, preTurn, view, signal, frame }: {
    prev: AITurnResult; action: string; page: number; preTurnState: GameState; preTurn: LiveSnapshot; view: TurnScriptView;
    signal: AbortSignal; frame: ReplayFrame;
  },
): Promise<LandedReplay | null> {
  const { land, read } = port.reroll;
  const { marks } = land;
  // Every run reads the Options the turn was sent with, as the live runs did; the gates count the runs' writes too (Q44).
  const sentOptions = preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES;
  let optionValues = sentOptions;
  // The live output runs read the sent values and the On Call writes.
  let outputOptions = sentOptions;
  const { weather, sentGates, gatesOver } = replayStartGates(port, preTurnState, preTurn, sentOptions);
  // The runs up to the After batch read the weather the turn started with, as its gates do (Q14).
  frame.weather = weather;
  const { startLocation } = view;
  const pinsAt = startLocation?.id;
  const history = port.history();
  const rerolledId = latestTurnId(history);
  setReplayFrame(frame, {
    location: startLocation,
    book: { book: view.startBook, now: view.startNow },
    // Every run of the live turn read who was in scene as the turn was sent.
    scene: port.inSceneBeforeTurn(pinsAt, view.startBook),
    turn: { action: port.rerolledAction(action), number: closedTurns(history), ...(rerolledId && { id: rerolledId }), ...EMPTY_REPLY },
    // Every run before the discoveries step read the cast the turn started with (Q15).
    discoveredIds: (preTurnState.discoveredEntities ?? []).map((d) => d.entity.id),
  }, marks);
  const calendar = port.calendar();
  const clock: StatClock = { deltaHours: 0, elapsedHours: view.sentAt, calendar };
  const stats = preTurn.globalStats ?? [];
  // The start scripts and the before box read the frame as it stands before either runs.
  const sentView = replayViewOf(port, frame);
  const sentRun = (over: TurnCodeState, sentStats: PlayerStat[], timing: RunTiming) => assembleReplayRun(
    port, over, { source: 'preTurn', replayView: sentView, pinsAt, gates: sentGates, optionValues: sentOptions },
    startRun(over, sentStats, timing, clock),
  );
  const opening = page === 1 && port.newPlaythrough();
  const start = opening ? await landReplayRun(port, sentRun(preTurn, stats, 'start'), signal) : null;
  if (signal.aborted) return null;
  const started = start?.written ?? null;
  const before = await landReplayRun(port, sentRun(started ?? preTurn, started?.globalStats ?? stats, 'before'), signal);
  if (signal.aborted) return null;
  const written = before?.written ?? started;
  const world = mergeWorldWrites(start?.world, before?.world);
  /** What the last landed run settled, which its `written` leaves out. */
  let settled = before?.settled ?? (before?.written ? undefined : start?.settled);
  optionValues = withOptionWrites(optionValues, [...start?.optionWrites ?? [], ...before?.optionWrites ?? []]);
  // Past the before box, the batch reads the turn's own page and the AI's own choices (Q18).
  if (frame.turn) setReplayFrame(frame, { turn: { ...frame.turn, ...turnReply(prev), choices: [...aiChoicesOf(prev)] } }, marks);
  const { onCallWrites, afterTriggers } = replayedToolEffects(port.worldTools(), prev.toolCalls ?? []);
  // Each call lands on its own, as it did live, so a later call's saved value lands over an earlier call's Effect.
  let onCalled: TurnCodeState | null = null;
  for (const write of onCallWrites) {
    // A settle reads the live state, so a landed run waits until it holds what the reset and the runs so far queued.
    await port.awaitLandedWrites();
    if (signal.aborted) return null;
    const over: TurnCodeState = onCalled ?? written ?? land.liveCode();
    const call = assembleReplayRun(port, over, {
      source: 'preTurn', replayView: replayViewOf(port, frame), pinsAt,
      gates: gatesOver(settled ?? over, read.items().instances, optionValues), optionValues: outputOptions,
    }, startRun(over, over.globalStats ?? stats, 'before', { deltaHours: 0, elapsedHours: port.runClock(), calendar }));
    // Executed and landed apart, so a run that throws fails the re-roll as the live call did.
    const called = call && await executeReplayRun(call, { prompts: land.callPrompts, replayed: [write], triggersOnly: true });
    if (signal.aborted) return null;
    if (!call || !called) continue;
    const landed = landScriptRun(port.script, call, called, { mode: 'replay' });
    settled = landed.settled ?? (landed.written ? undefined : settled);
    onCalled = landed.written ?? onCalled;
    optionValues = withOptionWrites(optionValues, landed.optionWrites);
    outputOptions = withOptionWrites(outputOptions, landed.optionWrites);
  }
  const overCode = onCalled !== null;
  await port.awaitLandedWrites();
  if (signal.aborted) return null;
  // The output run opened over what the runs wrote, ahead of their settles.
  const outputBase: TurnCodeState = onCalled ?? written ?? preTurn;
  // The turn's results started from what the calls wrote, else from the live state, Effects included.
  const base: TurnCodeState = onCalled ?? land.liveCode();
  setReplayFrame(frame, { location: view.location }, marks);
  // The gates the turn landed under leave its During AI Output writes out (Q36).
  const gates = gatesOver(settled ?? outputBase, read.items().instances, optionValues);
  return { base, outputBase, afterTriggers, gates, optionValues, outputOptions, overCode, ...(world && { world }) };
}

/**
 * The stat re-roll of the latest turn on `page`: lays the pre-turn state, replays the turn's runs up to its After the
 * AI batch, lands the turn through the Turn Landing's stat re-roll mode, then lands the live list again. A Stop or a
 * failure puts the turn back. Answers whether it landed.
 */
export async function statReroll(
  port: TurnReplayPort,
  { prev, action, page, controller }: { prev: AITurnResult; action: string; page: number; controller: AbortController },
): Promise<boolean> {
  const preTurnState = port.preTurnState(page);
  const preTurnStats = preTurnState?.globalStats;
  if (!preTurnState || !preTurnStats) return false;
  const preTurn = liveSnapshotOf(preTurnState);
  const { reroll } = port;
  const { lay, land } = reroll;
  const { signal } = controller;
  const turnId = latestTurnId(port.history());
  // What the turn's scripts wrote to memory goes, and the replay makes it again.
  const remade = turnMemoryStart(port, prev);
  const landed = await withStatReroll(port, { prev, turnId, controller, remade }, async (running) => {
    const frame: ReplayFrame = { record: running };
    // The turn's code writes go back to the pre-turn Code Pins and traits, so stat code re-makes them once.
    // Entity stats too: no ask resets them, so without this the replayed regen and code would stack.
    // The turn's item changes go back too; the replay below makes them again, its script writes included.
    const preTurnItems = heldItemsOf({
      instances: preTurnState.itemInstances ?? [], ledger: preTurnState.itemEffects ?? {}, modifiers: withoutTraitCopies(preTurnState.modifiers), bodies: preTurnState.bodies ?? {},
    });
    const preTurnRuntimeItems = preTurnState.runtimeItems ?? [];
    lay.code(preTurn);
    // The player's stats too, since the replay's settles commit the live state.
    lay.stats(preTurnStats);
    lay.ownerStats(preTurn.entityStats ?? {});
    lay.items(preTurnItems, preTurnRuntimeItems);
    lay.redos(NO_ITEM_REDOS);
    // The replay's writes land over the Options the turn was sent with, so a toggle ends where the turn's did.
    const optionValues = turnOptionValues(prev, preTurnState);
    if (optionValues) {
      running.reads.options = { over: reroll.read.optionValues(), sent: optionValues };
      lay.optionValues(optionValues);
    }
    // The replay re-fills the bar deltas from empty.
    lay.emptyBars();
    // A re-roll replays the whole turn, so the before box runs again first, on the clock as it read at
    // turn start. Its writes are the baseline the asks then land on, and the request reads them.
    lay.boxBars({});
    // The replay tells again, so its timings' tells give way to the new ones (Q54).
    if (turnId) lay.tells((now) => withoutTimings(now, turnId, REROLLED_TIMINGS));
    if (remade) {
      lay.notes(remade.fields.notes);
      lay.memoryRows(remade.rows);
      lay.heldMemory(remade.fields);
      // The replayed scripts read the memories and the met characters of the turn's start, ahead of the render.
      lay.met(remade.met);
      frame.met = remade.met;
      setReplayFrame(frame, { memories: remade.memories }, land.marks);
    }
    // Page one of a fresh game restores the pre-start state, so the start scripts run again first.
    // A stat re-roll keeps the turn's location and cast, so only the memory of the replay's world writes lands.
    // The replay reads the turn's own page and the AI's own choices (Q18), and replays the turn's Tool
    // effects (Q39): its On Call writes land as saved, with no script run (Q41), its After calls fire again.
    // The before box's Effect applications start at the turn's start, as they did live; the rest at its end (R31).
    const view = turnScriptView(port, prev, action, page, preTurnState);
    setReplayFrame(frame, { effectTime: view.sentAt }, land.marks);
    const replay = await replayLandedToAfter(port, { prev, action, page, preTurnState, preTurn, view, signal, frame });
    if (!replay) return false;
    return landStatReroll(port, { prev, action, running, frame, view, preTurn, preTurnRuntimeItems, optionValues, replay, signal, remade });
  });
  if (landed) {
    // The turn stands, and the live entries land again between turns.
    land.marks.effectTime(null);
    await land.relandLiveList();
  }
  return landed;
}

/** Lands the replayed turn through the Turn Landing's stat re-roll mode, over the base port with the re-roll's changes (Q12). */
async function landStatReroll(
  port: TurnReplayPort,
  { prev, action, running, frame, view, preTurn, preTurnRuntimeItems, optionValues, replay, signal, remade }: {
    prev: AITurnResult; action: string; running: RunningTurn; frame: ReplayFrame; view: TurnScriptView; preTurn: LiveSnapshot;
    preTurnRuntimeItems: readonly RuntimeItem[]; optionValues: WorldOptionValues | undefined; signal: AbortSignal;
    replay: LandedReplay; remade: TurnMemoryStart | null;
  },
): Promise<boolean> {
  const { land } = port.reroll;
  const { afterTriggers, gates } = replay;
  const calendar = port.calendar();
  // The clock the runs before the AI left: the turn's start plus their advances.
  const advanced = advancedClock(view.sentAt, replay.world) ?? view.sentAt;
  // The state the output writes left, once they landed.
  let outputLeft: TurnCodeState | null = null;
  // What their settle left, when the writes themselves moved no stat or trait.
  let outputSettled: TurnCodeState | null = null;
  const base = land.turnLanding(running, () => afterTriggers, preTurnRuntimeItems);
  const scripts = land.turnScripts({
    signal, source: 'preTurn', replayView: () => replayViewOf(port, frame, { book: true, effectTime: true }),
    // An output run or an Inventory pass that moved anything leaves another base.
    ...(optionValues && !replay.overCode && { latestOptions: (over) => (over === replay.base ? replay.optionValues : undefined) }),
  }, {
    // The run reads what the reset and the replay queued once a render holds it.
    assembleOutput: async () => {
      await port.awaitLandedWrites();
      return assembleReplayRun(port, replay.outputBase, {
        source: 'preTurn', replayView: replayViewOf(port, frame, { effectTime: true }), gates, optionValues: replay.outputOptions,
      }, startRun(replay.outputBase, replay.outputBase.globalStats ?? land.liveCode().globalStats ?? [], 'output', { deltaHours: 0, elapsedHours: advanced, calendar }));
    },
    prompts: land.callPrompts,
    // The memory part is on the turn's record, and a re-roll keeps the scene.
    landed: (finished, over) => {
      outputLeft = finished.written ?? over;
      outputSettled = finished.written ? null : finished.settled ?? null;
    },
  });
  return await landTurn(statRerollInput(prev, {
    signal, sentAt: view.sentAt, calendar, thresholdStats: thresholdStatsOf(port, preTurn, view.startLocation?.id, optionValues),
    startLocationId: view.startLocation?.id,
    // The turn's Inventory pass replays as saved, at the place and presence it landed at (Q53, Q62).
    location: port.authored().locations.find((loc) => loc.id === prev.inventoryLocationId) ?? null,
    saved: {
      base: replay.base, owners: prev.inventoryOwners ?? [], gates, book: view.book, bookDifference: view.bookDifference,
      ...(remade && { playerChanges: remade.changes }),
    },
    diaryNames: land.diaryNames(), replayedWorld: replay.world,
  }), {
    ...base,
    context: {
      ...base.context,
      // The pass commits its base whole, so it starts from the settle too, as the live pass reads the live state.
      landInventoryPass: (ops, location, owners, over, ...rest) =>
        base.context.landInventoryPass(ops, location, owners, (over === outputLeft && outputSettled) || over, ...rest),
    },
    port: {
      ...base.port,
      // The request reads the state ahead of the output writes and the runs' settles, as the turn's own did (Q42).
      requestStats: (over) => land.statRequest({
        prev, action, asked: replay.outputBase,
        owners: (over === outputLeft || over === replay.base ? replay.outputBase.entityStats : over?.entityStats) ?? {},
        clock: advanced, ...(optionValues && { optionValues: replay.optionValues }), gates, signal,
      }),
      setClock: land.setClock,
      armSnapshot: land.armSnapshot,
      // The turn's earlier writes went at the reset, so the replay's join what the player kept.
      landScriptPins: (id, pins) => {
        const anchor = port.history().length;
        land.holdNotes(addScriptPins(port.heldMemory().notes, id, pins, anchor));
        land.notes((now) => addScriptPins(now, id, pins, anchor));
      },
      landNamedWrites: (id, writes) => land.notes((now) => addNamedWrites(now, land.deletedIds(), id, writes, port.history().length)),
      landMemoryWrites: land.landMemoryWrites,
    },
  }, scripts) !== null;
}
