/**
 * The Action List handlers for the panel writes that need only gameplay state (ADR-0022). The view builds them for
 * the Runner; a panel with no Action List to reach lands through them directly.
 */

import { actionItemKey, type ItemEditFacts, type PanelOpKind, type StatFacts } from '@/lib/actionList';
import type { ActionHandler, ActionHandlers } from '@/lib/actionListRunner';
import type { InventoryOp, InventoryResult } from '@/lib/inventory';
import { setRuntimeItem } from '@/lib/inventory/edit';
import { panelOpOf, ranFacts } from '@/lib/inventory/panelOp';
import { personaKey } from '@/lib/personaPick';
import type { EntityStatValues, ItemInstance, PersonaRef, PlayerStat, RuntimeItem } from '@/types';

export interface StatEditPort {
  globalStats(): PlayerStat[];
  entityStats(): EntityStatValues;
  commitGlobal(stats: PlayerStat[]): void;
  commitEntity(ownerId: string, statId: string, value: number): void;
  /** Puts an undone value back into the page's snapshot, which the edit patched. */
  revertPage(ownerId: string | null, statId: string, value: number): void;
}

/** A manual stat edit: `from` is the held value, whatever the control showed. */
export const statEditHandler = (port: StatEditPort): ActionHandler<'stat'> => ({
  land: (facts: StatFacts) => {
    const { owner, stat, to } = facts;
    if (!owner) {
      const stats = port.globalStats();
      const held = stats.find((s) => s.id === stat.id);
      if (!held) return 'unlanded';
      // Committed even when equal: in a burst between renders, the held value is stale.
      port.commitGlobal(stats.map((s) => (s === held ? { ...s, value: to } : s)));
      return { facts: { ...facts, from: held.value } };
    }
    const from = port.entityStats()[owner.id]?.find((s) => s.id === stat.id)?.value;
    if (from === undefined) return 'unlanded';
    port.commitEntity(owner.id, stat.id, to);
    return { facts: { ...facts, from } };
  },
  undo: ({ owner, stat, from }) => port.revertPage(owner?.id ?? null, stat.id, from),
});

export interface ItemEditPort {
  items(): readonly RuntimeItem[];
  replace(item: RuntimeItem): void;
  /** Keeps an undone edit for the popup's Redo. */
  undone(facts: ItemEditFacts): void;
}

/** A runtime item edit: sets the fields the facts name. The popup's form keeps its own rules before it calls. */
export const itemEditHandler = (port: ItemEditPort): ActionHandler<'edit'> => ({
  land: (facts) => {
    const item = port.items().find((r) => actionItemKey({ kind: 'runtime', runtimeItemId: r.id }) === facts.item.key);
    if (!item) return 'unlanded';
    const edited = setRuntimeItem(item, { description: facts.description?.to, slotIds: facts.slotIds?.to });
    if (!edited) return { facts };
    port.replace(edited.item);
    return { facts: { kind: 'edit', item: facts.item, ...edited.fields } };
  },
  undo: (facts) => port.undone(facts),
});

export interface PersonaPort<W> {
  /** The world the traits hold under now, before the persona moves. */
  world(): W;
  set(ref: PersonaRef): void;
  /** Settles the traits onto `ref` from `from`, through the newest render. The runs it started. */
  settle(ref: PersonaRef, name: string | null, from: W): Promise<unknown>;
  /** The act-only extra: a new persona clears every item redo. */
  clearRedos(): void;
}

/** A first-land persona change: sets the persona, then settles at once or, for a library persona, once it loads (Q9). */
export const personaHandler = <W>(port: PersonaPort<W>): ActionHandler<'persona'> => ({
  land: ({ ref, ...facts }) => {
    if (!ref) return 'unlanded';
    const from = port.world();
    port.set(ref);
    const settle = () => port.settle(ref, facts.to.name, from);
    return ref.source === 'library' ? { facts, awaits: { key: personaKey(ref), settle } } : { facts, runs: settle() };
  },
  actOnly: () => port.clearRedos(),
});

export interface InventoryOpPort {
  instances(): readonly ItemInstance[];
  /** The panel's ops over `instances`, with nothing committed. */
  apply(instances: readonly ItemInstance[], ops: InventoryOp[]): InventoryResult;
  /** Commits what `apply` left over `previous`; the item and switch runs it started. */
  commit(result: InventoryResult, previous: readonly ItemInstance[]): Promise<unknown>;
  log(lines: readonly string[]): void;
}

/** An inventory op. A first land runs the panel's exact op; a re-land finds the op that does what the facts did. */
export const inventoryHandler = (port: InventoryOpPort): ActionHandler<PanelOpKind> => ({
  land: ({ op: exact, ...facts }) => {
    const instances = port.instances();
    const op = exact ?? panelOpOf(facts, instances);
    if (!op) return 'unlanded';
    const result = port.apply(instances, [op]);
    if (result.skipped) {
      // The Runner's drop line covers a re-land.
      if (exact) port.log(result.diagnostics);
      return 'unlanded';
    }
    return { facts: ranFacts(facts, instances, result.instances), runs: port.commit(result, instances) };
  },
});

/** The one inventory handler under each kind it lands. */
export function inventoryHandlers(port: InventoryOpPort): Pick<ActionHandlers, PanelOpKind> {
  const handler = inventoryHandler(port);
  // The cast holds because `land` takes the union of every kind's facts.
  const forKind = <K extends PanelOpKind>() => handler as unknown as ActionHandler<K>;
  return { use: forKind(), equip: forKind(), unequip: forKind(), give: forKind(), drop: forKind(), pickup: forKind(), delete: forKind() };
}
