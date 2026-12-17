import { fixedEnglish } from '@/lib/fixedEnglish';
import { useCallback, useMemo } from 'react';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import {usePlaythroughStore} from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { bodyInForce, bodyPickEntities, bodySlots, type BodyPicks } from '@/lib/bodies';
import { applyInventoryOps, instancesAt, type InventoryOp } from '@/lib/inventory';
import { usePresence } from '@/lib/usePresence';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { usePlaceholderResolver } from '@/lib/usePlaceholderResolver';
import { randomUUID } from '@/lib/uuid';
import { instanceName } from '@/lib/items';
import type { ListedActionFacts } from '@/lib/actionList';
import { itemKey, YOU } from '@/lib/inventory/panelOp';
import type { ActionListRunner } from '@/lib/actionListRunner';
import type { ItemInstance } from '@/types';
import type { InventoryTabProps } from './InventoryTab';
import { useRuntimeItemEditing } from './useRuntimeItemEditing';
import { usePlayLog, usePlayPage, useViewed } from '@/contexts/usePlayView';

const NONE: never[] = [];

/** The live game's half of the panel: its writes, which the view applies and settles (Q48). */
export interface InventoryPanelSettle {
  /** Lands a listed action through the Action List Runner. */
  act: ActionListRunner['act'];
  /** Runs ops the Action List never takes, through the Runner's guard and busy count. */
  runUnlisted: (ops: InventoryOp[]) => void;
  /** Each owner's winning Body Modifier pick. Absent = none. */
  modifierPicks?: BodyPicks;
  /** Each owner's base Body a script or an Instant row wrote. Absent = none. */
  basePicks?: BodyPicks;
  /** Item scripts of an earlier action still run, so a new action would snapshot a state they have yet to write. */
  busy?: boolean;
}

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

/** The Inventory tab's data and its one write, which `settle` takes: it plans the facts of a listed op. Without
 *  `settle`, the operations alone land. */
export function useInventoryPanel(settle?: InventoryPanelSettle, imageOf?: InventoryTabProps['imageOf']): InventoryTabProps {
  const data = useGameDataOptional();
  const items = data?.items ?? NONE;
  const slots = data?.slots ?? NONE;
  const bodies = data?.bodies ?? NONE;
  const { isViewingPast } = usePlayPage();
  const { addLogEntry } = usePlayLog();
  const viewItemInstances = useViewed('itemInstances');
  const itemInstances = usePlaythroughSlice('itemInstances');
  const runtimeItems = usePlaythroughSlice('runtimeItems');
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const personaRef = usePlaythroughSlice('personaRef');
  const { itemInstances: setItemInstances } = usePlaythroughStore().setters;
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
    if (settle) {
      const planned = ops.length === 1 ? plannedFacts(
        ops[0], itemInstances, (instance) => instanceName(instance, items, runtimeItemList, resolveText),
        // The Since Last Turn line goes to the AI, so its fallback name stays English.
        (id) => present.find((e) => e.id === id)?.name ?? fixedEnglish('an entity'),
      ) : null;
      if (planned) settle.act({ ...planned, op: ops[0] });
      else settle.runUnlisted(ops);
      return;
    }
    const result = applyInventoryOps(itemInstances, ops, {
      world: { items, slots, bodies, entities }, source: 'panel', newId: randomUUID, persona: personaRef, runtimeItems: runtimeItemList,
      presence: { locationId, entityIds: new Set(present.map((e) => e.id)) },
    });
    setItemInstances(result.instances);
    for (const line of result.diagnostics) addLogEntry(line);
  }, [itemInstances, items, runtimeItemList, resolveText, slots, bodies, entities, personaRef, locationId, present, settle, setItemInstances, addLogEntry]);

  return {
    ownerName: persona?.entity.name ?? null,
    instances: useMemo(() => instancesAt(viewItemInstances, YOU), [viewItemInstances]),
    lying: useMemo(() => (locationId ? instancesAt(viewItemInstances, { kind: 'location', id: locationId }) : NONE), [viewItemInstances, locationId]),
    items, ...(data?.currencies?.length && { currencies: data.currencies }), ...(runtimeItems?.length && { runtimeItems }), body: bodyOfYou, slots: bodySlotsOfYou, worldSlots: slots, present, locationId,
    locationName: currentLocation ? resolveText(currentLocation.name) : null, disabled, resolveText, ...(imageOf && { imageOf }), onOps, editingOf,
  };
}
