import { useCallback } from 'react';
import type {
  Effect, ModifierLedger, Connection, Currency, Entity, EntityPositions, GameLocation, GenericStates, InventoryOwner, UniqueStates, Item, ItemInstance, Placement, RuntimeItem, OwnedTraitStates, Placeholder, PlayerStat, Trait, TraitGroup,
  WeatherKind, WorldOption, WorldOptionValues,
} from '@/types';
import { movementStates } from '../movementTag';
import type { Course } from '../positionEngine';
import type { Standings } from '../entityPresence';
import { idsAt, positionsIn } from '../entityPlaces';
import { entityNamed, scenePresentHere, type OwnedTraitsInForce, type StrangerLabels } from '../locationContext';
import type { GateTree } from '../traitGates';
import { activeOwnedTraitIds, borneByPlayer, inOwnerPlaces, withOwnerTrees, type OwnerTree } from '../ownedTraitsInPlay';
import type { ResolvedPersona } from '../persona';
import { treeStatTraits } from '../traitRuntime';
import { optionStatTraits } from '../worldOptions';
import { enabledOwnerStats, withTraitToggles, type OwnerStats } from '../statOwners';
import { resolveEntityTexts, resolveOwnedTraitTexts, type ResolveEntityText } from '../resolveWorldNames';
import { ownerStatParts, type StatPlacement } from '../statContext';
import type { ChipScene, ChipSceneTime, SceneEquipment } from './chipScene';
import { sceneEntityChipValues } from './chipValues';
import type { ValueLookup } from '../promptValues';

/** A trait's own text under its own pins; an owned trait passes its owner. */
export type ResolveTraitText = (trait: Trait, text: string, owner?: Entity | null) => string;

/** The playthrough as the game view holds it, after placeholder resolution. */
export interface LiveSceneSources {
  overview: string;
  /** The stats in force under the active traits. */
  stats: PlayerStat[];
  /** Where the world's stats sit, as authored. */
  statPlacement: StatPlacement;
  /** The traits in force, in authored order. */
  traits: Trait[];
  traitGroups: TraitGroup[];
  /** Each entity's owned trait picks and switch-offs. None when absent. */
  ownedTraits?: OwnedTraitStates;
  /** Global scope's tree. Absent, the traits keep their own places and the groups are `traitGroups`. */
  global?: GateTree;
  /** Each entity owner's tree, links expanded. An entity with none reads its owned traits alone. */
  owners?: readonly OwnerTree[];
  /** Each entity's stat values. None when absent. */
  entityStats?: OwnerStats;
  /** The world's Options, whose current values' rows switch entity stats too. None when absent. */
  options?: readonly WorldOption[];
  /** The playthrough's Option values. Absent ⇒ each Option's default. */
  optionValues?: WorldOptionValues;
  /** The entities the player plays as, whose stats are the player's. None when absent. */
  playedEntities?: readonly Entity[];
  resolve: (text: string) => string;
  /** A trait's own text under its own pins, with an owned trait's owner as the Entity Name. */
  resolveTrait: ResolveTraitText;
  /** An entity's own text, with that entity as the Entity Name. */
  resolveEntity: ResolveEntityText;
  persona: ResolvedPersona | null;
  location: GameLocation | null;
  locations: GameLocation[];
  connections: Connection[];
  /** The travel gate: whether the player at the first place may be moved into the second (Q3). */
  canEnter?: (fromId: string | null | undefined, toId: string) => boolean;
  /** The authored cast. */
  entities: Entity[];
  /** The authored cast plus every runtime character this playthrough discovered. */
  allEntities: Entity[];
  /** Where the cast stands now, runtime characters included. */
  standings: Standings;
  /** Who the recent turns named as taking part. */
  participants: string[];
  notes: string;
  time: ChipSceneTime | null;
  /** The World Weather, or none while the world allows Clear alone or page one is about to read it. */
  weather?: WeatherKind | null;
  /** The world's shared placeholders. */
  placeholders: readonly Placeholder[];
  /** The world's authored items. None when absent. */
  items?: readonly Item[];
  /** Every Item Instance in play. None when absent. */
  itemInstances?: readonly ItemInstance[];
  /** The runtime items the Inventory pass made. None when absent. */
  runtimeItems?: readonly RuntimeItem[];
  /** The world's authored Effects. None when absent. */
  effects?: readonly Effect[];
  /** The Modifier copies each holder holds. None when absent. */
  modifierLedger?: ModifierLedger;
  /** The story clock's `gameTime`, which timed Modifiers end against; set while `time` is null too. 0 when absent. */
  gameTime?: number;
  /** The world's Currencies. None when absent. */
  currencies?: readonly Currency[];
  /** The world's Placements. None when absent. */
  placements?: readonly Placement[];
  /** The label each unmet stranger's roster block prints, by entity id. None when absent. */
  strangerLabels?: StrangerLabels;
  /** What each owner's slots in force read. No slots when absent. */
  equipment?: SceneEquipment;
  /** The Unique entities' routines, saved engine states and the story minute the Movement tags read. No tags when absent. */
  movement?: { routines: readonly Course[]; uniques: Readonly<UniqueStates>; now: number };
}

