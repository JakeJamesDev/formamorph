/**
 * The Turn Landing (ADR-0019): lands one finished turn's results in one order, from the During AI Output
 * writes to the armed snapshot. The view passes one effects port; the order lives here.
 */
import { commitEntityMoves, withCodeWrites, type TurnCommit, type TurnCommitContext, type TurnDiscovery } from './computeTurnCommit';
import type { PlayedSideStats } from '@/lib/starvation';
import { turnEffectsAt, type TurnEffects, type TurnEffectStep } from './turnEffects';
import { aiChoicesOf, choicesPatch, turnReply } from './storedTurn';
import { selectVisitorAdditions } from './narrationReading';
import { memoryPart, remadeMemory, turnScriptMemory, type PlayerChanges } from '@/lib/scriptMemory';
import { mergeWorldWrites } from '@/lib/worldWrites';
import { retimeCopies } from '@/lib/modifierSettle';
import { FLAT_HOURS_PER_TURN, storyMinute, type WorldCalendar } from '@/lib/gameClock';
import { afterNightfall, isDaylight, landedWeatherChange, type WeatherChange } from '@/lib/weather';
import { placeAll, reseatForOpening, withPlayerAt, type PositionWorld } from '@/lib/positionPlay';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { NO_ENTITY_MOVES, type EntityMoveOffer, type FollowerState } from '@/lib/entityFollowing';
import { scriptBookDifference } from './scriptBook';
import type { OutputLanding, TurnScripts } from './scriptLandingTurn';
import type { NamedWrite } from '@/lib/namedMemories';
import type { MemoryWrite, SandboxTurn, WorldWrites } from '@/lib/statCodeExecutor';
import type { ActionTotals, ReplayedTrigger, ScriptTrigger } from '@/lib/statCodeTurn';
import type { TurnStatGates } from '@/lib/statGates';
import type { GateStats } from '@/lib/traitGates';
import type { ToldAction } from '@/lib/actionList';
import type { TurnStory } from '@/lib/currency/storyPrice';
import type { ItemScriptEvent } from '@/lib/inventory';
import { savedStatAsks, statResponseChanges, type StatResponse } from '@/lib/statRequest';
import type { AITurnResult, Entity, GameLocation, InventoryOwner, InventoryPassOp, ModifierLedger, WeatherKind } from '@/types';

/** The book a running turn's scripts read, and the story minute it was placed at. */
export interface ScriptBook {
  book: FollowerState;
  now: number;
}

/**
 * The view's domain operations, as trusted callbacks with one production implementation. `S` is the code
 * state the script runs pass along. Reads are entries too, because their values change across an await. The
 * script runs go through the Script Landing.
 */
