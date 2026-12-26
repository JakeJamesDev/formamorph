// Which Condition a change of the world takes its target away from (Gate List Q5, Q11, D3, D9, D9a).

import { isReadable, worldReach, type Reach, type ReachWorld, type ReadableCondition, type ReadHost } from '@/lib/canRead';
import { linkBrings, worldGates, type GateAt, type GateWorld, type WorldGate } from '@/lib/gates';
import { resolveOwners, type Owner } from '@/lib/owners';
import { conditionsOf } from '@/lib/requirements';
import type { OwnerId } from '@/lib/scope';
import { resolvedEntityStats } from '@/lib/statLinks';
import type { Condition, Requirement } from '@/types';
import { sameCondition, type ClauseHost } from '@/lib/traitGates';

export type LossWorld = GateWorld & ReachWorld;

interface Side {
  world: LossWorld;
  reach: Reach;
  /** The entities that link the Blueprint of `gate` and read `condition` through it. */
  linkers: (gate: WorldGate, condition: Condition) => string[];
}

const holds = (requirements: readonly Requirement[] | undefined, condition: Condition): boolean =>
  conditionsOf(requirements).some((c) => sameCondition(c, condition));

function sideOf(world: LossWorld): Side {
  const entities = (world.entities ?? []).map((e) => ({ ...e, name: e.name ?? '' }));
  const statWorld = { stats: world.stats ?? [], statGroups: world.statGroups ?? [] };
  let owners: Owner[] | undefined;
  return {
    world,
    reach: worldReach(world),
    linkers: ({ at }, condition) => {
      if (at.kind === 'stat') {
        return entities.filter((e) => resolvedEntityStats(statWorld, e)
          .some((s) => s.id === at.stat.id && holds(s.enabledWhen, condition))).map((e) => e.id);
      }
      if (at.kind !== 'trait') return [];
      owners ??= resolveOwners({ traits: world.traits ?? [], traitGroups: world.traitGroups ?? [], entities }, undefined).owners;
      return owners.filter((o) => o.linkOf.has(at.trait.id) && o.traits.some((t) => t.id === at.trait.id && holds(t.requires, condition)))
        .map((o) => o.id);
    },
  };
}

/** `host` as one side reads it; null when nothing reads the Gate there. */
function readHost(side: Side, gate: WorldGate, host: ClauseHost, condition: Condition): ReadHost | null {
  switch (host.kind) {
    case 'entity': return linkBrings(side.world, gate.at) ? { kind: 'entity', id: host.id ?? '' } : null;
    case 'skill': return gate.at.kind === 'skill' ? { kind: 'skill', skillId: gate.at.skill.id } : null;
    case 'blueprint': return { kind: 'blueprint', linkers: side.linkers(gate, condition) };
    default: return { kind: host.kind };
  }
}

/**
 * Whether the change from `before` to `after` leaves an owner that reads the Gate unable to read what `condition`
 * names. An owner is judged when it reads the Gate on both sides. A Skill nobody can get and an image nothing uses
 * are read as anyone's, so they lose only when nobody can read it afterwards (D9a).
 */
function loses(before: Side, after: Side, gate: WorldGate, condition: ReadableCondition): boolean {
  return gate.hosts.some((host) => {
    const was = readHost(before, gate, host, condition);
    const is = readHost(after, gate, host, condition);
    if (!was || !is) return false;
    // A Blueprint's Gate that no entity links stops no move (D9).
    if ([was, is].some((h) => h.kind === 'blueprint' && !h.linkers.length)) return false;
    const old = before.reach.readersOf(condition, was);
    const now = after.reach.readersOf(condition, is);
    const anyones = !condition.owner && (gate.unused || (is.kind === 'skill' && !after.reach.skillObtainable(is.skillId)));
    if (anyones) {
      return old.some((r) => before.reach.canRead(condition, r)) && !now.some((r) => after.reach.canRead(condition, r));
    }
    const stays = new Set<OwnerId>(now);
    return old.some((r) => stays.has(r) && before.reach.canRead(condition, r) && !after.reach.canRead(condition, r));
  });
}

/**
 * The first Gate whose `matches` Condition loses its target when `before` becomes `after`. A Gate that `movesAlong`
 * goes with the dragged item, so it does not count.
 */
export function lostCondition(
  before: LossWorld, after: LossWorld, movesAlong: (at: GateAt) => boolean, matches: (condition: ReadableCondition) => boolean,
): { gate: WorldGate; condition: ReadableCondition } | null {
  const sides: { before?: Side; after?: Side } = {};
  for (const gate of worldGates(before)) {
    if (movesAlong(gate.at)) continue;
    for (const condition of conditionsOf(gate.requirements)) {
      if (!isReadable(condition) || !matches(condition)) continue;
      sides.before ??= sideOf(before);
      sides.after ??= sideOf(after);
      if (loses(sides.before, sides.after, gate, condition)) return { gate, condition };
    }
  }
  return null;
}
