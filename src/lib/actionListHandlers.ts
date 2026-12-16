/**
 * The Action List handlers for the panel writes that need only gameplay state (ADR-0022). The view builds them for
 * the Runner; a panel with no Action List to reach lands through them directly.
 */

import { actionItemKey, type ItemEditFacts, type StatFacts } from '@/lib/actionList';
import type { ActionHandler } from '@/lib/actionListRunner';
import { setRuntimeItem } from '@/lib/inventory/edit';
import type { EntityStatValues, PlayerStat, RuntimeItem } from '@/types';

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
