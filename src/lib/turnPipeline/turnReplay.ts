/**
 * The Turn Replay (ADR-0021): re-makes a turn's script runs in the live turn's order, through the Script Landing.
 * The scripted choices rerun is a quiet replay, which writes nothing to the game.
 */
import { withoutTraitCopies } from '@/lib/traitCopies';
import { namedHidden, withShown } from '@/lib/entityHides';
import { placeAll, scriptPlaces, type PositionWorld } from '@/lib/positionPlay';
import { clockHours, daypartAt, storyMinute, type WorldCalendar } from '@/lib/gameClock';
import { liveSnapshotOf, type LiveSnapshot } from '@/lib/globalSaveFields';
import { NO_WORLD_OPTION_VALUES, withOptionWrites } from '@/lib/worldOptions';
import { worldWithRecords } from '@/lib/ownedTraitState';
import { closedTurns } from '@/lib/memoryView';
import { isScriptPinOf } from '@/lib/scriptPins';
import { retimeCopies } from '@/lib/modifierSettle';
import { mergeWorldWrites } from '@/lib/worldWrites';
import type { ScriptPromptHost } from '@/lib/scriptPrompts';
import { withoutScriptMemory, type PlayerChanges } from '@/lib/scriptMemory';
import { latestTurnId, REROLLED_TIMINGS, withoutTimings } from '@/lib/scriptTells';
import { notesWith, pinsWith, textEditsWith } from '@/lib/memoryUndo';
import { NO_ITEM_REDOS } from '@/lib/inventory/edit';
import { deltasHeld } from '@/lib/statDeltaState';
import { NO_BOX_SHARE } from '@/lib/playthroughState';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import type { SkillChanges } from '@/lib/skillRepeats';
import { replayedStatResponse, type StatResponse } from '@/lib/statRequest';
import { replayedToolEffects } from '@/lib/tools/worldToolTurn';
import { EMPTY_REPLY, type SandboxMemory, type SandboxTurn, type StatClock, type WorldWrites } from '@/lib/statCodeExecutor';
import type { ScriptTrigger } from '@/lib/statCodeTurn';
import type { RunTiming } from '@/lib/statCodeTiming';
import type { PlayedSideStats } from '@/lib/starvation';
import type { MemoryFields } from '@/lib/memoryUndo';
import { latestAfter, type LatestValues, type LatestWrites } from '@/lib/gateWorld';
import type { TraitWorld } from '@/lib/traitRuntime';
import type { GateMoment, TurnStatGates } from '@/lib/statGates';
import type { StatGatesOff } from '@/lib/traitEffects';
import type { InventorySettleWorld } from '@/lib/inventory/settle';
import {
  assembleScriptRun, castAtStart, executeReplayRun, heldItemsOf, landAndFollow, replayQuietly, runScriptRun, worldHolding,
  type AuthoredData, type HeldItems, type PlaythroughRead, type PreTurnCodeState, type QuietReplayInput, type ReplayView, type RunReads,
  type ScriptAssembly, type ScriptLanding, type ScriptRunInput, type TurnCodeState,
} from './scriptLanding';
import { askedOver, type ReplayedOutputSource, type TurnScripts } from './scriptLandingTurn';
import { aiChoicesOf, turnReply } from './storedTurn';
import { scriptBookDifference, snapshotBook, withScriptBook } from './scriptBook';
import { codeHoursOf, landTurn, statRerollInput, type ScriptBook, type StatRerollEffects, type TurnLanding } from './turnLanding';
import type { DraftLanding, LandStep, LandTarget } from './landTarget';
import type { RunningTurn, RunningTurnEnd } from './runningTurn';
import { landsNothing } from '@/lib/chainFailure';
import type {
  AITurnResult, ChatMessage, Entity, EntityStatValues, GameLocation, GameState, InventoryOwner, InventoryPassOp, ItemInstance, ModifierLedger, PlayerStat,
  RuntimeItem, TurnSkillUse, WeatherKind, WorldOptionValues,
} from '@/types';
import type { InventoryPassFrom } from './inventoryPassLanding';

