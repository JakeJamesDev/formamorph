// Owned traits during play: which are active, and the pins every owner's traits and bands lay.

import type {
  DiscoveredEntity, Entity, OwnedTraitState, OwnedTraitStates, PersonaRef, Placeholder, Trait, TraitGroup,
} from '@/types';
import { inCast, playsAs, resolveOwners, type Owner, type OwnerWorld } from './owners';
import { copyLookup, customPersonaEntity, readerFor, type CopyLookup, type CopyReader } from './blueprints';
import { characterAsPlayer } from './builtinPlaceholders';
import { entityTexts } from './entityTexts';
import { bindBlueprintPins, bindStatPins, collectPins, type EntityPinStats, type PinnableStat, type PinSources } from './placeholderPins';
import { blueprintIds } from './placeholderBlueprints';
import type { PlaceholderHomesWorld } from './placeholderHomes';
import { statBlueprintIds, type StatLinkWorld } from './statLinks';
import { bindOwnedTraits, type LibraryJoinWorld } from './portableTraits';
import { INITIAL_SOURCE_TURN_ID } from './runtimeCharacters';
import { withRecordedModifiers } from './ownedTraitState';
import { defaultPicks, exclusiveSiblings, inAuthoredOrder, statsOffFor, traitOrderIndex, type StatGatesOff } from './traitEffects';
import type { GateInput, GateOwner } from './traitGates';
import type { OwnerId } from './scope';
import { nodePlacement, placeableGroupIds } from './ownerTree';
import { mapPreservingIdentity } from './utils';
import { optionPinLists, type OptionStatWorld } from './worldOptions';

/** The entity whose owned traits are the player's own: the played persona's, or null. */
export const playedEntityId = (ref: PersonaRef | undefined): string | null =>
  (ref && ref.source !== 'none' ? ref.entityId : null);

/** One owner's picks in force: the chosen ids less those switched off. */
export const pickedOn = (s: OwnedTraitState): string[] => {
  const off = new Set(s.disabled ?? []);
  return s.chosen.filter((t) => !off.has(t));
};

/** One owner's traits in force by an item grant alone (Q52): granted, gate open, and not picked on. */
export const grantOnlyIds = (s: OwnedTraitState | undefined): string[] => {
  if (!s?.granted?.length) return [];
  const picked = new Set(pickedOn(s));
  const waiting = new Set(s.grantedOff ?? []);
  return s.granted.filter((t) => !picked.has(t) && !waiting.has(t));
};

/** Entity id → its active owned trait ids: the chosen ones less those switched off, then the ones only an
 *  item grant holds. */
export function activeOwnedTraitIds(states: Readonly<OwnedTraitStates>): Record<string, string[]> {
  return Object.fromEntries(Object.entries(states).map(([id, s]) => [id, [...pickedOn(s), ...grantOnlyIds(s)]]));
}


/** The characters added from the library at Enter World, among the discovered cast. */
export const addedCharacters = (discovered: readonly DiscoveredEntity[]): Entity[] =>
  discovered.filter((d) => d.sourceTurnId === INITIAL_SOURCE_TURN_ID).map((d) => d.entity);

/** The characters play discovered after the opening, as stored. */
export const laterDiscovered = (discovered: readonly DiscoveredEntity[]): Entity[] =>
  discovered.filter((d) => d.sourceTurnId !== INITIAL_SOURCE_TURN_ID).map((d) => d.entity);

/** The library entities a playthrough holds, whose nodes sit last in the one tree: the library persona, then
 *  the added characters, with their owned trait requirements bound to the world. */
export const inPlayLibrary = (
  world: LibraryJoinWorld, libraryPersona: Entity | null | undefined, added: readonly Entity[] = [],
): Entity[] => [...(libraryPersona ? [libraryPersona] : []), ...added].map((e) => bindOwnedTraits(e, world));

/** `library` without `from`'s library persona unless `to` still plays it; `library` itself when none leaves. */
export const libraryUnder = (
  library: readonly Entity[], from: PersonaRef | undefined, to: PersonaRef | undefined,
): readonly Entity[] => {
  const left = from?.source === 'library' && !(to?.source === 'library' && to.entityId === from.entityId) ? from.entityId : null;
  return left === null ? library : library.filter((entity) => entity.id !== left);
};

