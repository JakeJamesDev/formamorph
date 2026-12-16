/** Between a Listed Action's facts and the panel op that does the same thing. */

import { actionItemKey, type ListedActionFacts } from '@/lib/actionList';
import type { ItemInstance } from '@/types';
import type { InventoryOp } from './index';

export const YOU = { kind: 'you' } as const;
export const itemKey = (instance: ItemInstance): string => actionItemKey(instance.item);

/**
 * The panel op that does what `facts` did, over `instances`: the instance it named, or else one of the same item where
 * the action took it from. Null for a kind the panel never lists, or when no instance can do it again.
 */
export function panelOpOf(facts: ListedActionFacts, instances: readonly ItemInstance[]): InventoryOp | null {
  if (!('item' in facts) || facts.kind === 'edit') return null;
  const key = facts.item.key;
  // An instance of the item with `count` or more, held by the player (`place` null) or lying at `place`.
  const stackAt = (place: string | null, count: number) => instances.find((c) => itemKey(c) === key && c.quantity >= count
    && (place === null ? c.where.kind === 'you' : c.where.kind === 'location' && c.where.id === place));
  switch (facts.kind) {
    case 'use':
    case 'equip':
    case 'unequip': {
      const fits = (c: ItemInstance) => itemKey(c) === key && c.where.kind === 'you' && (facts.kind === 'use' || !!c.equipped === (facts.kind === 'unequip'));
      const instance = instances.find((c) => c.id === facts.instanceId && fits(c)) ?? instances.find(fits);
      return instance ? { kind: facts.kind, instanceId: instance.id } : null;
    }
    case 'give':
    case 'drop': {
      const instance = stackAt(null, facts.quantity);
      if (!instance) return null;
      const to = facts.kind === 'give' ? { kind: 'entity' as const, id: facts.to.id } : { kind: 'location' as const, id: facts.place };
      return { kind: 'transfer', instanceId: instance.id, to, quantity: facts.quantity };
    }
    case 'pickup':
    case 'delete': {
      const instance = stackAt(facts.place, facts.quantity);
      if (!instance) return null;
      return facts.kind === 'pickup'
        ? { kind: 'transfer', instanceId: instance.id, to: YOU, quantity: facts.quantity }
        : { kind: 'lose', instanceId: instance.id, quantity: facts.quantity };
    }
  }
}

/** `facts` with the row an equip or unequip left: the instance itself, an instance split off it, or the stack it merged into. */
export function ranFacts<F extends ListedActionFacts>(facts: F, before: readonly ItemInstance[], after: readonly ItemInstance[]): F {
  const moved: ListedActionFacts = facts;
  if (moved.kind !== 'equip' && moved.kind !== 'unequip') return facts;
  const equip = moved.kind === 'equip';
  const grew = (c: ItemInstance) => c.id === moved.instanceId || c.quantity > (before.find((b) => b.id === c.id)?.quantity ?? 0);
  const row = after.find((c) => !!c.equipped === equip && itemKey(c) === moved.item.key && grew(c));
  return row ? { ...facts, resultId: row.id } : facts;
}