/** The world under a running turn's code writes, which React has not rendered yet. Each absent field keeps
 *  the live one. */
export interface SceneWrites {
  activeStats?: PlayerStat[];
  activeTraits?: Trait[];
  /** Each entity's owned trait state after the box's switches and cascades. */
  ownedTraits?: OwnedTraitStates;
  entityStats?: OwnerStats;
  resolve?: (text: string) => string;
  resolveTrait?: ResolveTraitText;
  resolveEntity?: ResolveEntityText;
  /** Story hours the turn's clock advances moved the time to. */
  elapsed?: number;
  /** Where the turn moved positioned entities, over the live positions. */
  positions?: Readonly<EntityPositions>;
  /** Runtime characters the turn made before they reach the live cast. */
  addedEntities?: readonly Entity[];
  /** The follow states the turn's moves left, over the live ones. */
  uniques?: Readonly<UniqueStates>;
  /** Where the turn's moves left each Generic entity's Generic Entity Instances, over the live ones. */
  generics?: Readonly<GenericStates>;
  /** The authored cast with names and Stranger Names under the box's pins, over the live entries by id. */
  entities?: readonly Entity[];
  /** The stranger labels read from `entities`. */
  strangerLabels?: StrangerLabels;
}

/**
 * The playthrough as a Chip Scene, at `location` (the live one when absent) and, when a before box is in
 * flight, under its writes. The scene reads no live state after it is built.
 */
export function liveChipScene(
  sources: LiveSceneSources,
  location?: GameLocation | null,
  box?: SceneWrites | null,
): ChipScene {
  // Each entity's text resolves with that entity as its owner, as trait text resolves under its own pins.
  const resolveEntity = box?.resolveEntity ?? sources.resolveEntity;
  const resolveTrait = box?.resolveTrait ?? sources.resolveTrait;
  // An entity's links join its owned traits, each resolved with the entity as its owner.
  const ownText = (entities: Entity[]) => resolveOwnedTraitTexts(
    resolveEntityTexts(withOwnerTrees(entities, sources.owners), resolveEntity), resolveTrait, resolveEntity,
  );
  const placesOf = positionsIn({
    positions: box?.positions ? { ...sources.standings.positions, ...box.positions } : sources.standings.positions,
    generics: box?.generics ?? sources.standings.generics,
  });
  // The box's cast replaces the live entries by id; a runtime character keeps its own.
  const boxCastById = box?.entities && new Map(box.entities.map((e) => [e.id, e]));
  const underBox = (entities: Entity[]) => (boxCastById ? entities.map((e) => boxCastById.get(e.id) ?? e) : entities);
  const allEntities = ownText(underBox(box?.addedEntities ? [...sources.allEntities, ...box.addedEntities] : sources.allEntities));
  const persona = sources.persona && { ...sources.persona, entity: ownText([sources.persona.entity])[0] };
  const loc = location ?? sources.location;
  const travelGate = sources.canEnter;
  const presentIds = idsAt(loc?.id, allEntities, placesOf);
  // Who has taken part lately, minus anyone the dialogue merely kept naming: an authored entity who lives
  // elsewhere is dropped, while ad-hoc and just-arrived characters stay (visitors reach `presentIds`
  // through the discovered-entity path). An ad-hoc name matches nobody and rides as a name.
  const inSceneIds: string[] = [];
  const inSceneNames: string[] = [];
  for (const name of scenePresentHere(sources.participants, allEntities, presentIds)) {
    const known = entityNamed(allEntities, name);
    if (known) inSceneIds.push(known.id);
    else inSceneNames.push(name);
  }
  // A trait's own description resolves with its own pins, so the AI reads the same words the player's card
  // shows; the scene's resolve then covers the group headers, since trait text is token-free by then.
  // The global traits sit where global scope's tree places them.
  const globalTree = sources.global;
  const traits = inOwnerPlaces(box?.activeTraits ?? sources.traits, globalTree).map((trait) =>
    trait.aiDescription ? { ...trait, aiDescription: resolveTrait(trait, trait.aiDescription) } : trait,
  );

  const ownedInForce = inForceByOwner(box?.ownedTraits ?? sources.ownedTraits);
  // An entity's Option rows, then its traits in force, switch its stats on and off.
  const ownTraits = treeStatTraits(sources.owners ?? [], ownedInForce);
  const optionWorld = { options: sources.options, optionValues: sources.optionValues };
  const ownedStats = enabledOwnerStats(withTraitToggles(
    box?.entityStats ?? sources.entityStats ?? {}, (id) => [...optionStatTraits(optionWorld, id), ...ownTraits(id)],
  ));
  return {
    overview: sources.overview,
    stats: box?.activeStats ?? sources.stats,
    statPlacement: sources.statPlacement,
    playedStats: ownerStatParts(sources.playedEntities ?? [], ownedStats),
    playedEntities: ownText([...(sources.playedEntities ?? [])]),
    traits,
    traitGroups: globalTree ? borneByPlayer(globalTree.groups) : sources.traitGroups,
    ownedTraits: ownedInForce,
    ownedStats,
    persona,
    playerName: persona?.entity.name ?? null,
    location: loc,
    locations: sources.locations,
    connections: sources.connections,
    ...(travelGate && { canEnter: (id: string) => travelGate(loc?.id, id) }),
    entities: allEntities,
    presentIds,
    inSceneIds,
    // Lore activates per turn inside the narration prompt builder, so the scene carries none.
    lore: [],
    notes: sources.notes,
    time: sources.time && box?.elapsed !== undefined ? { ...sources.time, elapsed: box.elapsed } : sources.time,
    weather: sources.weather ?? null,
    resolve: box?.resolve ?? sources.resolve,
    resolveEntity,
    placeholders: sources.placeholders,
    items: sources.items,
    itemInstances: sources.itemInstances,
    runtimeItems: sources.runtimeItems,
    effects: sources.effects,
    modifierLedger: sources.modifierLedger,
    gameTime: box?.elapsed ?? sources.gameTime,
    currencies: sources.currencies,
    placements: sources.placements,
    equipment: sources.equipment,
    placesOf,
    outerScopeEntities: ownText(underBox(sources.entities)),
    inSceneNames,
    strangerLabels: box?.strangerLabels ?? sources.strangerLabels,
    ...(sources.movement && {
      movement: movementStates(sources.movement.routines, box?.uniques ?? sources.movement.uniques, sources.movement.now),
    }),
  };
}