/** Global scope's tree and every present entity owner as the gate module reads them in play: the world's
 *  entities, then the library's. Each owner's held traits carry the rows `ownedTraits` recorded. */
export const inPlayOwners = (
  world: OwnerWorld, persona: PersonaRef | undefined, library: readonly Entity[] = [], ownedTraits?: OwnedTraitStates,
): Pick<GateInput, 'global' | 'owners'> => {
  const { global, owners } = resolveOwners(world, persona, library).gate;
  return { global, owners: withRecordedModifiers(owners, ownedTraits) };
};

/** Every entity owner's tree, present or not, which a record of applied rows is taken from. */
export const allOwnerTrees = (world: OwnerWorld, library: readonly Entity[] = []): readonly Owner[] =>
  resolveOwners(world, undefined, library).owners;

/** The player-facing Traits tree: global scope's rows at the top level, and a node for each present
 *  entity owner with its tree below it. Trait ids are the originals', so active state reads them as they
 *  are; a trait under two owners is two rows with one id, told apart by the owner whose node holds it. */
export interface OwnerTraitTree {
  groups: TraitGroup[];
  traits: Trait[];
  /** Entity node id → the entity it draws. */
  entityNodes: Map<string, Entity>;
  /** Group row id → the entity owner whose tree holds it: the node itself and every group below it. Global
   *  groups are absent, so a trait row's owner is its group's, else global scope. */
  ownerOfGroup: Map<string, string>;
  owners: Owner[];
}

/** The row id of an entity owner's group. Two owners may link one group, so its id alone cannot be a row. */
export const ownerGroupId = (ownerId: string, groupId: string): string => `${ownerId}/${groupId}`;

/** Every present owner's tree in one list, in the order Enter World and the Traits tab draw it: an entity
 *  node sits where its placement puts it; an unplaced node goes to the end of the top level, in entity
 *  order, and the library's nodes come last. The picked persona takes the Custom Persona entity's slot,
 *  leaving its own placement; the marked entity's node, when present, follows it directly. */
export function ownerTraitTree(world: OwnerWorld, persona: PersonaRef | undefined, library: readonly Entity[] = []): OwnerTraitTree {
  const { global, owners } = resolveOwners(world, persona, library);
  const played = playedEntityId(persona);
  const marked = customPersonaEntity(world.entities);
  // The entity whose place a node takes: the marked entity for the picked persona, else its own.
  const slotOf = (b: Owner) => (marked && b.id === played ? marked : b.entity);
  const rank = new Map(owners.map((b, i) => [b.id, i]));
  // Two nodes in one slot: the picked persona comes first, the marked entity right after.
  const playedFirst = (a: Owner, b: Owner) => (a.id === played ? -1 : b.id === played ? 1 : 0);
  const nodes = owners.filter((b) => b.present)
    .sort((a, b) => (rank.get(slotOf(a).id)! - rank.get(slotOf(b).id)!) || playedFirst(a, b));
  const placeable = placeableGroupIds(world.traitGroups);
  const libraryIds = new Set(library.map((e) => e.id));
  const placementOf = (b: Owner) => {
    const slot = slotOf(b);
    return libraryIds.has(slot.id) ? null : nodePlacement(slot.traitPlacement, slot, placeable);
  };
  const rootGroupIds = new Set(global.groups.map((g) => g.id));
  const atRoot = (ref: string | null | undefined) => ref == null || !rootGroupIds.has(ref);
  const rootSorts = [
    ...global.groups.map((g, i) => (atRoot(g.parentId) ? g.order ?? i : -1)),
    ...global.traits.map((t, i) => (atRoot(t.groupId) ? t.order ?? i : -1)),
    ...nodes.map(placementOf).map((p) => (p?.groupId === null ? p.order : -1)),
  ];
  const firstNodeOrder = Math.max(-1, ...rootSorts) + 1;

  const groups = [...global.groups];
  const traits = [...global.traits];
  const entityNodes = new Map<string, Entity>();
  const ownerOfGroup = new Map<string, string>();
  let unplaced = 0;
  for (const owner of nodes) {
    entityNodes.set(owner.id, owner.entity);
    ownerOfGroup.set(owner.id, owner.id);
    const placement = placementOf(owner);
    groups.push({
      id: owner.id, name: owner.name,
      parentId: placement?.groupId ?? null, order: placement ? placement.order : firstNodeOrder + unplaced++,
    });
    const ownIds = new Set(owner.groups.map((g) => g.id));
    const parent = (ref: string | null | undefined) => (ref != null && ownIds.has(ref) ? ownerGroupId(owner.id, ref) : owner.id);
    for (const g of owner.groups) {
      groups.push({ ...g, id: ownerGroupId(owner.id, g.id), parentId: parent(g.parentId) });
      ownerOfGroup.set(ownerGroupId(owner.id, g.id), owner.id);
    }
    for (const t of owner.traits) traits.push({ ...t, groupId: parent(t.groupId) });
  }
  return { groups, traits, entityNodes, ownerOfGroup, owners };
}

