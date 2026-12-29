/**
 * The derived reads of a playthrough, pure over the store state, the authored world and a play context. The game
 * view's memos call the step functions; `createPlayReads` composes the same ones over a store or a draft.
 */
import { i18n } from '@/i18n/instance';
import { bodyPicksInPlay } from '@/lib/inventory/settle';
import { bodyPickEntities } from '@/lib/bodies';
import { daypartAt } from '@/lib/gameClock';
import { entityStatOwners, personaEntities, statOwnerEntities } from '@/lib/entityStats';
import { castCourses, withoutRoutinePlace, type RoutinePick } from '@/lib/entityKind';
import type { Course } from '@/lib/positionEngine';
import type { WorldCalendar } from '@/lib/gameClock';
import { positionedCast, presentEntityIds } from '@/lib/entityPresence';
import { positionWorld, type PositionWorld } from '@/lib/positionPlay';
import { runtimePositions } from '@/lib/entityFollowing';
import { discoveredAsEntities } from '@/lib/runtimeCharacters';
import { liveOpeningKey, type OpeningKey } from '@/lib/drawnOpening';
import { evaluateGates, hasAnyGate, statGateHolders, worldHasGates, type InPlaySource, type StatGateHolder } from '@/lib/inPlayGates';
import { inPlayWorldFrom, playedEntityIdOf, type InPlayWorld } from '@/lib/inPlayWorld';
import type { GateMemo, GateReach } from '@/lib/gateMemo';
import { addedCharacters, allOwnerTrees, inPlayLibrary, inPlayOwners, libraryUnder } from '@/lib/ownedTraitsInPlay';
import { recordOwnedModifiers, worldWithRecords } from '@/lib/ownedTraitState';
import { playGateInput } from '@/lib/statGates';
import { customPersonaEntity } from '@/lib/blueprints';
import { resolvePersona, withPersonaEntry, worldEntitiesOf, type ResolvedPersona } from '@/lib/persona';
import { IN_SCENE_TURNS, metCheck } from '@/lib/presence';
import { buildMemoryLedger, scriptMemories } from '@/lib/memoryView';
import { activeStatEnabled, enabledStats, inAuthoredOrder, isHidden, refreshChosenTraits, statsOffFor, traitOrderIndex } from '@/lib/traitEffects';
import { entityStatTraitsInForce, heldGlobalTraits, statTraitsInForce, traitForceScope, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import {
  heldItemsOf, worldHolding, type HeldItems, type InventoryReads, type PinOver, type TurnCodeState,
} from '@/lib/turnPipeline/scriptLanding';
import type { SettleNames } from '@/lib/modifierSettle';
import { worldStatIn } from '@/lib/skillRows';
import { savedTraits } from '@/lib/statCodeTraits';
import { skillPlayOf } from '@/lib/skillPlay';
import { heldPinSet, heldUnder, personaNameOf, pinResolversOf, playNamesOf, type PinSession, type PinWorld, type PlayNames } from '@/lib/playPins';
import {
  activeUnderTraits, chipTimeOf, chipWeatherOf, correctedReadingsOf, inSceneIdsOf, liveMomentOf, momentBeforeTurn, presenceAt, sceneMovementOf,
  sharedPlaceholdersOf, strangerLabelsIn, type PresenceCast, type SceneSwitches,
} from '@/lib/playScene';
import { liveChipScene, type LiveSceneSources, type SceneWrites } from '@/lib/chipValues/liveScene';
import { recentParticipants, type StoredName } from '@/lib/turnDigest';
import { playthroughPlaceholderSet } from '@/lib/statCodeTurn';
import { libraryBooksInPlay } from '@/lib/dictionarySelection';
import type { FollowerState } from '@/lib/entityFollowing';
import type { StrangerLabels } from '@/lib/locationContext';
import type { PlaceholderOwners } from '@/lib/placeholderHomes';
import { resolveConnectionHints, resolveDictionaryEntryNames, resolveLocationNames, resolveStatNames } from '@/lib/resolveWorldNames';
import { worldNameExclusions } from '@/lib/characterCandidates';
import { loreEntries, playthroughBooks } from '@/lib/loreToggles';
import { resolveOpeningText, type OpeningOverrides } from '@/lib/libraryPlaceholders';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { SliceAccess } from '@/lib/sliceStore';
import type { SandboxMemory } from '@/lib/statCodeExecutor';
import type { MemoryFields } from '@/lib/memoryUndo';
import type { GateInput } from '@/lib/traitGates';
import type { LatestValues } from '@/lib/gateWorld';
import type {
  Body, ChatMessage, CodePins, Connection, Currency, Daypart, DiscoveredEntity, Dictionary, Effect, Entity, EntityStatValues, GameLocation,
  Item, OwnedTraitStates, PersonaRef, Placement, Placeholder, Skill, Slot, Stat, Trait, TraitGroup, WeatherKind, WorldOptionValues,
  WorldOverview,
} from '@/types';

/** The store state a read takes: a snapshot, or `playStateOf` over a draft. */
export type PlayState = Readonly<PlaythroughState>;

/** The authored world the reads take, under its GameData names. */
export interface PlayWorld extends PinWorld {
  connections: Connection[];
  playEntities: Entity[];
  playStats: Stat[];
  items: Item[];
  slots?: Slot[];
  bodies?: Body[];
  effects?: Effect[];
  skills?: Skill[];
  currencies?: Currency[];
  placements?: Placement[];
  /** Every placeholder: the world's and each entity's, item's and book's. */
  placeholders: Placeholder[];
  placeholderOwners: PlaceholderOwners;
  dictionaries: Dictionary[];
  worldOverview: WorldOverview | null | undefined;
}

export type { PlayNames } from '@/lib/playPins';

/** What a read needs that the store and the authored world do not hold. */
export interface PlayContext {
  /** The loaded library persona, bound to this world. */
  libraryPersona: Entity | null;
  /** The placeholder session's set and rolls, which pins and names resolve under. */
  session: PinSession;
  /** A Running Turn's latest values, read by gates and runs in place of those in `state`. */
  latest?: () => LatestValues;
  /** Finds the name in `cast` of each character a turn of the history stored. Absent, names read as stored. */
  storedNames?: (cast: readonly Entity[]) => StoredName;
  /** The narration verbatim-turns setting, which memory states read. */
  verbatimTurns: number;
  /** The Character Mentions setting, whose readings join the turns presence reads. */
  characterMentions: boolean;
  switches: SceneSwitches;
  /** The mounted game's gate memo. Absent, every read evaluates the gates. */
  gates?: GateMemo;
}

/** The store's state read through `access` at each use, so a draft's write shows at once. */
export function playStateOf(access: SliceAccess<PlaythroughState>, shape: PlaythroughState): PlayState {
  const state = {} as PlaythroughState;
  for (const key of Object.keys(shape) as (keyof PlaythroughState)[]) {
    Object.defineProperty(state, key, { enumerable: true, get: () => access.get(key) });
  }
  return state;
}

// --- Clock, Options and Opening -------------------------------------------------------------------------

/** Undefined while the story has no measured opening. */
export const calendarOf = (startHour: number | null): WorldCalendar | undefined => (startHour !== null ? { startHour } : undefined);

/** The Drawn Opening while it still names an Opening in the cast in play, else null. */
export const playOpeningOf = (
  drawnOpening: OpeningKey | null, discoveredEntities: readonly DiscoveredEntity[], libraryPersona: Entity | null,
  world: Pick<PlayWorld, 'worldOverview' | 'locations' | 'playEntities'>,
): OpeningKey | null => liveOpeningKey(drawnOpening, {
  overview: world.worldOverview ?? undefined, locations: world.locations,
  entities: [...world.playEntities, ...discoveredEntities.map((d) => d.entity), ...(libraryPersona ? [libraryPersona] : [])],
});

// --- In-play gates ----------------------------------------------------------------------------------------

/** The entities in play beyond the world's own, and every holder with a gated stat. */
export interface GateCast {
  library: Entity[];
  others: Entity[];
  statHolders: StatGateHolder[];
}

export const gateLibraryOf = (
  world: Pick<PlayWorld, 'traits' | 'traitGroups' | 'playEntities' | 'items' | 'options'>,
  libraryPersona: Entity | null, discoveredEntities: readonly DiscoveredEntity[],
): Entity[] => inPlayLibrary(
  { traits: world.traits, traitGroups: world.traitGroups, entities: world.playEntities, items: world.items, options: world.options }, libraryPersona,
  addedCharacters(discoveredEntities),
);

/** The library entities, then the runtime characters, each gated by its own Requirements. */
export function gateOthersOf(library: Entity[], discoveredEntities: readonly DiscoveredEntity[]): Entity[] {
  const libraryIds = new Set(library.map((e) => e.id));
  return [...library, ...discoveredEntities.map((d) => d.entity).filter((e) => !libraryIds.has(e.id))];
}

export const statHoldersOf = (world: Pick<PlayWorld, 'playEntities' | 'playStats'>, others: Entity[]): StatGateHolder[] =>
  statGateHolders(world.playStats, [...world.playEntities, ...others]);

export function gateCastOf(
  world: Pick<PlayWorld, 'traits' | 'traitGroups' | 'playEntities' | 'playStats' | 'items' | 'options'>,
  libraryPersona: Entity | null, discoveredEntities: readonly DiscoveredEntity[],
): GateCast {
  const library = gateLibraryOf(world, libraryPersona, discoveredEntities);
  const others = gateOthersOf(library, discoveredEntities);
  return { library, others, statHolders: statHoldersOf(world, others) };
}

export const inPlaySourceOf = (
  world: Pick<PlayWorld, 'playEntities' | 'locations' | 'connections'>, cast: Pick<GateCast, 'others' | 'statHolders'>,
): InPlaySource => ({
  entities: world.playEntities, locations: world.locations, connections: world.connections, others: cast.others,
  ...(cast.statHolders.length ? { statHolders: cast.statHolders } : {}),
});

/** Whether any entity, location or stat has a gate to read. */
export const playIsGated = (world: Pick<PlayWorld, 'playEntities' | 'locations'>, cast: Pick<GateCast, 'others' | 'statHolders'>): boolean =>
  worldHasGates(world.playEntities, world.locations) || cast.others.some(hasAnyGate) || cast.statHolders.length > 0;

/** The state fields the gates read. */
export type GateState = Pick<
  PlayState, 'globalTraits' | 'disabledTraitIds' | 'ownedTraits' | 'globalStats' | 'entityStats' | 'weather' | 'itemInstances'
  | 'worldOptionValues'
>;

export const inPlayGateOf = (
  state: GateState, daypart: Daypart, persona: PersonaRef | undefined, opening: OpeningKey | null,
  world: Pick<PlayWorld, 'traits' | 'traitGroups' | 'playEntities' | 'items' | 'options'>, cast: Pick<GateCast, 'others' | 'library'>,
): GateInput => playGateInput(
  {
    traits: state.globalTraits, disabledTraitIds: state.disabledTraitIds, ownedTraits: state.ownedTraits, stats: state.globalStats,
    entityStats: state.entityStats, daypart, weather: state.weather,
    itemInstances: state.itemInstances, optionValues: state.worldOptionValues,
  },
  {
    traits: world.traits, traitGroups: world.traitGroups, entities: world.playEntities, items: world.items, options: world.options,
    persona, opening, others: cast.others, library: cast.library,
  },
);

/** The state fields an In-Play World reads. */
export type InPlayReadState = GateState & Pick<
  PlayState, 'discoveredEntities' | 'personaRef' | 'drawnOpening' | 'gameTime' | 'startHour' | 'currentLocation'
>;

/** The authored lists an In-Play World reads. */
export type InPlayWorldInput = Pick<
  PlayWorld, 'playEntities' | 'locations' | 'connections' | 'traits' | 'traitGroups' | 'items' | 'options' | 'playStats' | 'worldOverview'
>;

/** What the gates reach from the store state, evaluated now. */
export function gateReachOf(state: InPlayReadState, world: InPlayWorldInput, libraryPersona: Entity | null): GateReach {
  const cast = gateCastOf(world, libraryPersona, state.discoveredEntities);
  const playedEntityId = playedEntityIdOf(state.personaRef, world.playEntities);
  const opening = playOpeningOf(state.drawnOpening, state.discoveredEntities, libraryPersona, world);
  const daypart = daypartAt(state.gameTime, calendarOf(state.startHour));
  const gate = playIsGated(world, cast) ? inPlayGateOf(state, daypart, state.personaRef, opening, world, cast) : undefined;
  const source = inPlaySourceOf(world, cast);
  const verdicts = evaluateGates(source, { playedEntityId, playerAt: state.currentLocation?.id ?? null, gate });
  return { verdicts, gate, world: inPlayWorldFrom(source, verdicts, playedEntityId, gate) };
}

/** The gate memo's key: every input `gateReachOf` reads, by identity. The clock enters as its daypart. */
export const gateKeyOf = (state: InPlayReadState, world: InPlayWorldInput, libraryPersona: Entity | null): unknown[] => [
  world.playEntities, world.locations, world.connections, world.traits, world.traitGroups, world.items, world.options, world.playStats,
  world.worldOverview, libraryPersona,
  state.discoveredEntities, state.personaRef, state.drawnOpening, daypartAt(state.gameTime, calendarOf(state.startHour)),
  state.currentLocation?.id ?? null, state.globalTraits, state.disabledTraitIds, state.ownedTraits, state.globalStats, state.entityStats,
  state.weather, state.itemInstances, state.worldOptionValues,
];

/** What the gates reach, through `gates` when the game has one. */
export const gateReachIn = (
  gates: GateMemo | undefined, state: InPlayReadState, world: InPlayWorldInput, libraryPersona: Entity | null,
): GateReach => (gates
  ? gates.reach(gateKeyOf(state, world, libraryPersona), () => gateReachOf(state, world, libraryPersona))
  : gateReachOf(state, world, libraryPersona));

/** The In-Play World the store state reaches. */
export const inPlayOf = (state: PlayState, world: PlayWorld, context: Pick<PlayContext, 'libraryPersona' | 'gates'>): InPlayWorld =>
  gateReachIn(context.gates, state, world, context.libraryPersona).world;

// --- Cast and traits ---------------------------------------------------------------------------------------

/** The one Traits tree's world entities; the marked entity's node carries the player's entry or library persona. */
export const traitEntitiesOf = (
  worldEntities: Entity[], personaRef: PersonaRef | undefined, libraryName: string | undefined, resolve: PlayNames['ownedTraits'],
): Entity[] => resolve([...withPersonaEntry(worldEntities, personaRef, libraryName)]);

export const presentEntitiesUnderOf = (ref: PersonaRef | undefined, worldEntities: Entity[], libraryEntities: Entity[]): Entity[] => {
  const resolved = resolvePersona(ref, worldEntities, libraryEntities);
  return worldEntitiesOf(resolved.cast, resolved.persona);
};

/** The cast play holds, resolved: what the gates switched off is left out. */
export interface PlayCast {
  persona: ResolvedPersona | null;
  entities: Entity[];
  /** The names the player goes by. */
  playerNames: string[];
  worldPersonas: Entity[];
  customPersona: Entity | null;
  traitEntities: Entity[];
  traitLibrary: Entity[];
  codeEntities: { world: Entity[]; library: Entity[] };
  presentEntitiesUnder: (ref: PersonaRef | undefined) => Entity[];
}

export function playCastOf(
  state: Pick<PlayState, 'personaRef' | 'discoveredEntities'>,
  world: Pick<PlayWorld, 'traits' | 'traitGroups' | 'playEntities' | 'items' | 'options'>,
  libraryPersona: Entity | null, names: PlayNames, inPlay: InPlayWorld,
): PlayCast {
  const worldEntities = names.cast(inPlay.entities);
  const libraryEntities = libraryPersona ? names.entities([libraryPersona]) : [];
  const { persona, cast, playerNames } = resolvePersona(state.personaRef, worldEntities, libraryEntities);
  const libraryOn = inPlay.entitiesOn(gateLibraryOf(world, libraryPersona, state.discoveredEntities));
  return {
    persona,
    entities: cast,
    playerNames,
    worldPersonas: worldEntities.filter((e) => e.persona === true),
    customPersona: customPersonaEntity(worldEntities) ?? null,
    traitEntities: traitEntitiesOf(worldEntities, state.personaRef, libraryEntities[0]?.name, names.ownedTraits),
    traitLibrary: names.ownedTraits(names.entities(libraryOn)),
    codeEntities: { world: inPlay.runningEntities, library: libraryOn },
    presentEntitiesUnder: (ref) => presentEntitiesUnderOf(ref, worldEntities, libraryEntities),
  };
}

export const traitStateFrom = (
  state: Pick<PlayState, 'disabledTraitIds' | 'appliedTraitValues' | 'cascadeOffTraitIds' | 'ownedTraits' | 'entityStats'>,
  stats: TraitRuntimeState['stats'], chosen: Trait[],
): TraitRuntimeState => ({
  stats, traits: chosen, disabledTraitIds: state.disabledTraitIds, appliedValues: state.appliedTraitValues,
  cascadeOffTraitIds: state.cascadeOffTraitIds, ownedTraits: state.ownedTraits, entityStats: state.entityStats,
});

/** A trait world that holds each owner's tree. */
export type OwnedTraitWorld = Extract<TraitWorld, { owners: object }>;

export interface GatedWorldInput {
  /** The persona the gates read under. */
  ref: PersonaRef | undefined;
  /** The one in play, whose cast and library `ref` may differ from. */
  personaRef: PersonaRef | undefined;
  world: Pick<PlayWorld, 'traits' | 'items' | 'options'>;
  traitGroups: TraitGroup[];
  daypart: TraitWorld['daypart'];
  weather: WeatherKind;
  opening: OpeningKey | null;
  itemInstances: TraitWorld['itemInstances'];
  optionValues: WorldOptionValues;
  offStats: InPlayWorld['offStats'];
  entities: Entity[];
  persona: ResolvedPersona | null;
  presentEntitiesUnder: PlayCast['presentEntitiesUnder'];
  traitEntities: Entity[];
  traitLibrary: Entity[];
  ownedTraits: OwnedTraitStates;
}

/** The authored world every owner's trait gates read: the traits, the groups, who the player is, each present
 *  owner's tree under that persona, and the story clock's daypart. */
export const gatedWorldFrom = ({ ref, personaRef, world, ...at }: GatedWorldInput): OwnedTraitWorld => ({
  traits: world.traits, groups: at.traitGroups, persona: ref ?? { source: 'none' }, daypart: at.daypart, weather: at.weather,
  opening: at.opening, items: world.items, itemInstances: at.itemInstances, options: world.options, optionValues: at.optionValues,
  statGatesOff: at.offStats,
  // A persona change reads this before its render, so its entities and library are the ones under `ref`.
  entities: ref === personaRef ? worldEntitiesOf(at.entities, at.persona) : at.presentEntitiesUnder(ref),
  ...inPlayOwners(
    { traits: world.traits, traitGroups: at.traitGroups, entities: at.traitEntities }, ref,
    libraryUnder(at.traitLibrary, personaRef, ref), at.ownedTraits,
  ),
});

/** The chosen global traits in force, in authored order. A pick under a persona that does not hold it is out. */
export function activeTraitsFrom(
  chosen: Trait[], disabledTraitIds: readonly string[], order: ReadonlyMap<string, number>, gated: TraitWorld,
): Trait[] {
  const off = new Set(disabledTraitIds);
  return inAuthoredOrder(heldGlobalTraits(chosen, gated).filter((t) => !off.has(t.id)), order);
}

/** The stat traits in force on a saved slice. */
const inForceUnder = (
  held: Pick<TraitRuntimeState, 'ownedTraits'> & { acquired: readonly Trait[]; disabledTraitIds: readonly string[] },
  entityStats: EntityStatValues | undefined, gated: TraitWorld, values?: LatestValues,
) => statTraitsInForce(
  { traits: held.acquired, disabledTraitIds: held.disabledTraitIds, ownedTraits: held.ownedTraits, entityStats },
  worldHolding(gated, undefined, values),
);

export function entityInForceIn(owned: OwnedTraitStates, gated: TraitWorld) {
  const recorded = worldWithRecords(gated, owned);
  return (ownerId: string) => entityStatTraitsInForce(owned, recorded, ownerId);
}

export const entityStatsOffUnder = (gated: TraitWorld) => (ownerId: string) => statsOffFor(gated.statGatesOff, ownerId);

/** The library in play under `gated`'s persona. */
const libraryInWorld = (library: Entity[], personaRef: PersonaRef | undefined, gated: TraitWorld): readonly Entity[] =>
  libraryUnder(library, personaRef, gated.persona);

/** The entity owners whose regen and code run over `values`: everyone in the playthrough, present or not. */
function entityOwnersUnder(
  values: EntityStatValues, gated: TraitWorld, codeEntities: PlayCast['codeEntities'], statEntities: Entity[],
  personaRef: PersonaRef | undefined,
) {
  const library = libraryInWorld(codeEntities.library, personaRef, gated);
  const entities = library === codeEntities.library ? statEntities : statOwnerEntities({ world: codeEntities.world, library });
  return entityStatOwners(values, entities, gated.persona, entityStatsOffUnder(gated));
}

// --- Items, memories and the met -------------------------------------------------------------------------

export const liveItemsOf = (state: Pick<PlayState, 'itemInstances' | 'itemEffects' | 'modifiers' | 'bodies'>): HeldItems =>
  heldItemsOf({ instances: state.itemInstances, ledger: state.itemEffects, modifiers: state.modifiers, bodies: state.bodies });

/** The authored slice inventory operations read, with every entity whose Body pick play reads. */
export const inventoryWorldOf = (
  world: Pick<PlayWorld, 'items' | 'slots' | 'bodies'>, entities: Entity[], worldPersonas: Entity[], customPersona: Entity | null,
) => ({
  items: world.items, slots: world.slots, bodies: world.bodies, entities: bodyPickEntities(entities, worldPersonas, customPersona),
});

/** What the inventory settle reads of the world under `gated`. */
export const settleWorldFrom = (
  world: Pick<PlayWorld, 'items' | 'effects'>, gated: TraitWorld, traitEntities: Entity[], nameOf: (trait: Trait) => string,
  resolve: (text: string) => string, bodies: ReturnType<typeof inventoryWorldOf>, names: SettleNames, previousPersona?: PersonaRef,
) => ({
  items: world.items, effects: world.effects, traits: gated, entities: traitEntities, nameOf, resolve, bodies, names,
  ...(previousPersona && { previousPersona }),
});

/** The Memory panel's rows as a script's `memories` reads them. */
export function scriptMemoriesFrom(
  history: ChatMessage[], { pins, textEdits, notes }: MemoryFields,
  state: Pick<PlayState, 'contextMemoryIds' | 'rehydratedMemoryIds'>,
  verbatimTurns: number, calendar: WorldCalendar | undefined,
): SandboxMemory[] {
  return scriptMemories(buildMemoryLedger({
    history, overrides: { textEdits, notes }, pins, verbatimFloor: verbatimTurns,
    context: { bandIds: state.contextMemoryIds, rehydratedIds: state.rehydratedMemoryIds },
  }), history, calendar);
}

/** The met test for a met-in-play list, with the start rule for the played persona. */
export const metTestOf = (
  met: readonly string[], persona: ResolvedPersona | null, locations: GameLocation[], discovered: readonly DiscoveredEntity[],
) => metCheck(met, persona?.entity ?? null, locations, new Set(discovered.map((d) => d.entity.id)));

export const castWithDiscovered = (entities: Entity[], discovered: readonly DiscoveredEntity[]): Entity[] =>
  [...entities, ...discoveredAsEntities(discovered)];

// --- Positions ------------------------------------------------------------------------------------------

/** Where the cast stands, runtime characters included. */
export const standingsOf = (
  state: Pick<PlayState, 'discoveredEntities' | 'entityPositions' | 'genericStates' | 'entityHides'>,
) => ({
  positions: { ...runtimePositions(state.discoveredEntities), ...state.entityPositions },
  generics: state.genericStates,
  hides: state.entityHides,
});

export function routinesOf(
  authoredLocations: GameLocation[], isLocationOn: InPlayWorld['isLocationOn'], entities: Entity[],
  personaRef: PersonaRef | undefined, discovered: readonly DiscoveredEntity[], pick: RoutinePick,
): Course[] {
  const off = authoredLocations.filter((l) => !isLocationOn(l.id)).map((l) => l.id);
  const cast = positionedCast(entities, personaRef);
  return castCourses(off.length ? cast.map((e) => off.reduce(withoutRoutinePlace, e)) : cast, discovered, pick);
}

export const positionWorldFrom = (
  routines: Course[], now: number, playerAt: string | undefined, locations: GameLocation[], connections: Connection[],
  playerStart: string | undefined, offEntityIds: ReadonlySet<string>,
): PositionWorld => ({
  ...positionWorld(routines, now, playerAt, locations, connections, undefined, playerStart),
  ...(offEntityIds.size ? { off: offEntityIds } : {}),
});

/** The placeholders stat code reads: the world's, each in-play book's, and the session's rolls. */
export const statCodePlaceholdersOf = (
  world: Pick<PlayWorld, 'placeholders' | 'placeholderOwners' | 'dictionaries'>, runtimeDictionaries: PlayState['runtimeDictionaries'],
  rolls: PinSession['rolls'],
) => playthroughPlaceholderSet({
  placeholders: world.placeholders, owners: world.placeholderOwners, dictionaries: world.dictionaries,
  libraryDictionaries: libraryBooksInPlay(runtimeDictionaries, world.dictionaries), runtimeDictionaries, rolls,
});

// --- Composed -------------------------------------------------------------------------------------------

/** Every derived read over one state. Each call reads the state afresh, so a draft's write shows at once. */
export function createPlayReads(state: PlayState, world: PlayWorld, context: PlayContext) {
  const { session } = context;
  const calendar = () => calendarOf(state.startHour);
  const latest = () => context.latest?.() ?? {};
  const optionValues = () => latest().optionValues ?? state.worldOptionValues;
  const weather = () => latest().weather ?? state.weather;
  /** The latest story hours. */
  const hours = () => latest().clock?.elapsedHours ?? state.gameTime;
  const opening = () => playOpeningOf(state.drawnOpening, state.discoveredEntities, context.libraryPersona, world);
  const inPlay = () => inPlayOf(state, world, context);
  const libraryOn = (on: InPlayWorld) => on.entitiesOn(gateLibraryOf(world, context.libraryPersona, state.discoveredEntities));
  /** The pin set under `codePins`, with `over` in place of the store's pin-carrying values. */
  const pinSetOver = (codePins: CodePins, over: PinOver = {}, on: InPlayWorld = inPlay()) => heldPinSet(world, on, libraryOn(on), heldUnder({
    persona: state.personaRef, globalTraits: state.globalTraits, disabledTraitIds: state.disabledTraitIds, ownedTraits: state.ownedTraits,
    entityStats: state.entityStats, optionValues: optionValues(), locationId: state.currentLocation?.id, stats: state.globalStats,
  }, over, codePins, world), session);
  /** The pins in force now, which every name resolves under. */
  const pinSet = (on: InPlayWorld = inPlay()) => pinSetOver(state.codePins, {}, on);
  /** The pins under other Code Pins or values. */
  const pinsFor = (codePins: CodePins, over: PinOver = {}) => pinSetOver(codePins, over);
  const resolvers = (on: InPlayWorld = inPlay()) => {
    const set = pinSet(on);
    const personaName = personaNameOf(state.personaRef, world.playEntities, context.libraryPersona, session, set.world);
    const base = pinResolversOf(set, personaName, session);
    return {
      pinSet: set, ...base,
      /** Resolves under pins the store does not hold yet, as a write that applies traits and logs in one pass reads them. */
      resolveWith: (extraPins: Record<string, string>, text: string) => base.resolveFor({ ...set.world, ...extraPins }, text),
      resolveOpening: (text: string, over: OpeningOverrides = {}) => resolveOpeningText(text, session, set.world, personaName, over),
    };
  };
  const namesOf = (on: InPlayWorld = inPlay()) => {
    const at = resolvers(on);
    return playNamesOf(at.pinSet, at);
  };
  const places = (on: InPlayWorld = inPlay(), names: PlayNames = namesOf(on)) => placesOf(on, names);
  const cast = (on: InPlayWorld = inPlay(), names: PlayNames = namesOf(on)) => playCastOf(state, world, context.libraryPersona, names, on);
  const chosenTraits = (names: PlayNames = namesOf()) => refreshChosenTraits(state.globalTraits, names.traits(world.traits));
  const traitState = () => {
    const names = namesOf();
    return traitStateFrom(state, resolveStatNames(state.globalStats, names.text), chosenTraits(names));
  };
  // The persona the library entity loaded for, which a persona change in the store can run ahead of.
  const loadedFor: PersonaRef | undefined = context.libraryPersona ? { source: 'library', entityId: context.libraryPersona.id } : state.personaRef;
  const gatedWorld = (ref: PersonaRef | undefined = state.personaRef, on: InPlayWorld = inPlay(), held?: PlayCast) => {
    const names = namesOf(on);
    return gatedWorldFrom({
      ref, personaRef: state.personaRef, world, traitGroups: names.traitGroups(world.traitGroups),
      daypart: daypartAt(hours(), calendar()), weather: weather(), opening: opening(), itemInstances: state.itemInstances,
      optionValues: optionValues(), offStats: on.offStats, ownedTraits: state.ownedTraits, ...(held ?? cast(on, names)),
    });
  };
  const discovered = (on: InPlayWorld = inPlay()) => on.discoveredOn(state.discoveredEntities);
  const allEntities = (on: InPlayWorld = inPlay(), names: PlayNames = namesOf(on)) => castWithDiscovered(cast(on, names).entities, discovered(on));
  const liveItems = () => liveItemsOf(state);
  const inventoryWorld = (held: PlayCast = cast()) => inventoryWorldOf(world, held.entities, held.worldPersonas, held.customPersona);
  /** How the settle's log names a holder and the stat or trait it lacks: an unmet stranger by their label. */
  const settleNames = (held: PlayCast, resolve: (text: string) => string, traitName: (trait: Trait) => string): SettleNames => {
    const worldStat = worldStatIn({ stats: world.playStats, entities: world.playEntities });
    return {
      holder: (id) => {
        const known = [...allEntities(), ...held.traitEntities].find((entity) => entity.id === id);
        return resolve(strangerLabels()[id] ?? known?.name ?? '') || (id === 'you' ? i18n.t(($) => $.game.skillLog.player) : id);
      },
      stat: (id) => {
        const stat = worldStat(id);
        return stat?.hidden ? null : resolve(stat?.name ?? '') || id;
      },
      trait: (id) => {
        const trait = [...world.traits, ...[...allEntities(), ...held.traitEntities].flatMap((entity) => entity.traits ?? [])].find((one) => one.id === id);
        return trait && isHidden(trait) ? null : (trait && traitName(trait)) || id;
      },
    };
  };
  const settleWorldOf = (gated: TraitWorld, nameOf?: (trait: Trait) => string, previousPersona?: PersonaRef) => {
    const on = inPlay();
    const names = namesOf(on);
    const held = cast(on, names);
    return settleWorldFrom(world, gated, held.traitEntities, nameOf ?? names.traitName, names.text, inventoryWorld(held), settleNames(held, names.text, nameOf ?? names.traitName), previousPersona);
  };
  /** The resolved places presence and the scene read. */
  const placesOf = (on: InPlayWorld, names: PlayNames) => ({
    locations: resolveLocationNames(on.locations, names.text), connections: resolveConnectionHints(on.connections, names.text),
  });
  /** The met test for `met`, with the start rule for the played persona. */
  const metTest = (met: readonly string[] = state.metEntities) => {
    const on = inPlay();
    const names = namesOf(on);
    return metTestOf(met, cast(on, names).persona, placesOf(on, names).locations, discovered(on));
  };
  const metIds = (met: readonly string[] = state.metEntities) => allEntities().filter(metTest(met)).map((entity) => entity.id);
  /** The ids of everyone at `locationId`, runtime characters included. */
  const presentIdsAt = (locationId: string | null | undefined) => presentEntityIds(allEntities(), standingsOf(state), locationId);
  /** What a capitalized narration word might be other than a new character. */
  const exclusions = (on: InPlayWorld = inPlay(), names: PlayNames = namesOf(on)) => {
    const held = cast(on, names);
    const runtime = discovered(on);
    return worldNameExclusions({
      entities: castWithDiscovered(held.entities, runtime), playerNames: held.playerNames, locations: placesOf(on, names).locations,
      stats: resolveStatNames(world.playStats, names.text), traits: names.traits(world.traits),
      dictionary: resolveDictionaryEntryNames(loreEntries(playthroughBooks(state.runtimeDictionaries, world.dictionaries), state.loreToggles), names.text),
      placeholders: context.session.placeholders, playerNotes: state.playerNotes,
    });
  };
  /** What a run's inventory step reads at each write. `effectTime` is the story time an application starts at. */
  const inventoryReads = (effectTime: () => number | null): InventoryReads => ({
    get traits() { return namesOf().traits(world.traits); },
    get world() { return inventoryWorld(); },
    get persona() { return state.personaRef; },
    get gameTime() { return state.gameTime; },
    items: world.items, effects: world.effects, gatedWorld, settleWorldOf, liveTraits: traitState, liveItems,
    liveRuntimeItems: () => state.runtimeItems, effectTime,
  });
  const everyOwnerTree = () => {
    const on = inPlay();
    const names = namesOf(on);
    const held = cast(on, names);
    return allOwnerTrees(
      { traits: world.traits, traitGroups: names.traitGroups(world.traitGroups), entities: held.traitEntities }, held.traitLibrary,
    );
  };
  /** The cast and places presence resolves against. */
  const presenceCast = (on: InPlayWorld, names: PlayNames): PresenceCast => {
    const held = cast(on, names);
    return { entities: held.entities, persona: held.persona?.entity ?? null, ...placesOf(on, names) };
  };
  const readings = () => correctedReadingsOf(state.mentionReadings, state.mentionCorrections);
  const presence = () => {
    const on = inPlay();
    const names = namesOf(on);
    return presenceAt(
      presenceCast(on, names), on, liveMomentOf(state), context.characterMentions, readings(), context.storedNames?.(allEntities(on, names)),
    );
  };
  /** Who was in scene when the latest turn was sent, with the player at `locationId` and the cast placed as `book`. */
  const inSceneBeforeTurn = (locationId: string | undefined, book: FollowerState) => {
    const on = inPlay();
    const names = namesOf(on);
    return inSceneIdsOf(presenceAt(
      presenceCast(on, names), on, momentBeforeTurn(state, locationId, book), context.characterMentions, readings(),
      context.storedNames?.(allEntities(on, names)),
    ));
  };
  /** The stranger labels of `of` (the cast in play when absent) plus the discovered characters. */
  const strangerLabels = (
    of?: Entity[], met: readonly string[] = state.metEntities, aliases: StrangerLabels = state.strangerAliases,
  ) => {
    const on = inPlay();
    const names = namesOf(on);
    const held = cast(on, names);
    return strangerLabelsIn(of ?? held.entities, discovered(on), met, held.persona?.entity ?? null, placesOf(on, names).locations, aliases);
  };
  /** The world under a running turn's code writes `over`, at `elapsed` story hours; null when there is neither. */
  const sceneWrites = (over: TurnCodeState | null, elapsed?: number, options?: WorldOptionValues): SceneWrites | null => {
    if (!over) return elapsed === undefined ? null : { elapsed };
    const on = inPlay();
    const at = resolvers(on);
    const overPins = pinSetOver(over.codePins ?? {}, {
      optionValues: options ?? optionValues(), traits: over.globalTraits, disabledTraitIds: over.disabledTraitIds,
      ownedTraits: over.ownedTraits, stats: over.globalStats, entityStats: over.entityStats,
    }, on);
    const resolve = (text: string) => at.resolveFor(overPins.world, text);
    const held = savedTraits(over, playNamesOf(at.pinSet, at).traits(world.traits));
    const boxCast = resolvePersona(state.personaRef, playNamesOf(overPins, at).cast(on.entities), []).cast;
    return {
      ...activeUnderTraits(
        resolveStatNames(over.globalStats, resolve), held.acquired, held.disabledTraitIds, traitOrderIndex(world.traits, world.traitGroups),
        statsOffFor(on.offStats, null),
      ),
      ownedTraits: over.ownedTraits ?? {},
      entityStats: over.entityStats,
      resolve,
      resolveTrait: (trait, text, owner) => at.resolveTraitFor(overPins, trait, text, owner),
      resolveEntity: (entity, text) => at.resolveEntityFor(overPins, entity, text),
      entities: boxCast,
      strangerLabels: strangerLabels(boxCast),
      ...(elapsed === undefined ? {} : { elapsed }),
    };
  };
  /** The playthrough as the live Chip Scene reads it. */
  const chipSceneSources = (): LiveSceneSources => {
    const on = inPlay();
    const at = resolvers(on);
    const names = playNamesOf(at.pinSet, at);
    const held = cast(on, names);
    const gated = gatedWorld(state.personaRef, on, held);
    const globalStats = resolveStatNames(state.globalStats, names.text);
    const traitState = traitStateFrom(state, globalStats, chosenTraits(names));
    const { locations, connections } = placesOf(on, names);
    const runtime = discovered(on);
    const everyone = castWithDiscovered(held.entities, runtime);
    const bodies = inventoryWorld(held);
    const bodyPicks = bodyPicksInPlay(state.bodies, traitState, gated, { items: world.items, effects: world.effects });
    return {
      overview: world.worldOverview?.systemPrompt || '',
      stats: enabledStats(globalStats, activeStatEnabled(globalStats, statsOffFor(on.offStats, null))),
      statPlacement: { groups: world.statGroups, authored: world.playStats },
      traits: activeTraitsFrom(traitState.traits, state.disabledTraitIds, traitOrderIndex(world.traits, world.traitGroups), gated),
      traitGroups: names.traitGroups(world.traitGroups),
      ownedTraits: state.ownedTraits,
      global: gated.global,
      owners: gated.owners,
      entityStats: state.entityStats,
      statGatesOff: on.offStats,
      playedEntities: personaEntities(held.persona?.entity, held.traitEntities, state.personaRef),
      resolve: at.resolvePH,
      resolveTrait: at.resolveTraitText,
      resolveEntity: at.resolveEntityText,
      persona: held.persona,
      location: state.currentLocation ? locations.find((l) => l.id === state.currentLocation?.id) ?? state.currentLocation : null,
      locations,
      connections,
      canEnter: on.canEnter,
      entities: held.entities,
      allEntities: everyone,
      standings: standingsOf(state),
      participants: recentParticipants(state.fullMessageHistory, IN_SCENE_TURNS, context.storedNames?.(everyone)),
      notes: state.playerNotes,
      time: chipTimeOf(state, calendar(), context.switches),
      weather: chipWeatherOf(state, world.worldOverview, context.switches),
      placeholders: sharedPlaceholdersOf(world.placeholders, world.placeholderOwners),
      items: world.items,
      itemInstances: state.itemInstances,
      runtimeItems: state.runtimeItems,
      effects: world.effects,
      modifierLedger: state.modifiers,
      gameTime: state.gameTime,
      currencies: world.currencies,
      placements: world.placements,
      strangerLabels: strangerLabelsIn(held.entities, runtime, state.metEntities, held.persona?.entity ?? null, locations, state.strangerAliases),
      equipment: { world: { ...bodies, modifierPicks: bodyPicks, basePicks: state.bodies.base }, persona: state.personaRef },
      movement: sceneMovementOf(
        routinesOf(world.locations, on.isLocationOn, held.codeEntities.world, state.personaRef, runtime, on.routinePick),
        state.uniqueStates, state.gameTime, calendar(),
      ),
    };
  };
  /** Finds the current name of each character a turn of the history stored. */
  const storedName = (): StoredName => context.storedNames?.(allEntities()) ?? ((name) => name);
  return {
    calendar, optionValues, weather, opening, inPlay, cast, chosenTraits, traitState, gatedWorld, discovered, allEntities, storedName, liveItems,
    inventoryWorld, settleWorldOf, inventoryReads, metTest, metIds, presentIdsAt, exclusions, everyOwnerTree,
    pinSet, pinsFor, resolvers, names: namesOf, presence, inSceneBeforeTurn, strangerLabels, chipSceneSources, sceneWrites,
    chipScene: (location?: GameLocation | null, box?: SceneWrites | null) => liveChipScene(chipSceneSources(), location, box),
    /** The world's placeholders and books as every run reads them, short of the pins each run reads at its base. */
    statCodePlaceholders: () => statCodePlaceholdersOf(world, state.runtimeDictionaries, session.rolls),
    recordOwned: <S extends OwnedTraitStates | undefined>(owned: S): S => recordOwnedModifiers(owned, everyOwnerTree()),
    scriptMemories: (history: ChatMessage[] = state.fullMessageHistory, fields?: MemoryFields) => scriptMemoriesFrom(
      history, fields ?? { pins: state.memoryPins, textEdits: state.turnTextEdits, notes: state.memoryNotes }, state,
      context.verbatimTurns, calendar(),
    ),
    bodyPicks: () => bodyPicksInPlay(state.bodies, traitState(), gatedWorld(), { items: world.items, effects: world.effects }),
    activeTraits: () => activeTraitsFrom(
      chosenTraits(), state.disabledTraitIds, traitOrderIndex(world.traits, world.traitGroups), gatedWorld(),
    ),
    statTraits: () => inForceUnder(
      { acquired: chosenTraits(), disabledTraitIds: state.disabledTraitIds, ownedTraits: state.ownedTraits }, state.entityStats, gatedWorld(),
    ),
    inForceOn: (
      held: Parameters<typeof inForceUnder>[0], entityStats?: EntityStatValues, values?: LatestValues,
    ) => inForceUnder(held, entityStats, gatedWorld(), values),
    entityInForceUnder: (owned: OwnedTraitStates, gated: TraitWorld = gatedWorld()) => entityInForceIn(owned, gated),
    entityStatsOffIn: (gated: TraitWorld = gatedWorld()) => entityStatsOffUnder(gated),
    libraryIn: (gated: TraitWorld) => libraryInWorld(cast().codeEntities.library, loadedFor, gated),
    entityOwnersOf: (values: EntityStatValues, gated: TraitWorld = gatedWorld()) => {
      const { codeEntities } = cast();
      return entityOwnersUnder(values, gated, codeEntities, statOwnerEntities(codeEntities), loadedFor);
    },
    playedEntities: () => {
      const held = cast();
      return personaEntities(held.persona?.entity, held.traitEntities, state.personaRef);
    },
    /** The game as a Skill Use reads it, with `present` at the player's side and the story clock at `now`. */
    skillPlay: (present: readonly string[], now: number = hours()) => {
      const on = inPlay();
      const held = cast(on);
      const holders = [...statOwnerEntities(held.codeEntities), ...discovered(on).map((d) => d.entity)];
      const traits = traitState();
      const gateWorld = { ...gatedWorld(state.personaRef, on, held), daypart: daypartAt(now, calendar()) };
      return skillPlayOf({
        skills: world.skills ?? [], persona: state.personaRef ?? { source: 'none' }, entities: [...new Map(holders.map((e) => [e.id, e])).values()],
        present, entityStats: state.entityStats, cooldowns: state.skillCooldowns, now, traits, gateWorld,
        grants: {
          traits: traitForceScope(traits, gateWorld), instances: state.itemInstances, ledger: state.modifiers, items: world.items, effects: world.effects ?? [],
        },
      });
    },
    /** The resolved places in play. */
    places,
    /** Where the player stands, its name resolved; the stored copy for a location the world no longer has. */
    location: (): GameLocation | null => {
      const at = state.currentLocation;
      if (!at) return null;
      return places().locations.find((l) => l.id === at.id) ?? at;
    },
    statEnabled: () => activeStatEnabled(state.globalStats, statsOffFor(inPlay().offStats, null)),
    standings: () => standingsOf(state),
    positionWorld: (now: number, playerAt: string | undefined) => {
      const on = inPlay();
      const names = namesOf(on);
      const routines = routinesOf(
        world.locations, on.isLocationOn, cast(on, names).codeEntities.world, state.personaRef, discovered(on), on.routinePick,
      );
      const { locations, connections } = placesOf(on, names);
      return positionWorldFrom(routines, now, playerAt, locations, connections, state.playerStartLocationId, on.offEntityIds);
    },
  };
}

/** The derived reads over one state, with the play inputs bound. */
export type PlayReads = ReturnType<typeof createPlayReads>;
