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
import { isScriptPinOf } from '@/lib/scriptPins';
import { withoutScriptMemory, type PlayerChanges } from '@/lib/scriptMemory';
import { latestTurnId, type ScriptTell } from '@/lib/scriptTells';
import { memoryRow, stoppedRows, withLeftRows, type MemoryRowChange, type RerollMemory, type RowState } from '@/lib/memoryUndo';
import type { ItemRedos } from '@/lib/inventory/edit';
import type { StatDeltasCapture } from '@/lib/useStatDeltas';
import type { MemoryNote } from '@/lib/memoryOverrides';
import type { TraitCascade } from '@/components/game/SetupTraitList';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import { replayedStatResponse } from '@/lib/statRequest';
import { replayedToolEffects } from '@/lib/tools/worldToolTurn';
import { EMPTY_REPLY, type SandboxMemory, type SandboxTurn, type StatClock, type WorldWrites } from '@/lib/statCodeExecutor';
import type { StatCodeTurnResult } from '@/lib/statCodeTurn';
import type { RunTiming } from '@/lib/statCodeTiming';
import type { PlayedSideStats } from '@/lib/starvation';
import type { MemoryFields } from '@/lib/memoryUndo';
import type { TraitWorld } from '@/lib/traitRuntime';
import type { GateMoment, TurnStatGates } from '@/lib/statGates';
import type { StatGatesOff } from '@/lib/traitEffects';
import type { InventorySettleWorld } from '@/lib/inventory/settle';
import {
  assembleScriptRun, castAtStart, heldItemsOf, replayQuietly, worldHolding,
  type AuthoredData, type HeldItems, type PlaythroughRead, type PreTurnCodeState, type QuietReplayInput, type ReplayView, type RunReads,
  type ScriptAssembly, type ScriptLandingPort, type ScriptRunInput, type TurnCodeState,
} from './scriptLanding';
import { askedOver } from './scriptLandingTurn';
import { turnReply } from './storedTurn';
import { scriptBookDifference, snapshotBook, withScriptBook } from './scriptBook';
import { codeHoursOf, type ScriptBook } from './turnLanding';
import type { RunningTurn, RunningTurnEnd } from './runningTurn';
import type {
  AITurnResult, ChatMessage, Entity, EntityStatValues, GameLocation, GameState, InventoryOwner, InventoryPassOp, ItemInstance, PlayerStat,
  RuntimeItem, WeatherKind, WorldOptionValues,
} from '@/types';

/** What a replay's runs read in place of the turn refs (Q26). */
export interface ReplayFrame {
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
  /** The Script Landing's port. The quiet replay reads the trait state through it and commits nothing. */
  script: ScriptLandingPort;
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
  startRunningTurn: () => RunningTurn;
  endTurn: (turn: RunningTurn, how: RunningTurnEnd) => void;
  discardTurn: (turn: RunningTurn) => void;
  /** The running stat re-roll, which the Stop button and the runs that start during it read. */
  current: () => StatRerollHandle | null;
  hold: (handle: StatRerollHandle | null) => void;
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

/** The stat re-roll of the latest turn: a `body` that lands nothing, or throws, puts the capture back. Answers whether it landed. */
export async function statReroll(
  port: Pick<TurnReplayPort, 'heldMemory' | 'reroll'>,
  { prev, turnId, controller, remade }: {
    prev: AITurnResult; turnId: string | undefined; controller: AbortController; remade: TurnMemoryStart | null;
  },
  body: (handle: StatRerollHandle, running: RunningTurn) => Promise<boolean>,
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
    landed = await body(handle, running);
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
export const turnOptionValues = (prev: AITurnResult, preTurnState: GameState): WorldOptionValues | undefined =>
  (prev.scriptMemory ? preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES : undefined);

/** Where a frame's patch also lands: the stat re-roll's record and the Effect clock, while that re-roll runs. */
export interface ReplayMarks {
  runningTurn: () => RunningTurn | null;
  effectTime: (value: number | null) => void;
}

/** Sets `patch` on a replay's frame, and on the stat re-roll's record, which the runs outside the replay read.
 *  Met ids stay the caller's. */
export function setReplayFrame(frame: ReplayFrame, patch: Omit<ReplayFrame, 'met' | 'weather' | 'record'>, marks?: ReplayMarks): void {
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
export function replayViewOf(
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
export function turnScriptView(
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

export type TurnScriptView = ReturnType<typeof turnScriptView>;

export type TurnMemoryStart = NonNullable<ReturnType<typeof turnMemoryStart>>;

/** The latest turn's memory without what its scripts wrote, and what the player changed of it. `memories` and `met` are
 *  what its scripts read at its start. Null for a turn saved before the record, which keeps its memory (Q17). */
export function turnMemoryStart(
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
export function thresholdStatsOf(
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
export function replayStartGates(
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