/**
 * The tree with only the nodes the player may see: those in `scene`, the player's own and `keep` (the library
 * owners). A dropped node takes its groups and traits. A node in `labels` is a stranger, drawn under that label.
 */
export function inSceneTraitTree(
  tree: OwnerTraitTree,
  { scene, keep, labels }: { scene: ReadonlySet<string>; keep: ReadonlySet<string>; labels: ReadonlyMap<string, string> },
): OwnerTraitTree {
  const players = new Set(playerEntityIds(tree));
  const shown = (id: string) => scene.has(id) || keep.has(id) || players.has(id);
  const ownerOfGroup = new Map([...tree.ownerOfGroup].filter(([, owner]) => shown(owner)));
  const entityNodes = new Map<string, Entity>();
  for (const [id, entity] of tree.entityNodes) {
    if (!shown(id)) continue;
    const label = labels.get(id);
    entityNodes.set(id, label === undefined ? entity : { ...entity, name: label });
  }
  const kept = (groupId: string | null | undefined) => {
    const owner = groupId == null ? undefined : tree.ownerOfGroup.get(groupId);
    return owner === undefined || shown(owner);
  };
  return {
    ...tree,
    entityNodes,
    ownerOfGroup,
    groups: tree.groups
      .filter((g) => kept(g.id))
      .map((g) => {
        const label = labels.get(g.id);
        return label !== undefined && entityNodes.has(g.id) ? { ...g, name: label } : g;
      }),
    traits: tree.traits.filter((t) => kept(t.groupId)),
  };
}

/** The entity nodes that are the player's, in node order: the played persona, and the Custom Persona
 *  entity under None and a library persona. Each wears the You mark. */
export const playerEntityIds = (tree: Pick<OwnerTraitTree, 'owners'>): string[] =>
  tree.owners.filter((b) => b.isPlayer && b.present).map((b) => b.id);

/** The owner a tree row belongs to: its group's entity owner, else null for global scope. */
export const rowOwner = (tree: Pick<OwnerTraitTree, 'ownerOfGroup'>, row: Pick<Trait, 'groupId'>): OwnerId =>
  (row.groupId != null ? tree.ownerOfGroup.get(row.groupId) : undefined) ?? null;

/** What every owner's pins are read from in play. */
export interface OwnerPinState {
  world: OwnerWorld;
  persona: PersonaRef | undefined;
  /** The library entities the playthrough holds, the library persona among them. */
  library?: readonly Entity[];
  /** The chosen global traits as the save holds them: the root's originals. */
  globalTraits: readonly Trait[];
  /** The world's Options and the values in force: their pins, and their stat toggles ahead of the traits'. Absent = none. */
  optionStats?: OptionStatWorld;
  /** The stats whose Enabled gate failed at the last commit, whose bands lay no pins. Absent ⇒ every gate holds. */
  statGatesOff?: StatGatesOff;
  /** The global traits switched off. */
  disabledTraitIds?: readonly string[];
  /** Entity id → its active trait ids: owned ones, and originals it links. */
  owned: Readonly<Record<string, readonly string[]>>;
  /** The world's shared placeholders, the blueprints among them. */
  sharedPlaceholders: readonly Placeholder[];
  /** Each entity's own stat values, by entity id. Absent = no entity band pins. */
  entityStats?: Readonly<Record<string, readonly PinnableStat[]>>;
  /** The world's Blueprints: a band on a Blueprint stat pins only its owner's copy of a Blueprint placeholder. */
  blueprints?: PinBlueprints;
}

