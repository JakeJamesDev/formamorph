/** The Gate World a Script chain's gates read: its pending losses, and the values a turn's Scripts move. Pure. */
import { advancedStatClock, clockHours, daypartAt } from './gameClock';
import { scoped } from './scope';
import type { PendingLosses, TraitWorld } from './traitRuntime';
import { withOptionWrites } from './worldOptions';
import type { OptionWrite, StatClock } from './statCodeExecutor';
import type { StatCodeTurnResult } from './statCodeTurn';
import type { PlayerStat, WeatherKind, WorldOptionValues } from '@/types';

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

/** What a turn's Scripts move and its later gates read. An absent one holds the value from before. */
export interface LatestValues {
  optionValues?: WorldOptionValues;
  weather?: WeatherKind;
  clock?: StatClock;
}

/** The writes of a Script or a run that move a latest value. */
export type LatestWrites = Pick<StatCodeTurnResult, 'worldWrites'> & { optionWrites?: readonly OptionWrite[] };

/** `world` with its gates reading `latest`; the same world when it holds none. */
export const withLatest = (world: TraitWorld, { optionValues, weather, clock }: LatestValues): TraitWorld => (
  optionValues || weather || clock ? {
    ...world, ...(optionValues && { optionValues }), ...(weather && { weather }),
    ...(clock && { daypart: daypartAt(clockHours(clock), clock.calendar) }),
  } : world
);

/** The values of `latest` that `wrote` moves, moved. */
const movedBy = ({ optionValues, clock }: LatestValues, { optionWrites, worldWrites }: LatestWrites): LatestValues => ({
  ...(optionWrites?.length && { optionValues: withOptionWrites(optionValues, optionWrites) }),
  ...(worldWrites?.weather && { weather: worldWrites.weather }),
  ...(clock && worldWrites?.minutes !== undefined && { clock: advancedStatClock(clock, worldWrites.minutes) }),
});

/** `latest` after `wrote`. */
export const latestAfter = <L extends LatestValues>(latest: L, wrote: LatestWrites): L => ({ ...latest, ...movedBy(latest, wrote) });

/** `gate` after what a Script wrote, which started at `clock`; the same gate when it moved no latest value. */
export const withGateWrites = (gate: TraitWorld, wrote: LatestWrites, clock: StatClock): TraitWorld => (
  withLatest(gate, movedBy({ optionValues: gate.optionValues, clock }, wrote))
);
