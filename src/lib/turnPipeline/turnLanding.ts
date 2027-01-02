/**
 * The Turn Landing (ADR-0019, ADR-0023): lands one finished turn's results in one order, from the During AI Output
 * writes to the armed snapshot. Each step writes the store directly; the port holds only effects.
 */
import { i18n } from '@/i18n/instance';
import { commitEntityMoves, withCodeWrites, type TurnCommit, type TurnCommitContext } from './computeTurnCommit';
import { starvationLoss, type PlayedSideStats } from '@/lib/starvation';
import { turnEffectsAt, type TurnEffects, type TurnEffectStep } from './turnEffects';
import { aiChoicesOf, choicesPatch, turnReply, withLatestTurnPatched, withLatestTurnStored } from './storedTurn';
import { selectVisitorAdditions } from './narrationReading';
import { memoryPart, remadeMemory, turnScriptMemory, type PlayerChanges } from '@/lib/scriptMemory';
import { mergeWorldWrites, withoutMinutes, withoutWeather } from '@/lib/worldWrites';
import { effectLog, retimeCopies, settleModifiers } from '@/lib/modifierSettle';
import { FLAT_HOURS_PER_TURN, storyMinute, type WorldCalendar } from '@/lib/gameClock';
import { afterNightfall, isDaylight, landedWeatherChange, type WeatherChange } from '@/lib/weather';
import { placeAll, reseatForOpening, withPlayerAt, type PositionWorld } from '@/lib/positionPlay';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { NO_ENTITY_MOVES, type EntityMoveOffer, type FollowerState } from '@/lib/entityFollowing';
import { scriptBookDifference } from './scriptBook';
import type { OutputLanding, TurnScripts } from './scriptLandingTurn';
import { addNamedWrites, withNamedWrites } from '@/lib/namedMemories';
import { addScriptPins, withScriptPins } from '@/lib/scriptPins';
import { withCooldown, withoutEndedCooldowns } from '@/lib/skillCooldowns';
import { joinChanges, withoutRepeats, type SkillChanges } from '@/lib/skillRepeats';
import { deletedMemoryIds } from '@/lib/turnTextEdits';
import { withMet } from '@/lib/presence';
import { sameCharacterName } from '@/lib/entityMatch';
import { applyRegen } from '@/lib/statChanges';
import { activeStatEnabled, type StatGatesOff } from '@/lib/traitEffects';
import { withEntityRegen } from '@/lib/entityStats';
import { changesSince, deltasAdded, deltasHeld, deltasSettled, type Changes } from '@/lib/statDeltaState';
import { settleTraitsWithItems } from '@/lib/inventory';
import type { PlayState } from '@/lib/playReads';
import type { SandboxTurn, WorldWrites } from '@/lib/statCodeExecutor';
import type { ActionTotals, ReplayedTrigger, ScriptTrigger } from '@/lib/statCodeTurn';
import { statLiveUnder, type TurnStatGates } from '@/lib/statGates';
import type { GateStats } from '@/lib/traitGates';
import type { ToldAction } from '@/lib/actionList';
import type { TurnStory } from '@/lib/currency/storyPrice';
import type { ItemScriptEvent } from '@/lib/inventory';
import { savedStatAsks, statResponseChanges, type StatResponse } from '@/lib/statRequest';
import { parseTurnContent } from '@/lib/turnDigest';
import type { LandStep, LandTarget } from './landTarget';
import type { LandReads, PlayEffects } from './playEffects';
import type { BetweenTurnsEffects } from './scriptLandingBetweenTurns';
import type { TurnScriptReads } from './runningTurn';
import { landMemoryVerbs } from './latestTurnLanding';
import { applyFollowerState } from '@/lib/followerBook';
import { movePlayer, type MoveReads } from '@/lib/playerMove';
import { NO_EARLY_GO, NO_MODIFIERS } from '@/lib/playthroughState';
import type { LandedSkillUses, PendingCooldown, SkillUseSource } from './skillUseLanding';
import { commitSettled, settleNow } from './storeSettle';
import type { AITurnResult, Effect, Entity, GameLocation, InventoryOwner, InventoryPassOp, Item, PlayerStat, WeatherKind } from '@/types';

/** The book a running turn's scripts read, and the story minute it was placed at. */
export interface ScriptBook {
  book: FollowerState;
  now: number;
}

/** The effects a Turn Landing has beside the shared ones (Q13). */
export interface TurnLandingEffects extends PlayEffects, BetweenTurnsEffects {
  /** The held choices show, which unlocks the input box when `ready`. */
  releaseHeldChoices(ready: boolean): void;
  /** Takes back the move offer the router made. */
  clearMoveOffer(): void;
  offerEntityMoves(offer: EntityMoveOffer): void;
  armSnapshot(): void;
  /** The turn committed, so its runs' writes stand. */
  turnLanded(): void;
}

