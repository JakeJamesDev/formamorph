/** A Skill's change counts once (R51, R53). */
import { scopeKey, type OwnerId } from '@/lib/scope';
import type { StatResponse } from '@/lib/statRequest';
import type { EntityStatValues, PlayerStat } from '@/types';

/** How far a change moved one holder's stat. A null owner is the player. */
export interface StatMove {
  ownerId: OwnerId;
  id: string;
  value: number;
  max: number;
}

/** The player's stats and each entity's. */
interface StatReadings {
  stats: readonly PlayerStat[];
  entityStats?: EntityStatValues;
}

/** What moved between two readings. */
export function statMoves(before: StatReadings, after: StatReadings): StatMove[] {
  const holders = (at: StatReadings): [OwnerId, readonly PlayerStat[]][] => [[null, at.stats], ...Object.entries(at.entityStats ?? {})];
  const was = new Map(holders(before));
  return holders(after).flatMap(([ownerId, stats]) => stats.flatMap((stat) => {
    const old = was.get(ownerId)?.find(({ id }) => id === stat.id);
    if (!old) return [];
    const [value, max] = [stat.value - old.value, stat.max - old.max];
    return value || max ? [{ ownerId, id: stat.id, value, max }] : [];
  }));
}

/** `response` without what moves a holder's value or max the way `made` did, net; `response` itself when nothing does. */
export function withoutRepeats(response: StatResponse, made: readonly StatMove[]): StatResponse {
  const key = ({ ownerId, id }: Pick<StatMove, 'ownerId' | 'id'>) => `${scopeKey(ownerId)}/${id}`;
  const net = new Map<string, { value: number; max: number }>();
  for (const move of made) {
    const sum = net.get(key(move)) ?? { value: 0, max: 0 };
    net.set(key(move), { value: sum.value + move.value, max: sum.max + move.max });
  }
  let dropped = false;
  const updates = response.updates.flatMap((update) => {
    const moved = net.get(key(update));
    const value = moved && update.value * moved.value > 0 ? 0 : update.value;
    const max = moved && update.max * moved.max > 0 ? 0 : update.max;
    if (value === update.value && max === update.max) return [update];
    dropped = true;
    return value || max ? [{ ...update, value, max }] : [];
  });
  return dropped ? { ...response, updates } : response;
}
