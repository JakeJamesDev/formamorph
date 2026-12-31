/** The item and Effect calls of a script chain as one list, in call order (Script Landing Order Q4). */
import type { EffectCodeWrite } from '@/lib/modifierSettle';
import type { ItemUse } from './effects';
import type { InventoryOp, InventoryResult } from './index';

/** One item or Effect call. `use` is the use an item call made, absent when it made none or was skipped. */
export type ScriptCall = { kind: 'item'; op: InventoryOp; use?: ItemUse } | { kind: 'effect'; write: EffectCodeWrite };

/** What applying a list of item calls says of its uses. */
type AppliedUses = Pick<InventoryResult, 'itemUses' | 'useOps'>;

const itemCalls = (ops: readonly InventoryOp[], applied?: AppliedUses): ScriptCall[] => {
  const uses = new Map(applied?.useOps.map((at, i) => [at, applied.itemUses[i]]));
  return ops.map((op, i) => {
    const use = uses.get(i);
    return { kind: 'item', op, ...(use && { use }) };
  });
};

/** One Script's calls in call order. An Effect call with no position lands after every item call. */
export function scriptCalls(ops: readonly InventoryOp[] = [], effects: readonly EffectCodeWrite[] = [], applied?: AppliedUses): ScriptCall[] {
  const calls: ScriptCall[] = [];
  let next = 0;
  const effectsUpTo = (itemsBefore: number) => {
    while (next < effects.length && (effects[next].itemCallsBefore ?? ops.length) <= itemsBefore) calls.push({ kind: 'effect', write: effects[next++] });
  };
  itemCalls(ops, applied).forEach((call, i) => {
    effectsUpTo(i);
    calls.push(call);
  });
  effectsUpTo(Infinity);
  return calls;
}

/** The item calls of `calls`, in order. */
export const opsOf = (calls: readonly ScriptCall[]): InventoryOp[] => calls.flatMap((call) => (call.kind === 'item' ? [call.op] : []));

/** `calls` with the uses that applying their item calls again made. */
export function callsAppliedAgain(calls: readonly ScriptCall[], applied: AppliedUses): ScriptCall[] {
  const items = itemCalls(opsOf(calls), applied);
  let next = 0;
  return calls.map((call) => (call.kind === 'item' ? items[next++] : call));
}

/** Consecutive calls of one kind, which land together. */
export interface CallGroup {
  itemUses: readonly ItemUse[];
  writes: readonly EffectCodeWrite[];
}

/** `calls` in the groups that land one after the other. No calls is one empty group. */
export function callGroups(calls: readonly ScriptCall[]): CallGroup[] {
  const groups: { itemUses: ItemUse[]; writes: EffectCodeWrite[] }[] = [];
  let kind: ScriptCall['kind'] | undefined;
  for (const call of calls) {
    if (call.kind !== kind) groups.push({ itemUses: [], writes: [] });
    kind = call.kind;
    const group = groups[groups.length - 1];
    if (call.kind === 'effect') group.writes.push(call.write);
    else if (call.use) group.itemUses.push(call.use);
  }
  return groups.length ? groups : [{ itemUses: [], writes: [] }];
}