export interface TurnLandingPort<S> {
  /** Null once the landing ends: applications start at the live clock again. */
  setEffectTime(at: number | null): void;
  /** What the Effect step reads, the live copies included. */
  readEffects(): TurnEffects;
  readEffectCopies(): ModifierLedger | undefined;
  /** A script batch holds the choices back until it lands. */
  choicesHeldForScripts(): boolean;
  readTurnSeq(): number;
  showChoices(choices: string[]): void;
  patchTurnRead(patch: Partial<SandboxTurn>): void;
  seedOpeningHour(hour: number): void;
  readAfterTriggers(): readonly ScriptTrigger[];
  positionWorldAt(now: number, playerAt: string | undefined): PositionWorld;
  inventoryOwnersAt(location: GameLocation | null, discovered: readonly InventoryOwner[], standings?: FollowerState): InventoryOwner[];
  setScriptBook(book: ScriptBook | null): void;
  startActionTotals(): ActionTotals;
  /** `gates` are a saved turn's, which its payments read. Absent, they read the gates as they stand. `story` is a live
   *  turn's words, which its prices are checked against; a saved turn's operations are checked already. */
  landInventoryPass(
    ops: readonly InventoryPassOp[], location: GameLocation | null, owners: readonly InventoryOwner[], base: S | null,
    totals: ActionTotals, told: readonly ToldAction[], gates?: TurnStatGates, story?: TurnStory,
  ): { kept: InventoryPassOp[]; landed: { state: S; events: ItemScriptEvent[] } | null };
  resetBarDeltas(): void;
  /** The gates as they stand, which a live turn lands under. */
  readStatGates(): TurnStatGates;
  /** Advances the clock and ticks regen. */
  passTime(hours: number, thresholdStats: PlayedSideStats, gates: TurnStatGates): void;
  /** Ticks regen alone. */
  tickRegen(hours: number, thresholdStats: PlayedSideStats, gates: TurnStatGates): void;
  /** Moves the clock alone. */
  moveClock(hours: number): void;
  choicesEnabled(): boolean;
  releaseHeldChoices(choices: string[], ready: boolean): void;
  clearMoveOffer(): void;
  setEffectCopies(copies: ModifierLedger): void;
  moveByCode(target: GameLocation): void;
  /** The Go taken during the turn, cleared as it is read. */
  takeEarlyGo(): GameLocation | undefined;
  readWeather(): WeatherKind;
  landWeather(change: WeatherChange | null, weather: WeatherKind): void;
  /** The ids of the entities met in play. */
  readMet(): readonly string[];
  landMeets(ids: readonly string[]): void;
  offerEntityMoves(offer: EntityMoveOffer): void;
  placeFollowers(state: FollowerState): void;
  /** The whole turn in the live mode; the fields a stat re-roll changes in its mode. */
  writeStoredTurn(turn: Partial<AITurnResult>): void;
  landScriptPins(turnId: string, pins: readonly string[]): void;
  landNamedWrites(turnId: string, writes: readonly NamedWrite[]): void;
  /** Lands the scripts' edits, removals and verdicts on memory rows, and joins the rows they changed to the stored turn. */
  landMemoryWrites(writes: readonly MemoryWrite[]): void;
  landDiscoveries(discoveries: readonly TurnDiscovery[]): void;
  landEffectExpiry(expiry: TurnEffectStep['expiry'], now: number): void;
  /** Resolves once a later step reads every write the landing queued so far. */
  awaitLandedWrites(): Promise<void>;
  settle(gateStats: GateStats | null, totals: ActionTotals): Promise<void>;
  armSnapshot(): void;
  clearBeforeBoxUndo(): void;
  /** The player left the game, so nothing more lands. */
  hasLeft(): boolean;
}

/** A stat re-roll's port, which also asks for the stats. */
export interface StatRerollLandingPort<S> extends TurnLandingPort<S> {
  /** The request over the state the Inventory pass left. */
  requestStats(base: S | null): Promise<StatResponse>;
  /** Sets the live clock to `elapsedHours`. */
  setClock(elapsedHours: number): void;
}

/**
 * Every step that depends on the mode. A step the stat re-roll does not run as the live turn does is false
 * below, and everything else in the order runs in both modes.
 */
export interface LandingSteps {
  /** Shows the AI's choices, takes the finished page into the turn read and seeds the opening hour. */
  openingSteps: boolean;
  /** The commit holds the stat response. Off, the landing asks for it after the Inventory pass. */
  statResponseFromCommit: boolean;
  /** Shows the scripted choices over the AI's, releasing held ones unless a newer turn started. Off, the AI's own
   *  list replaces a saved scripted one. */
  liveChoices: boolean;
  /** The stat gates are read as they stand when the stats land. Off, they are the saved turn's. */
  liveStatGates: boolean;
  advanceClock: boolean;
  clearMoveOffer: boolean;
  codeMove: boolean;
  earlyGo: boolean;
  worldWeather: boolean;
  placeFollowers: boolean;
  discoveries: boolean;
  /** Clears the before box's undo and the turn-start items. */
  clearBeforeBoxUndo: boolean;
  /** The stored turn is written whole. Off, the landing writes the fields it changes. */
  writeWholeTurn: boolean;
  /** A Stop leaves the landing running. Off, the landing ends at its next await, and the caller puts the turn back. */
  landsAfterStop: boolean;
  /** Reads who can hold the Inventory pass's items now. Off, the owners are the saved ones. */
  liveOwners: boolean;
  /** The code writes set the turn's final hours. Off, the saved turn's own hours stay. */
  codeHours: boolean;
}

