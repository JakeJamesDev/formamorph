import { describe, expect, it } from 'vitest';
import type { EffectCodeWrite } from '@/lib/modifierSettle';
import type { ItemUse } from './effects';
import type { InventoryOp } from '.';
import { callGroups, callsAppliedAgain, scriptCalls } from './scriptCalls';

/** How one Script's item and Effect calls join one list, and the groups that list lands in. */

const use = (instanceId: string): InventoryOp => ({ kind: 'use', instanceId });
const end = (effectId: string, itemCallsBefore?: number): EffectCodeWrite =>
  ({ kind: 'remove', effectId, holder: { kind: 'you' }, ...(itemCallsBefore !== undefined && { itemCallsBefore }) });
const used = (itemId: string): ItemUse => ({ itemId, where: { kind: 'you' }, hidden: false });
/** The list as short text: an item call by its instance and the item it used, an Effect call by its Effect. */
const told = (calls: ReturnType<typeof scriptCalls>) => calls.map((call) => (call.kind === 'body' ? call.owner : call.kind === 'effect'
  ? (call.write as { effectId: string }).effectId
  : `${(call.op as { instanceId: string }).instanceId}${call.use ? `=${call.use.itemId}` : ''}`));

describe('scriptCalls', () => {
  it('puts each Effect call after the item calls made before it', () => {
    expect(told(scriptCalls([use('a'), use('b')], [end('x', 0), end('y', 1), end('z', 1), end('w', 2)]))).toEqual(['x', 'a', 'y', 'z', 'b', 'w']);
  });

  it('puts the Effect calls of an older save after every item call, in their order', () => {
    expect(told(scriptCalls([use('a'), use('b')], [end('x'), end('y')]))).toEqual(['a', 'b', 'x', 'y']);
  });

  it('gives each use to the item call that made it, past a skipped call', () => {
    const calls = scriptCalls([use('gone'), use('b')], [end('x', 1)], { itemUses: [used('tonic')], useOps: [1], gains: [] });
    expect(told(calls)).toEqual(['gone', 'x', 'b=tonic']);
  });
});

describe('callsAppliedAgain', () => {
  it('moves the uses to the calls that made them this time, and keeps the order', () => {
    const calls = scriptCalls([use('a'), use('b')], [end('x', 1)], { itemUses: [used('tonic'), used('tonic')], useOps: [0, 1], gains: [] });
    expect(told(callsAppliedAgain(calls, { itemUses: [used('tonic')], useOps: [1], gains: [] }))).toEqual(['a', 'x', 'b=tonic']);
  });
});

describe('callGroups', () => {
  it('joins neighbors of one kind, over an item call that used nothing', () => {
    const calls = scriptCalls([use('a'), use('gone'), use('b')], [end('x', 0), end('y', 0), end('z', 3)], { itemUses: [used('tonic'), used('dram')], useOps: [0, 2], gains: [] });
    expect(callGroups(calls)).toEqual([
      { itemUses: [], gains: [], writes: [end('x', 0), end('y', 0)] }, { itemUses: [used('tonic'), used('dram')], gains: [], writes: [] }, { itemUses: [], gains: [], writes: [end('z', 3)] },
    ]);
  });

  it('is one empty group for no calls', () => {
    expect(callGroups([])).toEqual([{ itemUses: [], gains: [], writes: [] }]);
  });
});