/** A stat re-roll's effects: it asks for the stats again. */
export interface StatRerollEffects<S> extends TurnLandingEffects {
  /** The request over the state the Inventory pass left. */
  requestStats(base: S | null): Promise<StatResponse>;
}

/** What the Turn Landing reads and runs outside the playthrough. `S` is the code state the script runs pass along. */
export interface TurnLandingContext<S> {
  /** The Running Turn's reads, which the turn's later runs read; null for a clock edit. */
  turnReads: TurnScriptReads | null;
  /** The world's Effects and items, which the Effect step reads. */
  effects: readonly Effect[];
  items: readonly Item[] | undefined;
  /** A script batch holds the choices back until it lands. */
  choicesHeldForScripts(): boolean;
  turnSeq(): number;
  choicesEnabled(): boolean;
  afterTriggers(): readonly ScriptTrigger[];
  inventoryOwnersAt(location: GameLocation | null, discovered: readonly InventoryOwner[], standings?: FollowerState): InventoryOwner[];
  /** `gates` are a saved turn's, which its payments read. Absent, the player's read the gates as they stand and an
   *  entity's the `sent` ones. `story` is a live turn's words, which its prices are checked against; a saved turn's
   *  operations are checked already. */
  landInventoryPass(
    ops: readonly InventoryPassOp[], location: GameLocation | null, owners: readonly InventoryOwner[], base: S | null,
    totals: ActionTotals, told: readonly ToldAction[], gates?: TurnStatGates, story?: TurnStory, sent?: StatGatesOff,
  ): { kept: InventoryPassOp[]; landed: { state: S; events: ItemScriptEvent[] } | null };
  /** The turn's Skill Uses over what the Inventory pass left. A live turn's come from the Skill pass, a saved one's from
   *  its record. `sent` is the gates the turn was sent with. */
  landSkillUses(source: SkillUseSource, base: S | null, totals: ActionTotals, sent: StatGatesOff): LandedSkillUses<S>;
  /** Waits for the switch runs that the Inventory pass and the Skill Uses fired, and answers the state they left; null
   *  when none started. */
  switchRuns(): Promise<S | null> | null;
  /** The gates as they stand, which a live turn lands under. */
  statGates(): TurnStatGates;
  resolvePH(text: string): string;
  /** The player left the game, so nothing more lands. */
  hasLeft(): boolean;
}

/** The reads a Turn Landing takes: a land step's, and where the cast stands. */
export interface TurnLandReads extends LandReads, MoveReads {}

/** What a Turn Landing lands through: the store, its reads, the play inputs and an effects port (ADR-0023). */
export interface TurnLanding<S, P extends TurnLandingEffects = TurnLandingEffects> {
  target: LandTarget;
  reads: (state: PlayState) => TurnLandReads;
  context: TurnLandingContext<S>;
  port: P;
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
  /** Ends the Running Turn as landed, so no discard puts its writes back. */
  endTurnLanded: boolean;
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
  codeMove: true, earlyGo: true, worldWeather: true, placeFollowers: true, discoveries: true, endTurnLanded: true, writeWholeTurn: true, landsAfterStop: true,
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
  // The turn already landed, so a Running Turn open now is a newer turn's (Q27).
  endTurnLanded: false,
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
  /** What the turn's queued Skills did to stats before the narration, which the stat changes must not repeat (R51). */
  queuedChanges?: SkillChanges;
  /** The action as the Inventory pass was sent it. Absent in a stat re-roll. */
  action?: string;
  /** What the turn's On Call runs wrote, which the commit already holds. */
  onCallWorld?: WorldWrites;
  entities: Entity[];
  allEntities: Entity[];
  /** Characters the turn renamed, as they read before. */
  former?: readonly Entity[];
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
  at: Pick<StatRerollLandingInput<S>, 'signal' | 'location' | 'thresholdStats' | 'queuedChanges'> & {
    /** Where the player stood when the turn was sent. */
    startLocationId: string | undefined;
    /** The clock as the turn was sent, read from the state at send. */
    sentAt: number;
    calendar: WorldCalendar | undefined; saved: Omit<SavedTurnLanding<S>, 'landed' | 'outputWrites'>;
    diaryNames?: Readonly<Record<string, string>>;
    /** What the replayed runs before the AI wrote. */
    replayedWorld?: WorldWrites;
    /** The replayed runs ahead of the narration advanced the clock. */
    advanced?: boolean;
  },
): StatRerollLandingInput<S> {
  // The turn's own measured duration; an unmeasured turn stores none.
  const landedHours = turn.timeDelta ?? FLAT_HOURS_PER_TURN;
  const turnHours = codeHoursOf(turn);
  const context: TurnCommitContext = {
    participants: [], cast: [], knownDiscoveredNames: [], notes: '', reasoning: { text: '', ms: 0 }, gameTime: at.sentAt, calendar: at.calendar,
    ...(at.diaryNames ? { diaryNames: at.diaryNames } : {}),
  };
  // The turn's own script lines go, and the landing makes them again.
  const { codeMemory, codeDiaries, ...bare } = turn;
  const remade = at.saved.playerChanges ? bare : turn;
  // The turn's own hours hold every advance ahead of its After the AI batch, and one the batch makes adds to them.
  const advanced = at.advanced || !!turn.outputWrites?.some(({ writes }) => writes.minutes !== undefined);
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
      clock: { deltaHours: turnHours, elapsedHours: at.sentAt + turnHours, calendar: at.calendar, ...(advanced && { advancedHours: turnHours }) },
      inventoryOps: turn.inventoryOps ?? [],
      statResponse: null, statChanges: [], statMaxChanges: {}, suggestedLocation: null, isOpeningTurn: false, openingHour: null,
      discoveries: [], codeMove: null, codeWrites: null, entityMoves: NO_ENTITY_MOVES, weather: null, passWeather: null,
      nightfall: false,
    }, before, context),
    // The saved operations already left out what the turn's Listed Actions did.
    told: [],
    queuedChanges: at.queuedChanges,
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