/** The ids of the world's Blueprint stats and Blueprint placeholders. */
export interface PinBlueprints {
  stats: ReadonlySet<string>;
  placeholders: ReadonlySet<string>;
}

/** {@link PinBlueprints} read off a world's stat and placeholder lists. */
export const pinBlueprintsOf = (world: StatLinkWorld & PlaceholderHomesWorld): PinBlueprints =>
  ({ stats: statBlueprintIds(world), placeholders: blueprintIds(world) });

/** The pins in force per owner. */
export interface PinSet {
  /** The pins every text reads: global, persona and every entity's traits and bands. Only a Blueprint pin lands per owner, on its copy. */
  world: Record<string, string>;
  /** One owner's own text. Every owner reads `world`; only its copies differ. */
  of: (ownerId: string | null | undefined) => Record<string, string>;
  /** The trait with its blueprint pins traced to that owner's copies, for its own card. */
  bind: (trait: Trait, ownerId: string | null | undefined) => Trait;
  /** The copy lookup an owner's trait text resolves its blueprint chips through. */
  copies: (ownerId: string | null | undefined) => CopyLookup;
}

/** Owner pin state and the world-level sources, as one collection reads them. */
type OwnerPinSources = Omit<PinSources, 'traits' | 'disabledTraitIds' | 'statsOff' | 'entityBands' | 'options'>;

/** {@link ownerPins} with its sources shown: what the one collection lays, for a reader that wants the layers. */
export interface OwnerPinPlan {
  sources: PinSources;
  bind: PinSet['bind'];
  copies: PinSet['copies'];
}

/**
 * The pins every text reads, one collection for all. Inside one kind the cast lays first in entity order, then
 * the played entities, then global scope, so the later lay wins. Each entity's stats follow its own traits.
 */
export function ownerPins(state: OwnerPinState, sources: OwnerPinSources): PinSet {
  const plan = ownerPinPlan(state, sources);
  const pins = collectPins(plan.sources);
  return { world: pins, of: () => pins, bind: plan.bind, copies: plan.copies };
}

