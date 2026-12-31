// What reads a trait or trait group that a drag moves: the Conditions of every Gate, and, for a move into
// Blueprints, the stat code that reads it by name. A drag that would leave one of them reading nothing is refused.

import { gateReaderName } from '@/lib/gateReaderName';
import { lostCondition, type LossWorld } from '@/lib/gateLoss';
import type { GateAt } from '@/lib/gates';
import type { Entity, Placeholder, Stat, Trait, TraitGroup } from '@/types';
import { blueprintsSubtreeIds, groupsBelow } from './blueprintGroups';
import { canBePlayer } from './owners';
import { statCodeChains } from './codeRenameChains';
import { statCodeName } from './statCodeNames';
import { resolvedEntityStats, statBlueprintIds } from './statLinks';

/** What a trait reader reads from a world. A list that is absent holds no reader. */
export type TraitReaderWorld = LossWorld & {
  traits: Trait[];
  traitGroups: TraitGroup[];
  entities: Entity[];
  placeholders?: readonly Placeholder[];
};

/** What stops working when a trait or group moves. */
export type TraitReader =
  /** A Condition in the Gate of `trait`, the reader's name. With `group`, the Condition reads that group, and the
   *  move takes its last trait. */
  | { kind: 'requires'; trait: string; group?: string }
  /** The code of `stat` reads it by name. */
  | { kind: 'readBy'; stat: string };

/** A trait or group and where it sits: `owner` is null on the world. */
interface Placed {
  name: string;
  item: 'trait' | 'group';
  owner: string | null;
  blueprint: boolean;
  /** The groups above it. */
  groups: string[];
}

/** Every trait and group by id, the world's own and each entity's own. */
function placements(world: TraitReaderWorld): Map<string, Placed> {
  const found = new Map<string, Placed>();
  const blueprints = blueprintsSubtreeIds([...world.traitGroups]);
  const add = (owner: string | null, traits: readonly Trait[], groups: readonly TraitGroup[]) => {
    const parentOf = new Map(groups.map((g) => [g.id, g.parentId ?? null]));
    const above = (id: string | null) => {
      const ids: string[] = [];
      for (let at = id; at !== null && !ids.includes(at); at = parentOf.get(at) ?? null) ids.push(at);
      return ids;
    };
    const place = (id: string, name: string, item: Placed['item'], parent: string | null) => {
      const chain = above(parent);
      found.set(id, { name, item, owner, groups: chain, blueprint: owner === null && (blueprints.has(id) || chain.some((g) => blueprints.has(g))) });
    };
    for (const g of groups) place(g.id, g.name, 'group', g.parentId ?? null);
    for (const t of traits) place(t.id, t.name, 'trait', t.groupId ?? null);
  };
  add(null, world.traits, world.traitGroups);
  for (const e of world.entities) add(e.id, e.traits ?? [], e.traitGroups ?? []);
  return found;
}

interface Move {
  /** Each id that changes owner or joins Blueprints, or that a departing Link takes along, with the place it left.
   *  `leaves` marks a Blueprint item that moves to an owner itself. */
  items: Map<string, Placed & { joins: boolean; leaves: boolean }>;
  /** The ids whose own record moves. */
  relocated: Set<string>;
  /** `entity:original` for each original a departing Link took from that entity. */
  departed: Set<string>;
}

function movedItems(before: TraitReaderWorld, after: TraitReaderWorld): Move {
  const was = placements(before);
  const is = placements(after);
  const moved = new Map<string, Placed & { joins: boolean; leaves: boolean }>();
  for (const [id, placed] of was) {
    const now = is.get(id);
    if (!now) continue;
    const joins = now.blueprint && !placed.blueprint;
    if (joins || now.owner !== placed.owner) moved.set(id, { ...placed, joins, leaves: placed.blueprint && now.owner !== placed.owner });
  }
  const relocated = new Set(moved.keys());
  const departed = new Set<string>();
  // A Link that leaves an entity takes the originals it brought there, out of the groups that held the Link.
  const linked = (entity: Entity | undefined) => new Set((entity?.traitLinks ?? []).map((l) => l.originalId));
  for (const entity of before.entities) {
    const kept = linked(after.entities.find((e) => e.id === entity.id));
    for (const { originalId: original, groupId } of (entity.traitLinks ?? []).filter((l) => !kept.has(l.originalId))) {
      const holding = groupId == null ? [] : [groupId, ...was.get(groupId)?.groups ?? []];
      const below = new Set([original, ...groupsBelow([...before.traitGroups], original).map((g) => g.id)]);
      const brought = [
        ...below,
        ...before.traits.filter((t) => t.groupId != null && below.has(t.groupId)).map((t) => t.id),
      ];
      for (const id of brought) {
        const placed = was.get(id);
        if (!placed) continue;
        departed.add(`${entity.id}:${id}`);
        moved.set(id, { ...placed, owner: entity.id, groups: [...placed.groups, ...holding], joins: false, leaves: false });
      }
    }
  }
  return { items: moved, relocated, departed };
}

/** The dragged row, as a refusal names it when the move takes a group's last trait. */
function draggedRow(world: TraitReaderWorld, id: string): Pick<Placed, 'name' | 'item' | 'owner'> | null {
  const placed = placements(world).get(id);
  if (placed) return placed;
  for (const e of world.entities) {
    const link = e.traitLinks?.find((l) => l.id === id);
    if (!link) continue;
    const group = world.traitGroups.find((g) => g.id === link.originalId);
    const name = group?.name ?? world.traits.find((t) => t.id === link.originalId)?.name ?? link.originalName;
    return { name, item: group ? 'group' : 'trait', owner: e.id };
  }
  return null;
}