const LIVE_STEPS: LandingSteps = {
  openingSteps: true, statResponseFromCommit: true, liveChoices: true, liveStatGates: true, advanceClock: true, clearMoveOffer: true,
  codeMove: true, earlyGo: true, worldWeather: true, placeFollowers: true, discoveries: true, clearBeforeBoxUndo: true, writeWholeTurn: true, landsAfterStop: true,
  liveOwners: true, codeHours: true,
};

const STAT_REROLL_STEPS: LandingSteps = {
  // The saved turn already landed these (Q26).
  openingSteps: false,
  // The live turn's request ran in the Turn Pipeline; a re-roll's reads the state the Inventory pass left (Q26).
  statResponseFromCommit: false,
  // The turn's choices already show, so only the scripts' part of them lands again (Q26; Script Run Order Q18).
  liveChoices: false,
  // The live gates stand where the turn left them, so a re-roll lands under the turn's own (Q36).
  liveStatGates: false,
  // Named skips: a stat re-roll redoes the stats and never the scene (World Tools Q31).
  advanceClock: false,
  clearMoveOffer: false,
  codeMove: false,
  earlyGo: false,
  worldWeather: false,
  placeFollowers: false,
  discoveries: false,
  // The turn already landed, so any undo held now is a newer turn's (Q27).
  clearBeforeBoxUndo: false,
  // The turn is stored already, and a background pass can add to it during the re-roll (Q30).
  writeWholeTurn: false,
  // A stopped re-roll lands nothing more, so the turn goes back whole (Q9, Q27).
  landsAfterStop: false,
  // The saved pass replays against the owners it landed with (Q53, Q62).
  liveOwners: false,
  // Named skip: the turn's final hours stay as saved, whatever its scripts write.
  codeHours: false,
};

/** What a stat re-roll's landing starts from in place of the live turn's own runs. */
export interface SavedTurnLanding<S> {
  /** The state the replay left. */
  base: S;
  /** The turn's During AI Output writes, which land over `base`. Empty ⇒ none land (Q10). */
  outputWrites: readonly ReplayedTrigger[];
  /** Who the saved Inventory pass validated against (Q62). */
  owners: InventoryOwner[];
  /** The gates the turn landed under, from its pre-turn state and the replay's runs (Q36). */
  gates: TurnStatGates;
  /** The cast the turn's After the AI batch and item scripts read. */
  book: FollowerState;
  /** `book` as the stored turn keeps it once the re-roll's snapshot replaces the page's. */
  bookDifference: AITurnResult['scriptBook'];
  /** The hours and clock the turn ended on, which a re-roll keeps. */
  landed: Pick<TurnCommit, 'turnHours' | 'clock'>;
  /** What the player changed of the turn's script memory, whose rest the caller took out. Absent, the turn's memory
   *  stays as it was made (Q17). */
  playerChanges?: PlayerChanges;
}

export interface LiveLandingInput extends LandingFacts {
  mode: 'live';
  saved?: undefined;
}

export interface StatRerollLandingInput<S> extends LandingFacts {
  mode: 'statReroll';
  saved: SavedTurnLanding<S>;
}

/** One turn to land. Every value here is fixed for the whole landing. */
export interface LandingFacts {
  commit: TurnCommit;
  /** A Stop raised during the live landing gates the choices only. A stat re-roll's ends it at any await. */
  signal: AbortSignal;
  location: GameLocation | null;
  /** The played side's pre-turn stats, which the starvation check reads (Q11). */
  thresholdStats: PlayedSideStats;
  /** What the commit was computed from, which the later code writes lay over. */
  context: TurnCommitContext;
  /** Where tracked entities stood and who followed when the turn began, where the player stood, and what the turn
   *  already applied when its move committed. */
  entityMove: { start: FollowerState; from: string | undefined; applied: FollowerState };
  /** The narration outside its dialogue, which pulls the characters it names into the final place. */
  prose: string;
  /** The shown Listed Actions the turn was sent with, which the Inventory pass must not repeat (Q7). */
  told: readonly ToldAction[];
  /** The action as the Inventory pass was sent it. Absent in a stat re-roll. */
  action?: string;
  /** What the turn's On Call runs wrote, which the commit already holds. */
  onCallWorld?: WorldWrites;
  entities: Entity[];
  allEntities: Entity[];
  locations: readonly GameLocation[];
}

