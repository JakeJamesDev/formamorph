import { fixedEnglish } from '@/lib/fixedEnglish';
import { useCallback, useMemo } from 'react';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { useGameplay } from '@/contexts/GameplayContext';
import { bodyInForce, bodyPickEntities, bodySlots, type BodyPicks } from '@/lib/bodies';
import { applyInventoryOps, instancesAt, type ItemUse, type InventoryOp, type ItemScriptEvent } from '@/lib/inventory';
import { usePresence } from '@/lib/usePresence';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { usePlaceholderResolver } from '@/lib/usePlaceholderResolver';
import { randomUUID } from '@/lib/uuid';
import { instanceName } from '@/lib/items';
import { actionItemKey, type ActionSnapshot, type ListedActionFacts } from '@/lib/actionList';
import type { ActionListRunner } from '@/lib/actionListRunner';
import type { ItemInstance } from '@/types';
import type { InventoryTabProps } from './InventoryTab';
import { useRuntimeItemEditing } from './useRuntimeItemEditing';

const YOU = { kind: 'you' } as const;
const NONE: never[] = [];

/** The live game's half of the panel: the equip check (Q49), the inventory settle that commits the new Item
 *  Instances with their effects, grants, requirements and uses (Q48) and runs their item scripts. */
export interface InventoryPanelSettle {
  requirement: (instance: ItemInstance, instances: readonly ItemInstance[]) => string | null;
  commit: (
    instances: readonly ItemInstance[], previous: readonly ItemInstance[], lines: readonly string[], itemUses: readonly ItemUse[], events: readonly ItemScriptEvent[],
  ) => void;
  /** Each owner's winning Body Modifier pick. Absent = none. */
  modifierPicks?: BodyPicks;
  /** Each owner's base Body a script or an Instant row wrote. Absent = none. */
  basePicks?: BodyPicks;
  /** The Action List the panel's actions go to. Absent = not listed. */
  actions?: PanelActionList;
  /** Lands a stat or item edit through the Action List Runner. Absent = not listed. */
  act?: ActionListRunner['act'];
  /** Item scripts of an earlier action still run, so a new action would snapshot a state they have yet to write. */
  busy?: boolean;
}

/** The live game's Action List, as the panel writes it. */
export interface PanelActionList {
  /** Undoes the newest entry when `facts` exactly reverses it (Q17). True when it did. */
  reverse: (facts: ListedActionFacts) => boolean;
  /** The state just before an action. */
  snapshot: () => ActionSnapshot;
  add: (facts: ListedActionFacts, snapshot: ActionSnapshot) => void;
}

const itemKey = (instance: ItemInstance): string => actionItemKey(instance.item);

/** What a panel `op` does, before it runs; null for an op the panel never lists. */
function plannedFacts(op: InventoryOp, instances: readonly ItemInstance[], name: (instance: ItemInstance) => string, entityName: (id: string) => string): ListedActionFacts | null {
  if (op.kind === 'gain') return null;
  const instance = instances.find((c) => c.id === op.instanceId);
  if (!instance) return null;
  const item = { key: itemKey(instance), name: name(instance) };
  switch (op.kind) {
    case 'use':
    case 'equip':
    case 'unequip':
      return { kind: op.kind, item, instanceId: instance.id };
    case 'lose':
      return instance.where.kind === 'location' ? { kind: 'delete', item, quantity: op.quantity ?? instance.quantity, place: instance.where.id } : null;
    case 'transfer': {
      const quantity = op.quantity ?? instance.quantity;
      if (op.to.kind === 'entity') return { kind: 'give', item, quantity, to: { id: op.to.id, name: entityName(op.to.id) } };
      if (op.to.kind === 'location') return { kind: 'drop', item, quantity, place: op.to.id };
      return instance.where.kind === 'location' ? { kind: 'pickup', item, quantity, place: instance.where.id } : null;
    }
    default:
      return null;
  }
}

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
export function ranFacts(facts: ListedActionFacts, before: readonly ItemInstance[], after: readonly ItemInstance[]): ListedActionFacts {
  if (facts.kind !== 'equip' && facts.kind !== 'unequip') return facts;
  const equip = facts.kind === 'equip';
  const grew = (c: ItemInstance) => c.id === facts.instanceId || c.quantity > (before.find((b) => b.id === c.id)?.quantity ?? 0);
  const row = after.find((c) => !!c.equipped === equip && itemKey(c) === facts.item.key && grew(c));
  return row ? { ...facts, resultId: row.id } : facts;
}

