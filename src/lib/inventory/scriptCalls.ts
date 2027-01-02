/** The item and Effect calls of a script chain as one list, in call order (Script Landing Order Q4), each Script's Body
 *  writes ahead of its own calls (Q11). */
import type { EffectCodeWrite } from '@/lib/modifierSettle';
import type { ItemUse } from './effects';
import type { InventoryOp, InventoryResult } from './index';
import type { WorldWrites } from '@/lib/statCodeExecutor';

/** An item a call brought to an owner. */
export type CallGain = Pick<InventoryResult['gains'][number], 'itemId' | 'where'>;

type ScriptBodyWrite = NonNullable<WorldWrites['bodies']>[number];

/** One item call, Effect call or Body write. `use` is the use an item call made and `gains` the items it brought, each absent when it
 *  made none or was skipped. */
export type ScriptCall = { kind: 'item'; op: InventoryOp; use?: ItemUse; gains?: readonly CallGain[] }
  | { kind: 'effect'; write: EffectCodeWrite } | ({ kind: 'body' } & ScriptBodyWrite);

/** What applying a list of item calls says of its uses and gains. */
type AppliedItems = Pick<InventoryResult, 'itemUses' | 'useOps' | 'gains'>;

const itemCalls = (ops: readonly InventoryOp[], applied?: AppliedItems): ScriptCall[] => {
  const uses = new Map(applied?.useOps.map((at, i) => [at, applied.itemUses[i]]));
  return ops.map((op, i) => {
    const use = uses.get(i);
    const gains = applied?.gains.filter((gain) => gain.at === i).map(({ itemId, where }) => ({ itemId, where }));
    return { kind: 'item', op, ...(use && { use }), ...(gains?.length && { gains }) };
  });
};

/** One Script's Body writes, then its calls in call order. An Effect call with no position lands after every item call. */
export function scriptCalls(
  ops: readonly InventoryOp[] = [], effects: readonly EffectCodeWrite[] = [], applied?: AppliedItems, bodies: readonly ScriptBodyWrite[] = [],
): ScriptCall[] {
  const calls: ScriptCall[] = bodies.map((write) => ({ kind: 'body', ...write }));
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

/** `calls` with the uses and gains that applying their item calls again made. */
export function callsAppliedAgain(calls: readonly ScriptCall[], applied: AppliedItems): ScriptCall[] {
  const items = itemCalls(opsOf(calls), applied);
  let next = 0;
  return calls.map((call) => (call.kind === 'item' ? items[next++] : call));
}

/** Consecutive calls of one kind, which land together. */
export interface CallGroup {
  itemUses: readonly ItemUse[];
  gains: readonly CallGain[];
  writes: readonly EffectCodeWrite[];
}

/** Whether `calls` hold more than Body writes. */
export const hasItemOrEffectCalls = (calls: readonly ScriptCall[]): boolean => calls.some((call) => call.kind !== 'body');

/** The owners whose Body a later Script wrote, by each use, gain and Effect write before that write. */
export function overwrittenBodies(calls: readonly ScriptCall[]): ReadonlyMap<object, ReadonlySet<string>> {
  const over = new Map<object, ReadonlySet<string>>();
  let owners: ReadonlySet<string> = new Set();
  for (const call of [...calls].reverse()) {
    if (call.kind === 'body') owners = new Set([...owners, call.owner]);
    else if (call.kind === 'effect') over.set(call.write, owners);
    else for (const made of [call.use, ...call.gains ?? []]) if (made) over.set(made, owners);
  }
  return over;
}

/** `calls` in the groups that land one after the other; a Body write splits none. No calls is one empty group. */
export function callGroups(calls: readonly ScriptCall[]): CallGroup[] {
  const groups: { itemUses: ItemUse[]; gains: CallGain[]; writes: EffectCodeWrite[] }[] = [];
  let kind: ScriptCall['kind'] | undefined;
  for (const call of calls) {
    if (call.kind === 'body') continue;
    if (call.kind !== kind) groups.push({ itemUses: [], gains: [], writes: [] });
    kind = call.kind;
    const group = groups[groups.length - 1];
    if (call.kind === 'effect') group.writes.push(call.write);
    else {
      if (call.use) group.itemUses.push(call.use);
      group.gains.push(...call.gains ?? []);
    }
  }
  return groups.length ? groups : [{ itemUses: [], gains: [], writes: [] }];
}
