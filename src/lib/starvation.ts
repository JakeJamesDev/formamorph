import { fixedEnglish } from '@/lib/fixedEnglish';
import type { PlayReads, PlayState } from '@/lib/playReads';
import { resolveStatNames } from '@/lib/resolveWorldNames';
import type { OwnerId } from '@/lib/scope';
import type { EntityStatValues, PlayerStat } from '@/types';

/** One played entity's own stats. */
export interface PlayedStats {
  id: string;
  stats: readonly PlayerStat[];
}

/** The stats starvation reads: the global stats and each played entity's own, the library entity first. */
export interface PlayedSideStats {
  global: readonly PlayerStat[];
  played: readonly PlayedStats[];
}

/** The Health a starvation tick takes, and the holder of that Health: null is the global stats. */
export interface StarvationPenalty {
  owner: OwnerId;
  statId: string;
  loss: number;
}

/** The played side's stats over `entityStats`, in `playedIds` order. `prepare` readies an owner's stats, as names resolve. */
export function playedSideOf(
  global: readonly PlayerStat[], entityStats: EntityStatValues, playedIds: readonly string[],
  prepare: (ownerId: string, stats: PlayerStat[]) => readonly PlayerStat[],
): PlayedSideStats {
  return {
    global,
    played: playedIds.flatMap((id) => (entityStats[id] ? [{ id, stats: prepare(id, entityStats[id]) }] : [])),
  };
}

/** The played side's stats in `state`, with names resolved under the reads' pins. */
export function playedSideAt(
  reads: Pick<PlayReads, 'resolvers' | 'playedEntities'>, state: Pick<PlayState, 'globalStats' | 'entityStats'>,
): PlayedSideStats {
  const { resolvePH, resolveEntityText } = reads.resolvers();
  const played = reads.playedEntities();
  return playedSideOf(resolveStatNames(state.globalStats, resolvePH), state.entityStats, played.map((e) => e.id), (id, stats) => {
    const entity = played.find((e) => e.id === id);
    return entity ? resolveStatNames(stats, (text) => resolveEntityText(entity, text)) : stats;
  });
}

/** The Health a tick of `hours` costs: 5 an hour while the pre-turn Hunger sits at 20 or less. Each stat is the first
 *  played entity's own, else the global one (Q5). Both must be live, so a switched-off Hunger frozen low never drains
 *  Health. Null when no penalty applies. The names stay fixed English: they match world stat names. */
export function starvationLoss(
  side: PlayedSideStats, live: (owner: OwnerId, statId: string) => boolean, hours: number,
): StarvationPenalty | null {
  const read = (name: string) => {
    const owned = side.played
      .map(({ id, stats }): { owner: OwnerId; stat: PlayerStat | undefined } => ({ owner: id, stat: stats.find((s) => s.name === name) }))
      .find(({ stat }) => stat);
    const found = owned ?? { owner: null, stat: side.global.find((s) => s.name === name) };
    return found.stat && live(found.owner, found.stat.id) ? { owner: found.owner, stat: found.stat } : undefined;
  };
  const hunger = read(fixedEnglish('Hunger'));
  const health = read(fixedEnglish('Health'));
  if (!health || !hunger || hunger.stat.value > 20) return null;
  return { owner: health.owner, statId: health.stat.id, loss: 5 * hours };
}