/** The Effect step's reads over the store as it stands. */
function effectsNow<S>(at: TurnLanding<S, TurnLandingEffects>): TurnEffects {
  const state = at.target.state();
  const reads = at.reads(state);
  const live = reads.traitState();
  return {
    authored: at.context.effects, items: at.context.items, ledger: state.modifiers,
    entityStats: live.entityStats ?? {}, traitsOf: reads.entityInForceUnder(live.ownedTraits ?? {}),
  };
}

const setEffectTime = <S>(at: TurnLanding<S, TurnLandingEffects>, value: number | null) => at.target.land((step) => step.set('effectTime', value));

/**
 * Regen and starvation for `hours` on the step's stats, under the turn's `gates` (Q36). The starvation check reads
 * `thresholdStats`, the played side's pre-turn stats, so a re-roll thresholds on the same pre-turn value.
 */
export function landRegen(
  step: LandStep, reads: LandReads, log: (line: string) => void, hours: number, thresholdStats: PlayedSideStats, gates: TurnStatGates,
): void {
  // The turn's changes are landing, so a chip fade from the submit stops.
  step.set('statDeltas', deltasSettled);
  // The same tick the After the AI batch folds in, so both read one regen.
  const tick = applyRegen(step.state.globalStats, hours, activeStatEnabled(step.state.globalStats, gates.player));
  const regenChanges: Record<string, number> = {};
  for (const stat of tick.stats) {
    if (tick.applied[stat.id] !== undefined) regenChanges[stat.name.toLowerCase()] = tick.applied[stat.id];
  }
  step.set('globalStats', [...tick.stats]);
  step.set('entityStats', (prev) => withEntityRegen(prev, reads.entityOwnersOf(prev, { ...reads.gatedWorld(), statGatesOff: gates.sent }), hours));
  step.set('statDeltas', (prev) => deltasAdded(prev, null, regenChanges));
  const starving = starvationLoss(thresholdStats, statLiveUnder(gates), hours);
  if (!starving) return;
  const { owner, statId, loss } = starving;
  const lose = (stats: PlayerStat[]) => stats.map((stat) => (stat.id === statId ? { ...stat, value: Math.min(Math.max(stat.value - loss, stat.min), stat.max) } : stat));
  if (owner === null) {
    step.set('globalStats', lose);
    step.set('statDeltas', (prev) => deltasAdded(prev, null, { health: -loss }));
  } else {
    // An entity row's delta counts from the turn's baseline, so it needs no delta write.
    step.set('entityStats', (prev) => (prev[owner] ? { ...prev, [owner]: lose(prev[owner]) } : prev));
  }
  // The loss scales by the measured hours, so the log reads to a tenth; the stat takes the exact amount.
  log(i18n.t(($) => $.play.gameView.log.starving, { amount: Math.round(loss * 10) / 10 }));
}

/** Moves the clock by `hours`, with regen for them when `regen` holds. */
function passTime<S>(
  at: TurnLanding<S, TurnLandingEffects>, hours: number, regen: { thresholdStats: PlayedSideStats; gates: TurnStatGates } | null, advance = true,
): void {
  at.target.land((step) => {
    if (advance) step.set('gameTime', (prev) => prev + hours);
    if (regen) landRegen(step, at.reads(step.state), (line) => at.port.log(line), hours, regen.thresholdStats, regen.gates);
  });
}

/** Ends the copies the Effect step's expiry ended, on the live ledger and stats, each reversing what it moved. */
function landEffectExpiry<S>(at: TurnLanding<S, TurnLandingEffects>, expiry: TurnEffectStep['expiry'], now: number): void {
  if (!expiry?.ended.length) return;
  const end = expiry.ended.map((copy) => copy.copyId);
  at.target.land((step) => {
    const reads = at.reads(step.state);
    const traitsOf = reads.entityInForceUnder(reads.traitState().ownedTraits ?? {});
    const landed = settleModifiers(
      { ledger: step.state.modifiers, entityStats: step.state.entityStats, now, end }, { effects: at.context.effects, items: at.context.items }, traitsOf,
    );
    step.set('modifiers', landed.ledger);
    step.set('entityStats', landed.entityStats);
    for (const line of effectLog(landed, (text) => at.context.resolvePH(text))) at.port.log(line);
  });
}

