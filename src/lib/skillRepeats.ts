/** A Skill's change counts once (R51, R53), a result of 0 included. */
import { scopeKey, type OwnerId } from '@/lib/scope';
import type { StatResponse } from '@/lib/statRequest';
import type { AmountScale, EntityStatValues, PlayerStat, SkillStatRow } from '@/types';

/** How far a change moved one holder's stat. A null owner is the player. */
export interface StatMove {
  ownerId: OwnerId;
  id: string;
  value: number;
  max: number;
}

/** A result of a Skill that came out at 0, or an Effect it applied that moved nothing: the holder, the stat and the way it would have gone. */
export interface BlockedChange {
  ownerId: OwnerId;
  id: string;
  facet: SkillStatRow['facet'];
  direction: AmountScale['direction'];
}

/** What a turn's Skills did to stats, which the stat pass must not do again. */
export interface SkillChanges {
  moves: readonly StatMove[];
  blocked: readonly BlockedChange[];
}

/** Several Skills' changes as one. */
export const joinChanges = (...all: readonly (SkillChanges | undefined)[]): SkillChanges => ({
  moves: all.flatMap((one) => one?.moves ?? []), blocked: all.flatMap((one) => one?.blocked ?? []),
});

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

/** `response` without what moves a holder's value or max the way a Skill did; `response` itself when nothing does. */
export function withoutRepeats(response: StatResponse, { moves, blocked }: SkillChanges): StatResponse {
  const key = ({ ownerId, id }: Pick<StatMove, 'ownerId' | 'id'>) => `${scopeKey(ownerId)}/${id}`;
  const wayKey = (at: Pick<StatMove, 'ownerId' | 'id'>, facet: BlockedChange['facet'], raises: boolean) => `${facet}/${raises}/${key(at)}`;
  const stopped = new Set(blocked.map((one) => wayKey(one, one.facet, one.direction === 'raise')));
  // The moves of one stat add up; a result of 0 stops its own way whatever they come to.
  const net = new Map<string, { value: number; max: number }>();
  for (const move of moves) {
    const sum = net.get(key(move)) ?? { value: 0, max: 0 };
    net.set(key(move), { value: sum.value + move.value, max: sum.max + move.max });
  }
  let dropped = false;
  const updates = response.updates.flatMap((update) => {
    const moved = net.get(key(update));
    const left = (facet: BlockedChange['facet']) => {
      const asked = update[facet];
      const repeats = asked * (moved?.[facet] ?? 0) > 0 || (asked !== 0 && stopped.has(wayKey(update, facet, asked > 0)));
      return repeats ? 0 : asked;
    };
    const [value, max] = [left('value'), left('max')];
    if (value === update.value && max === update.max) return [update];
    dropped = true;
    return value || max ? [{ ...update, value, max }] : [];
  });
  return dropped ? { ...response, updates } : response;
}
