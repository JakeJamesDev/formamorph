/** The Gate World a Script chain's gates read: its pending losses, and the one overlay on top of it. Pure. */
import { scoped } from './scope';
import type { PendingLosses, TraitWorld } from './traitRuntime';
import { withOptionWrites } from './worldOptions';
import type { OptionWrite } from './statCodeExecutor';
import type { PlayerStat, WeatherKind } from '@/types';

type Losses = Readonly<Record<string, number>>;

const lossesFrom = (losses: Losses, stats: readonly PlayerStat[]) => Object.fromEntries(
  stats.filter((stat) => losses[stat.id] !== undefined).map((stat) => [stat.id, { loss: losses[stat.id], from: stat.value }]),
);

/** The starvation losses a run's gates read before the turn applies them, over the stats the run starts from. */
export function pendingLossOf(
  global: Losses | undefined, owners: Readonly<Record<string, Losses>> | undefined,
  start: { stats: readonly PlayerStat[]; owners?: readonly { id: string; stats: readonly PlayerStat[] }[] },
): PendingLosses | undefined {
  if (!global && !owners) return undefined;
  return scoped(
    lossesFrom(global ?? {}, start.stats),
    Object.fromEntries((start.owners ?? []).map((owner) => [owner.id, lossesFrom(owners?.[owner.id] ?? {}, owner.stats)])),
  );
}

const marked = (losses: PendingLosses['global'], stats: readonly PlayerStat[]) => Object.fromEntries(
  Object.entries(losses).map(([id, owed]) => [id, { ...owed, moved: (stats.find((stat) => stat.id === id)?.value ?? owed.from) !== owed.from }]),
);

/** `pending` over the stats a Script left: a stat off its start value takes no loss. */
export const lossesAfter = (
  pending: PendingLosses, global: readonly PlayerStat[], owners: Readonly<Record<string, readonly PlayerStat[]>>,
): PendingLosses => scoped(
  marked(pending.global, global),
  Object.fromEntries(Object.entries(pending.owners).map(([id, losses]) => [id, marked(losses, owners[id] ?? [])])),
);

/** `gate` with the time of the turn's end. Skill `usable`, equip requirements and the item settles read it until time
 *  follows Scripts. */
export const atTurnEnd = (gate: TraitWorld, { daypart }: Pick<TraitWorld, 'daypart'>): TraitWorld => ({ ...gate, daypart });

/** `gate` after a Script's Option and weather writes. */
export const withGateWrites = (gate: TraitWorld, options: readonly OptionWrite[] | undefined, weather: WeatherKind | undefined): TraitWorld => (
  options?.length || weather ? {
    ...gate, ...(options?.length && { optionValues: withOptionWrites(gate.optionValues, options) }), ...(weather && { weather }),
  } : gate
);
