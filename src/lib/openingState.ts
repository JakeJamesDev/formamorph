/**
 * The opening fold: the state a new game opens with, built from the authored world, the entry step's picks
 * and the persona. Enter World, the Test Bench's opening instrument and the editors' Script runs all read it.
 */
import { entityStatOwners, statOwnerEntities } from './entityStats';
import { seedEntityStats } from './entityStatSeed';
import { activeOwnedTraitIds, inPlayLibrary, inPlayOwners, allOwnerTrees } from './ownedTraitsInPlay';
import { applyPlayerSwitches, type PlayerSwitch } from './openingSwitches';
import { recordOwnedModifiers, withOwnedRecorded } from './ownedTraitState';
import { allPlaceholders, placeholderOwners } from './placeholderHomes';
import { startsMet } from './presence';
import { positionedCast } from './entityPresence';
import { EMPTY_BOOK, type PositionBook } from './positionEngine';
import { openingWorld, placeAll, scriptPlaces, withoutOffLocations } from './positionPlay';
import { sampleStart } from './startingLocation';
import { playStatWorld } from './statLinks';
import type { ResolveText, SandboxState } from './statCodeTurn';
import type { UnitHome } from './sandboxSnapshot';
import { atStartValues, statStartValue } from './statDescriptorGeometry';
import { activeStatEnabled, inAuthoredOrder, statsOffFor, traitOrderIndex, type StatGatesOff } from './traitEffects';
import {
  activeTraits, gateStatsOf, heldGlobalTraits, playedRowTraits, startingTraitState, traitGateInput,
  type TraitRuntimeState, type TraitWorld,
} from './traitRuntime';
import type { GateInput } from './traitGates';
import { evaluateGates, gatePick, offStatsOf, statGateHolders } from './inPlayGates';
import type { PersonaPick } from './persona';
import { playedEntityIdOf } from './inPlayWorld';
import { equipRequirement, settleInventory, startingInstances, type NewId } from './inventory';
import { randomUUID } from './uuid';
import { genericInstancesOf, sandboxMediaOf } from './sandboxMedia';
import type { OwnerId } from './scope';
import { allowedWeatherKinds } from './weather';
import { authoredStartHour, startMinute, startRead } from './openings';
import { calendarFrom, type WorldCalendar } from './gameClock';
import type { OpeningKey } from './drawnOpening';
import type { PlaythroughState } from './playthroughState';
import { resolveEntityText, type PlaceholderMode } from './placeholders';
import type {
  BodyRuntime, Entity, EntityStatValues, PersonaRef, ItemEffectLedger, ItemInstance, ModifierLedger, Opening, OwnedTraitPicks, Placeholder, Trait, World, WorldOptionValues,
} from '@/types';

/** The authored slice the fold reads. An absent slice reads as empty, as an editor's half-built world can be. */
export type OpeningFoldWorld = Partial<Pick<World,
  'stats' | 'statGroups' | 'traits' | 'traitGroups' | 'entities' | 'entityGroups' | 'placeholders' | 'placeholderGroups' | 'dictionaries' | 'locations'
  | 'connections' | 'worldOverview' | 'items' | 'placements' | 'slots' | 'bodies' | 'currencies' | 'options' | 'effects' | 'skills'
>>;

/** What the player picked at the entry step: the global trait ids, each owner's trait ids, and the World
 *  Option values. */
export interface OpeningPicks {
  traits: readonly string[];
  owned: OwnedTraitPicks;
  /** Absent ⇒ each Option's default. */
  options?: WorldOptionValues;
}

/** The played persona and the library characters added at the entry step. Absent ⇒ None, no library. */
export type OpeningPersona = PersonaPick & { characters?: readonly Entity[] };

/** The opening persona from what a caller holds: the reference, and the library entity when the reference is a
 *  library one. Absent reference ⇒ None. */
export function openingPersonaOf(
  ref: PersonaRef | null | undefined, held: { libraryEntity?: Entity | null } = {},
): OpeningPersona | undefined {
  if (!ref) return undefined;
  const { libraryEntity } = held;
  return { ref, ...(ref.source === 'library' && libraryEntity && { libraryEntity }) };
}