/** What the view's edges read after the landing. */
export interface TurnLanded {
  final: TurnCommit;
  /** Where the player ends the turn. */
  location: GameLocation | null | undefined;
}

/** The hours a saved turn's After the AI code ran with, before its scripts moved the clock. */
export const codeHoursOf = (turn: AITurnResult): number => turn.timeDeltaBeforeCode ?? turn.timeDelta ?? FLAT_HOURS_PER_TURN;

/** The landing input of a stat re-roll over a saved turn. */
export function statRerollInput<S>(
  turn: AITurnResult,
  at: Pick<StatRerollLandingInput<S>, 'signal' | 'location' | 'thresholdStats'> & {
    /** Where the player stood when the turn was sent. */
    startLocationId: string | undefined;
    /** The clock as the turn was sent, read from the state at send. */
    sentAt: number;
    calendar: WorldCalendar | undefined; saved: Omit<SavedTurnLanding<S>, 'landed' | 'outputWrites'>;
    diaryNames?: Readonly<Record<string, string>>;
    /** What the replayed runs before the AI wrote. */
    replayedWorld?: WorldWrites;
  },
): StatRerollLandingInput<S> {
  // The turn's own measured duration; an unmeasured turn stores none.
  const landedHours = turn.timeDelta ?? FLAT_HOURS_PER_TURN;
  const turnHours = codeHoursOf(turn);
  const context: TurnCommitContext = {
    participants: [], knownDiscoveredNames: [], notes: '', reasoning: { text: '', ms: 0 }, gameTime: at.sentAt, calendar: at.calendar,
    ...(at.diaryNames ? { diaryNames: at.diaryNames } : {}),
  };
  // The turn's own script lines go, and the landing makes them again.
  const { codeMemory, codeDiaries, ...bare } = turn;
  const remade = at.saved.playerChanges ? bare : turn;
  // The runs before the narration wrote first, then those a re-roll does not repeat, as in the live commit.
  const before = at.saved.playerChanges ? memoryPart(mergeWorldWrites(at.replayedWorld, turn.scriptMemory?.kept)) : undefined;
  return {
    mode: 'statReroll',
    saved: { ...at.saved, outputWrites: turn.outputWrites ?? [], landed: { turnHours: landedHours, clock: { deltaHours: landedHours, elapsedHours: at.sentAt + landedHours, calendar: at.calendar } } },
    signal: at.signal,
    location: at.location,
    thresholdStats: at.thresholdStats,
    commit: withCodeWrites({
      turn: { ...remade, choices: aiChoicesOf(turn) },
      turnHours,
      clock: { deltaHours: turnHours, elapsedHours: at.sentAt + turnHours, calendar: at.calendar },
      inventoryOps: turn.inventoryOps ?? [],
      statResponse: null, statChanges: [], statMaxChanges: {}, suggestedLocation: null, isOpeningTurn: false, openingHour: null,
      discoveries: [], codeMove: null, codeWrites: null, entityMoves: NO_ENTITY_MOVES, weather: null, passWeather: null,
      nightfall: false,
    }, before, context),
    // The saved operations already left out what the turn's Listed Actions did.
    told: [],
    // Only the steps this mode skips read the rest.
    context,
    entityMove: { start: EMPTY_BOOK, from: at.startLocationId, applied: EMPTY_BOOK },
    prose: '', entities: [], allEntities: [], locations: [],
  };
}

/** A clock edit to land: the clock moves from `from` to `to`, in elapsed story hours. */
export interface ClockEditInput {
  from: number;
  to: number;
  calendar: WorldCalendar | undefined;
  /** The played side's stats before the edit, which the starvation check reads. */
  thresholdStats: PlayedSideStats;
  /** Where the player stands, which the edit does not change. */
  location: GameLocation | null;
  /** Where tracked entities stand before the edit. */
  book: FollowerState;
}