export interface TraitMoveRead {
  /** The trait or group the refusal names. */
  name: string;
  item: 'trait' | 'group';
  /** The entity it would leave, by name; null for the world. */
  owner: string | null;
  joinsBlueprints: boolean;
  leavesBlueprints: boolean;
  reader: TraitReader;
}

/**
 * The first reader that the drag of row `activeId` from `before` to `after` takes its trait or group away from. Only
 * a move into Blueprints or between owners is judged. Stat code counts for a move into Blueprints alone. Null when
 * the drag may go through.
 */
export function brokenTraitReader(before: TraitReaderWorld, after: TraitReaderWorld, activeId: string): TraitMoveRead | null {
  const { items: moved, relocated, departed } = movedItems(before, after);
  if (!moved.size) return null;
  const nameOfOwner = (id: string | null) => (id === null ? null : before.entities.find((e) => e.id === id)?.name ?? '');
  const read = (id: string, reader: TraitReader, joins: boolean): TraitMoveRead => {
    const { name, item, owner, leaves } = moved.get(id)!;
    return { name, item, owner: nameOfOwner(owner), joinsBlueprints: joins, leavesBlueprints: leaves, reader };
  };

  const ids = new Set(moved.keys());
  const groupsHit = new Set([...moved.values()].flatMap((m) => m.groups));
  // A Gate goes along when its record moves. A Blueprint's Gate stays, and so does another entity's Override.
  const movesAlong = (at: GateAt) => (at.kind === 'trait' ? relocated.has(at.trait.id)
    : at.kind === 'linkedTrait' && (relocated.has(at.traitId) || departed.has(`${at.entity.id}:${at.traitId}`)));
  const lost = lostCondition(before, after, movesAlong, (c) => (c.kind === 'trait' ? ids.has(c.id) : c.kind === 'group' && (ids.has(c.id) || groupsHit.has(c.id))));
  if (lost) {
    const { gate, condition } = lost;
    const by = gateReaderName(gate.at, (id) => before.traits.find((t) => t.id === id)?.name, (id) => before.stats?.find((s) => s.id === id)?.name);
    if (ids.has(condition.id)) return read(condition.id, { kind: 'requires', trait: by }, moved.get(condition.id)!.joins);
    const dragged = draggedRow(before, activeId);
    const group = placements(before).get(condition.id);
    if (!dragged || !group) return null;
    const inGroup = [...moved.values()].filter((m) => m.groups.includes(condition.id));
    return {
      name: dragged.name, item: dragged.item, owner: nameOfOwner(dragged.owner),
      joinsBlueprints: inGroup.some((m) => m.joins), leavesBlueprints: inGroup.some((m) => m.leaves),
      reader: { kind: 'requires', trait: by, group: group.name },
    };
  }

  const joining = new Map([...moved].filter(([, m]) => m.joins));
  const from = joining.values().next().value?.owner ?? null;
  const code = codeReader(before, from, joining);
  return code && read(code.id, { kind: 'readBy', stat: code.stat }, true);
}

/** The first stat outside stat Blueprints, or linked from it, whose code reads a joining trait by name where it was:
 *  `traits` and `persona.traits` for the world's, `entities.<owner>.traits` and, while it can be played,
 *  `persona.traits` for an entity's. A name a staying trait still answers keeps reading something. */
function codeReader(
  world: TraitReaderWorld, from: string | null, moved: ReadonlyMap<string, Placed>,
): { id: string; stat: string } | null {
  if (!world.stats || !moved.size) return null;
  const codeName = (name: string) => statCodeName(name, [...world.placeholders ?? []]);
  const owner = from === null ? undefined : world.entities.find((e) => e.id === from);
  const blueprints = blueprintsSubtreeIds([...world.traitGroups]);
  const ownerTraits = owner ? owner.traits ?? [] : world.traits.filter((t) => t.groupId == null || !blueprints.has(t.groupId));
  const answered = new Set(ownerTraits.filter((t) => !moved.has(t.id)).map((t) => codeName(t.name)));
  const movedByName = new Map(ownerTraits.filter((t) => moved.has(t.id)).map((t) => [codeName(t.name), t] as const)
    .filter(([name]) => !answered.has(name)));
  if (!movedByName.size) return null;

  const ownerKey = owner && codeName(owner.name);
  const readNames = (stat: Stat): (string | undefined)[] => [
    ...(owner ? [] : statCodeChains(stat, 'traits').map((c) => c[0])),
    ...(!owner || canBePlayer(owner) ? statCodeChains(stat, 'persona').filter(([k]) => k === 'traits').map((c) => c[1]) : []),
    ...(ownerKey ? statCodeChains(stat, 'entities').filter(([k, t]) => k === ownerKey && t === 'traits').map((c) => c[2]) : []),
  ];
  // A Blueprint's code runs on each entity that links it, with that link's overrides.
  const statWorld = { stats: [...world.stats], statGroups: [...world.statGroups ?? []] };
  const statBlueprints = statBlueprintIds(statWorld);
  const readers = [...statWorld.stats.filter((s) => !statBlueprints.has(s.id)), ...world.entities.flatMap((e) => resolvedEntityStats(statWorld, e))];
  for (const stat of readers) {
    const target = readNames(stat).map((name) => name && movedByName.get(name)).find(Boolean);
    if (target) return { id: target.id, stat: stat.name };
  }
  return null;
}