/** The entity the opening persona plays: the world entity or the library one. Null under None. */
export function openingPlayedEntity(entities: readonly Entity[], persona?: OpeningPersona): Entity | null {
  const ref = persona?.ref;
  return ref?.source === 'world' ? entities.find((e) => e.id === ref.entityId) ?? null : persona?.libraryEntity ?? null;
}

export const NO_OPENING_PICKS: OpeningPicks = { traits: [], owned: {} };

/** The fold, with the parts play keeps beyond the state. */
export interface OpeningFold {
  state: SandboxState;
  /** Each holder's stats whose Enabled gate fails at the start. */
  statsOff: StatGatesOff;
  /** Every seeded entity's stats, cast or not: play's baseline for their first changes. */
  entityStats: EntityStatValues;
  /** The traits on at the end of the fold: global ones in authored order, then the played owners' global rows.
   *  A row names its owner. */
  startingTraits: { trait: Trait; ownerId: OwnerId }[];
  /** The trait slice as play's trait state holds it. */
  traitState: TraitRuntimeState;
  /** What the seeded Item Instances' rows applied, for the ledgers, and the start log with names unresolved. */
  itemEffects: { ledger: ItemEffectLedger; modifiers: ModifierLedger; log: string[] };
  /** Which Body-setting traits opened on, in order. */
  bodies: BodyRuntime;
  /** Every owner's traits, stats, items and Options after the setup picks, as the gates read them (Q12). */
  gate: GateInput;
}

/** Authored text resolved as turn one would: an unrolled chip draws once, and every text after it reads that roll. */
function turnOneText(placeholders: Placeholder[]): ResolveText {
  const rolls: { world: Record<string, string>; unique: Record<string, string> } = { world: {}, unique: {} };
  const setRoll = (scope: PlaceholderMode, key: string, value: string) => { rolls[scope][key] = value; };
  return (text, owner) => resolveEntityText(owner, text, { placeholders, rolls, setRoll });
}

/** An id source that gives `ids` in order, then mints. */
export function replayIds(ids: readonly string[], mint: NewId = randomUUID): NewId {
  let n = 0;
  return () => ids[n++] ?? mint();
}

/** An id source that remembers what it minted, so a second fold of the same start mints the same ids: the
 *  second settle re-reads the Conditions and draws nothing again. */
export function idLog(mint: NewId = randomUUID): { newId: NewId; replay: () => NewId; minted: () => string[] } {
  const minted: string[] = [];
  return {
    newId: () => { const id = mint(); minted.push(id); return id; },
    replay: () => replayIds(minted, mint),
    minted: () => [...minted],
  };
}

/** The state a new game opens with. Pure: the same inputs give the same state, its unrolled chips and its
 *  Item Instance ids aside. `drawn` is the Opening page one drew; absent, the world's defaults are the start.
 *  `drawnKey` is its key, which an Opening Condition reads; absent, no Opening was drawn. `switches` are the traits
 *  the player switched before the first send. `seat` places the starting Item Instances before they settle. */