/** The one collection {@link ownerPins} runs, before it runs. */
export function ownerPinPlan(state: OwnerPinState, sources: OwnerPinSources): OwnerPinPlan {
  const { world, persona, library = [], owned, sharedPlaceholders, entityStats = {}, blueprints: pinBlueprints, optionStats = {} } = state;
  const { global, owners } = resolveOwners(world, persona, library);
  const played = playedEntityId(persona);
  const playedOwners = owners.filter((b) => b.isPlayer);
  const allEntities = [...world.entities, ...library];
  const personaEntity = played ? allEntities.find((e) => e.id === played) ?? null : null;
  const libraryIds = new Set(library.map((e) => e.id));
  const playsHere = (e: Entity) => (libraryIds.has(e.id) ? e.id === played : playsAs(e, persona));
  const presentHere = (e: Entity) => libraryIds.has(e.id) || playsHere(e) || inCast(e, persona);
  // No owner, which is global scope, reads the played text.
  const readsPlayed = (id: string | null | undefined) => !id || playedOwners.some((b) => b.id === id)
    || allEntities.some((e) => e.id === id && playsHere(e));

  const blueprints = { placeholders: sharedPlaceholders, entities: world.entities };
  const readerOf = (id: string | null | undefined): CopyReader => (readsPlayed(id)
    ? readerFor(persona, personaEntity, true)
    : readerFor(persona, allEntities.find((e) => e.id === id) ?? null, false));
  const bind = (trait: Trait, id: string | null | undefined) => bindBlueprintPins(trait, blueprints, readerOf(id));
  const lookups = new Map<string | null, CopyLookup>();
  const copies = (id: string | null | undefined) => {
    const key = readsPlayed(id) ? null : id!;
    let lookup = lookups.get(key);
    if (!lookup) lookups.set(key, (lookup = copyLookup(blueprints, readerOf(id))));
    return lookup;
  };
  const activeIn = (owner: Owner | undefined) => {
    const on = new Set(owner ? owned[owner.id] ?? [] : []);
    return owner ? owner.traits.filter((t) => on.has(t.id)) : [];
  };

  const off = new Set(state.disabledTraitIds ?? []);
  const tree = ownerTraitTree(world, persona, library);
  const heldIds = new Set(global.traits.map((t) => t.id));
  const playedOwn = playedOwners.flatMap((b) => activeIn(b).filter((t) => !b.linkOf.has(t.id)));
  const treeOrder = traitOrderIndex(tree.traits, tree.groups);
  const globalOn = inAuthoredOrder(state.globalTraits.filter((t) => heldIds.has(t.id)), treeOrder).filter((t) => !off.has(t.id));
  const playedOn = [
    ...inAuthoredOrder(playedOwn, treeOrder),
    ...playedOwners.flatMap((b) => inOwnerOrder(activeIn(b).filter((t) => b.linkOf.has(t.id)), b)),
  ].filter((t) => !off.has(t.id));
  const castOwners = owners.filter((b) => b.present && !b.isPlayer);
  const castLaid = castOwners.flatMap((b) => inOwnerOrder(activeIn(b), b).map((t) => bind(t, b.id)));

  // Each entity's own bands, cast first, in entity order, then the played entities'.
  const isBlueprint = (id: string) => !!pinBlueprints?.placeholders.has(id);
  const bandsOf = (entity: Entity): EntityPinStats[] => {
    const held = entityStats[entity.id];
    if (!held?.length) return [];
    const reader = readerOf(entity.id);
    const stats = held.map((s) => bindStatPins(s, blueprints, reader, !!pinBlueprints?.stats.has(s.id), isBlueprint));
    return [{ ownerId: entity.id, stats, statsOff: statsOffFor(state.statGatesOff, entity.id) }];
  };
  const present = allEntities.filter(presentHere);
  const entityBands = [
    ...present.filter((e) => !playsHere(e)).flatMap(bandsOf),
    ...present.filter(playsHere).flatMap(bandsOf),
  ];

  const traits = [...castLaid, ...[...playedOn, ...globalOn].map((t) => bind(t, null))];
  const options = optionPinLists(optionStats.options, optionStats.optionValues);
  return { sources: { ...sources, traits, statsOff: statsOffFor(state.statGatesOff, null), entityBands, options }, bind, copies };
}

/** What an editor preview of one owner's trait text reads: its copies and the pins in force on it. */
export interface OwnerPreview {
  copies: CopyLookup;
  pins: Record<string, string>;
}

/**
 * One owner's trait text as a new game would read it with `traitId` on: the owner's default traits and
 * `traitId`, minus its exclusive siblings, laying their pins on the owner's copies. Null when the world has
 * no such owner.
 */
export function ownerPreview(
  world: OwnerWorld, sharedPlaceholders: readonly Placeholder[], placeholders: readonly Placeholder[], ownerId: string, traitId: string,
): OwnerPreview | null {
  const owner = resolveOwners(world, undefined).owners.find((b) => b.id === ownerId);
  const trait = owner?.traits.find((t) => t.id === traitId);
  if (!owner || !trait) return null;
  const retired = new Set(exclusiveSiblings(trait, owner.traits, owner.groups));
  const defaults = defaultPicks(owner.traits, owner.groups);
  const on = [...defaults.filter((id) => !retired.has(id)), traitId];
  const set = ownerPins(
    { world, persona: undefined, globalTraits: [], owned: { [ownerId]: [...new Set(on)] }, sharedPlaceholders },
    { placeholders },
  );
  return { copies: set.copies(ownerId), pins: set.of(ownerId) };
}

const inOwnerOrder = (traits: readonly Trait[], owner: Owner): Trait[] =>
  inAuthoredOrder(traits, traitOrderIndex(owner.traits, owner.groups));

/** One owner's effective tree, as an entity's AI context reads it. */
export type OwnerTree = Pick<GateOwner, 'id' | 'traits' | 'groups'>;

/** Each entity with its owner tree as its traits and groups, so its links read like owned traits. An entity
 *  with no owner, or with nothing linked, stays as it is. */
