import { fixedEnglish } from '@/lib/fixedEnglish';
import type { SlotOwner } from '@/lib/bodies';
import { balanceOf, fitsBacking, isRefusal, refuse, type ItemName } from '@/lib/currency';
import { applyPaymentStats, moneyReading, planPayment, type MoneyOwners, type PaymentStats } from '@/lib/currency/payment';
import { readStatedPrice, type StatedPrice } from '@/lib/currency/price';
import { applyInventoryOps, type InventoryOp } from '@/lib/inventory';
import type { OwnRunWrites, SandboxMoney, ScriptPayment } from '@/lib/statCodeExecutor';
import { randomUUID } from '@/lib/uuid';
import { clamp } from '@/lib/utils';
import type { Currency, Item, ItemInstance, PlayerStat, RuntimeItem, Slot } from '@/types';

/** What one script run reads and settles money over: the chain's state, which the run's own writes then move. */
export interface ScriptMoneyState extends Omit<MoneyOwners, 'statsOn'> {
  /** The stats switched off, by id: the world's, then each owner's by owner id. Absent, every stat is on. */
  statsOff?: { world: readonly string[]; owners: Readonly<Record<string, readonly string[]>> };
  currencies: readonly Currency[];
  items: readonly Item[];
  /** The items by the names a stated price reads them under. */
  itemNames: readonly ItemName[];
  slots: readonly Slot[];
  instances: readonly ItemInstance[];
  runtimeItems: readonly RuntimeItem[];
  stats: PaymentStats;
}

const refused = (reason: string) => ({ paid: false, reason });

const NEW_ITEMS_REFUSAL = fixedEnglish("this script can't spend the items it just made, but the next script can");

const statKey = (ownerId: string | null, statId: string) => JSON.stringify([ownerId, statId]);

/** A script's money: payments plan over the chain's state and the run's own writes so far. */
export function scriptMoney(state: ScriptMoneyState): SandboxMoney {
  const off = state.statsOff;
  const owners: MoneyOwners = {
    ...state,
    statsOn: (ownerId, stats) => {
      const ids = off && (ownerId === null ? off.world : off.owners[ownerId]);
      return stats.filter((stat) => !ids?.includes(stat.id));
    },
  };
  // An instance this run made has no id until the script lands, so the run's plans can't spend it.
  const known = new Set(state.instances.map((instance) => instance.id));
  const started = state.stats;
  const world = { items: state.items, slots: state.slots };
  let instances: readonly ItemInstance[] = state.instances;
  let stats = state.stats;
  let verbsSeen = 0;
  let written: OwnRunWrites['stats'] = [];
  const ops: InventoryOp[] = [];
  const payments: ScriptPayment[] = [];
  /** Each stat a payment moved, with the payments' net change. */
  const touched = new Map<string, { ownerId: string | null; statId: string; delta: number }>();

  const playerOwner = (statId: string) => moneyReading(owners, stats).playerOwner(statId);
  const reading = (held: readonly ItemInstance[]) => moneyReading(owners, stats).stateOver(held);
  const currencyOf = (id: string) => state.currencies.find((currency) => currency.id === id);
  const find = (from: PaymentStats, ownerId: string | null, statId: string) =>
    (ownerId === null ? from.globalStats : from.entityStats[ownerId] ?? []).find((other) => other.id === statId);
  /** One scope's stats as the run leaves them: a written value, else the start, plus what its payments moved. */
  const nowOf = (ownerId: string | null, list: readonly PlayerStat[]) => list.map((stat) => {
    const write = written.findLast((row) => row.ownerId === ownerId && row.id === stat.id);
    const delta = touched.get(statKey(ownerId, stat.id))?.delta ?? 0;
    const value = (write ? clamp(write.value, stat.min, stat.max) : stat.value) + delta;
    return value === stat.value ? stat : { ...stat, value };
  });
  const settlePay = (currency: Currency, payer: SlotOwner | null, payee: SlotOwner | null, price: number | string) => {
    const stated: StatedPrice = typeof price === 'number'
      ? (price > 0 && Number.isFinite(price) && fitsBacking(price, currency)
        ? { currency, amount: price } : refuse({ kind: 'noAmount', amount: price }))
      : readStatedPrice(price, '', [currency], state.itemNames);
    if (isRefusal(stated)) return refused(stated.reason);
    const plan = planPayment(currency, payer, payee, stated.amount, reading(instances.filter((instance) => known.has(instance.id))), state.itemNames);
    if (!plan.settled) {
      const noPersona = !state.playedIds.length && (payer?.kind === 'you' || payee?.kind === 'you');
      if (noPersona) return refused(fixedEnglish('the player has no money: no persona is in play'));
      const withNew = planPayment(currency, payer, payee, stated.amount, reading(instances), state.itemNames);
      return refused(withNew.settled ? NEW_ITEMS_REFUSAL : plan.reason);
    }
    if (plan.ops.length) {
      instances = applyInventoryOps(instances, plan.ops, { world, source: 'script', newId: randomUUID, runtimeItems: state.runtimeItems }).instances;
      ops.push(...plan.ops);
    }
    if (plan.stats.length) {
      const before = stats;
      stats = applyPaymentStats(stats, plan.stats, playerOwner);
      // One plan can name a stat twice; the diff holds its whole move.
      const counted = new Set<string>();
      for (const { owner, statId } of plan.stats) {
        const ownerId = owner === null ? null : owner.kind === 'entity' ? owner.id : playerOwner(statId) ?? null;
        const key = statKey(ownerId, statId);
        if ((owner !== null && ownerId === null) || counted.has(key)) continue;
        counted.add(key);
        const moved = (find(stats, ownerId, statId)?.value ?? 0) - (find(before, ownerId, statId)?.value ?? 0);
        touched.set(key, { ownerId, statId, delta: (touched.get(key)?.delta ?? 0) + moved });
      }
    }
    return { paid: true, reason: '' };
  };

  return {
    ownWrites: (own) => {
      const verbs = own.ops.slice(verbsSeen);
      verbsSeen = own.ops.length;
      if (verbs.length) instances = applyInventoryOps(instances, verbs, { world, source: 'script', newId: randomUUID, runtimeItems: state.runtimeItems }).instances;
      written = own.stats;
      stats = {
        globalStats: nowOf(null, started.globalStats),
        entityStats: Object.fromEntries(Object.entries(started.entityStats).map(([id, list]) => [id, nowOf(id, list)])),
      };
    },
    balance: (currencyId, owner: SlotOwner) => {
      const currency = currencyOf(currencyId);
      const held = currency && balanceOf(currency, owner, reading(instances));
      return held?.tracked ? held.amount : null;
    },
    pay: (currencyId, payer, payee, price) => {
      const currency = currencyOf(currencyId);
      if (!currency) return refused(fixedEnglish('the world has no such Currency'));
      const result = settlePay(currency, payer, payee, price);
      payments.push({ currencyId, payer, payee, amount: price, ...result });
      return result;
    },
    settled: () => ({
      ops,
      payments,
      stats: [...touched.values()].flatMap(({ ownerId, statId, delta }) => {
        const first = find(started, ownerId, statId);
        return first ? [{ ownerId, write: { id: statId, name: first.name, value: first.value + delta }, delta, min: first.min, max: first.max }] : [];
      }),
    }),
  };
}
