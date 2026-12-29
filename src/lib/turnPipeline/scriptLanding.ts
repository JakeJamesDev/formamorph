/**
 * The Script Landing (ADR-0020): builds what one Script Chain run reads from one playthrough read, runs it and
 * lands what it leaves through the view's effects port.
 */
import { changesSince, deltasAdded } from '@/lib/statDeltaState';
import { bodyPicksInPlay, hasBrokenEquip, settleInventory, type InventoryWorld } from '@/lib/inventory';
import type { InventorySettleWorld } from '@/lib/inventory/settle';
import {
  changedAnyStat, overlayStatCodeResult, runStatCodeTurn, splitOwnerTurns, stateInventory, withoutBodies, withoutInventory, withPinWrites,
  type ActionTotals, type ReplayedTrigger, type InventoryStep, type SandboxState, type ScriptTrigger, type StatCodeTraitResult, type StatCodeTurn,
  type StatCodeTurnResult,
} from '@/lib/statCodeTurn';
import { entityCodeTurns, withOwnerCodeResults, type statOwnerEntities } from '@/lib/entityStats';
import { readsTurnStart, type RunTiming } from '@/lib/statCodeTiming';
import { savedTraits } from '@/lib/statCodeTraits';
import { pendingLossOf, type LatestValues, type LatestWrites } from '@/lib/gateWorld';
import { gateStatsOf, traitGateInput, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import { activeStatEnabled, refreshChosenTraits, refreshSavedStats } from '@/lib/traitEffects';
import { appliedStatDeltas, applyRegen, sumDeltas } from '@/lib/statChanges';
import { starvationLoss, type PlayedSideStats } from '@/lib/starvation';
import type { OwnerId } from '@/lib/scope';
import { resolveStatNames, resolveStatText } from '@/lib/resolveWorldNames';
import { shownGenerics } from '@/lib/entityPlaces';
import { sandboxMediaOf } from '@/lib/sandboxMedia';
import { personaEntityId, withMediaWrites } from '@/lib/mediaOverrides';
import { withLoreWrites } from '@/lib/loreToggles';
import { allowedWeatherKinds } from '@/lib/weather';
import { FLAT_HOURS_PER_TURN } from '@/lib/gameClock';
import type { PinSet } from '@/lib/ownedTraitsInPlay';
import { runRowKeys } from '@/lib/worldScripts';
import { baseWritesOf, withoutEffects } from '@/lib/worldWrites';
import { withOptionWrites } from '@/lib/worldOptions';
import type { GateStats } from '@/lib/traitGates';
import { silentPrompts, type ScriptPromptHost } from '@/lib/scriptPrompts';
import { replayOutputRun } from '@/lib/outputRun';
import { markLanding } from '@/lib/devScriptSlices';
import { reportChainFailure } from '@/lib/chainFailure';
import type { StatClock, WorldWrites } from '@/lib/statCodeExecutor';
import type { LiveSnapshot } from '@/lib/globalSaveFields';
import type { PlayState } from '@/lib/playReads';
import { landEffectWrites, landInventoryWrites, settleBodyWrites, type BetweenTurnsContext, type BetweenTurnsEffects } from './scriptLandingBetweenTurns';
import { applyScriptOps, landStatEvents, worldHolding } from './scriptOps';

export { worldHolding };
import type { LandStep } from './landTarget';
import { carryClock, carryWeather } from './runningTurn';
import type { ChainControls, LandingStops, LandReads, PlayEffects, PlayLanding } from './playEffects';
import { chainedTurn, holdingActions } from './landingChain';
import { entityStatLive, type TurnStatGates } from '@/lib/statGates';
import type {
  BodyRuntime, CodePins, Connection, Effect, Entity, EntityStatValues, GameLocation, Item, ItemEffectLedger, ItemInstance,
  MediaOverrides, ModifierLedger, OwnedTraitStates, PersonaRef, PlayerStat, RuntimeItem, Skill, SkillCooldowns, Trait, WeatherKind, WorldOptionValues,
} from '@/types';
import type { PinState } from '@/lib/statCodePlaceholders';

/** The pre-turn state a run reads its pins, lore, media and traits from, in place of the live ones. */
export type PreTurnCodeState = Pick<
  LiveSnapshot, 'codePins' | 'loreToggles' | 'mediaOverrides' | 'globalTraits' | 'disabledTraitIds' | 'appliedTraitValues' | 'cascadeOffTraitIds' | 'ownedTraits'
  | 'entityStats'
>;

/** What one stat-code run left, in the shapes state holds. */
export type TurnCodeState = Pick<LiveSnapshot, 'globalStats'> & PreTurnCodeState;

/** The Item Instances, effects and Bodies a run reads. */
export interface HeldItems {
  instances: readonly ItemInstance[];
  effects: ItemEffectLedger;
  /** The Modifier copies each holder holds. */
  modifierCopies: ModifierLedger;
  bodies: BodyRuntime;
}

/** `instances`, the effect `ledger`, the Modifier copies and `bodies` of a state or a settle, as the run reads them. */
export const heldItemsOf = ({ instances, ledger, modifiers, bodies }: {
  instances: readonly ItemInstance[]; ledger: ItemEffectLedger; modifiers?: ModifierLedger; bodies: BodyRuntime;
}): HeldItems => ({ instances, effects: ledger, modifierCopies: modifiers ?? {}, bodies });

/** Where a playthrough read comes from: the live playthrough, a pre-turn state, or live state passed as the base. */
export type ReadSource = 'live' | 'preTurn' | 'liveBase';

/** What a run reads in place of the live values; an absent one reads live. */
export interface RunReads {
  /** Names the read's source. Absent ⇒ `live`. */
  source?: ReadSource;
  /** A quiet replay's Item Instances, effects and Bodies. */
  items?: HeldItems;
  /** The turn's Stat Enabled gates (Q36). */
  gates?: TurnStatGates;
  /** The World Option values a replayed run reads: those the runs before it left (Q8). */
  optionValues?: WorldOptionValues;
  /** The place a replayed run's pins read. */
  pinsAt?: string;
}

/** What a quiet replay's run reads in place of the live state, which already holds the turn it replays. */
export interface QuietReplay {
  items: HeldItems;
  base: TurnCodeState | null;
  optionValues?: WorldOptionValues;
}

/** `traits` in the shape a code run hands on, with the pins and lore of `pins`. */
export const codeStateOf = (traits: TraitRuntimeState, pins: Pick<PreTurnCodeState, 'codePins' | 'loreToggles' | 'mediaOverrides'>): TurnCodeState => ({
  codePins: pins.codePins, loreToggles: pins.loreToggles, mediaOverrides: pins.mediaOverrides,
  globalStats: traits.stats, globalTraits: traits.traits, disabledTraitIds: traits.disabledTraitIds,
  appliedTraitValues: traits.appliedValues, cascadeOffTraitIds: traits.cascadeOffTraitIds,
  ownedTraits: traits.ownedTraits, entityStats: traits.entityStats,
});

/** `base`'s fields over `live`; `traits` are the world's, which chosen traits refresh from. */
export function codeStateOver(base: TurnCodeState | null, live: TraitRuntimeState, traits: Trait[]): TraitRuntimeState {
  if (!base) return live;
  return {
    stats: base.globalStats ?? live.stats,
    traits: base.globalTraits ? refreshChosenTraits(base.globalTraits, traits) : live.traits,
    disabledTraitIds: base.disabledTraitIds ?? live.disabledTraitIds,
    appliedValues: base.appliedTraitValues ?? live.appliedValues,
    cascadeOffTraitIds: base.cascadeOffTraitIds ?? live.cascadeOffTraitIds,
    ownedTraits: base.ownedTraits ?? live.ownedTraits,
    entityStats: base.entityStats ?? live.entityStats,
  };
}

/** The live pin and trait state, as the view's ref holds it. */
export interface LiveCodeState {
  codePins: CodePins;
  loreToggles: NonNullable<LiveSnapshot['loreToggles']>;
  mediaOverrides: NonNullable<LiveSnapshot['mediaOverrides']>;
  /** The resolved world pins. */
  pins: Record<string, string>;
  chosenTraits: Trait[];
  disabledTraitIds: string[];
  appliedTraitValues: NonNullable<LiveSnapshot['appliedTraitValues']>;
  cascadeOffTraitIds: NonNullable<LiveSnapshot['cascadeOffTraitIds']>;
  ownedTraits: OwnedTraitStates;
  statTraits: Trait[];
}

/** The pin-carrying state `pinsFor` reads in place of the live one. */
export interface PinOver {
  traits?: Trait[];
  disabledTraitIds?: string[];
  ownedTraits?: OwnedTraitStates;
  stats?: PlayerStat[];
  entityStats?: Readonly<Record<string, readonly PlayerStat[]>>;
  locationId?: string;
  optionValues?: WorldOptionValues;
}

/** What a script's inventory operations read: a render's world and, at the call, the live state. */
export interface InventoryOpsReads {
  /** The authored slice inventory operations read. */
  world: InventoryWorld;
  items: readonly Item[];
  effects: readonly Effect[] | undefined;
  persona: PersonaRef | undefined;
  gameTime: number;
  gatedWorld: () => TraitWorld;
  settleWorldOf: (world: TraitWorld) => InventorySettleWorld;
  liveTraits: () => TraitRuntimeState;
  liveItems: () => HeldItems;
  liveRuntimeItems: () => readonly RuntimeItem[];
}

/** What the inventory step reads at each write: the latest render's world and the live state then. */
export interface InventoryReads extends InventoryOpsReads {
  /** The world's traits, which chosen traits refresh from. */
  traits: Trait[];
  /** The story time an Effect application starts at, when set. */
  effectTime: () => number | null;
}

/**
 * One playthrough read: every value a run's assembly reads. Live-only reads have no pre-turn form and read
 * the live playthrough whatever the source. The read-point table in the spec names each field's read point.
 */
export interface PlaythroughRead extends RunReads {
  source: ReadSource;
  /** What the run before left, or the pre-turn state. Present ⇒ the run's pins, lore, media and traits read it. */
  base?: PreTurnCodeState;
  /** The world the run's traits hold under, when its render has not committed yet. Absent ⇒ `gatedWorld()`. */
  worldOverride?: TraitWorld;
  /** The live stat Enabled map. */
  statEnabled: Record<string, boolean>;
  /** The live entity stats, which a run with no base reads as `previous`. */
  entityStats: EntityStatValues;
  /** The live pin and trait state, which a run with no base reads. */
  code: LiveCodeState;
  /** Unread when `items` is set. */
  liveItems: HeldItems;
  /** Live-only: the live trait state the Body picks read. */
  traitState: TraitRuntimeState;
  /** Live-only: where the running turn stands, else the live location. */
  location: GameLocation | null;
  /** The turn's latest weather, else the live one. */
  weather: WeatherKind;
  /** Live-only: who the run reads as in scene. */
  inSceneIds: string[];
  /** Live-only: who the player has met. */
  metIds: string[];
  /** Live-only: the turn's memory list, else the live one. */
  memories: SandboxState['memories'];
  /** Live-only (Q16): the player's Notes. */
  notes: SandboxState['notes'];
  /** Live-only: the turn in progress, else the between-turns read. */
  turn: SandboxState['turn'];
  /** Live-only: the playthrough's opening. */
  opening: SandboxState['opening'];
  /** Live-only: the places the run reads. */
  places: Pick<SandboxState, 'positions' | 'genericPositions' | 'hides' | 'followers' | 'waiting' | 'routineNow'>;
  /** Live-only: the generic states the media read. */
  generics: Parameters<typeof sandboxMediaOf>[0]['generics'];
  /** The Effect Copies held as the turn's landing began. Absent ⇒ no landing runs. */
  copiesBefore?: ModifierLedger;
  /** The Skill cooldowns that run. */
  skillCooldowns: SkillCooldowns;
  /** The runtime characters in play; a replay's are those the turn started with (Q15). */
  discovered: Entity[];
  /** Live-only: the render's World Option values, which decide whether text reads the render's pins. */
  worldOptionValues: WorldOptionValues;
  /** Set by a replay (Q28): text resolves under the pins the run starts with, not the render's. A live run with a base does so unset (Q35). */
  textAtBase?: true;
  /** Live-only: who the player is. */
  persona: PersonaRef | undefined;
  /** The Option values a run with none passed reads. */
  optionsNow: () => WorldOptionValues;
  /** Live-only: the world the live traits hold under, which entity in-force reads (Turn Landing Q40, Q47). */
  gatedWorld: () => TraitWorld;
  // The render's functions below read the values they are passed; the text resolvers are live-only.
  pinsFor: (codePins: CodePins, over?: PinOver) => PinSet;
  inForceOn: (
    held: Pick<TraitRuntimeState, 'ownedTraits'> & { acquired: readonly Trait[]; disabledTraitIds: readonly string[] },
    entityStats?: EntityStatValues, values?: LatestValues,
  ) => Trait[];
  entityInForceUnder: (owned: OwnedTraitStates, world?: TraitWorld) => (ownerId: string) => Trait[];
  entityOwnersOf: (values: EntityStatValues, world?: TraitWorld) => Parameters<typeof entityCodeTurns>[0];
  libraryIn: (world: TraitWorld) => readonly Entity[];
  resolvePH: (text: string) => string;
  resolveFor: (pins: Record<string, string>, text: string) => string;
  resolveEntityText: (entity: Entity, text: string) => string;
  resolveEntityFor: (pins: PinSet, entity: Entity, text: string) => string;
  resolveTraitText: (trait: Trait, text: string) => string;
  prompts: (timing: RunTiming) => ScriptPromptHost;
  /** Read at each inventory write. Null ⇒ the step with no settle. */
  inventoryAt: () => InventoryReads | null;
}

/** The derived reads a run's assembly takes over one state. */
export interface AssemblyReads extends LandReads, Pick<PlaythroughRead, 'inForceOn' | 'entityInForceUnder' | 'entityOwnersOf' | 'libraryIn'> {
  statEnabled(): Record<string, boolean>;
  chosenTraits(): Trait[];
  statTraits(): Trait[];
  metIds(): string[];
  optionValues(): WorldOptionValues;
  weather(): WeatherKind;
}

/** What a run reads that is no pure read of the store yet: pins, presence, places, the turn and the prompt host. */
export interface ViewReads extends Pick<
  PlaythroughRead,
  'location' | 'inSceneIds' | 'memories' | 'notes' | 'turn' | 'opening' | 'places' | 'generics' | 'copiesBefore' | 'discovered'
  | 'pinsFor' | 'resolvePH' | 'resolveFor' | 'resolveEntityText' | 'resolveEntityFor' | 'resolveTraitText' | 'prompts'
> {
  /** The world pins the state's Code Pins resolve to. */
  pins: Record<string, string>;
}

/** What one read sets apart from the state. */
export type ReadOver = RunReads & Pick<PlaythroughRead, 'base' | 'worldOverride'>;

/** One playthrough read over `state`: its values through `reads`, the rest from `view`. Play and the Test Bench
 *  build their runs' reads here. `effectTime` is the story time an Effect application starts at, when set. */
export function playthroughReadOf(
  state: PlayState, reads: AssemblyReads, view: ViewReads, over: ReadOver, effectTime: () => number | null,
): PlaythroughRead {
  const { pins, ...seen } = view;
  return {
    ...over,
    source: over.source ?? 'live',
    statEnabled: reads.statEnabled(), entityStats: state.entityStats,
    code: {
      codePins: state.codePins, loreToggles: state.loreToggles, mediaOverrides: state.mediaOverrides, pins, chosenTraits: reads.chosenTraits(),
      disabledTraitIds: state.disabledTraitIds, appliedTraitValues: state.appliedTraitValues, cascadeOffTraitIds: state.cascadeOffTraitIds,
      ownedTraits: state.ownedTraits, statTraits: reads.statTraits(),
    },
    liveItems: reads.liveItems(), traitState: reads.traitState(),
    skillCooldowns: state.skillCooldowns, weather: reads.weather(), metIds: reads.metIds(), worldOptionValues: state.worldOptionValues, persona: state.personaRef,
    ...seen,
    optionsNow: () => reads.optionValues(),
    gatedWorld: () => reads.gatedWorld(),
    inForceOn: reads.inForceOn, entityInForceUnder: reads.entityInForceUnder, entityOwnersOf: reads.entityOwnersOf, libraryIn: reads.libraryIn,
    inventoryAt: () => reads.inventoryReads(effectTime),
  };
}

/** The authored data a run reads, apart from the runtime read. */
export interface AuthoredData {
  traits: Trait[];
  stats: Parameters<typeof refreshSavedStats>[1];
  statEntities: ReturnType<typeof statOwnerEntities>;
  entities: { world: Entity[]; library: Entity[] };
  scripts: StatCodeTurn['worldScripts'];
  scriptTab: Parameters<typeof runRowKeys>[0];
  placeholders: NonNullable<SandboxState['placeholders']>;
  locations: GameLocation[];
  connections: Connection[];
  mediaList: Parameters<typeof sandboxMediaOf>[0]['list'];
  music: unknown;
  weather: Parameters<typeof allowedWeatherKinds>[0];
  items: Item[];
  slots: SandboxState['slots'];
  effects: Effect[] | undefined;
  skills: Skill[] | undefined;
  currencies: NonNullable<SandboxState['money']>['currencies'];
  placements: NonNullable<SandboxState['money']>['placements'];
  inventoryWorld: InventoryWorld;
}

/** One run's turn input: the stats before and after the asks, the asks and the clock. */
export interface ScriptRunInput {
  before: PlayerStat[];
  afterAsks: PlayerStat[];
  asks: StatCodeTurn['asks'];
  clock: StatClock;
  timing: RunTiming;
  /** World Tool calls that run ahead of the timing's scripts. */
  triggers?: readonly ScriptTrigger[];
  /** The entities' values after this turn's AI asks, and the asks, by owner. */
  entityTurn?: { values: EntityStatValues; asks: Record<string, StatCodeTurn['asks']> };
  /** The played side's pre-turn stats the regen tick's starvation check reads. Absent ⇒ no penalty lands beside the run. */
  thresholdStats?: PlayedSideStats;
}

/** What one run's assembly built: the run's turn, what it left, and the reads the landing closures share. */
export interface ScriptAssembly {
  turn: StatCodeTurn;
  /** What the run left, in the shapes state holds, with nothing landed; null when it changed nothing. */
  writtenBy: (result: StatCodeTurnResult) => TurnCodeState | null;
  stats: PlayerStat[];
  held: ReturnType<typeof savedTraits>;
  inForce: Trait[];
  basePins: CodePins;
  baseLore: NonNullable<LiveSnapshot['loreToggles']>;
  baseMedia: NonNullable<LiveSnapshot['mediaOverrides']>;
  entityBase: EntityStatValues;
  entityPrevious: EntityStatValues;
  world: TraitWorld;
  ownersUnder: (owned: OwnedTraitStates) => (ownerId: string) => Trait[];
  /** The world's traits, which chosen traits refresh from. */
  traits: Trait[];
  /** Resolves a name as the player reads it. */
  resolvePH: (text: string) => string;
  timing: RunTiming;
}


/** A run's inventory step over the Item Instances it started `from`; `written` reads what the run has left so far. */
export function scriptInventoryStep(
  at: InventoryReads, from: readonly ItemInstance[], written: (so: StatCodeTurnResult) => TurnCodeState | null, replay?: QuietReplay,
  statsOf?: (so: StatCodeTurnResult) => Pick<TraitRuntimeState, 'stats' | 'entityStats'>,
): Pick<InventoryStep, 'apply' | 'settle'> {
  // Gates read the chain's own stats, which hold the run's asks and regen.
  const chainTraits = (so: StatCodeTurnResult) => ({
    ...codeStateOver(written(so) ?? replay?.base ?? null, at.liveTraits(), at.traits), ...statsOf?.(so),
  });
  const held = () => replay?.items ?? at.liveItems();
  return {
    apply: (instances, ops, so, gate) => applyScriptOps(
      at, instances, ops, so && chainTraits(so), replay, so && baseWritesOf(so.worldWrites), gate,
    ),
    // Each write's automatic unequips fire one level below it, settled over what the runs so far left. The
    // chain's Body writes count, and the commit writes their log line.
    // The chain settles and logs the traits itself.
    settle: (instances, itemUses, so, gate, requirementsOnly) => {
      const { bodies: heldBodies, effects, modifierCopies: copies } = held();
      const state = {
        instances, runtimeItems: at.liveRuntimeItems(), previous: from, traits: chainTraits(so), ledger: effects, modifiers: copies, itemUses, now: at.effectTime() ?? at.gameTime,
        bodies: { ...heldBodies, base: { ...heldBodies.base, ...baseWritesOf(so.worldWrites) } },
      };
      const world = { ...at.settleWorldOf(gate), quietGateSwitches: true, keepMisfits: requirementsOnly };
      // This settle follows every Script that moves a Gate's value, so it runs in full only with something to take off.
      // After an item write or use, the stats still hold effects the settle would move, so the check can't read them.
      const asHeld = instances === held().instances && !itemUses.length;
      if (requirementsOnly && asHeld && !hasBrokenEquip(state, world)) return { instances, events: [], log: [] };
      const settled = settleInventory(state, world);
      // The other lines are the grants' and effects', which the commit writes.
      return requirementsOnly ? { ...settled, log: settled.unequipLog } : settled;
    },
  };
}

/** Builds one run's sandbox state, turn and inventory step from `read`. Builds nothing that lands. */
export function assembleScriptRun(world: AuthoredData, read: PlaythroughRead, input: ScriptRunInput): ScriptAssembly {
  const { before, afterAsks, asks, clock, timing, triggers, entityTurn, thresholdStats } = input;
  const { base: preTurn, worldOverride: traitWorld, items, gates, optionValues, pinsAt } = read;
  const enabled = gates ? activeStatEnabled(afterAsks, gates.player) : read.statEnabled;
  // The start scripts, the Before the AI runs and the output scripts run at the turn's start, so there is no regen
  // yet to fold in.
  const tick = readsTurnStart(timing) ? null
    : applyRegen(afterAsks, clock.deltaHours ?? FLAT_HOURS_PER_TURN, enabled);
  const regenApplied = tick?.applied ?? {};
  // A save runs the world's current stat code, not the copy frozen in the save. Descriptions resolve
  // for the run; names do not — code reaches a stat by its code name, which the turn derives from the
  // authored name, so a chip in a name reads the same in every playthrough.
  const regenStats = tick ? [...tick.stats] : afterAsks;
  // Every entity in the playthrough runs beside the player, over the same tick, each over its own asks.
  const entityPrevious = preTurn ? preTurn.entityStats ?? {} : read.entityStats;
  const entityBase = entityTurn?.values ?? entityPrevious;
  const latest: LatestValues = { optionValues, weather: read.weather, clock };
  const heldWorld = worldHolding(traitWorld ?? read.gatedWorld(), items, latest);
  const runWorld = { ...heldWorld, ...(gates && { statGatesOff: gates.sent }) };
  const itemsNow = items ?? read.liveItems;
  // The same slice the player's checkbox switches, so a code switch is that switch.
  const live = read.code;
  const held = preTurn ? savedTraits(preTurn, world.traits)
    : {
      acquired: live.chosenTraits, disabledTraitIds: live.disabledTraitIds, appliedValues: live.appliedTraitValues,
      cascadeOffTraitIds: live.cascadeOffTraitIds, ownedTraits: live.ownedTraits,
    };
  const inForce = preTurn ? read.inForceOn(held, entityBase, latest) : live.statTraits;
  const basePins = preTurn ? preTurn.codePins ?? {} : live.codePins;
  const baseLore = preTurn ? preTurn.loreToggles ?? {} : live.loreToggles;
  const baseMedia = preTurn ? preTurn.mediaOverrides ?? {} : live.mediaOverrides;
  // The run's stat text resolves under the pins its `placeholders` read, so the two agree.
  const runPins = preTurn ? read.pinsFor(basePins, { locationId: pinsAt, optionValues }).world : live.pins;
  const runOptions = optionValues ?? read.optionsNow();
  const ownersUnder = (owned: OwnedTraitStates) => read.entityInForceUnder(
    // The live world reads the turn's latest values itself; a quiet replay's holds the turn it replays.
    owned, worldHolding(read.gatedWorld(), undefined, items ? latest : { optionValues }),
  );
  const resolveRun = (text: string) => read.resolveFor(runPins, text);
  const stats = resolveStatText(refreshSavedStats(regenStats, world.stats), resolveRun);
  // `previous` reads its bands under the pins the turn started with: its own stats' bands, traits and code pins.
  const startSet = read.pinsFor(basePins, {
    traits: [...held.acquired], disabledTraitIds: [...held.disabledTraitIds], ownedTraits: held.ownedTraits, stats: before,
    entityStats: entityBase, locationId: pinsAt, optionValues,
  });
  const startPins = startSet.world;
  // Text reads the render's own pins, as `resolvePH` does, under the run's Options. A replay's, and a live run's with a
  // base, read the start pins: the render can lag what the turn's earlier runs left (Q34, Q35).
  const textPins = read.textAtBase || (read.source === 'live' && read.base) ? startSet
    : runOptions === read.worldOptionValues ? null : read.pinsFor(live.codePins, { optionValues: runOptions });
  const resolveStart = (text: string) => read.resolveFor(startPins, text);
  const ownerRows = entityCodeTurns(
    read.entityOwnersOf(entityBase, runWorld), readsTurnStart(timing) ? null : clock.deltaHours ?? FLAT_HOURS_PER_TURN,
    (ownerId, ticked) => resolveStatText(
      refreshSavedStats(ticked, world.statEntities.find((e) => e.id === ownerId)?.stats ?? []), resolveRun,
    ),
    // An owner with no turn-start stats reads its base as `previous`, as entityCodeTurns does.
    {
      previous: Object.fromEntries(Object.entries({ ...entityBase, ...entityPrevious })
        .map(([ownerId, ownerStats]) => [ownerId, resolveStatText(ownerStats, resolveStart)])),
      asks: entityTurn?.asks,
    },
  );
  // The starvation penalty the regen tick lands beside this run, so the run's stat snapshot holds it.
  // An owner reads the turn's sent gates, as the regen tick's penalty does.
  const statLive = (owner: OwnerId, statId: string) => (owner === null ? enabled[statId] !== false
    : gates ? entityStatLive(gates, owner, statId)
    : ownerRows.find((row) => row.id === owner)?.enabled[statId] !== false);
  const starving = tick && thresholdStats
    ? starvationLoss(thresholdStats, statLive, clock.deltaHours ?? FLAT_HOURS_PER_TURN)
    : null;
  const here = read.location;
  const { owners, ownerTurns } = splitOwnerTurns(ownerRows);
  const pendingLoss = starving ? pendingLossOf(
    starving.owner === null ? { [starving.statId]: starving.loss } : undefined,
    starving.owner === null ? undefined : { [starving.owner]: { [starving.statId]: starving.loss } },
    { stats, owners },
  ) : undefined;
  // The Gate World every Script's gates read, which the chain moves after each one.
  const gateWorld: TraitWorld = { ...runWorld, itemInstances: itemsNow.instances, ...(pendingLoss && { pendingLoss }) };
  const scriptWeather = { current: read.weather, allowed: allowedWeatherKinds(world.weather) };
  const generics = read.generics && shownGenerics({ generics: read.generics, hides: read.places.hides ?? {} });
  /** The media a run reads, its rules over `gate` and what the run holds. */
  const mediaOver = (gate: TraitWorld, holding: Omit<PinState, 'codePins'>, overrides: MediaOverrides | undefined) => sandboxMediaOf({
    list: world.mediaList, overrides, entities: world.entities.world,
    personaId: personaEntityId(read.persona),
    locations: world.locations, items: world.items ?? [], itemInstances: gate.itemInstances ?? [], music: world.music, generics,
    gate: () => traitGateInput(
      {
        traits: [...holding.acquired], disabledTraitIds: [...holding.disabledTraitIds], ownedTraits: holding.ownedTraits, stats: [...holding.stats],
        entityStats: { ...entityBase, ...Object.fromEntries(Object.entries(holding.entityStats ?? {}).map(([id, list]) => [id, [...list]])) },
      },
      gate,
    ),
  });
  const state: SandboxState = {
    stats, enabled, clock,
    gateStats: gateStatsOf({
      traits: held.acquired, disabledTraitIds: held.disabledTraitIds, ownedTraits: held.ownedTraits, stats, entityStats: entityBase,
    }, gateWorld),
    ownerTraits: {
      ...held, world: gateWorld, entities: world.entities.world, library: read.libraryIn(runWorld), discovered: read.discovered,
      inSceneIds: read.inSceneIds,
      metIds: read.metIds,
    },
    placeholders: {
      ...world.placeholders,
      pins: runPins,
      // The stored shape too, so an Object pinned to a list reads that list back rather than its join.
      codePins: basePins,
      // A During AI Output run reads the pins its earlier sentences left.
      pinsAfter: (after) => read.pinsFor(after.codePins, {
        traits: [...after.acquired], disabledTraitIds: [...after.disabledTraitIds], ownedTraits: after.ownedTraits, stats: [...after.stats],
        entityStats: { ...entityBase, ...after.entityStats }, locationId: pinsAt, optionValues: after.optionValues ?? optionValues,
      }).world,
    },
    owners,
    places: { locations: world.locations, location: here && { id: here.id, name: here.name }, connections: world.connections },
    ...read.places,
    resolveText: textPins
      ? (text, owner) => (owner ? read.resolveEntityFor(textPins, owner, text) : read.resolveFor(textPins.world, text))
      : (text, owner) => (owner ? read.resolveEntityText(owner, text) : read.resolvePH(text)),
    memories: read.memories,
    notes: read.notes,
    turn: read.turn,
    opening: read.opening,
    loreToggles: baseLore,
    media: mediaOver(gateWorld, { acquired: held.acquired, disabledTraitIds: held.disabledTraitIds, ownedTraits: held.ownedTraits, stats }, baseMedia),
    mediaAfter: mediaOver,
    itemInstances: itemsNow.instances, items: world.items, slots: world.slots,
    weather: scriptWeather,
    ...(world.currencies.length ? { money: { currencies: world.currencies, placements: world.placements } } : {}),
    ...(world.effects?.length ? { effects: { authored: world.effects, ledger: itemsNow.modifierCopies, ...(!readsTurnStart(timing) && { before: read.copiesBefore }) } } : {}),
    ...(world.skills?.length ? { skills: { authored: world.skills, cooldowns: read.skillCooldowns } } : {}),
    bodies: {
      world: {
        ...world.inventoryWorld, modifierPicks: bodyPicksInPlay(itemsNow.bodies, read.traitState, runWorld, { items: world.items, effects: world.effects }),
        basePicks: itemsNow.bodies.base,
      },
      persona: read.persona,
    },
  };
  const writtenBy =(result: StatCodeTurnResult): TurnCodeState | null => {
    const nextPins = withPinWrites(basePins, result.pinWrites);
    const nextLore = withLoreWrites(baseLore, result.loreWrites);
    const nextMedia = withMediaWrites(baseMedia, result.mediaWrites);
    const ownersInForce = ownersUnder(result.traits?.ownedTraits ?? held.ownedTraits ?? {});
    const nextEntityStats = withOwnerCodeResults(entityBase, result.owners, ownersInForce);
    if (!result.traits && !changedAnyStat(result)
      && nextPins === basePins && nextLore === baseLore && nextMedia === baseMedia && nextEntityStats === entityPrevious) return null;
    return {
      globalStats: overlayStatCodeResult(afterAsks, result, inForce),
      codePins: nextPins,
      loreToggles: nextLore,
      mediaOverrides: nextMedia,
      globalTraits: [...(result.traits?.acquired ?? held.acquired)],
      disabledTraitIds: [...(result.traits?.disabledTraitIds ?? held.disabledTraitIds)],
      appliedTraitValues: result.traits?.appliedValues ?? held.appliedValues,
      cascadeOffTraitIds: result.traits?.cascadeOffTraitIds ?? held.cascadeOffTraitIds,
      ownedTraits: result.traits?.ownedTraits ?? held.ownedTraits,
      entityStats: nextEntityStats,
    };
  };
  /** The stats the chain's gates read after `so`: the run's own, with each Script's writes. */
  const chainStats = (so: StatCodeTurnResult) => ({
    stats: overlayStatCodeResult(stats, so, inForce),
    entityStats: withOwnerCodeResults(
      { ...entityBase, ...Object.fromEntries(owners.map((owner) => [owner.id, [...owner.stats]])) },
      so.owners, ownersUnder(so.traits?.ownedTraits ?? held.ownedTraits ?? {}),
    ),
  });
  /** Read at each write, since the settle reads the live state. */
  const inventorySteps = (): Pick<InventoryStep, 'apply' | 'settle'> => {
    const at = read.inventoryAt();
    return at ? scriptInventoryStep(
      at, state.itemInstances ?? [], writtenBy,
      items && { items, optionValues, base: preTurn ? { ...preTurn, globalStats: before } : null }, chainStats,
    ) : stateInventory(state);
  };
  const turn: StatCodeTurn = {
    state,
    timing,
    prompts: read.prompts(timing),
    ...(timing === 'output' && { switchPrompts: read.prompts('switch') }),
    previous: resolveStatText(before, resolveStart), asks, regenApplied, ownerTurns,
    statNameOf: (stat) => read.resolvePH(stat.name),
    traitNameOf: (trait) => read.resolveTraitText(trait, trait.name),
    worldScripts: world.scripts, rowOrder: runRowKeys(world.scriptTab, timing), switchRowOrder: runRowKeys(world.scriptTab, 'switch'),
    inventory: {
      items: world.items, itemNameOf: (item) => read.resolvePH(item.name),
      apply: (...args) => inventorySteps().apply(...args),
      settle: (...args) => inventorySteps().settle?.(...args) ?? { instances: args[0], events: [], log: [] },
    },
    ...(triggers?.length ? { triggers } : {}),
  };
  return {
    turn, writtenBy, stats, held, inForce, basePins, baseLore, baseMedia, entityBase, entityPrevious, world: runWorld, ownersUnder,
    traits: world.traits, resolvePH: read.resolvePH, timing,
  };
}

/** How a run lands: the live turn's runs, a re-roll's replay of them, or a switch, item or Effect run between turns. */
export type ScriptLandingMode = 'live' | 'replay' | 'betweenTurns';

/** What one form of a run does. */
export interface ScriptModeSteps {
  /** The run's writes commit through the port. */
  commits: boolean;
  /** The play signal, the mounted check and a re-roll's signal stop the run. */
  stopInputs: boolean;
  /** Item, Effect and Body writes settle through the port's land helpers, over the live state. */
  portSettle: boolean;
  /** `player` calls reach the prompt host the run was given. */
  asksPlayer: boolean;
  /** The run executes as assembled, never with a replay's run inputs. */
  assembledOnly: boolean;
  /** The run lands all it left; else only what it changed, onto the state play reached meanwhile. */
  landsWhole: boolean;
  /** The run reads the action of the turn in progress. */
  readsAction: boolean;
  /** The run's weather, memory and pin writes land on the latest turn. */
  writesLatestTurn: boolean;
}

const TURN_RUN = { landsWhole: true, readsAction: true, writesLatestTurn: false } as const;

/** Each difference between the modes (Q4, Q26). */
export const SCRIPT_MODE_STEPS: Record<ScriptLandingMode | 'quietReplay', ScriptModeSteps> = {
  live: { commits: true, stopInputs: true, portSettle: true, asksPlayer: true, assembledOnly: true, ...TURN_RUN },
  replay: {
    commits: true, stopInputs: true, portSettle: true, asksPlayer: true, ...TURN_RUN,
    // A replayed On Call or output run takes the saved answers and writes; a replayed before box runs as assembled.
    assembledOnly: false,
  },
  betweenTurns: {
    commits: true, stopInputs: true, portSettle: true, asksPlayer: true, assembledOnly: true,
    // Play can move while the run executes, so a write lands only where the run changed something.
    landsWhole: false,
    // No action caused the run, even while a turn runs.
    readsAction: false,
    // No turn takes the run's held writes, so the latest turn does.
    writesLatestTurn: true,
  },
  quietReplay: {
    // Nothing lands; the run hands back what it left.
    commits: false,
    // The caller checks the re-roll signal once the run returns.
    stopInputs: false,
    // The writes settle over the Item Instances the replay holds, so the next run reads them.
    portSettle: false,
    // Every `player` call answers silent (Script Run Order Q20).
    asksPlayer: false,
    assembledOnly: false,
    ...TURN_RUN,
  },
};

/** The values a replay's caller sets for its runs, which replace the read's own (Q26). */
export type ReplayView = Partial<Pick<PlaythroughRead, 'location' | 'weather' | 'inSceneIds' | 'metIds' | 'memories' | 'turn' | 'places' | 'generics' | 'copiesBefore' | 'textAtBase' | 'discovered'>>;

/** The live records of the characters discovered by the turn's start (Q15): a later edit stays, a later deletion leaves. */
export const castAtStart = (live: readonly Entity[], startIds: readonly string[]): Entity[] => {
  const atStart = new Set(startIds);
  return live.filter((entity) => atStart.has(entity.id));
};

/** `read` with the fields `view` sets. */
export const withReplayView = (read: PlaythroughRead, view: ReplayView | undefined): PlaythroughRead => (view ? { ...read, ...view } : read);

/** The run inputs a replay passes in place of the live run's. */
export interface ReplayRunInput {
  /** Replayed answers in place of the play prompt host. A quiet replay answers silent instead. */
  prompts?: ScriptPromptHost;
  /** On Call writes replayed as saved. */
  replayed?: StatCodeTurn['replayed'];
  /** Only the World Tool triggers run, not the timing's scripts. */
  triggersOnly?: boolean;
  /** Only the choices the scripts leave count. */
  choicesOnly?: boolean;
  /** A saved During AI Output run's writes, replayed in place of the output scripts. */
  outputWrites?: readonly ReplayedTrigger[];
  /** Stops the chain at its next yield. */
  stop?: () => boolean;
}

/** Executes `run` with a replay's run inputs. Lands nothing; throws as the run does. */
export function executeReplayRun(run: ScriptAssembly, input: ReplayRunInput = {}): Promise<StatCodeTurnResult> {
  const { prompts, replayed, triggersOnly, choicesOnly, outputWrites, stop } = input;
  const turn: StatCodeTurn = {
    ...run.turn, ...(prompts && { prompts }), ...(prompts === silentPrompts && { switchPrompts: prompts }), ...(replayed && { replayed }), ...(triggersOnly && { triggersOnly }), ...(choicesOnly && { choicesOnly }),
    ...(stop && { stop }),
  };
  return outputWrites ? replayOutputRun(turn, outputWrites) : runStatCodeTurn(turn);
}

/** What a quiet replay's run reads to settle its writes. */
export interface QuietReplayInput extends Omit<ReplayRunInput, 'prompts'> {
  /** The state the run read over; the settle starts from it when the run left no code state. */
  over: TurnCodeState;
  /** What the run's writes settle over. Absent ⇒ nothing settles. */
  held?: QuietHeld;
}

/** The Item Instances, effects and Bodies a quiet replay's runs chain from, and what their settle reads. */
export interface QuietHeld {
  items: HeldItems;
  runtimeItems: readonly RuntimeItem[];
  /** The world the settle gates under, over the Item Instances and latest values the run left. */
  settleWorld: (items: HeldItems, wrote: LatestWrites) => InventorySettleWorld;
  /** The story time the settle reads. */
  now: number;
}

/** What a quiet replay's run left. */
export interface QuietReplayRun {
  result: StatCodeTurnResult;
  /** What the run left with its writes settled; null when it changed nothing. */
  left: TurnCodeState | null;
  /** The Item Instances, effects and Bodies the next run chains from. */
  items?: HeldItems;
}

/** Runs `run` in the quiet replay, its writes settled over the held items. Null when the run failed; a failed
 *  settle leaves `left` null and the items as they were. */
export async function replayQuietly(
  at: Pick<ScriptLanding, 'target' | 'reads'>, run: ScriptAssembly, input: QuietReplayInput,
): Promise<QuietReplayRun | null> {
  const { over, held, ...runInput } = input;
  const steps = SCRIPT_MODE_STEPS.quietReplay;
  let result: StatCodeTurnResult;
  let left: TurnCodeState | null;
  try {
    result = await executeReplayRun(run, { ...runInput, ...(!steps.asksPlayer && { prompts: silentPrompts }) });
    left = run.writtenBy(result);
  } catch (error) {
    reportChainFailure("Error processing stat code:", error);
    return null;
  }
  try {
    const baseWrites = baseWritesOf(result.worldWrites);
    const effectWrites = result.worldWrites?.effects;
    if (!held || (!result.items && !baseWrites && !effectWrites)) return { result, left, ...(held && { items: held.items }) };
    const { items, runtimeItems, settleWorld, now } = held;
    const base = left ?? over;
    const instances = result.items?.instances ?? items.instances;
    const settled = settleInventory({
      instances, runtimeItems, previous: result.items?.from ?? items.instances, traits: codeStateOver(base, at.reads(at.target.state()).traitState(), run.traits),
      ledger: items.effects, modifiers: items.modifierCopies, itemUses: result.items?.itemUses ?? [], now, bodies: items.bodies,
      ...(baseWrites && { baseWrites }), ...(effectWrites && { effectWrites }),
    }, {
      ...settleWorld({ ...items, instances }, result),
      keepMisfits: !!result.items?.requirementsOnly && !baseWrites && !effectWrites,
    });
    return { result, left: codeStateOf(settled.traits, base), items: heldItemsOf(settled) };
  } catch (error) {
    console.error("Error processing stat code:", error);
    return { result, left: null, ...(held && { items: held.items }) };
  }
}

/**
 * The Script Landing's effects port (ADR-0020, Q13): effects outside the playthrough, and the view's runs between
 * turns. Every playthrough write goes through the land target.
 */
export type ScriptLandingPort = PlayEffects & BetweenTurnsEffects;

/** The play inputs a Script Landing run reads. */
export type ScriptLandingContext = LandingStops & BetweenTurnsContext & ChainControls;

/** What the Script Landing lands through. */
export type ScriptLanding = PlayLanding<ScriptLandingPort, ScriptLandingContext> & {
  /** Takes each run a land step fires, for a caller whose next read needs what it writes. */
  follow?: (run: Promise<void>) => void;
  /** Takes the result of each run between turns as it lands. */
  heard?: (result: StatCodeTurnResult) => void;
};

/** What a landed run left, for the caller's next step. */
export interface LandedScriptRun {
  written: TurnCodeState | null;
  gateStats: GateStats;
  world?: WorldWrites;
  optionWrites?: StatCodeTurnResult['optionWrites'];
  /** `written` with what its item, Effect and Body writes settled; absent when they moved no trait or stat. */
  settled?: TurnCodeState;
  /** The choices an After the AI batch's scripts left; absent when none changed them. */
  choices?: readonly string[];
}


/** The live state with what `run` changed on it, which a run's item and Effect settles commit whole. */
function liveWithRun(run: ScriptAssembly, result: StatCodeTurnResult, live: TraitRuntimeState): TraitRuntimeState {
  const { writtenBy, held, inForce, ownersUnder, traits } = run;
  return {
    ...(result.traits ? codeStateOver(writtenBy(result), live, traits) : live),
    stats: overlayStatCodeResult(live.stats, result, inForce),
    entityStats: withOwnerCodeResults(live.entityStats ?? {}, result.owners, ownersUnder(result.traits?.ownedTraits ?? held.ownedTraits ?? {})),
  };
}

const TRAIT_SLICES = ['globalStats', 'globalTraits', 'disabledTraitIds', 'appliedTraitValues', 'cascadeOffTraitIds', 'ownedTraits', 'entityStats'] as const;

/** The trait slices of `state`, which a settle that committed changed. */
const traitSlicesOf = (state: PlayState) => TRAIT_SLICES.map((key) => state[key]);
const sameSlices = (a: readonly unknown[], b: readonly unknown[]) => a.every((value, i) => Object.is(value, b[i]));

/** Writes a run's trait result, its owned traits recorded. */
function writeRunTraits(step: LandStep, recordOwned: LandReads['recordOwned'], next: StatCodeTraitResult): void {
  step.set('globalTraits', next.acquired);
  step.set('disabledTraitIds', next.disabledTraitIds);
  step.set('appliedTraitValues', next.appliedValues);
  step.set('cascadeOffTraitIds', next.cascadeOffTraitIds);
  step.set('ownedTraits', recordOwned(next.ownedTraits));
}

/** Lands what `run`'s chain left through one land step, in the one order a run's writes land. */
export function landScriptRun(
  at: ScriptLanding, run: ScriptAssembly, ran: StatCodeTurnResult,
  { totals = at.port.startTotals() }: { mode: ScriptLandingMode; totals?: ActionTotals },
): LandedScriptRun {
  const { port } = at;
  const { writtenBy, stats, held, inForce, basePins, baseLore, baseMedia, ownersUnder, resolvePH } = run;
  let landed: LandedScriptRun = {
    written: writtenBy(ran), gateStats: ran.gateStats, world: ran.worldWrites, choices: ran.choices, optionWrites: ran.optionWrites,
  };
  at.target.land((step) => {
    const reads = () => at.reads(step.state);
    let result = ran;
    landStatEvents(port, result.statEvents, resolvePH);
    const baseWrites = baseWritesOf(result.worldWrites);
    const traitsBefore = traitSlicesOf(step.state);
    // Options, the weather and the clock apply first, so every settle below reads them. The last two land at the commit.
    const { optionWrites } = result;
    step.set('worldOptionValues', (prev) => withOptionWrites(prev, optionWrites));
    carryWeather(at.context.runningTurn(), result.worldWrites?.weather);
    carryClock(at.context.runningTurn(), run.turn.state.clock, result.worldWrites?.minutes);
    // A script's inventory writes apply here, once; the turn's other world writes ride on.
    const inventory = result.worldWrites?.inventory;
    if (inventory?.length && result.items) {
      // The stats and traits apply below, and the settle reads them already.
      landInventoryWrites(at, step, inventory, result.items, totals, liveWithRun(run, result, reads().traitState()), baseWrites);
      result = { ...result, worldWrites: withoutInventory(result.worldWrites) };
    }
    // A script's Effect writes land here, once, through the Effect settle.
    const effectWrites = result.worldWrites?.effects;
    if (effectWrites?.length) {
      landEffectWrites(at, step, effectWrites, totals, liveWithRun(run, result, reads().traitState()));
      result = { ...result, worldWrites: withoutEffects(result.worldWrites) };
    }
    // A settle that committed holds the run's stats and traits, which laid again would undo what it moved.
    const committed = !sameSlices(traitSlicesOf(step.state), traitsBefore);
    // A script's Body writes apply here, once, and settle at once (Q56). They apply after the inventory writes the
    // chain checked under them, or this settle would fire the chain's unequips again.
    if (baseWrites) {
      settleBodyWrites(at, step, totals, baseWrites);
      result = { ...result, worldWrites: withoutBodies(result.worldWrites) };
    }
    const { loreWrites, mediaWrites, owners, pinWrites } = result;
    const settled = sameSlices(traitSlicesOf(step.state), traitsBefore) ? undefined : codeStateOf(reads().traitState(), {
      codePins: withPinWrites(basePins, pinWrites), loreToggles: withLoreWrites(baseLore, loreWrites), mediaOverrides: withMediaWrites(baseMedia, mediaWrites),
    });
    step.set('loreToggles', (prev) => withLoreWrites(prev, loreWrites));
    step.set('mediaOverrides', (prev) => withMediaWrites(prev, mediaWrites));
    // Onto the latest values, as the player's stats below: the regen tick can apply while the run awaits.
    const ownersInForce = ownersUnder(result.traits?.ownedTraits ?? held.ownedTraits ?? {});
    if (!committed) step.set('entityStats', (prev) => withOwnerCodeResults(prev, owners, ownersInForce));
    step.set('codePins', (prev) => withPinWrites(prev, pinWrites));
    if (result.traits) {
      if (!committed) writeRunTraits(step, reads().recordOwned, result.traits);
      for (const line of result.traits.log) port.log(line);
    }
    landed = { written: writtenBy(result), gateStats: result.gateStats, world: result.worldWrites, choices: result.choices, settled, optionWrites };
    if (!result.traits && !changedAnyStat(result)) return;
    // The bars are keyed by the name the player reads, so the run's stats resolve theirs here.
    const codeChanges = appliedStatDeltas(stats, resolveStatNames(result.stats, resolvePH));
    // Onto the LATEST stats: the run read the pre-`await` baseline, and anything applied meanwhile must survive.
    const final = result;
    if (!committed) step.set('globalStats', (prev) => overlayStatCodeResult(prev, final, inForce));
    // Into the live delta feedback, so a code stat's bar animates as the history view's diff shows it.
    step.set('statDeltas', (prev) => deltasAdded(prev, null, codeChanges));
    // The commit resets the bar deltas mid-turn, so the share of the runs before the AI is laid over that again.
    // The start scripts, the before box and the output scripts can move one stat, so their shares add.
    if (readsTurnStart(run.timing)) step.set('beforeBoxShare', (prev) => sumDeltas(prev, codeChanges));
  });
  return landed;
}

/** Waits for the runs a land fired, and for the runs those fire in turn. Answers the state they left; null when none started. */
export async function followed(at: Pick<ScriptLanding, 'target' | 'reads'>, runs: readonly Promise<void>[]): Promise<TurnCodeState | null> {
  if (!runs.length) return null;
  for (let i = 0; i < runs.length; i += 1) await runs[i];
  const state = at.target.state();
  return codeStateOf(at.reads(state).traitState(), state);
}

/** `landScriptRun`, then waits for the runs its land fires, which the turn's next Timing and prompt read. The answer
 *  holds their writes. */
export async function landAndFollow(
  at: ScriptLanding, run: ScriptAssembly, result: StatCodeTurnResult, how: { mode: ScriptLandingMode },
): Promise<LandedScriptRun> {
  const runs: Promise<void>[] = [];
  const landed = landScriptRun({ ...at, follow: (started) => { runs.push(started); } }, run, result, how);
  const { worldOptionValues: options, statDeltas: { held } } = at.target.state();
  const left = await followed(at, runs);
  if (!left) return landed;
  const { worldOptionValues, statDeltas } = at.target.state();
  const set = Object.entries(worldOptionValues).flatMap(([id, value]) => (value === options[id] ? [] : [{ id, value }]));
  // The commit clears the bars and lays the share of the runs before it again, so what these runs moved joins it.
  const moved = changesSince(held, statDeltas.held);
  if (Object.keys(moved).length) at.target.land((step) => step.set('beforeBoxShare', (prev) => sumDeltas(prev, moved)));
  return { ...landed, written: left, settled: left, ...(set.length && { optionWrites: [...landed.optionWrites ?? [], ...set] }) };
}

/** How a run executes and lands. `signal` is a re-roll's; a replay also takes its run inputs. */
export type ScriptRunOptions = { signal?: { readonly aborted: boolean } } & ({ mode: 'live' } | { mode: 'replay'; input?: ReplayRunInput });

/** Runs `run`'s chain and lands it; null when the run failed or a stop input fired while it ran. */
export async function runScriptRun(at: ScriptLanding, run: ScriptAssembly, how: ScriptRunOptions): Promise<LandedScriptRun | null> {
  const { mode, signal } = how;
  const { context } = at;
  const play = context.playSignal();
  const timing = run.turn.timing ?? 'after';
  const stopped = () => !context.mounted() || play.aborted || !!signal?.aborted;
  const paced = { ...run, turn: chainedTurn(context, run.turn, stopped) };
  return holdingActions(context, [play, signal], async () => {
    const marked = import.meta.env.DEV ? markLanding(timing) : undefined;
    try {
      const result = await (SCRIPT_MODE_STEPS[mode].assembledOnly || how.mode !== 'replay' ? runStatCodeTurn(paced.turn) : executeReplayRun(paced, how.input));
      if (stopped()) return null;
      return await (readsTurnStart(timing) ? landAndFollow(at, run, result, { mode }) : landScriptRun(at, run, result, { mode }));
    } catch (error) {
      reportChainFailure("Error processing stat code:", error);
      return null;
    } finally {
      marked?.();
    }
  });
}