/** Starts the cooldowns of the turn's Skill Uses at its end. */
function startCooldowns(target: LandTarget, pending: readonly PendingCooldown[], turnEnd: number): void {
  if (!pending.length) return;
  target.land((step) => step.set('skillCooldowns', (prev) => pending.reduce(
    (held, { hours, ...start }) => withCooldown(held, { ...start, readyAt: turnEnd + hours }), prev,
  )));
}

/** Drops the Skill cooldowns that `now` has reached. */
function landCooldownExpiry(target: LandTarget, now: number): void {
  const held = target.state().skillCooldowns;
  const left = withoutEndedCooldowns(held, now);
  if (left !== held) target.land((step) => step.set('skillCooldowns', left));
}

/**
 * The per-turn settle (Q9, Q19): every owner's traits settle once against `gateStats`, the turn's one stat snapshot,
 * with the items. Null `gateStats` reads the stats as they landed. A settle that moves no trait writes nothing. Its
 * log lines show and the banner stays as it is (Q26); the switch runs it fires land before it resolves.
 */
async function settleTurn<S>(
  at: TurnLanding<S, TurnLandingEffects>, scripts: Pick<TurnScripts<S>, 'runSettleRuns'>, gateStats: GateStats | null, totals: ActionTotals,
): Promise<void> {
  let fired: Parameters<TurnScripts<S>['runSettleRuns']> | null = null;
  at.target.land((step) => {
    const reads = at.reads(step.state);
    const from = reads.traitState();
    const live = reads.gatedWorld();
    const { state } = step;
    const result = settleTraitsWithItems(
      from, { instances: state.itemInstances, runtimeItems: state.runtimeItems, ledger: state.itemEffects, modifiers: state.modifiers, now: settleNow(state), bodies: state.bodies },
      reads.settleWorldOf(gateStats ? { ...live, gateStats } : live),
    );
    if (result.state === from) return;
    // The banner stays as it is (Q26).
    commitSettled(step, reads, at.port, result, from);
    fired = [result.items?.events ?? [], from, result.state, live, totals];
  });
  if (fired) await scripts.runSettleRuns(...(fired as Parameters<TurnScripts<S>['runSettleRuns']>));
}

/** Puts `book` in place on the store. */
const placeFollowers = (target: LandTarget, book: FollowerState) => target.land((step) => applyFollowerState(step, book));

/** The Go taken during the turn, cleared as it is read. */
function takeEarlyGo(target: LandTarget): GameLocation | undefined {
  const { pending, to } = target.state().earlyGo;
  if (pending || to) target.land((step) => step.set('earlyGo', NO_EARLY_GO));
  return to;
}

/** The weather lands, and its Weather Change reports. */
function landWeather<S>(at: TurnLanding<S, TurnLandingEffects>, change: WeatherChange | null, weather: WeatherKind): void {
  at.port.weatherChange(change);
  at.target.land((step) => step.set('weather', weather));
}

/**
 * Lands a clock edit, the Turn Landing's third mode: time passes without a turn. Forward, it runs time with
 * regen, the nightfall rule, character placement at the new minute, Effect and cooldown expiry and settle in full. Backward,
 * a correction (Q6), it moves the clock alone and runs placement, settle and the nightfall rule. Named skips: the During AI Output writes, the Inventory pass, stat deltas, stat code, every script timing,
 * Each Turn Effect ticks (Q12), copy retiming, the stored turn, script memory and pins, the turn's read record,
 * bar deltas, item events, followers' turn moves, the Running Turn's end and the turn snapshot. False when
 * the player left.
 */
export async function landClockEdit<S>(
  input: ClockEditInput, at: TurnLanding<S, TurnLandingEffects>, scripts: Pick<TurnScripts<S>, 'runSettleRuns'>,
): Promise<boolean> {
  const { from, to, calendar, thresholdStats, location } = input;
  const hours = to - from;
  // Ahead of every write, so the expiry below reads the copies held before the edit.
  const effects = effectsNow(at);
  setEffectTime(at, to);
  try {
    passTime(at, hours, hours > 0 ? { thresholdStats, gates: at.context.statGates() } : null);
    // Weather changes only by the nightfall rule (Q8).
    const before = at.target.state().weather;
    const after = afterNightfall(before, isDaylight(to, calendar));
    if (after !== before) {
      landWeather(at, landedWeatherChange({ before, after, from: location, to: location, isOpeningTurn: false, nightfall: true }), after);
    }
    const world = at.reads(at.target.state()).positionWorld(storyMinute(to, calendar), location?.id);
    placeFollowers(at.target, placeAll(input.book, withPlayerAt(world, location?.id)));
    if (hours > 0) {
      landEffectExpiry(at, turnEffectsAt(effects, to).expiry, to);
      landCooldownExpiry(at.target, to);
    }
    if (!at.context.hasLeft()) await settleTurn(at, scripts, null, at.port.startTotals());
  } finally {
    setEffectTime(at, null);
  }
  return !at.context.hasLeft();
}

