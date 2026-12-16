/**
 * The derived reads of a playthrough, pure over the store state, the authored world and a play context. The game
 * view's memos call the step functions; `createPlayReads` composes the same ones over a store or a draft.
 */
import { bodyPicksInPlay } from '@/lib/inventory/settle';
import { bodyPickEntities } from '@/lib/bodies';
import { daypartAt } from '@/lib/gameClock';
import { entityStatOwners, personaEntities, statOwnerEntities } from '@/lib/entityStats';
import { castCourses, withoutRoutinePlace, type RoutinePick } from '@/lib/entityKind';
import type { Course } from '@/lib/positionEngine';
import type { WorldCalendar } from '@/lib/gameClock';
import { positionedCast } from '@/lib/entityPresence';
import { positionWorld, type PositionWorld } from '@/lib/positionPlay';
import { runtimePositions } from '@/lib/entityFollowing';
import { discoveredAsEntities } from '@/lib/runtimeCharacters';
import { liveOpeningKey, type OpeningKey } from '@/lib/drawnOpening';
import { evaluateGates, hasAnyGate, statGateHolders, worldHasGates, type InPlaySource, type StatGateHolder } from '@/lib/inPlayGates';
import { inPlayWorldFrom, playedEntityIdOf, type InPlayWorld } from '@/lib/inPlayWorld';
import { addedCharacters, allOwnerTrees, inPlayLibrary, inPlayOwners, libraryUnder } from '@/lib/ownedTraitsInPlay';
import { recordOwnedModifiers, worldWithRecords } from '@/lib/ownedTraitState';
import { playGateInput } from '@/lib/statGates';
import { customPersonaEntity } from '@/lib/blueprints';
import { resolvePersona, withPersonaEntry, worldEntitiesOf, type ResolvedPersona } from '@/lib/persona';
import { metCheck } from '@/lib/presence';
import { buildMemoryLedger, scriptMemories } from '@/lib/memoryView';
import { activeStatEnabled, inAuthoredOrder, refreshChosenTraits, statsOffFor, traitOrderIndex } from '@/lib/traitEffects';
import { entityStatTraitsInForce, heldGlobalTraits, statTraitsInForce, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import { heldItemsOf, worldHolding, type HeldItems, type InventoryReads } from '@/lib/turnPipeline/scriptLanding';
import { resolveConnectionHints, resolveLocationNames, resolveStatNames } from '@/lib/resolveWorldNames';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { SliceAccess } from '@/lib/sliceStore';
import type { SandboxMemory } from '@/lib/statCodeExecutor';
import type { MemoryFields } from '@/lib/memoryUndo';
import type { GateInput } from '@/lib/traitGates';
import type {
  Body, ChatMessage, Connection, Daypart, DiscoveredEntity, Effect, Entity, EntityStatValues, GameLocation, Item, OwnedTraitStates, PersonaRef,
  Slot, Stat, StatGroup, Trait, TraitGroup, WeatherKind, WorldOption, WorldOptionValues, WorldOverview,
} from '@/types';

/** The store state a read takes: a snapshot, or `playStateOf` over a draft. */
export type PlayState = Readonly<PlaythroughState>;

/** The authored world the reads take, under its GameData names. */
export interface PlayWorld {
  traits: Trait[];
  traitGroups: TraitGroup[];
  locations: GameLocation[];
  connections: Connection[];
  playEntities: Entity[];
  playStats: Stat[];
  statGroups: StatGroup[];
  items: Item[];
  slots?: Slot[];
  bodies?: Body[];
  effects?: Effect[];
  options: WorldOption[];
  worldOverview: WorldOverview | null | undefined;
}

/** Resolves authored chips for play, under the pins the caller holds. */
export interface PlayNames {
  cast(entities: Entity[]): Entity[];
  entities(entities: Entity[]): Entity[];
  ownedTraits(entities: Entity[]): Entity[];
  traits(traits: Trait[]): Trait[];
  traitGroups(groups: TraitGroup[]): TraitGroup[];
  traitName(trait: Trait): string;
  text(text: string): string;
}

/** What a read needs that the store and the authored world do not hold. */
export interface PlayContext {
  /** The loaded library persona, bound to this world. */
  libraryPersona: Entity | null;
  names: PlayNames;
  /** The Options a Running Turn was sent with, and the store value they were sent over. */
  sentOptions?: { sent: WorldOptionValues; over: WorldOptionValues };
  /** The narration verbatim-turns setting, which memory states read. */
  verbatimTurns: number;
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

/** A Running Turn's sent Options while the store still holds the value they were sent over, else the store's. */
export const sentOptionsOr = (current: WorldOptionValues, sent: PlayContext['sentOptions'] | null): WorldOptionValues =>
  (sent?.over === current ? sent.sent : current);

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
  world: Pick<PlayWorld, 'traits' | 'traitGroups' | 'playEntities'>,
  libraryPersona: Entity | null, discoveredEntities: readonly DiscoveredEntity[],
): Entity[] => inPlayLibrary(
  { traits: world.traits, traitGroups: world.traitGroups, entities: world.playEntities }, libraryPersona,
  addedCharacters(discoveredEntities),
);

/** The library entities, then the runtime characters, each gated by its own rows. */
export function gateOthersOf(library: Entity[], discoveredEntities: readonly DiscoveredEntity[]): Entity[] {
  const libraryIds = new Set(library.map((e) => e.id));
  return [...library, ...discoveredEntities.map((d) => d.entity).filter((e) => !libraryIds.has(e.id))];
}

export const statHoldersOf = (world: Pick<PlayWorld, 'playEntities' | 'playStats'>, others: Entity[]): StatGateHolder[] =>
  statGateHolders(world.playStats, [...world.playEntities, ...others]);

export function gateCastOf(
  world: Pick<PlayWorld, 'traits' | 'traitGroups' | 'playEntities' | 'playStats'>,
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

/** The In-Play World the store state reaches. */
export function inPlayOf(state: PlayState, world: PlayWorld, context: Pick<PlayContext, 'libraryPersona'>): InPlayWorld {
  const cast = gateCastOf(world, context.libraryPersona, state.discoveredEntities);
  const playedEntityId = playedEntityIdOf(state.personaRef, world.playEntities);
  const opening = playOpeningOf(state.drawnOpening, state.discoveredEntities, context.libraryPersona, world);
  const daypart = daypartAt(state.gameTime, calendarOf(state.startHour));
  const gate = playIsGated(world, cast) ? inPlayGateOf(state, daypart, state.personaRef, opening, world, cast) : undefined;
  const source = inPlaySourceOf(world, cast);
  const verdicts = evaluateGates(source, { playedEntityId, playerAt: state.currentLocation?.id ?? null, gate });
  return inPlayWorldFrom(source, verdicts, playedEntityId, gate);
}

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
  worldPersonas: Entity[];
  customPersona: Entity | null;
  traitEntities: Entity[];
  traitLibrary: Entity[];
  codeEntities: { world: Entity[]; library: Entity[] };
  presentEntitiesUnder: (ref: PersonaRef | undefined) => Entity[];
}

export function playCastOf(
  state: Pick<PlayState, 'personaRef' | 'discoveredEntities'>, world: PlayWorld, context: Pick<PlayContext, 'libraryPersona' | 'names'>,
  inPlay: InPlayWorld,
): PlayCast {
  const { names, libraryPersona } = context;
  const worldEntities = names.cast(inPlay.entities);
  const libraryEntities = libraryPersona ? names.entities([libraryPersona]) : [];
  const { persona, cast } = resolvePersona(state.personaRef, worldEntities, libraryEntities);
  const libraryOn = inPlay.entitiesOn(gateLibraryOf(world, libraryPersona, state.discoveredEntities));
  return {
    persona,
    entities: cast,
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
export const gatedWorldFrom = ({ ref, personaRef, world, ...at }: GatedWorldInput): TraitWorld => ({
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
export const inForceUnder = (
  held: Pick<TraitRuntimeState, 'ownedTraits'> & { acquired: readonly Trait[]; disabledTraitIds: readonly string[] },
  entityStats: EntityStatValues | undefined, gated: TraitWorld, optionValues?: WorldOptionValues,
) => statTraitsInForce(
  { traits: held.acquired, disabledTraitIds: held.disabledTraitIds, ownedTraits: held.ownedTraits, entityStats },
  worldHolding(gated, undefined, optionValues),
);

export function entityInForceIn(owned: OwnedTraitStates, gated: TraitWorld) {
  const recorded = worldWithRecords(gated, owned);
  return (ownerId: string) => entityStatTraitsInForce(owned, recorded, ownerId);
}

export const entityStatsOffUnder = (gated: TraitWorld) => (ownerId: string) => statsOffFor(gated.statGatesOff, ownerId);

/** The library in play under `gated`'s persona. */
export const libraryInWorld = (library: Entity[], personaRef: PersonaRef | undefined, gated: TraitWorld): readonly Entity[] =>
  libraryUnder(library, personaRef, gated.persona);

/** The entity owners whose regen and code run over `values`: everyone in the playthrough, present or not. */
export function entityOwnersUnder(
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
  resolve: (text: string) => string, bodies: ReturnType<typeof inventoryWorldOf>, previousPersona?: PersonaRef,
) => ({
  items: world.items, effects: world.effects, traits: gated, entities: traitEntities, nameOf, resolve, bodies,
  ...(previousPersona && { previousPersona }),
});

/** The Memory panel's rows as a script's `memories` reads them. */
export function scriptMemoriesFrom(
  history: ChatMessage[], { pins, textEdits, notes }: MemoryFields,
  state: Pick<PlayState, 'milestoneSelection' | 'contextMemoryIds' | 'rehydratedMemoryIds'>,
  verbatimTurns: number, calendar: WorldCalendar | undefined,
): SandboxMemory[] {
  return scriptMemories(buildMemoryLedger({
    history, overrides: { textEdits, notes }, pins, selection: state.milestoneSelection, verbatimFloor: verbatimTurns,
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

// --- Composed -------------------------------------------------------------------------------------------

/** Every derived read over one state. Each call reads the state afresh, so a draft's write shows at once. */
export function createPlayReads(state: PlayState, world: PlayWorld, context: PlayContext) {
  const { names } = context;
  const calendar = () => calendarOf(state.startHour);
  const optionValues = () => sentOptionsOr(state.worldOptionValues, context.sentOptions);
  const opening = () => playOpeningOf(state.drawnOpening, state.discoveredEntities, context.libraryPersona, world);
  const inPlay = () => inPlayOf(state, world, context);
  const cast = (on: InPlayWorld = inPlay()) => playCastOf(state, world, context, on);
  const chosenTraits = () => refreshChosenTraits(state.globalTraits, names.traits(world.traits));
  const traitState = () => traitStateFrom(state, resolveStatNames(state.globalStats, names.text), chosenTraits());
  const gatedWorld = (ref: PersonaRef | undefined = state.personaRef, on: InPlayWorld = inPlay(), held: PlayCast = cast(on)) =>
    gatedWorldFrom({
      ref, personaRef: state.personaRef, world, traitGroups: names.traitGroups(world.traitGroups),
      daypart: daypartAt(state.gameTime, calendar()), weather: state.weather, opening: opening(), itemInstances: state.itemInstances,
      optionValues: optionValues(), offStats: on.offStats, ownedTraits: state.ownedTraits, ...held,
    });
  const discovered = (on: InPlayWorld = inPlay()) => on.discoveredOn(state.discoveredEntities);
  const allEntities = () => {
    const on = inPlay();
    return castWithDiscovered(cast(on).entities, discovered(on));
  };
  const liveItems = () => liveItemsOf(state);
  const inventoryWorld = (held: PlayCast = cast()) => inventoryWorldOf(world, held.entities, held.worldPersonas, held.customPersona);
  const settleWorldOf = (gated: TraitWorld, nameOf: (trait: Trait) => string = names.traitName, previousPersona?: PersonaRef) => {
    const held = cast();
    return settleWorldFrom(world, gated, held.traitEntities, nameOf, names.text, inventoryWorld(held), previousPersona);
  };
  const metIds = (met: readonly string[] = state.metEntities) => {
    const on = inPlay();
    const held = cast(on);
    const runtime = discovered(on);
    const isMet = metTestOf(met, held.persona, resolveLocationNames(on.locations, names.text), runtime);
    return castWithDiscovered(held.entities, runtime).filter(isMet).map((entity) => entity.id);
  };
  /** What a run's inventory step reads at each write. `effectTime` is the story time an application starts at. */
  const inventoryReads = (effectTime: () => number | null): InventoryReads => ({
    get traits() { return names.traits(world.traits); },
    get world() { return inventoryWorld(); },
    get persona() { return state.personaRef; },
    get gameTime() { return state.gameTime; },
    items: world.items, effects: world.effects, gatedWorld, settleWorldOf, liveTraits: traitState, liveItems,
    liveRuntimeItems: () => state.runtimeItems, effectTime,
  });
  const everyOwnerTree = () => {
    const held = cast();
    return allOwnerTrees(
      { traits: world.traits, traitGroups: names.traitGroups(world.traitGroups), entities: held.traitEntities }, held.traitLibrary,
    );
  };
  return {
    calendar, optionValues, opening, inPlay, cast, chosenTraits, traitState, gatedWorld, discovered, allEntities, liveItems,
    inventoryWorld, settleWorldOf, inventoryReads, metIds, everyOwnerTree,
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
      held: Parameters<typeof inForceUnder>[0], entityStats?: EntityStatValues, values?: WorldOptionValues,
    ) => inForceUnder(held, entityStats, gatedWorld(), values),
    entityInForceUnder: (owned: OwnedTraitStates, gated: TraitWorld = gatedWorld()) => entityInForceIn(owned, gated),
    entityStatsOffIn: (gated: TraitWorld = gatedWorld()) => entityStatsOffUnder(gated),
    libraryIn: (gated: TraitWorld) => libraryInWorld(cast().codeEntities.library, state.personaRef, gated),
    entityOwnersOf: (values: EntityStatValues, gated: TraitWorld = gatedWorld()) => {
      const { codeEntities } = cast();
      return entityOwnersUnder(values, gated, codeEntities, statOwnerEntities(codeEntities), state.personaRef);
    },
    playedEntities: () => {
      const held = cast();
      return personaEntities(held.persona?.entity, held.traitEntities, state.personaRef);
    },
    statEnabled: () => activeStatEnabled(state.globalStats, statsOffFor(inPlay().offStats, null)),
    standings: () => standingsOf(state),
    positionWorld: (now: number, playerAt: string | undefined) => {
      const on = inPlay();
      const routines = routinesOf(
        world.locations, on.isLocationOn, cast(on).codeEntities.world, state.personaRef, discovered(on), on.routinePick,
      );
      return positionWorldFrom(
        routines, now, playerAt, resolveLocationNames(on.locations, names.text), resolveConnectionHints(on.connections, names.text),
        state.playerStartLocationId, on.offEntityIds,
      );
    },
  };
}