/** Whether `after` differs from `before`. A skipped op changes no Item Instance. */
export const instancesChanged = (before: readonly ItemInstance[], after: readonly ItemInstance[]) =>
  before.length !== after.length || after.some((instance, i) => instance !== before[i]);

/** The Inventory tab's data and its one write: panel operations through the Inventory module (Q17), then the
 *  settle. Without `settle`, the operations alone land. */
export function useInventoryPanel(settle?: InventoryPanelSettle, imageOf?: InventoryTabProps['imageOf']): InventoryTabProps {
  const data = useGameDataOptional();
  const items = data?.items ?? NONE;
  const slots = data?.slots ?? NONE;
  const bodies = data?.bodies ?? NONE;
  const {
    itemInstances, viewItemInstances, setItemInstances, runtimeItems, addLogEntry, isWaitingForAI, isViewingPast, personaRef,
  } = useGameplay();
  const { currentLocation, persona, entities: cast, worldPersonas, customPersona } = useResolvedWorld();
  const entities = useMemo(() => bodyPickEntities(cast, worldPersonas, customPersona), [cast, worldPersonas, customPersona]);
  const modifierPicks = settle?.modifierPicks;
  const basePicks = settle?.basePicks;
  const bodyOfYou = useMemo(
    () => bodyInForce({ bodies, entities, modifierPicks, basePicks }, YOU, personaRef), [bodies, entities, personaRef, modifierPicks, basePicks],
  );
  const bodySlotsOfYou = useMemo(() => bodySlots(bodyOfYou, slots), [bodyOfYou, slots]);
  const resolveText = usePlaceholderResolver();
  const locationId = currentLocation?.id;
  const disabled = isWaitingForAI || isViewingPast || !!settle?.busy;
  const { inScene } = usePresence();
  // Q54, Q56: Give and the panel writes take the In Scene set, each under its label.
  const present = useMemo(() => inScene.flatMap((p) => p.label === null ? [] : [{ id: p.entity.id, name: p.label }]), [inScene]);

  const editingOf = useRuntimeItemEditing(settle);

  const runtimeItemList = runtimeItems ?? NONE;
  const onOps = useCallback((ops: InventoryOp[]) => {
    const list = settle?.actions;
    const planned = list && ops.length === 1 ? plannedFacts(
      ops[0], itemInstances, (instance) => instanceName(instance, items, runtimeItemList, resolveText),
      // The Since Last Turn line goes to the AI, so its fallback name stays English.
      (id) => present.find((e) => e.id === id)?.name ?? fixedEnglish('an entity'),
    ) : null;
    if (list && planned && list.reverse(planned)) return;
    const before = list && planned ? list.snapshot() : null;
    const result = applyInventoryOps(itemInstances, ops, {
      world: { items, slots, bodies, entities, modifierPicks, basePicks }, source: 'panel', newId: randomUUID, persona: personaRef, runtimeItems: runtimeItemList,
      presence: { locationId, entityIds: new Set(present.map((e) => e.id)) },
      ...(settle && { requirement: settle.requirement }),
    });
    if (settle) {
      settle.commit(result.instances, itemInstances, result.diagnostics, result.itemUses, result.events);
      if (list && planned && before && instancesChanged(itemInstances, result.instances)) list.add(ranFacts(planned, itemInstances, result.instances), before);
      return;
    }
    setItemInstances(result.instances);
    for (const line of result.diagnostics) addLogEntry(line);
  }, [itemInstances, items, runtimeItemList, resolveText, slots, bodies, entities, modifierPicks, basePicks, personaRef, locationId, present, settle, setItemInstances, addLogEntry]);

  return {
    ownerName: persona?.entity.name ?? null,
    instances: useMemo(() => instancesAt(viewItemInstances, YOU), [viewItemInstances]),
    lying: useMemo(() => (locationId ? instancesAt(viewItemInstances, { kind: 'location', id: locationId }) : NONE), [viewItemInstances, locationId]),
    items, ...(data?.currencies?.length && { currencies: data.currencies }), ...(runtimeItems?.length && { runtimeItems }), body: bodyOfYou, slots: bodySlotsOfYou, worldSlots: slots, present, locationId,
    locationName: currentLocation ? resolveText(currentLocation.name) : null, disabled, resolveText, ...(imageOf && { imageOf }), onOps, editingOf,
  };
}