export function openingFold(
  world: OpeningFoldWorld, picks: OpeningPicks = NO_OPENING_PICKS, persona?: OpeningPersona, newId: NewId = randomUUID,
  drawn?: Opening | null, drawnKey?: OpeningKey | null, switches: readonly PlayerSwitch[] = [],
  seat: (instances: ItemInstance[], newId: NewId) => ItemInstance[] = (instances) => instances,
): OpeningFold {
  const ref = persona?.ref ?? { source: 'none' as const };
  const { daypart, weather } = startRead(drawn, world.worldOverview);
  const traits = world.traits ?? [];
  const traitGroups = world.traitGroups ?? [];
  const { stats: authored, entities } = playStatWorld({ stats: world.stats ?? [], statGroups: world.statGroups ?? [], entities: world.entities ?? [] });
  const ownerWorld = { traits, traitGroups, entities, items: world.items ?? [], options: world.options ?? [] };
  const library = inPlayLibrary(ownerWorld, persona?.libraryEntity, persona?.characters ?? []);
  const startWorld = { ...world, entities, ...(picks.options ? { optionValues: picks.options } : {}) };
  // The trait picks read the start as Enter World showed it: equipped, before any requirement check (Q51).
  const traitWorld: TraitWorld = {
    traits, groups: traitGroups, entities, persona: ref, items: world.items ?? [], itemInstances: seat(startingInstances(startWorld, ref, newId), newId),
    options: world.options ?? [], ...(picks.options ? { optionValues: picks.options } : {}),
    daypart, weather, ...(drawnKey && { opening: drawnKey }),
    ...inPlayOwners(ownerWorld, ref, library),
  };

  // Authored order, not click order: two players with the same picks open with the same stats.
  const chosen = new Set(picks.traits);
  const held = inAuthoredOrder(
    heldGlobalTraits(traits.filter((t) => chosen.has(t.id)), traitWorld), traitOrderIndex(traits, traitGroups),
  );
  const statEntities = statOwnerEntities({ world: entities, library });
  const opening = startingTraitState(authored, held, traitWorld, picks.owned, seedEntityStats(statEntities));
  let traitState = opening.state;
  // A starting equip that fails its requirement stays carried; none logs, and no script fires (Q37, Q50).
  const settleWorld = { items: world.items ?? [], effects: world.effects, traits: traitWorld, persona: ref, entities, quietUnequips: true, quietGateSwitches: true };
  const itemInstances = seat(startingInstances(startWorld, ref, newId, equipRequirement({ traits: traitState, ledger: undefined }, settleWorld)), newId);
  const itemWorld = { ...settleWorld, bodies: { bodies: world.bodies, slots: world.slots, entities: [...entities, ...library] } };
  // Seeded Item Instances apply their effects, On First Obtain included (Q59).
  const items = settleInventory({ instances: itemInstances, runtimeItems: [], traits: traitState, ledger: undefined }, itemWorld);
  // The player's switches apply to the settled start, and the items settle again under them, as after a panel switch.
  const redone = switches.length ? applyPlayerSwitches(items.traits, switches, { ...traitWorld, itemInstances: [...items.instances] }) : null;
  const switched = redone ? settleInventory({ ...items, traits: redone.state, runtimeItems: [] }, itemWorld) : items;
  // Each pick keeps the rows it starts with, whatever the author edits later (Q7).
  const trees = allOwnerTrees(ownerWorld, library);
  traitState = withOwnedRecorded(switched.traits, (owned) => recordOwnedModifiers(owned, trees));
  const playWorld: TraitWorld = { ...traitWorld, itemInstances: [...switched.instances] };
  const entityStats = traitState.entityStats ?? {};
  const ownedTraits = traitState.ownedTraits ?? {};

  const locations = world.locations ?? [];
  const start = sampleStart(locations) ?? null;
  // A new game has no met-in-play list yet, so the start rule alone says who the player knows.
  const played = openingPlayedEntity(entities, persona);
  const metIds = [...entities, ...library].filter((e) => startsMet(e, played, locations)).map((e) => e.id);
  // The stat gates read the start as the first commit does.
  const statsOff = offStatsOf(statGateHolders(authored, statEntities), traitGateInput(traitState, playWorld));
  const state: SandboxState = {
    stats: traitState.stats,
    enabled: activeStatEnabled(traitState.stats, statsOffFor(statsOff, null)),
    owners: entityStatOwners(entityStats, statEntities, ref, (id) => statsOffFor(statsOff, id))
      .map(({ id, stats, enabled }) => ({ id, stats, enabled })),
    gateStats: gateStatsOf(traitState, playWorld),
    ownerTraits: {
      acquired: traitState.traits, disabledTraitIds: traitState.disabledTraitIds, appliedValues: traitState.appliedValues, ownedTraits,
      world: playWorld, entities, library, metIds,
    },
    placeholders: {
      placeholders: allPlaceholders(world), owners: placeholderOwners(world), dictionaries: world.dictionaries ?? [], rolls: {},
    },
    places: { locations, location: start && { id: start.id, name: start.name }, connections: world.connections ?? [] },
    resolveText: turnOneText(allPlaceholders(world)),
    clock: { deltaHours: 0, elapsedHours: 0 },
    weather: { current: weather, allowed: allowedWeatherKinds(world.worldOverview?.weather) },
    itemInstances: playWorld.itemInstances,
    items: world.items ?? [],
    slots: world.slots ?? [],
    ...(world.currencies?.length ? { money: { currencies: world.currencies, placements: world.placements ?? [] } } : {}),
    // A new game holds only the Effect Copies its starting items hold.
    ...(world.effects?.length ? { effects: { authored: world.effects, ledger: switched.modifiers, now: 0 } } : {}),
    ...(world.skills?.length ? { skills: { authored: world.skills, cooldowns: undefined, now: 0 } } : {}),
    media: sandboxMediaOf({
      list: world.worldOverview?.mediaList, overrides: {}, entities, personaId: played?.id, locations, items: world.items ?? [],
      itemInstances: playWorld.itemInstances ?? [], music: world.worldOverview?.bgm, gate: () => gate,
    }),
  };
  const on = heldGlobalTraits(activeTraits(traitState.traits, traitState.disabledTraitIds), playWorld);
  // An item's trait line stays only where it matches the end state, and it then stands for the trait's own line.
  const ownedOn = activeOwnedTraitIds(traitState.ownedTraits ?? {});
  const endsOn = (ownerId: OwnerId, traitId: string) =>
    (ownerId === null ? on.some((t) => t.id === traitId) : !!ownedOn[ownerId]?.includes(traitId));
  const stale = new Set(items.grantLines.filter((l) => endsOn(l.ownerId, l.traitId) !== l.on).map((l) => l.at));
  const itemLog = items.log.filter((_, at) => !stale.has(at));
  // A trait an item line names, or one the player switched on, gets no line of its own: the log already says it.
  const named = new Set([
    ...items.grantLines.filter((l) => l.on && !stale.has(l.at)), ...(redone?.applied.filter((s) => s.enabled) ?? []),
  ].map((l) => JSON.stringify([l.ownerId, l.traitId])));
  const startingTraits = [
    ...inAuthoredOrder(on, traitOrderIndex(traits, traitGroups)).map((trait) => ({ trait, ownerId: null })),
    ...playedRowTraits(traitState, playWorld),
  ].filter(({ trait, ownerId }) => !named.has(JSON.stringify([ownerId, trait.id])));
  const gate = traitGateInput(traitState, playWorld);
  return { state, statsOff, entityStats, startingTraits, traitState, itemEffects: { ledger: switched.ledger, modifiers: switched.modifiers, log: itemLog }, bodies: switched.bodies, gate };
}