/** Lands one turn on the store, step by step (Q10c). Null when the player left, or a Stop ended a stat re-roll. */
export async function landTurn<S>(input: LiveLandingInput, at: TurnLanding<S>, scripts: TurnScripts<S>): Promise<TurnLanded | null>;
export async function landTurn<S>(
  input: StatRerollLandingInput<S>, at: TurnLanding<S, StatRerollEffects<S>>, scripts: TurnScripts<S>,
): Promise<TurnLanded | null>;
export async function landTurn<S>(
  input: LiveLandingInput | StatRerollLandingInput<S>, at: TurnLanding<S> | TurnLanding<S, StatRerollEffects<S>>, scripts: TurnScripts<S>,
): Promise<TurnLanded | null> {
  let { commit } = input;
  const { signal, context, entities, allEntities, saved, thresholdStats } = input;
  const { port, target } = at;
  // The re-roll overload is the only one with saved facts, and it takes the re-roll port.
  const reroll = saved ? (at.port as StatRerollEffects<S>) : null;
  const steps = input.mode === 'live' ? LIVE_STEPS : STAT_REROLL_STEPS;
  const stopped = () => at.context.hasLeft() || (!steps.landsAfterStop && signal.aborted);
  const turnReads = at.context.turnReads;
  const patchTurnRead = (patch: Partial<SandboxTurn>) => {
    if (turnReads?.turn) turnReads.turn = { ...turnReads.turn, ...patch };
  };
  const setScriptBook = (book: ScriptBook | null) => {
    if (turnReads) turnReads.book = book;
  };
  const showChoices = (choices: readonly string[]) => target.land((step) => step.set('choices', [...choices]));
  // From here every Effect application starts at the turn's end (R31), retimed once the final end is known (R32).
  const endOf = (landing: TurnCommit) => landing.clock.elapsedHours ?? context.gameTime + landing.turnHours;
  let lastEnd = endOf(commit);
  // A re-roll's clock ends where the turn did, whatever moved the live clock since.
  if (saved) {
    const end = endOf({ ...commit, ...saved.landed });
    target.land((step) => step.set('gameTime', end));
  }
  // Ahead of every write below, so a copy one of them applies neither ends nor ticks this turn (Q21).
  const effects = effectsNow(at);
  setEffectTime(at, lastEnd);
  if (turnReads) turnReads.copiesBefore = effects.ledger ?? NO_MODIFIERS;
  /** Moves the turn's end to that of `landing`, with the copies that started or refreshed at the last one. */
  const moveEnd = (landing: TurnCommit) => {
    const end = endOf(landing);
    setEffectTime(at, end);
    const copies = target.state().modifiers;
    const retimed = retimeCopies(copies, effects.ledger, lastEnd, end, effects.authored);
    if (retimed !== copies) target.land((step) => step.set('modifiers', retimed));
    lastEnd = end;
    return end;
  };

  const holdForScripts = steps.openingSteps && at.context.choicesHeldForScripts();
  const turnSeq = steps.openingSteps ? at.context.turnSeq() : undefined;
  if (steps.openingSteps) {
    if (!holdForScripts) showChoices(commit.turn.choices);
    // The After the AI batch and later runs of the turn read the finished page and its choices.
    patchTurnRead(turnReply(commit.turn));
    // Only ever written on the opening turn; an authored hour was set when the opening was drawn.
    const { openingHour } = commit;
    if (commit.isOpeningTurn && openingHour !== null) target.land((step) => step.set('startHour', openingHour));
  }

  // What the narration's During AI Output scripts wrote lands now, so the After batch starts from it.
  const output: OutputLanding<S> = !saved ? await scripts.landOutputRun()
    : saved.outputWrites.length ? await scripts.landOutputRun({ base: saved.base, writes: saved.outputWrites })
      : { written: saved.base };
  if (stopped()) return null;
  const { written: outputWritten, writes: outputWrites } = output;
  // The reply's advances join those before it, so everything below reads the turn's new length and end.
  const outputWorld = withoutMinutes(output.world);
  if (output.world?.minutes !== undefined) {
    commit = withCodeWrites(commit, { minutes: output.world.minutes }, context);
    moveEnd(commit);
  } else if (output.advanced) {
    // After the AI's own advance adds to the saved hours in place of replacing them.
    commit = { ...commit, clock: { ...commit.clock, advancedHours: commit.turnHours } };
  }
  // The settles from here on read the turn's end.
  if (turnReads) turnReads.clock = lastEnd;
  const afterTriggers = at.context.afterTriggers();
  // The story's item changes land before the stat deltas, which then read their effects (Q53).
  const discovered = commit.discoveries.map((d) => ({ id: d.entity.id, name: d.entity.name }));
  const { start: moveStart, from: moveFrom, applied: moveApplied } = input.entityMove;
  /** The engine's view at the turn's end, `hours` after it began. */
  const endWorld = (hours: number) => at.reads(target.state()).positionWorld(storyMinute(context.gameTime + hours, commit.clock.calendar), moveFrom);
  /** The book the turn's moves start from: on the opening turn, placed again for the hour it measured. */
  const startBook = (book: FollowerState, hours: number) => (commit.isOpeningTurn ? reseatForOpening(book, endWorld(hours)) : book);
  // Whom the player hid as the narration was asked for, which naming does not call over, even once the Hide has ended.
  const callable = entities.filter((entity) => !commit.turn.hiddenEntityIds?.includes(entity.id));
  /** `book` with the characters the prose names called over to `location`. */
  const calledOver = (book: FollowerState, location: GameLocation | null | undefined, world: PositionWorld) =>
    (location && input.prose
      ? selectVisitorAdditions({ prose: input.prose, entities: callable, allEntities, former: input.former, location, book, world })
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
    ? (commit.inventoryOps.length || commit.skillUses ? at.context.inventoryOwnersAt(input.location, discovered, passBook) : [])
    : saved?.owners ?? [];
  // The After batch and item scripts read the Inventory pass's cast at the minute it was placed for (Q218, Q227, Q234).
  setScriptBook({ book: scriptBook, now: endWorld(moveFrom ? commit.turnHours : 0).scene.now });
  const totals = port.startTotals();
  const { sent } = saved?.gates ?? at.context.statGates();
  const { kept: inventoryKept, landed: inventory } = at.context.landInventoryPass(
    commit.inventoryOps, input.location, inventoryOwners, outputWritten, totals, input.told, saved?.gates,
    input.action === undefined ? undefined : { action: input.action, narration: commit.turn.narration },
    saved ? undefined : sent,
  );
  // What the pass landed and validated against, which the turn keeps for its re-roll.
  const inventoryRecord: Pick<AITurnResult, 'inventoryOps' | 'inventoryOwners' | 'inventoryLocationId'> = commit.inventoryOps.length ? {
    inventoryOps: inventoryKept,
    inventoryOwners,
    ...(input.location ? { inventoryLocationId: input.location.id } : {}),
  } : {};
  // The story's Skill Uses land over the item changes, with the outcomes the narrator was told.
  const skillSource: SkillUseSource = saved ? { stored: commit.turn.skillUses ?? [] }
    : { found: [], scene: { present: [] }, ...commit.skillUses, location: input.location, owners: inventoryOwners };
  const skills = ('stored' in skillSource ? skillSource.stored : skillSource.found).length
    ? at.context.landSkillUses(skillSource, inventory?.state ?? outputWritten, totals, sent) : null;
  let outputBase = skills?.landed?.state ?? inventory?.state ?? outputWritten;

  // Stat changes and regen below re-fill the bar deltas; the before box's share is laid straight back.
  target.land((step) => step.set('statDeltas', (prev) => deltasHeld(prev, null, step.state.beforeBoxShare)));

  // Read before the request, which a switch run can end during.
  const { statDeltas } = target.state();
  const answered = steps.statResponseFromCommit || !reroll ? commit.statResponse : await reroll.requestStats(outputBase);
  if (stopped()) return null;
  // After the AI reads what the switch Scripts of the item changes and Skill Uses wrote.
  const switching = at.context.switchRuns();
  let switchMoves: Changes = {};
  if (switching) {
    outputBase = await switching ?? outputBase;
    if (stopped()) return null;
    switchMoves = changesSince(statDeltas.held, target.state().statDeltas.held);
    target.land((step) => step.set('statDeltas', statDeltas));
  }
  // What the turn's Skill Uses already moved, or came to 0 on, does not move again (R51).
  const statResponse = answered && withoutRepeats(answered, joinChanges(input.queuedChanges, skills?.landed?.changes));
  /** The stat changes the turn saves: what lands. */
  const statRecord = statResponse ? { stat_changes: statResponseChanges(statResponse), statAsks: savedStatAsks(statResponse) } : {};

  // One read for the whole landing, the extra hours included, so a render during it moves no tick (Q40).
  const gates = steps.liveStatGates || !saved ? at.context.statGates() : saved.gates;
  const regen = { thresholdStats, gates };
  // The batch assembles here, from the stats before the regen tick, and folds the tick in itself (Q12). Stat code
  // runs inside and is awaited after time passes, so the snapshot holds its writes. A turn with no stat response
  // still runs code, over zero asks.
  const statCode = statResponse
    ? scripts.applyStatChanges(statResponse, commit.clock, outputBase, afterTriggers, thresholdStats, gates)
    : scripts.runStatCode(commit.clock, outputBase, afterTriggers, thresholdStats, gates);
  // The stat changes replace the bars' chips, so the switch Scripts' own join them after.
  if (Object.keys(switchMoves).length) target.land((step) => step.set('statDeltas', (prev) => deltasAdded(prev, null, switchMoves)));

  // Advance the clock by what this turn actually took (the flat hour when unmeasured).
  passTime(at, commit.turnHours, regen, steps.advanceClock);

  const run = await statCode;
  if (stopped()) return null;

  // The output and After the AI code writes beat the passes too, so the stored turn waits for them.
  const playerChanges = saved?.playerChanges;
  // A turn saved before the record keeps its memory.
  const makesMemory = !saved || playerChanges !== undefined;
  // The last weather set wins, and a nested run's is in no batch's writes.
  const lastWeather = turnReads?.weather;
  const ran = mergeWorldWrites(mergeWorldWrites(outputWorld, run?.world), lastWeather ? { weather: lastWeather } : undefined);
  const coded = makesMemory ? withCodeWrites(commit, ran, context) : commit;
  const final = steps.codeHours || !saved ? coded : { ...coded, ...saved.landed };
  // The scripts' list replaces the AI's once the batch lands, and the turn keeps both (Q7, Q18). A Stop during
  // a held batch keeps the AI's own list (Q30).
  const scriptedChoices = holdForScripts && signal.aborted ? undefined : run?.choices;
  if (scriptedChoices) patchTurnRead({ choices: scriptedChoices });
  // What a stat re-roll changes on the stored turn.
  let rerolled: Partial<AITurnResult> = statRecord;
  if (!steps.liveChoices) {
    // With choices off, no script wrote.
    if (at.context.choicesEnabled() && (scriptedChoices || commit.turn.aiChoices)) {
      const patch = choicesPatch(commit.turn.choices, scriptedChoices);
      showChoices(patch.choices);
      rerolled = { ...rerolled, ...patch };
    }
  } else if (at.context.turnSeq() === turnSeq) {
    // Held choices show once, with the input box unlocking behind them.
    if (holdForScripts) {
      showChoices(scriptedChoices ?? commit.turn.choices);
      port.releaseHeldChoices(!signal.aborted);
    } else if (scriptedChoices) showChoices(scriptedChoices);
  }
  const storedTurn: AITurnResult = {
    ...final.turn, ...choicesPatch(final.turn.choices, scriptedChoices), ...inventoryRecord,
    // The commit saved the reply as it came; rewrite it only when something was dropped.
    ...(statResponse !== answered ? statRecord : {}),
    ...(skills?.kept.length ? { skillUses: skills.kept } : {}),
    ...(final.turnHours !== commit.turnHours ? { timeDeltaBeforeCode: commit.turnHours } : {}),
    ...(moveFrom !== undefined && moveFrom !== final.turn.locationId ? { startLocationId: moveFrom } : {}),
    ...(input.location && input.location.id !== final.turn.locationId ? { scriptLocationId: input.location.id } : {}),
    ...(outputWrites?.length ? { outputWrites: [...outputWrites] } : {}),
  };
  if (steps.clearMoveOffer && commit.suggestedLocation && !final.suggestedLocation) port.clearMoveOffer();
  // Regen already ticked at the commit's hours: a longer code duration ticks the extra, a shorter one ticks none.
  const extraHours = final.turnHours - commit.turnHours;
  if (extraHours > 0) passTime(at, extraHours, regen, steps.advanceClock);
  else if (extraHours < 0 && steps.advanceClock) passTime(at, extraHours, null);
  const turnEnd = moveEnd(final);

  const codeTarget = steps.codeMove && final.codeMove && final.codeMove !== input.location?.id ? input.locations.find((loc) => loc.id === final.codeMove) : undefined;
  if (codeTarget) {
    // The weather step below reports this move's Weather Change with the turn's weather.
    target.land((step) => movePlayer(step, () => at.reads(step.state), codeTarget));
    port.log(i18n.t(($) => $.play.gameView.log.movedTo, { location: codeTarget.name }));
  }
  // A Go taken before this point is the turn's move, so "come along" joins it below.
  const earlyGo = steps.earlyGo ? takeEarlyGo(target) : undefined;
  const location = codeTarget ?? earlyGo ?? input.location;
  // The move up to here already reported its own Weather Change, so this one compares from where the code move started.
  if (steps.worldWeather && final.weather !== null) {
    const change = landedWeatherChange({
      before: target.state().weather, after: final.weather, from: earlyGo ?? input.location, to: location,
      isOpeningTurn: commit.isOpeningTurn, nightfall: final.nightfall,
    });
    landWeather(at, change, final.weather);
  }
  // From here every settle and run reads the state's weather and clock. A stat re-roll's state holds the turn's own.
  if (turnReads) {
    turnReads.clock = null;
    turnReads.copiesBefore = null;
    turnReads.weather = null;
    turnReads.weatherLanded = true;
  }
  // The commit settled the weather of every run so far, so none of it lands again after the turn.
  if (target.state().heldWrites?.weather) target.land((step) => step.set('heldWrites', withoutWeather));
  const memory = makesMemory ? final.codeWrites : null;
  const meets = memory?.entities?.flatMap((write) => (write.kind === 'meet' ? [write.entity] : [])) ?? [];
  let newlyMet: string[] = [];
  if (meets.length) {
    const met = new Set(target.state().metEntities);
    newlyMet = [...new Set(meets)].filter((id) => !met.has(id));
    target.land((step) => step.set('metEntities', (prev) => withMet(prev, meets)));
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
    placeFollowers(target, afterMoves);
    const bookDifference = scriptBookDifference(scriptBook, afterMoves);
    if (bookDifference) storedTurn.scriptBook = bookDifference;
  }

  const remade = playerChanges && remadeMemory(commit.turn.scriptMemory, memory, newlyMet, playerChanges, final.turn.turnId);
  const { pins, namedWrites } = remade ?? { pins: memory?.pins, namedWrites: memory?.namedWrites };
  const scriptMemory = remade ? remade.record : turnScriptMemory(memory, mergeWorldWrites(input.onCallWorld, outputWorld), newlyMet);
  if (remade) {
    rerolled = { ...rerolled, codeMemory: final.turn.codeMemory, codeDiaries: final.turn.codeDiaries, characterIds: final.turn.characterIds, scriptMemory };
  }
  target.land((step) => step.set('fullMessageHistory', (prev) => (steps.writeWholeTurn
    ? withLatestTurnStored(prev, { ...storedTurn, scriptMemory })
    : withLatestTurnPatched(prev, {
      ...rerolled,
      // A diary pass can have landed with an id while the re-roll ran.
      ...(rerolled.characterIds && { characterIds: { ...parseTurnContent(prev.at(-1)?.content ?? '')?.characterIds, ...rerolled.characterIds } }),
      scriptBook: saved?.bookDifference,
    }))));
  // Pins become notes anchored after this turn, so they leave with it.
  const committedTurnId = final.turn.turnId;
  const memoryWrites = (remade ?? memory)?.memoryWrites ?? [];
  target.land((step) => {
    const anchor = step.state.fullMessageHistory.length;
    const deleted = deletedMemoryIds(step.state.turnTextEdits);
    if (committedTurnId && pins?.length) {
      // A re-roll's reset took the turn's earlier pins, so its own join the ones the player kept.
      step.set('memoryNotes', (prev) => (reroll ? addScriptPins : withScriptPins)(prev, committedTurnId, pins, anchor));
    }
    if (committedTurnId && namedWrites?.length) {
      step.set('memoryNotes', (prev) => (reroll ? addNamedWrites : withNamedWrites)(prev, deleted, committedTurnId, namedWrites, anchor));
    }
    if (makesMemory) landMemoryVerbs(step, memoryWrites);
  });

  // Characters this turn discovered, anchored to its location and turn so they roll back with it.
  if (steps.discoveries && final.discoveries.length > 0) {
    // Guarded against a double-add (variant-aware name match) by a visitor added moments ago.
    target.land((step) => step.set('discoveredEntities', (prev) => {
      const additions = final.discoveries.filter((d) => !prev.some((p) => sameCharacterName(p.entity.name, d.entity.name)));
      return additions.length ? [...prev, ...additions] : prev;
    }));
  }

  // The Effect step over the landed turn, its moves included, as a re-roll finds it: expiry, then Each Turn.
  const effectStep = turnEffectsAt(effects, turnEnd);
  landEffectExpiry(at, effectStep.expiry, turnEnd);
  startCooldowns(target, skills?.cooldowns ?? [], turnEnd);
  landCooldownExpiry(target, turnEnd);
  // The Each Turn scripts land over the state the steps above left, pins included (Q26, Q34, Q37).
  await scripts.runEffectTicks(effectStep.ticks, final.turnHours, turnEnd, totals);
  if (stopped()) return null;
  await settleTurn(at, scripts, run?.gateStats ?? null, totals);
  if (stopped()) return null;
  // The pass's item scripts run over the committed turn, and the snapshot holds their writes.
  await scripts.runItemEvents([...inventory?.events ?? [], ...skills?.landed?.events ?? []], totals);
  if (stopped()) return null;
  await scripts.runSkillUses(skills?.kept ?? [], totals);
  if (stopped()) return null;
  // The end-of-turn placement is live for every later run.
  setScriptBook(null);
  port.armSnapshot();
  // The turn committed, so its runs' writes stand.
  if (steps.endTurnLanded) port.turnLanded();
  return { final, location };
}
