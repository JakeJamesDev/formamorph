import { describe, expect, it } from 'vitest';
import type { ListedActionFacts } from '@/lib/actionList';
import type { ItemInstance } from '@/types';
import { panelOpOf, ranFacts } from './panelOp';

/** A Listed Action becomes the panel op that does it again over a re-rolled inventory (Q16). */

const you = { kind: 'you' } as const;
const yard = { kind: 'location', id: 'yard' } as const;
const instance = (id: string, itemId: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where: you, quantity: 1, visibility: 'visible', ...over });
const tonic = { key: 'item:tonic', name: 'Tonic' };
const arrow = { key: 'item:arrow', name: 'Arrow' };
const dagger = { key: 'item:dagger', name: 'Dagger' };

describe('the panel op a listed action lands again as', () => {
  it('uses the instance the action named while it is still held', () => {
    const facts: ListedActionFacts = { kind: 'use', item: tonic, instanceId: 't1' };
    expect(panelOpOf(facts, [instance('t0', 'tonic'), instance('t1', 'tonic')])).toEqual({ kind: 'use', instanceId: 't1' });
  });

  it('falls back to a held instance of the same item in the state the action needs', () => {
    const equip: ListedActionFacts = { kind: 'equip', item: dagger, instanceId: 'gone' };
    const unequip: ListedActionFacts = { kind: 'unequip', item: dagger, instanceId: 'gone' };
    const worn = instance('d1', 'dagger', { equipped: { slotId: 'hand', order: 1 } });
    const carried = instance('d2', 'dagger');
    expect(panelOpOf(equip, [worn, carried])).toEqual({ kind: 'equip', instanceId: 'd2' });
    expect(panelOpOf(unequip, [carried, worn])).toEqual({ kind: 'unequip', instanceId: 'd1' });
    expect(panelOpOf(unequip, [carried])).toBeNull();
  });

  it('moves the same quantity from where the action took it, and finds nothing when too few are left', () => {
    const held = instance('a1', 'arrow', { quantity: 3 });
    const lying = instance('a2', 'arrow', { quantity: 2, where: yard });
    const give: ListedActionFacts = { kind: 'give', item: arrow, quantity: 2, to: { id: 'bram', name: 'Bram' } };
    const drop: ListedActionFacts = { kind: 'drop', item: arrow, quantity: 3, place: 'yard' };
    const pickup: ListedActionFacts = { kind: 'pickup', item: arrow, quantity: 2, place: 'yard' };
    const remove: ListedActionFacts = { kind: 'delete', item: arrow, quantity: 2, place: 'yard' };
    expect(panelOpOf(give, [lying, held])).toEqual({ kind: 'transfer', instanceId: 'a1', to: { kind: 'entity', id: 'bram' }, quantity: 2 });
    expect(panelOpOf(drop, [lying, held])).toEqual({ kind: 'transfer', instanceId: 'a1', to: yard, quantity: 3 });
    expect(panelOpOf(pickup, [held, lying])).toEqual({ kind: 'transfer', instanceId: 'a2', to: you, quantity: 2 });
    expect(panelOpOf(remove, [held, lying])).toEqual({ kind: 'lose', instanceId: 'a2', quantity: 2 });
    expect(panelOpOf({ ...drop, quantity: 4 }, [held])).toBeNull();
    expect(panelOpOf(pickup, [held])).toBeNull();
  });
});

describe('the row a listed equip or unequip keeps', () => {
  const worn = { slotId: 'hand', order: 1 };

  it('keeps the instance itself when it moves whole', () => {
    const facts: ListedActionFacts = { kind: 'equip', item: dagger, instanceId: 'd1' };
    const after = [instance('d1', 'dagger', { equipped: worn })];
    expect(ranFacts(facts, [instance('d1', 'dagger')], after)).toEqual({ ...facts, resultId: 'd1' });
  });

  it('keeps the instance split off a stack, not the stack left behind or one already worn', () => {
    const facts: ListedActionFacts = { kind: 'equip', item: dagger, instanceId: 'd1' };
    const before = [instance('d5', 'dagger', { equipped: worn }), instance('d1', 'dagger', { quantity: 2 })];
    const after = [instance('d5', 'dagger', { equipped: worn }), instance('d1', 'dagger'), instance('d9', 'dagger', { equipped: worn })];
    expect(ranFacts(facts, before, after)).toEqual({ ...facts, resultId: 'd9' });
  });

  it('keeps the stack an unequip merges into', () => {
    const facts: ListedActionFacts = { kind: 'unequip', item: dagger, instanceId: 'd1' };
    const before = [instance('d1', 'dagger', { equipped: worn }), instance('d2', 'dagger')];
    expect(ranFacts(facts, before, [instance('d2', 'dagger', { quantity: 2 })])).toEqual({ ...facts, resultId: 'd2' });
  });

  it('leaves other kinds as they are', () => {
    const facts: ListedActionFacts = { kind: 'use', item: tonic, instanceId: 't1' };
    expect(ranFacts(facts, [], [])).toBe(facts);
  });
});