/** The slice each trait state field fills, so a new field fails typecheck until it has one. */
const traitSlices = {
  stats: 'globalStats', traits: 'globalTraits', disabledTraitIds: 'disabledTraitIds', appliedValues: 'appliedTraitValues',
  cascadeOffTraitIds: 'cascadeOffTraitIds', ownedTraits: 'ownedTraits', entityStats: 'entityStats',
} as const satisfies Record<keyof TraitRuntimeState, keyof PlaythroughState>;

/** Each part of the fold by the play slices it fills, so a new part fails typecheck until it names them. */
const foldSlices = {
  traitState: Object.values(traitSlices),
  entityStats: ['entityStats', 'entityStatBaseline'],
  state: ['itemInstances'],
  itemEffects: ['itemEffects', 'modifiers'],
  bodies: ['bodies'],
  // Not play state.
  statsOff: [], startingTraits: [], gate: [],
} as const satisfies Record<keyof OpeningFold, readonly (keyof PlaythroughState)[]>;

type OpeningSlice = (typeof foldSlices)[keyof OpeningFold][number];

export const OPENING_SLICES: readonly OpeningSlice[] = [...new Set(Object.values(foldSlices).flat())];

/** The play state a fold gives: what a start, a second settle and a turn-one read take from it. */
export type OpeningSlices = Pick<PlaythroughState, OpeningSlice>;

export function openingSlices({ state, traitState, entityStats, itemEffects, bodies }: OpeningFold): OpeningSlices {
  return {
    globalStats: traitState.stats,
    globalTraits: traitState.traits,
    disabledTraitIds: traitState.disabledTraitIds,
    appliedTraitValues: traitState.appliedValues,
    cascadeOffTraitIds: traitState.cascadeOffTraitIds ?? {},
    ownedTraits: traitState.ownedTraits ?? {},
    entityStats,
    entityStatBaseline: entityStats,
    itemInstances: state.itemInstances ?? [],
    itemEffects: itemEffects.ledger,
    modifiers: itemEffects.modifiers,
    bodies,
  };
}