/** The turn's values a replay's runs read in place of the live ones (Q26). */
interface ReplayFrame {
  location?: GameLocation | null;
  scene?: string[];
  book?: ScriptBook;
  turn?: SandboxTurn;
  memories?: SandboxMemory[];
  met?: readonly string[];
  effectTime?: number;
  /** The Effect Copies a quiet replay held as the turn's landing began. The stat re-roll's record holds its own. */
  copiesBefore?: ModifierLedger;
  /** The latest values of a quiet replay: those the turn started with, then what its runs left. The stat re-roll's
   *  record holds its own. */
  latest?: LatestValues;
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
  /** The playthrough recorded its setup, so its opening turn runs the At Game Start scripts. */
  hasOpeningSetup: () => boolean;
  rerolledAction: (action: string) => string;
  /** What the latest turn's queued Skills did to stats before its narration. */
  queuedChanges: () => SkillChanges;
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
  /** The turn's saved Skill Uses over what its Inventory pass left, which commits nothing; null when none can land. */
  skillUses: (
    uses: readonly TurnSkillUse[], base: TurnCodeState, from: InventoryPassFrom, world: TraitWorld, gates: TurnStatGates,
  ) => { state: TurnCodeState; items: HeldItems } | null;
  playedSideFor: (
    global: readonly PlayerStat[], owned: NonNullable<LiveSnapshot['entityStats']>, resolveName: (entity: Entity, text: string) => string,
  ) => PlayedSideStats;
  pinsFor: PlaythroughRead['pinsFor'];
  resolvePH: (text: string) => string;
  resolveFor: (pins: Record<string, string>, text: string) => string;
  resolveEntityFor: PlaythroughRead['resolveEntityFor'];
  reroll: StatRerollPort;
}

/** The stat re-roll's draft, what its runs and the Turn Landing read and run, its Running Turn and the slot that
 *  holds the running re-roll (Q15). */