/**
 * Lands a clock edit, the Turn Landing's third mode: time passes without a turn. Forward, it runs time with
 * regen, the nightfall rule, character placement at the new minute, Effect expiry and settle in full. Backward,
 * a correction (Q6), it moves the clock alone and runs placement, settle and the nightfall rule. Named skips: the During AI Output writes, the Inventory pass, stat deltas, stat code, every script timing,
 * Each Turn Effect ticks (Q12), copy retiming, the stored turn, script memory and pins, the turn's read record,
 * bar deltas, item events, followers' turn moves, the before box's undo reset and the turn snapshot. False when
 * the player left.
 */
export async function landClockEdit<S>(input: ClockEditInput, port: TurnLandingPort<S>): Promise<boolean> {
  const { from, to, calendar, thresholdStats, location } = input;
  const hours = to - from;
  // Ahead of every write, so the expiry below reads the copies held before the edit.
  const effects = port.readEffects();
  port.setEffectTime(to);
  try {
    if (hours > 0) port.passTime(hours, thresholdStats, port.readStatGates());
    else port.moveClock(hours);
    // Weather changes only by the nightfall rule (Q8).
    const before = port.readWeather();
    const after = afterNightfall(before, isDaylight(to, calendar));
    if (after !== before) {
      port.landWeather(landedWeatherChange({ before, after, from: location, to: location, isOpeningTurn: false, nightfall: true }), after);
    }
    const world = port.positionWorldAt(storyMinute(to, calendar), location?.id);
    port.placeFollowers(placeAll(input.book, withPlayerAt(world, location?.id)));
    if (hours > 0) port.landEffectExpiry(turnEffectsAt(effects, to).expiry, to);
    await port.settle(null, port.startActionTotals());
  } finally {
    port.setEffectTime(null);
  }
  return !port.hasLeft();
}