/** The `SandboxState` of turn one. */
export const openingStateOf = (world: OpeningFoldWorld, picks?: OpeningPicks, persona?: OpeningPersona): SandboxState =>
  openingFold(world, picks, persona).state;

/** The clock calendar of an authored run: it starts at the world's Default Time. Absent, the 8 AM start. */
export const defaultCalendar = (overview: OpeningFoldWorld['worldOverview']): WorldCalendar | undefined =>
  calendarFrom(authoredStartHour(null, overview));

/** The `SandboxState` an authoring run reads: turn one with the cast at the Sample Placement (Q210), its clock at
 *  the Default Time. Play never reads it, since New Game rolls its own book (Q215). */
export function authoringStateOf(world: OpeningFoldWorld, picks?: OpeningPicks, persona?: OpeningPersona): SandboxState {
  return authoringFoldOf(world, picks, persona).state;
}

/** {@link authoringStateOf} with the fold under it and the book that places the cast. */
export function authoringFoldOf(world: OpeningFoldWorld, picks?: OpeningPicks, persona?: OpeningPersona): {
  fold: OpeningFold; state: SandboxState; book: PositionBook;
} {
  const fold = openingFold(world, picks, persona);
  const { state } = fold;
  const playerAt = state.places?.location?.id;
  const { offLocationIds } = evaluateGates(
    { entities: world.entities ?? [], locations: world.locations ?? [], connections: world.connections ?? [] },
    { playedEntityId: playedEntityIdOf(persona?.ref ?? { source: 'none' }, world.entities ?? []), gate: fold.gate },
  );
  const on = withoutOffLocations(
    positionedCast(state.ownerTraits.entities ?? [], persona?.ref), world.locations ?? [], world.connections ?? [], offLocationIds, playerAt,
  );
  const placed = openingWorld(on.cast, on.locations, on.connections, playerAt, gatePick(fold.gate), startMinute(null, world.worldOverview));
  const book = placeAll(EMPTY_BOOK, placed);
  const calendar = defaultCalendar(world.worldOverview);
  return {
    fold, book,
    state: {
      ...state, ...scriptPlaces(book, placed),
      ...(calendar && { clock: { ...state.clock, calendar } }),
      ...(state.media && { media: { ...state.media, instances: genericInstancesOf(book.generics) } }),
    },
  };
}

/** What a script reads of where the cast stands in a live game. */
export type LivePlaces = Pick<SandboxState, 'positions' | 'genericPositions' | 'hides' | 'followers' | 'waiting' | 'routineNow'>;

/** A script run's state outside a turn: the live places, or the Sample Placement while nobody is placed (Q10). */
export function standaloneStateOf(world: OpeningFoldWorld, persona: OpeningPersona | undefined, live: LivePlaces): SandboxState {
  const placed = Object.keys(live.positions ?? {}).length > 0 || Object.keys(live.genericPositions ?? {}).length > 0;
  if (placed) return liveStateOf(world, persona, live);
  // A live playthrough keeps its own clock.
  const { fold, state } = authoringFoldOf(world, undefined, persona);
  return { ...state, clock: fold.state.clock };
}

/** Turn one's state with the cast where `live` places it, and nowhere else. */
export const liveStateOf = (world: OpeningFoldWorld, persona: OpeningPersona | undefined, live: LivePlaces): SandboxState =>
  ({ ...openingStateOf(world, undefined, persona), ...live });

/** `home` with its stats at their opening values, as turn one seeds them (Q8). */
export function openingHomeOf(home: UnitHome): UnitHome {
  switch (home.kind) {
    case 'globalStat':
    case 'entityStat': return { ...home, stat: { ...home.stat, value: statStartValue(home.stat) } };
    case 'blueprintStat': return { ...home, stat: { ...home.stat, value: statStartValue(home.stat) }, groupStats: atStartValues(home.groupStats) };
    default: return home;
  }
}