export interface StatRerollPort {
  /** Opens the re-roll's one draft. While it is open, every run reads and lands through its target (Q31). */
  openDraft: () => DraftLanding;
  /** What the replay's landed runs and the Turn Landing read and run. */
  land: {
    /** The code state the draft holds now, which a landed run starts from when no run before it wrote one. */
    liveCode: () => TurnCodeState;
    /** The items the draft holds now. */
    liveItems: () => HeldItems;
    /** The answers an On Call run's prompts replay. */
    callPrompts: ScriptPromptHost;
    /** The re-roll's Running Turn, which a frame's patch also lands on while it runs. */
    runningTurn: () => RunningTurn | null;
    /** The live Turn Landing over `running`, which the re-roll adds its own effects to. */
    turnLanding: (
      running: RunningTurn, afterTriggers: () => readonly ScriptTrigger[], runtimeItemsBefore: readonly RuntimeItem[],
    ) => TurnLanding<TurnCodeState>;
    /** The Script Landing the Turn Landing calls, over `reads`, landing on `target`, with the saved output writes replayed
     *  through `replayed`. */
    turnScripts: (reads: LandingRunReads, replayed: ReplayedOutputSource, target: LandTarget) => TurnScripts<TurnCodeState>;
    /** Builds the stat request over `reads` and sends it. */
    statRequest: (reads: RerollStatRequest) => Promise<StatResponse>;
    diaryNames: () => Readonly<Record<string, string>> | undefined;
    /** Takes the landed re-roll's page snapshot, then lands the live list again between turns. */
    landed: () => Promise<void>;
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

/** A running stat re-roll: what the Stop button and the runs that start during it reach. */
export interface StatRerollHandle {
  readonly signal: AbortSignal;
  /** What the player changed of the turn's memory; the runs during the re-roll land their writes under it. */
  readonly changes?: PlayerChanges;
  /** Stops the re-roll and drops its draft, so nothing of it lands. */
  abandon: () => void;
  /** Stops the re-roll and discards its Running Turn too, so the runs captured under it land nothing. */
  restore: () => void;
}

/**
 * Runs `body` over one draft (Q10a): it commits once `body` landed, and a Stop, a failure or an abandon drops it, so
 * the game stands as before the re-roll. Answers whether it landed.
 */
async function withStatReroll(
  port: Pick<TurnReplayPort, 'reroll'>,
  { controller, remade }: { controller: AbortController; remade: TurnMemoryStart | null },
  body: (running: RunningTurn, draft: DraftLanding) => Promise<boolean>,
): Promise<boolean> {
  const { reroll } = port;
  const draft = reroll.openDraft();
  // The runs outside the replay read the re-rolled turn from this record, which the replay fills.
  const running = reroll.startRunningTurn();
  const handle: StatRerollHandle = {
    signal: controller.signal,
    ...(remade && { changes: remade.changes }),
    abandon: () => {
      controller.abort();
      reroll.hold(null);
      reroll.endTurn(running, 'dropped');
      draft.drop();
    },
    restore: () => {
      reroll.discardTurn(running);
      handle.abandon();
    },
  };
  reroll.hold(handle);
  let landed = false;
  try {
    // A `replace` closes the draft under the re-roll: that is its abandon (Q21), and its target lands nothing more.
    landed = await body(running, draft) && draft.isOpen();
    if (landed) {
      // The turn stands, so a Stop from here leaves it.
      if (reroll.current() === handle) reroll.hold(null);
      reroll.endTurn(running, 'landed');
      try {
        draft.commit();
      } catch (error) {
        console.error('A write queued behind the stat re-roll failed:', error);
      }
    }
  } finally {
    // A Stop dropped the draft at the press, and can have a newer turn after it by now.
    if (!landed && reroll.current() === handle) handle.restore();
    if (reroll.current() === handle) reroll.hold(null);
    if (!landed) draft.drop();
  }
  return landed;
}

/** `turn` as a run reads it now: no choices while the player has them off (Q24). */
export const underChoicesSetting = (turn: SandboxTurn, choicesOn: boolean): SandboxTurn => (choicesOn ? turn : { ...turn, choices: [], choicesOff: true });

/** The World Option values a re-roll starts from: those the turn was sent with. Undefined reads live, for a turn saved
 *  before the script memory record: its Options stay as they are (Q17, Q44). */
const turnOptionValues = (prev: AITurnResult, preTurnState: GameState): WorldOptionValues | undefined =>
  (prev.scriptMemory ? preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES : undefined);

/** Where a frame's patch also lands while the stat re-roll runs: its record, and the Effect clock in its draft. */
interface ReplayMarks {
  runningTurn: () => RunningTurn | null;
  target: LandTarget;
}

/** Sets `patch` on a replay's frame, and on the stat re-roll's record, which the runs outside the replay read.
 *  Met ids stay the caller's. */
function setReplayFrame(frame: ReplayFrame, patch: Omit<ReplayFrame, 'met' | 'latest' | 'copiesBefore' | 'record'>, marks?: ReplayMarks): void {
  Object.assign(frame, patch);
  // A stopped or ended re-roll's replay writes nothing outside its frame.
  if (!marks || !frame.record || marks.runningTurn() !== frame.record) return;
  const { reads } = frame.record;
  if ('location' in patch) reads.location = patch.location ?? null;
  if ('scene' in patch) reads.scene = patch.scene ?? null;
  if ('book' in patch) reads.book = patch.book ?? null;
  if ('turn' in patch) reads.turn = patch.turn ?? null;
  if ('memories' in patch) reads.memories = patch.memories ?? null;
  if ('effectTime' in patch) marks.target.land((step) => step.set('effectTime', patch.effectTime ?? null));
}

/** The read fields `frame` sets, less those `landingWrites` names: the Turn Landing writes them to the refs. Text
 *  resolves at the run's base. */
function replayViewOf(
  port: Pick<TurnReplayPort, 'currentLocation' | 'positionWorldAt' | 'choicesEnabled' | 'metIdsOf' | 'discovered'>,
  frame: ReplayFrame, landingWrites: { book?: boolean } = {},
): ReplayView {
  return {
    textAtBase: true,
    ...(frame.location !== undefined && { location: frame.location ?? port.currentLocation() ?? null }),
    ...(frame.latest?.weather && { weather: frame.latest.weather }),
    ...(frame.scene && { inSceneIds: frame.scene }),
    ...(frame.book && !landingWrites.book && {
      places: scriptPlaces(frame.book.book, port.positionWorldAt(frame.book.now, undefined)), generics: frame.book.book.generics,
    }),
    ...(frame.turn && { turn: underChoicesSetting(frame.turn, port.choicesEnabled()) }),
    ...(frame.memories && { memories: frame.memories }),
    ...(frame.met && { metIds: port.metIdsOf(frame.met) }),
    ...(frame.copiesBefore && { copiesBefore: frame.copiesBefore }),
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

/** The weather a re-rolled turn started with. */
const startWeatherOf = (preTurnState: GameState): WeatherKind => preTurnState.weather ?? 'clear';

/** The Stat Enabled gates a replay's runs up to the After the AI batch read: those the turn was sent with (Q14, Q36). */
function replayStartGates(
  port: Pick<TurnReplayPort, 'statGatesOffAt'>, preTurnState: GameState, preTurn: LiveSnapshot, sentOptions: WorldOptionValues,
) {
  const weather = startWeatherOf(preTurnState);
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
    /** The gates over what the replay's runs left, under the Options they wrote. */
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

/** The clock of a run at the turn's start, `elapsedHours` into the story. */
const startClock = (elapsedHours: number, calendar: WorldCalendar | undefined): StatClock => ({ deltaHours: 0, elapsedHours, calendar });

/** A run over `over` with no asks and no regen. */
const startRun = (over: TurnCodeState, stats: PlayerStat[], timing: RunTiming, clock: StatClock): ScriptRunInput => ({
  before: stats, afterAsks: stats, asks: [], clock, timing,
});

/**
 * The quiet replay up to the After the AI batch: the start scripts on a page one with a recorded setup, the before box, each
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
  const calendar = port.calendar();
  const sentOptions = preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES;
  const { weather, sentGates, gatesOver } = replayStartGates(port, preTurnState, preTurn, sentOptions);
  // Each run reads the latest values the runs before it left, from those the turn was sent with, as the live runs did.
  let latest = { optionValues: sentOptions, weather, clock: startClock(view.sentAt, calendar) };
  const moveLatest = (wrote: LatestWrites) => {
    latest = latestAfter(latest, wrote);
    frame.latest = latest;
  };
  frame.latest = latest;
  /** What `run` over `over` leaves; null when it changed nothing or failed. Its item and Body writes settle over the
   *  held items, so the next stage reads them. */
  const quietly = async (
    run: ScriptAssembly | null, over: TurnCodeState, input: Omit<QuietReplayInput, 'over' | 'held'> = {},
  ): Promise<TurnCodeState | null> => {
    const ran = run && await replayQuietly(port.script, run, {
      ...input, over, stop: () => signal.aborted,
      held: {
        items, runtimeItems: port.runtimeItems(), now: frame.effectTime ?? port.gameTime(),
        settleWorld: (held: HeldItems, wrote) => port.settleWorldOf(worldHolding(port.gatedWorld(), held, latestAfter(latest, wrote))),
      },
    });
    if (!ran) return null;
    moveLatest(ran.result);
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
  /** The clock a run ahead of the turn's end starts at: where the runs before it left it. */
  const clockNow = () => startClock(clockHours(latest.clock), calendar);
  const stats = preTurn.globalStats ?? [];
  const openingRun = (over: TurnCodeState, sentStats: PlayerStat[], timing: RunTiming) => assembleReplayRun(
    port, over, { source: 'preTurn', replayView: replayViewOf(port, frame), items, pinsAt, gates: sentGates, optionValues: latest.optionValues },
    startRun(over, sentStats, timing, clockNow()),
  );
  const opening = page === 1 && port.hasOpeningSetup();
  const started = opening ? await quietly(openingRun(preTurn, stats, 'start'), preTurn) : null;
  if (signal.aborted) return null;
  const boxStats = started?.globalStats ?? stats;
  const written = await quietly(openingRun(started ?? preTurn, boxStats, 'before'), started ?? preTurn) ?? started;
  // A turn sent after the Stop can hold the turn read by now.
  if (signal.aborted) return null;
  // Past the before box, the batch reads the turn's own page and the new draw.
  if (frame.turn) setReplayFrame(frame, { turn: { ...frame.turn, ...turnReply(prev), choices: [...drawn] } });
  const { onCallWrites, afterTriggers } = replayedToolEffects(port.worldTools(), prev.toolCalls ?? []);
  // A run with no code state under it starts from `over`'s stats, which the pre-turn state always holds.
  const turnStartRun = (over: TurnCodeState, timing: RunTiming, reads: ReplayRunReads) => assembleReplayRun(
    port, over, reads, startRun(over, over.globalStats ?? stats, timing, clockNow()),
  );
  // Each call lands on its own, as it did live, so a later call's saved value lands over an earlier call's Effect.
  let onCalled: TurnCodeState | null = null;
  for (const write of onCallWrites) {
    if (signal.aborted) return null;
    const over: TurnCodeState = onCalled ?? written ?? preTurn;
    const call = turnStartRun(over, 'before', {
      source: 'preTurn', replayView: replayViewOf(port, frame), items, pinsAt, gates: gatesOver(over, items.instances, latest.optionValues), optionValues: latest.optionValues,
    });
    onCalled = await quietly(call, over, { replayed: [write], triggersOnly: true }) ?? onCalled;
  }
  if (signal.aborted) return null;
  // The output run opened over what the runs wrote.
  const outputBase: TurnCodeState = onCalled ?? written ?? preTurn;
  setReplayFrame(frame, { location: view.location });
  // The gates the turn landed under leave its During AI Output writes out (Q36).
  const gates = gatesOver(outputBase, items.instances, latest.optionValues);
  let base = outputBase;
  let overCode = onCalled !== null;
  const { outputWrites } = prev;
  frame.copiesBefore = items.modifierCopies;
  if (outputWrites?.length) {
    // Their Effects start at the turn's first end, as they did live.
    setReplayFrame(frame, { effectTime: view.sentAt + codeHoursOf(prev) });
    const outputs = turnStartRun(
      outputBase, 'output', { source: 'preTurn', replayView: replayViewOf(port, frame), items, gates, optionValues: latest.optionValues },
    );
    const left = await quietly(outputs, outputBase, { outputWrites });
    overCode ||= left !== null;
    if (signal.aborted) return null;
    base = left ?? outputBase;
  }
  return { base, afterTriggers, gates, latest, overCode, items };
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
  // The turn's saved hours hold every advance so far, and one the batch makes adds to them.
  const clock: StatClock = {
    deltaHours: codeHours, elapsedHours: codeEnd, calendar, ...(replay.latest.clock.advancedHours !== undefined && { advancedHours: codeHours }),
  };
  setReplayFrame(frame, {
    effectTime: codeEnd, book: { book: view.book, now: view.startLocation ? storyMinute(codeEnd, calendar) : view.startNow },
    // The After the AI batch reads who is in scene where the turn ended, as the live batch reads the store.
    scene: port.inSceneBeforeTurn(view.location?.id, view.book),
  });
  const { afterTriggers, gates } = replay;
  const sentOptions = turnOptionValues(prev, preTurnState);
  const optionValues = sentOptions && replay.latest.optionValues;
  // A turn saved before the script memory record reads the live Options.
  const latest: LatestValues = { ...replay.latest, optionValues, clock };
  const authored = port.authored();
  const pass = port.inventoryPass(
    prev.inventoryOps ?? [], authored.locations.find((loc) => loc.id === prev.inventoryLocationId) ?? null, prev.inventoryOwners ?? [], replay.base,
    { ...replay.items, runtimeItems: preTurnState.runtimeItems ?? [] },
    worldHolding(worldWithRecords(port.gatedWorld(), replay.base.ownedTraits), replay.items, latest), gates,
  );
  const passed = { state: pass?.state ?? replay.base, items: pass ? heldItemsOf(pass.settled) : replay.items };
  const { state: base, items: used } = port.skillUses(
    prev.skillUses ?? [], passed.state, { ...passed.items, runtimeItems: port.runtimeItems() },
    worldHolding(worldWithRecords(port.gatedWorld(), passed.state.ownedTraits), passed.items, latest), gates,
  ) ?? passed;
  // Both settled at the live clock, and their copies start at the batch's.
  const items: HeldItems = {
    ...used, modifierCopies: retimeCopies(used.modifierCopies, replay.items.modifierCopies, port.gameTime(), codeEnd, authored.effects),
  };
  const baseStats = base.globalStats ?? [];
  const response = replayedStatResponse(prev, resolveStatNames(baseStats, port.resolvePH));
  const { applied, asks, entityTurn } = askedOver(response, baseStats, base.entityStats ?? {}, gates);
  const run = assembleReplayRun(
    port, base,
    {
      source: 'preTurn', replayView: replayViewOf(port, frame), gates, items, optionValues,
    },
    {
      before: baseStats, afterAsks: applied.stats, asks, clock, timing: 'after',
      entityTurn, thresholdStats: thresholdStatsOf(port, preTurn, view.startLocation?.id, sentOptions),
      triggers: afterTriggers,
    },
  );
  const ran = run && await replayQuietly(port.script, run, { over: base, choicesOnly: true, stop: () => signal.aborted });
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
  /** An On Call run left code state, which the live batch started from in place of the live state. */
  overCode: boolean;
  /** What the runs before the AI wrote to the world. */
  world?: WorldWrites;
}

/**
 * The land replay up to the After the AI batch, for the stat re-roll: the start scripts on a page one with a recorded setup,
 * the before box, then the turn's On Call writes, each landed on the game. The During AI Output writes are the Turn
 * Landing's (ADR-0019). `signal` stops it (null then). Each run reads `frame`, which moves on as the live turn moved its refs.
 */
async function replayLandedToAfter(
  port: TurnReplayPort,
  { prev, action, page, preTurnState, preTurn, view, signal, frame, marks }: {
    prev: AITurnResult; action: string; page: number; preTurnState: GameState; preTurn: LiveSnapshot; view: TurnScriptView;
    signal: AbortSignal; frame: ReplayFrame; marks: ReplayMarks;
  },
): Promise<LandedReplay | null> {
  const { land } = port.reroll;
  // Each run reads the Options the runs before it left, from those the turn was sent with, as the live runs did.
  const sentOptions = preTurnState.worldOptionValues ?? NO_WORLD_OPTION_VALUES;
  let optionValues = sentOptions;
  const { sentGates, gatesOver } = replayStartGates(port, preTurnState, preTurn, sentOptions);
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
  const stats = preTurn.globalStats ?? [];
  // The start scripts and the before box read the frame as it stands before either runs.
  const sentView = replayViewOf(port, frame);
  const openingRun = (over: TurnCodeState, sentStats: PlayerStat[], timing: RunTiming) => assembleReplayRun(
    port, over, { source: 'preTurn', replayView: sentView, pinsAt, gates: sentGates, optionValues },
    startRun(over, sentStats, timing, startClock(port.runClock(), calendar)),
  );
  const opening = page === 1 && port.hasOpeningSetup();
  const start = opening ? await landReplayRun(port, openingRun(preTurn, stats, 'start'), signal) : null;
  if (signal.aborted) return null;
  const started = start?.written ?? null;
  optionValues = withOptionWrites(optionValues, start?.optionWrites);
  const before = await landReplayRun(port, openingRun(started ?? preTurn, started?.globalStats ?? stats, 'before'), signal);
  if (signal.aborted) return null;
  const written = before?.written ?? started;
  const world = mergeWorldWrites(start?.world, before?.world);
  /** What the last landed run settled, which its `written` leaves out. */
  let settled = before?.settled ?? (before?.written ? undefined : start?.settled);
  optionValues = withOptionWrites(optionValues, before?.optionWrites);
  // Past the before box, the batch reads the turn's own page and the AI's own choices (Q18).
  if (frame.turn) setReplayFrame(frame, { turn: { ...frame.turn, ...turnReply(prev), choices: [...aiChoicesOf(prev)] } }, marks);
  const { onCallWrites, afterTriggers } = replayedToolEffects(port.worldTools(), prev.toolCalls ?? []);
  // Each call lands on its own, as it did live, so a later call's saved value lands over an earlier call's Effect.
  let onCalled: TurnCodeState | null = null;
  for (const write of onCallWrites) {
    if (signal.aborted) return null;
    const over: TurnCodeState = onCalled ?? written ?? land.liveCode();
    const call = assembleReplayRun(port, over, {
      source: 'preTurn', replayView: replayViewOf(port, frame), pinsAt,
      gates: gatesOver(settled ?? over, land.liveItems().instances, optionValues), optionValues,
    }, startRun(over, over.globalStats ?? stats, 'before', startClock(port.runClock(), calendar)));
    // Executed and landed apart, so a run that throws fails the re-roll as the live call did.
    const called = call && await executeReplayRun(call, { prompts: land.callPrompts, replayed: [write], triggersOnly: true, stop: () => signal.aborted })
      .catch(landsNothing('Error processing stat code:'));
    if (signal.aborted) return null;
    if (!call || !called) continue;
    const landed = await landAndFollow(port.script, call, called, { mode: 'replay' });
    if (signal.aborted) return null;
    settled = landed.settled ?? (landed.written ? undefined : settled);
    onCalled = landed.written ?? onCalled;
    optionValues = withOptionWrites(optionValues, landed.optionWrites);
  }
  const overCode = onCalled !== null;
  if (signal.aborted) return null;
  // The output run opened over what the runs wrote, ahead of their settles.
  const outputBase: TurnCodeState = onCalled ?? written ?? preTurn;
  // The turn's results started from what the calls wrote, else from the live state, Effects included.
  const base: TurnCodeState = onCalled ?? land.liveCode();
  setReplayFrame(frame, { location: view.location }, marks);
  // The gates the turn landed under leave its During AI Output writes out (Q36).
  const gates = gatesOver(settled ?? outputBase, land.liveItems().instances, optionValues);
  return { base, outputBase, afterTriggers, gates, optionValues, overCode, ...(world && { world }) };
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
  const { land } = reroll;
  const { signal } = controller;
  const turnId = latestTurnId(port.history());
  // What the turn's scripts wrote to memory goes, and the replay makes it again.
  const remade = turnMemoryStart(port, prev);
  const landed = await withStatReroll(port, { controller, remade }, async (running, draft) => {
    const { target } = draft;
    const marks: ReplayMarks = { runningTurn: land.runningTurn, target };
    // The replay's runs land in the draft, and so do the runs they start (Q31).
    const replayPort: TurnReplayPort = { ...port, script: { ...port.script, target } };
    const frame: ReplayFrame = { record: running };
    // The After the AI batch reads where the turn ended, as the live batch reads the store once the move lands.
    const toAfterBatch = (view: TurnScriptView) => {
      setReplayFrame(frame, { scene: port.inSceneBeforeTurn(view.location?.id, view.book) }, marks);
    };
    const preTurnItems = heldItemsOf({
      instances: preTurnState.itemInstances ?? [], ledger: preTurnState.itemEffects ?? {}, modifiers: withoutTraitCopies(preTurnState.modifiers), bodies: preTurnState.bodies ?? {},
    });
    const preTurnRuntimeItems = preTurnState.runtimeItems ?? [];
    // The replay's writes land over the Options the turn was sent with, so a toggle ends where the turn's did.
    const optionValues = turnOptionValues(prev, preTurnState);
    target.land((step) => layPreTurn(step, { preTurn, preTurnStats, preTurnItems, preTurnRuntimeItems, optionValues, turnId, remade }));
    if (optionValues) running.reads.options = () => target.state().worldOptionValues;
    // The replay's writes land over the weather the turn started with, until its landing reads the turn's own again.
    running.reads.weather = startWeatherOf(preTurnState);
    // Its clock starts where the turn's did, and the draft's holds where the turn ended.
    running.reads.clock = preTurnState.gameTime;
    if (remade) {
      frame.met = remade.met;
      setReplayFrame(frame, { memories: remade.memories }, marks);
    }
    // Page one of a playthrough with a recorded setup restores the pre-start state, so the start scripts run again first.
    // A stat re-roll keeps the turn's location and cast, so only the memory of the replay's world writes lands.
    // The replay reads the turn's own page and the AI's own choices (Q18), and replays the turn's Tool
    // effects (Q39): its On Call writes land as saved, with no script run (Q41), its After calls fire again.
    // The before box's Effect applications start at the turn's start, as they did live; the rest at its end (R31).
    const view = turnScriptView(port, prev, action, page, preTurnState);
    setReplayFrame(frame, { effectTime: view.sentAt }, marks);
    const replay = await replayLandedToAfter(replayPort, { prev, action, page, preTurnState, preTurn, view, signal, frame, marks });
    if (!replay) return false;
    const done = await landStatReroll(replayPort, { prev, action, running, frame, view, preTurn, preTurnRuntimeItems, optionValues, replay, signal, remade, target, toAfterBatch: () => toAfterBatch(view) });
    // The turn stands, so runs read the live clock again.
    if (done) target.land((step) => step.set('effectTime', null));
    return done;
  });
  // The live entries land again between turns, outside the draft (ADR-0022).
  if (landed) await land.landed();
  return landed;
}

/** The pre-turn state a stat re-roll lays under its replay, in its draft. */
function layPreTurn(step: LandStep, { preTurn, preTurnStats, preTurnItems, preTurnRuntimeItems, optionValues, turnId, remade }: {
  preTurn: LiveSnapshot; preTurnStats: PlayerStat[]; preTurnItems: HeldItems; preTurnRuntimeItems: readonly RuntimeItem[];
  optionValues: WorldOptionValues | undefined; turnId: string | undefined; remade: TurnMemoryStart | null;
}): void {
  // The turn's code writes go back to the pre-turn Code Pins and traits, so stat code re-makes them once.
  step.set('codePins', preTurn.codePins ?? {});
  step.set('loreToggles', preTurn.loreToggles ?? {});
  step.set('mediaOverrides', preTurn.mediaOverrides ?? {});
  step.set('globalTraits', preTurn.globalTraits ?? []);
  step.set('disabledTraitIds', preTurn.disabledTraitIds ?? []);
  step.set('appliedTraitValues', preTurn.appliedTraitValues ?? {});
  step.set('cascadeOffTraitIds', preTurn.cascadeOffTraitIds ?? {});
  step.set('ownedTraits', preTurn.ownedTraits ?? {});
  // The player's stats too, since the replay's settles commit the live state.
  step.set('globalStats', preTurnStats);
  // Entity stats too: no ask resets them, so without this the replayed regen and code would stack.
  step.set('entityStats', preTurn.entityStats ?? {});
  step.set('entityStatBaseline', preTurn.entityStats ?? {});
  // The turn's item changes go back too; the replay makes them again, its script writes included.
  step.set('itemInstances', preTurnItems.instances);
  step.set('itemEffects', preTurnItems.effects);
  step.set('modifiers', preTurnItems.modifierCopies);
  step.set('skillCooldowns', preTurn.skillCooldowns ?? {});
  step.set('bodies', preTurnItems.bodies);
  step.set('runtimeItems', preTurnRuntimeItems);
  step.set('itemRedos', NO_ITEM_REDOS);
  if (optionValues) step.set('worldOptionValues', optionValues);
  // The replay re-fills the bars from empty, the before box first: its share is the baseline the asks land on.
  step.set('statDeltas', (prev) => deltasHeld(prev, null, {}));
  step.set('beforeBoxShare', NO_BOX_SHARE);
  // The replay tells again, so its timings' tells give way to the new ones (Q54).
  if (turnId) step.set('scriptTells', (now) => withoutTimings(now, turnId, REROLLED_TIMINGS));
  if (!remade) return;
  const { rows } = remade;
  step.set('memoryNotes', notesWith(remade.fields.notes, rows));
  step.set('memoryPins', (prev) => pinsWith(prev, rows));
  step.set('turnTextEdits', (prev) => textEditsWith(prev, rows));
  // The replayed scripts read the met characters of the turn's start.
  step.set('metEntities', remade.met);
}

/** Lands the replayed turn through the Turn Landing's stat re-roll mode, over the base port with the re-roll's changes (Q12). */
async function landStatReroll(
  port: TurnReplayPort,
  { prev, action, running, frame, view, preTurn, preTurnRuntimeItems, optionValues, replay, signal, remade, target, toAfterBatch }: {
    prev: AITurnResult; action: string; running: RunningTurn; frame: ReplayFrame; view: TurnScriptView; preTurn: LiveSnapshot;
    preTurnRuntimeItems: readonly RuntimeItem[]; optionValues: WorldOptionValues | undefined; signal: AbortSignal;
    replay: LandedReplay; remade: TurnMemoryStart | null; target: LandTarget; toAfterBatch: () => void;
  },
): Promise<boolean> {
  const { land } = port.reroll;
  const { afterTriggers, gates } = replay;
  const calendar = port.calendar();
  // The clock the runs ahead of the narration left: the turn's start plus their advances.
  const sentHours = port.runClock();
  // The state the output writes left, once they landed, their settle included.
  let outputLeft: TurnCodeState | null = null;
  const base = land.turnLanding(running, () => afterTriggers, preTurnRuntimeItems);
  const scripts = land.turnScripts({
    signal, source: 'preTurn', replayView: () => replayViewOf(port, frame, { book: true }),
  }, {
    assembleOutput: () => assembleReplayRun(port, replay.outputBase, {
      source: 'preTurn', replayView: replayViewOf(port, frame), gates, optionValues: replay.optionValues,
    }, startRun(replay.outputBase, replay.outputBase.globalStats ?? land.liveCode().globalStats ?? [], 'output', startClock(sentHours, calendar))),
    prompts: land.callPrompts,
    // The memory part is on the turn's record, and a re-roll keeps the scene.
    landed: (left) => { outputLeft = left; },
  }, target);
  return await landTurn(statRerollInput(prev, {
    signal, sentAt: view.sentAt, calendar, thresholdStats: thresholdStatsOf(port, preTurn, view.startLocation?.id, optionValues),
    startLocationId: view.startLocation?.id,
    // The turn's Inventory pass replays as saved, at the place and presence it landed at (Q53, Q62).
    location: port.authored().locations.find((loc) => loc.id === prev.inventoryLocationId) ?? null,
    saved: {
      base: replay.base, owners: prev.inventoryOwners ?? [], gates, book: view.book, bookDifference: view.bookDifference,
      ...(remade && { playerChanges: remade.changes }),
    },
    diaryNames: land.diaryNames(), replayedWorld: replay.world, advanced: sentHours !== view.sentAt, queuedChanges: port.queuedChanges(),
  }), {
    ...base,
    target,
    port: {
      ...base.port,
      // The request reads the state ahead of the output writes and the runs' settles, as the turn's own did (Q42).
      requestStats: (over) => {
        toAfterBatch();
        return land.statRequest({
          prev, action, asked: replay.outputBase,
          owners: (over === outputLeft || over === replay.base ? replay.outputBase.entityStats : over?.entityStats) ?? {},
          clock: sentHours, ...(optionValues && { optionValues: replay.optionValues }), gates, signal,
        });
      },
      // The re-roll snapshots its page once its draft commits.
      armSnapshot: () => {},
    } satisfies StatRerollEffects<TurnCodeState>,
  }, scripts) !== null;
}
