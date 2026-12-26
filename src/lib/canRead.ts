// Whether the owner that reads a Condition can read its trait, group or stat (Gate List D7, D9, D9a).

import { grantsSkill } from '@/lib/grantRows';
import { blueprintGateStats, startingGateStats } from '@/lib/gateStats';
import { canBePlayer, editorGateInput } from '@/lib/owners';
import type { OwnerId } from '@/lib/scope';
import { globalItems, targetReader, type ReadableCondition } from '@/lib/traitGates';
import type { Condition, ModifierRow, World } from '@/types';

export type { ReadableCondition };

export const isReadable = (condition: Condition): condition is ReadableCondition =>
  condition.kind === 'trait' || condition.kind === 'group' || condition.kind === 'stat';

export type ReachWorld = Partial<Pick<World, 'traits' | 'traitGroups' | 'stats' | 'statGroups' | 'entities' | 'items' | 'effects'>>;

/** Where a Gate sits, as far as it decides who reads a Condition with no owner. A Blueprint's Gate is read by each
 *  entity that links it. */
export type ReadHost =
  | { kind: 'entity'; id: string }
  | { kind: 'blueprint'; linkers: readonly string[] }
  | { kind: 'world' | 'persona' | 'item' }
  | { kind: 'skill'; skillId: string };

export interface Reach {
  /** Whether `reader` can read what `condition` names; a null reader holds nothing of its own. */
  canRead: (condition: ReadableCondition, reader: OwnerId) => boolean;
  /** Each owner that can use the Skill: null stands for the player, who reads global scope. */
  skillUsers: (skillId: string) => OwnerId[];
  /** Whether an owner can get the Skill. False while `skillUsers` answers with every owner for lack of one. */
  skillObtainable: (skillId: string) => boolean;
  /** The owners that read `condition` from a Gate on `host`. */
  readersOf: (condition: ReadableCondition, host: ReadHost) => OwnerId[];
  /** Whether no reader can read it. False for a Gate nothing reads. */
  outOfReach: (condition: ReadableCondition, host: ReadHost) => boolean;
}

export function worldReach(world: ReachWorld): Reach {
  const entities = world.entities ?? [];
  const statWorld = { stats: world.stats ?? [], statGroups: world.statGroups ?? [] };
  const input = editorGateInput(
    {
      traits: world.traits ?? [], traitGroups: world.traitGroups ?? [],
      entities: entities.map((e) => ({ ...e, name: e.name ?? '' })),
    },
    startingGateStats({ ...statWorld, entities }),
    blueprintGateStats(statWorld),
  );
  const canRead = targetReader(input);
  const everyone: OwnerId[] = [null, ...entities.map((e) => e.id)];
  const players = entities.filter(canBePlayer).map((e) => e.id);
  /** "You": each playable character, or the player with none. */
  const you: OwnerId[] = players.length ? players : [null];

  const users = new Map<string, OwnerId[]>();
  const unobtainable = new Set<string>();
  const findUsers = (skillId: string): OwnerId[] => {
    const grants = (rows: readonly ModifierRow[] | undefined) => !!rows?.some(grantsSkill(skillId));
    if ((world.items ?? []).some((i) => grants(i.modifiers)) || (world.effects ?? []).some((e) => grants(e.modifiers))) return everyone;
    const ownerGrants = new Set(input.owners.filter((o) => o.traits.some((t) => grants(t.modifiers))).map((o) => o.id));
    const found = new Set<OwnerId>(entities.filter((e) => e.skills?.includes(skillId) || ownerGrants.has(e.id)).map((e) => e.id));
    const blueprintFree = globalItems(input).traits;
    if ((world.traits ?? []).some((t) => blueprintFree.has(t.id) && grants(t.modifiers))) [null, ...players].forEach((id) => found.add(id));
    // No owner can get the Skill yet, so every owner counts as a reader.
    if (found.size) return [...found];
    unobtainable.add(skillId);
    return everyone;
  };
  const skillUsers = (skillId: string): OwnerId[] => {
    let list = users.get(skillId);
    if (!list) users.set(skillId, (list = findUsers(skillId)));
    return list;
  };

  const skillObtainable = (skillId: string): boolean => {
    skillUsers(skillId);
    return !unobtainable.has(skillId);
  };

  const readersOf = (condition: ReadableCondition, host: ReadHost): OwnerId[] => {
    if (condition.owner?.kind === 'entity') return [condition.owner.id];
    if (condition.owner?.kind === 'you') return you;
    switch (host.kind) {
      case 'entity': return [host.id];
      case 'blueprint': return [...host.linkers];
      case 'world': return [null];
      case 'persona': return you;
      case 'item': return everyone;
      case 'skill': return skillUsers(host.skillId);
    }
  };
  const outOfReach = (condition: ReadableCondition, host: ReadHost): boolean => {
    const readers = host.kind === 'blueprint' && !host.linkers.length ? [] : readersOf(condition, host);
    return readers.length > 0 && !readers.some((reader) => canRead(condition, reader));
  };
  return { canRead, skillUsers, skillObtainable, readersOf, outOfReach };
}