/** The entity chips of `scene` with only `sceneEntities` on the roster at `location`, where the scene places them. */
export const sceneRosterValues = (scene: ChipScene, location: GameLocation | null, sceneEntities: readonly Entity[]): ValueLookup =>
  sceneEntityChipValues(scene, idsAt(location?.id, sceneEntities, scene.placesOf));

/** The owners at `location` in the Inventory pass (Q62): the scene's entities there, at their Position in `standings`
 *  when given, without the played ones, then `discovered`. */
export function inventoryOwnersIn(
  scene: ChipScene, location: GameLocation | null, discovered: readonly InventoryOwner[], standings?: Standings,
): InventoryOwner[] {
  const played = new Set([scene.persona?.entity.id, ...(scene.playedEntities ?? []).map((e) => e.id)]);
  const here = new Set(standings ? idsAt(location?.id, scene.entities, positionsIn(standings)) : scene.presentIds);
  return [
    ...scene.entities.filter((e) => here.has(e.id) && !played.has(e.id)).map((e) => ({ id: e.id, name: e.name })),
    ...discovered,
  ];
}

/** Each entity's owned traits in force: its picks on, and the ones an item grant holds. */
const inForceByOwner = (states: OwnedTraitStates | undefined): OwnedTraitsInForce => activeOwnedTraitIds(states ?? {});

/** The live adapter: one memoized builder over the playthrough's contexts. */
export function useLiveChipScene(sources: LiveSceneSources): (location?: GameLocation | null, box?: SceneWrites | null) => ChipScene {
  const {
    overview, stats, statPlacement, traits, traitGroups, ownedTraits, global, owners, entityStats, options, optionValues, playedEntities, resolve, resolveTrait, resolveEntity, persona,
    location, locations, connections, canEnter, entities, allEntities, standings, participants, notes, time, placeholders, items, itemInstances, runtimeItems, effects, modifierLedger, gameTime, currencies, placements, strangerLabels, equipment, movement,
  } = sources;
  return useCallback(
    (at?: GameLocation | null, box?: SceneWrites | null) => liveChipScene({
      overview, stats, statPlacement, traits, traitGroups, ownedTraits, global, owners, entityStats, options, optionValues, playedEntities, resolve, resolveTrait, resolveEntity, persona,
      location, locations, connections, canEnter, entities, allEntities, standings, participants, notes, time, placeholders, items, itemInstances, runtimeItems, effects, modifierLedger, gameTime, currencies, placements, strangerLabels, equipment, movement,
    }, at, box),
    [
      overview, stats, statPlacement, traits, traitGroups, ownedTraits, global, owners, entityStats, options, optionValues, playedEntities, resolve, resolveTrait, resolveEntity, persona,
      location, locations, connections, canEnter, entities, allEntities, standings, participants, notes, time, placeholders, items, itemInstances, runtimeItems, effects, modifierLedger, gameTime, currencies, placements, strangerLabels, equipment, movement,
    ],
  );
}