/** Lands one turn. Null when the player left, or a Stop ended a stat re-roll. */
export async function landTurn<S>(input: LiveLandingInput, port: TurnLandingPort<S>, scripts: TurnScripts<S>): Promise<TurnLanded | null>;
export async function landTurn<S>(input: StatRerollLandingInput<S>, port: StatRerollLandingPort<S>, scripts: TurnScripts<S>): Promise<TurnLanded | null>;
export async function landTurn<S>(
  input: LiveLandingInput | StatRerollLandingInput<S>, port: TurnLandingPort<S> | StatRerollLandingPort<S>, scripts: TurnScripts<S>,
): Promise<TurnLanded | null> {
  const { commit, signal, context, entities, allEntities, saved, thresholdStats } = input;
  const steps = input.mode === 'live' ? LIVE_STEPS : STAT_REROLL_STEPS;
  const stopped = () => port.hasLeft() || (!steps.landsAfterStop && signal.aborted);
  // From here every Effect application starts at the turn's end (R31), retimed once the final end is known (R32).
  const endOf = (landing: TurnCommit) => landing.clock.elapsedHours ?? context.gameTime + landing.turnHours;
  const provisionalEnd = endOf(commit);
  // A re-roll's clock ends where the turn did, whatever moved the live clock since.
  if (saved && 'setClock' in port) port.setClock(endOf({ ...commit, ...saved.landed }));
  // Ahead of every write below, so a copy one of them applies neither ends nor ticks this turn (Q21).
  const effects = port.readEffects();
  port.setEffectTime(provisionalEnd);

  const holdForScripts = steps.openingSteps && port.choicesHeldForScripts();
  const turnSeq = steps.openingSteps ? port.readTurnSeq() : undefined;
  if (steps.openingSteps) {
    if (!holdForScripts) port.showChoices(commit.turn.choices);
    // The After the AI batch and later runs of the turn read the finished page and its choices.
    port.patchTurnRead(turnReply(commit.turn));
    // Only ever written on the opening turn; an authored hour was set when the opening was drawn.
    if (commit.isOpeningTurn && commit.openingHour !== null) port.seedOpeningHour(commit.openingHour);
  }

  // What the narration's During AI Output scripts wrote lands now, so the After batch starts from it.
  const output: OutputLanding<S> = !saved ? await scripts.landOutputRun()
    : saved.outputWrites.length ? await scripts.landOutputRun({ base: saved.base, writes: saved.outputWrites })
      : { written: saved.base };
  if (stopped()) return null;
  const { written: outputWritten, world: outputWorld, writes: outputWrites } = output;
  const afterTriggers = port.readAfterTriggers();
  // The story's item changes land before the stat deltas, which then read their effects (Q53).
  const discovered = commit.discoveries.map((d) => ({ id: d.entity.id, name: d.entity.name }));
  const { start: moveStart, from: moveFrom, applied: moveApplied } = input.entityMove;
  /** The engine's view at the turn's end, `hours` after it began. */
  const endWorld = (hours: number) => port.positionWorldAt(storyMinute(context.gameTime + hours, commit.clock.calendar), moveFrom);
  /** The book the turn's moves start from: on the opening turn, placed again for the hour it measured. */
  const startBook = (book: FollowerState, hours: number) => (commit.isOpeningTurn ? reseatForOpening(book, endWorld(hours)) : book);
  // Whom the player hid as the narration was asked for, which naming does not call over, even once the Hide has ended.
  const callable = entities.filter((entity) => !commit.turn.hiddenEntityIds?.includes(entity.id));
  /** `book` with the characters the prose names called over to `location`. */
  const calledOver = (book: FollowerState, location: GameLocation | null | undefined, world: PositionWorld) =>
    (location && input.prose
      ? selectVisitorAdditions({ prose: input.prose, entities: callable, allEntities, location, book, world })
      : book);
  /** Where everyone stands for the pass: after the turn's moves, with the characters the prose calls over (Q100). */
  const ownerPositions = () => {
    const world = endWorld(commit.turnHours);
    const moved = moveFrom
      ? commitEntityMoves(startBook(moveStart, commit.turnHours), commit, { from: moveFrom, to: input.location?.id }, world).state
      : undefined;
    // Without a move the pass reads where everyone stood this turn, so only a pull changes it.
    const book = moved ?? moveApplied;
    const pulled = calledOver(book, input.location, world);
    return moved || pulled !== book ? pulled : undefined;
  };
  const passBook = saved ? undefined : ownerPositions();
  const scriptBook = saved?.book ?? passBook ?? moveApplied;
  const inventoryOwners = steps.liveOwners
    ? (commit.inventoryOps.length ? port.inventoryOwnersAt(input.location, discovered, passBook) : [])
    : saved?.owners ?? [];
  // The After batch and item scripts read the Inventory pass's cast at the minute it was placed for (Q218, Q227, Q234).
  port.setScriptBook({ book: scriptBook, now: endWorld(moveFrom ? commit.turnHours : 0).scene.now });
  const totals = port.startActionTotals();
  const { kept: inventoryKept, landed: inventory } = port.landInventoryPass(
    commit.inventoryOps, input.location, inventoryOwners, outputWritten, totals, input.told, saved?.gates,
    input.action === undefined ? undefined : { action: input.action, narration: commit.turn.narration },
  );
  // What the pass landed and validated against, which the turn keeps for its re-roll.
  const inventoryRecord: Pick<AITurnResult, 'inventoryOps' | 'inventoryOwners' | 'inventoryLocationId'> = commit.inventoryOps.length ? {
    inventoryOps: inventoryKept,
    inventoryOwners,
    ...(input.location ? { inventoryLocationId: input.location.id } : {}),
  } : {};
  const outputBase = inventory?.state ?? outputWritten;

  // Stat changes and regen below re-fill the bar deltas; the before box's share is laid straight back.
  port.resetBarDeltas();

  const statResponse = steps.statResponseFromCommit || !('requestStats' in port) ? commit.statResponse : await port.requestStats(outputBase);
  if (stopped()) return null;

  // One read for the whole landing, the extra hours included, so a render during it moves no tick (Q40).
  const gates = steps.liveStatGates || !saved ? port.readStatGates() : saved.gates;
  // Stat code runs inside and is awaited after time passes, so the snapshot holds its writes. A turn with no
  // stat response still runs code, over zero asks.
  const statCode = statResponse
    ? scripts.applyStatChanges(statResponse, commit.clock, outputBase, afterTriggers, thresholdStats, gates)
    : scripts.runStatCode(commit.clock, outputBase, afterTriggers, thresholdStats, gates);

  // Advance the clock by what this turn actually took (the flat hour when unmeasured).
  if (steps.advanceClock) port.passTime(commit.turnHours, thresholdStats, gates);
  else port.tickRegen(commit.turnHours, thresholdStats, gates);

  const run = await statCode;
  if (stopped()) return null;

  // The output and After the AI code writes beat the passes too, so the stored turn waits for them.
  const playerChanges = saved?.playerChanges;
  // A turn saved before the record keeps its memory.
  const makesMemory = !saved || playerChanges !== undefined;
  const ran = mergeWorldWrites(outputWorld, run?.world);
  const coded = makesMemory ? withCodeWrites(commit, ran, context) : commit;
  const final = steps.codeHours || !saved ? coded : { ...coded, ...saved.landed };
  // The scripts' list replaces the AI's once the batch lands, and the turn keeps both (Q7, Q18). A Stop during
  // a held batch keeps the AI's own list (Q30).
  const scriptedChoices = holdForScripts && signal.aborted ? undefined : run?.choices;
  if (scriptedChoices) port.patchTurnRead({ choices: scriptedChoices });
  // What a stat re-roll changes on the stored turn.
  let rerolled: Partial<AITurnResult> = statResponse ? { stat_changes: statResponseChanges(statResponse), statAsks: savedStatAsks(statResponse) } : {};
  if (!steps.liveChoices) {
    // With choices off, no script wrote.
    if (port.choicesEnabled() && (scriptedChoices || commit.turn.aiChoices)) {
      const patch = choicesPatch(commit.turn.choices, scriptedChoices);
      port.showChoices(patch.choices);
      rerolled = { ...rerolled, ...patch };
    }
  } else if (port.readTurnSeq() === turnSeq) {
    // Held choices show once, with the input box unlocking behind them.
    if (holdForScripts) port.releaseHeldChoices([...(scriptedChoices ?? commit.turn.choices)], !signal.aborted);
    else if (scriptedChoices) port.showChoices([...scriptedChoices]);
  }
  const storedTurn: AITurnResult = {
    ...final.turn, ...choicesPatch(final.turn.choices, scriptedChoices), ...inventoryRecord,
    ...(final.turnHours !== commit.turnHours ? { timeDeltaBeforeCode: commit.turnHours } : {}),
    ...(moveFrom !== undefined && moveFrom !== final.turn.locationId ? { startLocationId: moveFrom } : {}),
    ...(input.location && input.location.id !== final.turn.locationId ? { scriptLocationId: input.location.id } : {}),
    ...(outputWrites?.length ? { outputWrites: [...outputWrites] } : {}),
  };
  if (steps.clearMoveOffer && commit.suggestedLocation && !final.suggestedLocation) port.clearMoveOffer();
  // Regen already ticked at the commit's hours: a longer code duration ticks the extra, a shorter one ticks none.
  const extraHours = final.turnHours - commit.turnHours;
  if (steps.advanceClock) {
    if (extraHours > 0) port.passTime(extraHours, thresholdStats, gates);
    else if (extraHours < 0) port.moveClock(extraHours);
  } else if (extraHours > 0) port.tickRegen(extraHours, thresholdStats, gates);
  const turnEnd = endOf(final);
  port.setEffectTime(turnEnd);
  const heldCopies = port.readEffectCopies();
  const retimed = heldCopies && retimeCopies(heldCopies, effects.ledger, provisionalEnd, turnEnd, effects.authored);
  if (retimed && retimed !== heldCopies) port.setEffectCopies(retimed);

  const codeTarget = steps.codeMove && final.codeMove && final.codeMove !== input.location?.id ? input.locations.find((loc) => loc.id === final.codeMove) : undefined;
  if (codeTarget) port.moveByCode(codeTarget);
  // A Go taken before this point is the turn's move, so "come along" joins it below.
  const earlyGo = steps.earlyGo ? port.takeEarlyGo() : undefined;
  const location = codeTarget ?? earlyGo ?? input.location;
  // The move up to here already reported its own Weather Change, so this one compares from where the code move started.
  if (steps.worldWeather && final.weather !== null) {
    const change = landedWeatherChange({
      before: port.readWeather(), after: final.weather, from: earlyGo ?? input.location, to: location,
      isOpeningTurn: commit.isOpeningTurn, nightfall: final.nightfall,
    });
    port.landWeather(change, final.weather);
  }
  const memory = makesMemory ? final.codeWrites : null;
  const meets = memory?.entities?.flatMap((write) => (write.kind === 'meet' ? [write.entity] : [])) ?? [];
  let newlyMet: string[] = [];
  if (meets.length) {
    const met = new Set(port.readMet());
    newlyMet = [...new Set(meets)].filter((id) => !met.has(id));
    port.landMeets(meets);
  }
  if (steps.placeFollowers) {
    // Every Unique entity is placed for the turn's end, after the replies and the code moved who they name.
    const world = endWorld(final.turnHours);
    let afterMoves: FollowerState;
    if (moveFrom) {
      const moves = commitEntityMoves(startBook(moveStart, final.turnHours), final, { from: moveFrom, to: location?.id }, world);
      afterMoves = moves.state;
      port.offerEntityMoves(moves.offer);
    } else afterMoves = placeAll(startBook(moveApplied, final.turnHours), withPlayerAt(world, location?.id));
    // The characters the prose names join the place where the player ends the turn, after every move.
    afterMoves = calledOver(afterMoves, location, world);
    port.placeFollowers(afterMoves);
    const bookDifference = scriptBookDifference(scriptBook, afterMoves);
    if (bookDifference) storedTurn.scriptBook = bookDifference;
  }

  const remade = playerChanges && remadeMemory(commit.turn.scriptMemory, memory, newlyMet, playerChanges, final.turn.turnId);
  const { pins, namedWrites } = remade ?? { pins: memory?.pins, namedWrites: memory?.namedWrites };
  const scriptMemory = remade ? remade.record : turnScriptMemory(memory, mergeWorldWrites(input.onCallWorld, outputWorld), newlyMet);
  if (remade) {
    rerolled = { ...rerolled, codeMemory: final.turn.codeMemory, codeDiaries: final.turn.codeDiaries, scriptMemory };
  }
  port.writeStoredTurn(steps.writeWholeTurn ? { ...storedTurn, scriptMemory } : { ...rerolled, scriptBook: saved?.bookDifference });
  // Pins become notes anchored after this turn, so they leave with it.
  const committedTurnId = final.turn.turnId;
  if (committedTurnId && pins?.length) port.landScriptPins(committedTurnId, pins);
  if (committedTurnId && namedWrites?.length) port.landNamedWrites(committedTurnId, namedWrites);
  if (makesMemory) port.landMemoryWrites((remade ?? memory)?.memoryWrites ?? []);

  // Characters this turn discovered, anchored to its location and turn so they roll back with it.
  if (steps.discoveries && final.discoveries.length > 0) port.landDiscoveries(final.discoveries);

  // The Effect step over the landed turn, its moves included, as a re-roll finds it: expiry, then Each Turn.
  const effectStep = turnEffectsAt(effects, turnEnd);
  port.landEffectExpiry(effectStep.expiry, turnEnd);
  // The Each Turn scripts land over the state the steps above left (Q34, Q37).
  if (effectStep.ticks.length) {
    await port.awaitLandedWrites();
    if (stopped()) return null;
  }
  await scripts.runEffectTicks(effectStep.ticks, final.turnHours, turnEnd, totals);
  if (stopped()) return null;
  await port.settle(run?.gateStats ?? null, totals);
  if (stopped()) return null;
  // The pass's item scripts run over the committed turn, and the snapshot holds their writes.
  await scripts.runItemEvents(inventory?.events ?? [], totals);
  if (stopped()) return null;
  // The end-of-turn placement is live for every later run.
  port.setScriptBook(null);
  port.armSnapshot();
  // The turn committed, so the before box's writes stand.
  if (steps.clearBeforeBoxUndo) port.clearBeforeBoxUndo();
  return { final, location };
}