export function withOwnerTrees(entities: readonly Entity[], trees: readonly OwnerTree[] | undefined): Entity[] {
  const byId = new Map((trees ?? []).map((tree) => [tree.id, tree]));
  return mapPreservingIdentity(entities, (entity) => {
    const tree = byId.get(entity.id);
    // An owner tree is the owned lists, as they are, then each link's expansion.
    const linksNothing = !tree
      || (tree.traits.length === (entity.traits?.length ?? 0) && tree.groups.length === (entity.traitGroups?.length ?? 0));
    return linksNothing ? entity : { ...entity, traits: [...tree.traits], traitGroups: [...tree.groups] };
  });
}

/** The traits where the owner's tree places them, so a linked original sits at its link and never under
 *  Blueprints. A trait the tree lacks keeps its own place. */
export function inOwnerPlaces(traits: readonly Trait[], tree: Pick<OwnerTree, 'traits'> | undefined): Trait[] {
  const placed = new Map((tree?.traits ?? []).map((t) => [t.id, t]));
  return mapPreservingIdentity(traits, (trait) => {
    const at = placed.get(trait.id);
    return !at || (at.groupId === trait.groupId && at.order === trait.order) ? trait : { ...trait, groupId: at.groupId, order: at.order };
  });
}

/** Each item with the Entity Name in its name and AI description written as the Persona Name, for items the
 *  player has. */
export const borneByPlayer = <T extends { name: string; aiDescription?: string }>(items: readonly T[]): T[] =>
  mapPreservingIdentity(items, (item) => {
    const name = characterAsPlayer(item.name);
    const aiDescription = item.aiDescription && characterAsPlayer(item.aiDescription);
    return name === item.name && aiDescription === item.aiDescription ? item : { ...item, name, aiDescription };
  });


/** The Traits tab tree with each linked row named for its entity owner. `named` reads an original's authored
 *  text with that entity as the Entity Name; the player's rows and owned rows keep their names. */
export function withOwnerNames(
  tree: OwnerTraitTree, originals: Pick<OwnerWorld, 'traits' | 'traitGroups'>,
  named: (text: string, owner: Entity, trait?: Trait) => string,
): OwnerTraitTree {
  const traitsById = new Map(originals.traits.map((t) => [t.id, t]));
  const groupsById = new Map(originals.traitGroups.map((g) => [g.id, g]));
  const linkedTo = (ownerId: string, id: string) => tree.owners.find((b) => b.id === ownerId)?.linkOf.has(id) ?? false;
  const traits = mapPreservingIdentity(tree.traits, (row) => {
    const ownerId = rowOwner(tree, row);
    if (ownerId === null) return row;
    const entity = tree.entityNodes.get(ownerId);
    const original = traitsById.get(row.id);
    if (!entity || !original || !linkedTo(ownerId, row.id)) return row;
    const name = named(original.name, entity, original);
    return name === row.name ? row : { ...row, name };
  });
  const groups = mapPreservingIdentity(tree.groups, (row) => {
    const ownerId = tree.ownerOfGroup.get(row.id);
    const entity = ownerId ? tree.entityNodes.get(ownerId) : undefined;
    const originalId = ownerId && row.id.startsWith(`${ownerId}/`) ? row.id.slice(ownerId.length + 1) : '';
    const original = groupsById.get(originalId);
    if (!entity || !original || !linkedTo(ownerId!, originalId)) return row;
    const name = named(original.name, entity);
    return name === row.name ? row : { ...row, name };
  });
  return traits === tree.traits && groups === tree.groups ? tree : { ...tree, traits, groups };
}

/** The tree with each stranger's own trait and group names read from the authored text with the stranger's
 *  label as the Entity Name. `raw` holds the authored entities; `named` resolves a text for a relabeled node. */
export function withStrangerNames(
  tree: OwnerTraitTree, strangers: ReadonlySet<string>, raw: readonly Entity[],
  named: (text: string, owner: Entity, trait?: Trait) => string,
): OwnerTraitTree {
  if (strangers.size === 0) return tree;
  const rawById = new Map(raw.map((e) => [e.id, e]));
  const strangerOf = (id: string | null | undefined) => (id != null && strangers.has(id) ? id : undefined);
  /** `row` named from the stranger's authored `original`, or `row` itself when nothing changes. */
  const relabel = <R extends { name: string }>(row: R, ownerId: string | undefined, original: { name: string } | undefined, trait?: Trait): R => {
    const entity = ownerId ? tree.entityNodes.get(ownerId) : undefined;
    if (!entity || !original) return row;
    const name = named(original.name, entity, trait);
    return name === row.name ? row : { ...row, name };
  };
  const traits = mapPreservingIdentity(tree.traits, (row) => {
    const ownerId = strangerOf(rowOwner(tree, row));
    const original = ownerId ? rawById.get(ownerId)?.traits?.find((t) => t.id === row.id) : undefined;
    return relabel(row, ownerId, original, original);
  });
  const groups = mapPreservingIdentity(tree.groups, (row) => {
    const ownerId = strangerOf(tree.ownerOfGroup.get(row.id));
    if (!ownerId || !row.id.startsWith(`${ownerId}/`)) return row;
    const original = rawById.get(ownerId)?.traitGroups?.find((g) => g.id === row.id.slice(ownerId.length + 1));
    return relabel(row, ownerId, original);
  });
  return traits === tree.traits && groups === tree.groups ? tree : { ...tree, traits, groups };
}

/** A tree whose trait text primes: global scope's, with no entity, or an entity owner's. */
type PrimingTree = Pick<Owner, 'traits' | 'groups'> & ({ entity: null } | Pick<Owner, 'id' | 'entity' | 'isPlayer'>);

/** What roll priming walks per owner, whoever ends up played. */
export interface OwnerPriming {
  /** Each entity's own trait and group names and descriptions; linked originals are world text. */
  texts: string[];
  /** Every owner's traits that pin, bound for that owner. The player's bind under None and under each
   *  persona, world or library. */
  pinTraits: Trait[];
  /** Each owner's trait text with the copy lookup its blueprint chips read through: an entity's whole tree
   *  and its own text, and the root's once per way the player can be played. */
  copyTexts: { texts: string[]; copies: CopyLookup }[];
}

export function ownerPriming(world: OwnerWorld, library: readonly Entity[], shared: readonly Placeholder[]): OwnerPriming {
  const resolved = resolveOwners(world, undefined, library);
  // Global scope's tree first, with no entity, then each entity owner's.
  const owners: PrimingTree[] = [{ ...resolved.global, entity: null }, ...resolved.owners];
  const texts = resolved.owners.flatMap((owner) => [...owner.traits, ...owner.groups]
    .filter((item) => !owner.linkOf.has(item.id))
    .flatMap((item) => [item.name, item.playerDescription, item.aiDescription])
    .filter((text): text is string => !!text));
  const blueprints = { placeholders: shared, entities: world.entities };
  const libraryIds = new Set(library.map((e) => e.id));
  const playerReaders: CopyReader[] = [
    readerFor({ source: 'none' }, null, true),
    ...world.entities.filter((e) => e.persona).map((e) => readerFor({ source: 'world', entityId: e.id }, e, true)),
    ...library.map((e) => readerFor({ source: 'library', entityId: e.id }, e, true)),
  ];
  const readersOf = (owner: PrimingTree) => (owner.entity
    ? [readerFor(libraryIds.has(owner.id) ? { source: 'library', entityId: owner.id } : undefined, owner.entity, owner.isPlayer)]
    : playerReaders);
  const pinTraits = owners.flatMap((owner) => readersOf(owner).flatMap((reader) => owner.traits
    .filter((t) => t.placeholderPins?.length)
    .map((t) => bindBlueprintPins(t, blueprints, reader))));
  const copyTexts = owners.flatMap((owner) => {
    const own = [...owner.traits, ...owner.groups].flatMap((item) => [item.name, item.playerDescription, item.aiDescription]);
    const texts = [...own, ...(owner.entity ? entityTexts(owner.entity) : [])].filter((text): text is string => !!text);
    return texts.length ? readersOf(owner).map((reader) => ({ texts, copies: copyLookup(blueprints, reader) })) : [];
  });
  return { texts, pinTraits, copyTexts };
}
