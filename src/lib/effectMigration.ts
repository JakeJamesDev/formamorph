/**
 * A save's running timed After Use rows become Effect Copies of the Effects `migrateTimedRows` made, keeping their
 * end times and value deltas. Idempotent.
 */
import { copyIdFor, effectBoundDeltas, effectsById, withEffectDeltas } from '@/lib/effectSettle';
import { itemBoundDeltas, withItemDeltas } from '@/lib/inventory/effects';
import { storedSighting } from '@/lib/items';
import type { Effect, EffectCopy, EffectLedger, GameState, Item, TimedItemEffect } from '@/types';

/** The world a save conversion reads: the migrated items and Effects. */
export interface TimedConversionWorld {
  items: readonly Item[];
  effects: readonly Effect[];
}

/** The Effect the entry's row moved into: one its item applies that holds the row. A gone row's entry gets an id no
 *  Effect has, so its copy still ends on time. */
function effectOf(entry: TimedItemEffect, items: ReadonlyMap<string, Item>, effects: ReadonlyMap<string, Effect>): string {
  const found = (items.get(entry.itemId)?.effectApplies ?? []).map((row) => effects.get(row.effectId))
    .find((effect) => effect && (entry.row === 'stat' ? effect.statRows : effect.traitRows).some((row) => row.id === entry.rowId));
  return found?.id ?? `${entry.itemId}:gone`;
}

/** A converted state, and the keys of the timed rows it dropped because their owner is gone. */
export interface TimedConversion {
  state: GameState;
  dropped: string[];
}

/**
 * `state` with its running timed rows as Effect Copies: one copy per holder and migrated Effect, ending at the latest
 * end time among its rows and carrying their value deltas. A row whose owner `held` rejects is dropped. Each touched
 * holder's item and Effect bound deltas are re-derived, so the bounds in force are unchanged. The same state when it
 * has no timed rows.
 */
export function convertTimedRows(state: GameState, world: TimedConversionWorld, held: (ownerId: string) => boolean = () => true): TimedConversion {
  if (!state.itemEffects?.timed) return { state, dropped: [] };
  const entries = Object.entries(state.itemEffects.timed);
  const dropped = entries.filter(([, entry]) => !held(entry.ownerId)).map(([key]) => key);
  const timed = entries.filter(([key]) => !dropped.includes(key)).map(([, entry]) => entry);
  const effects = effectsById(world.effects);
  const items = new Map(world.items.map((item) => [item.id, item]));
  const ledger: EffectLedger = Object.fromEntries(Object.entries(state.effects ?? {}).map(([id, copies]) => [id, [...copies]]));
  const made = new Map<string, EffectCopy>();
  for (const entry of timed) {
    const effectId = effectOf(entry, items, effects);
    const key = `${entry.ownerId}\u0000${effectId}`;
    const seen = made.get(key);
    const values = { ...seen?.values };
    for (const [statId, delta] of Object.entries(entry.values ?? {})) values[statId] = (values[statId] ?? 0) + delta;
    const endsAt = Math.max(seen?.endsAt ?? -Infinity, entry.endsAt);
    made.set(key, seen ? { ...seen, endsAt, values } : {
      copyId: '', effectId, startedAt: 0, endsAt, values, itemId: entry.itemId, ...storedSighting(entry),
    });
  }
  for (const [key, copy] of made) {
    const holderId = key.slice(0, key.indexOf('\u0000'));
    const duration = effects.get(copy.effectId)?.duration;
    const startedAt = duration?.kind === 'time' ? copy.endsAt! - duration.hours : copy.endsAt!;
    const copies = ledger[holderId] ?? [];
    ledger[holderId] = [...copies, { ...copy, copyId: copyIdFor(copies, holderId, copy.effectId, startedAt), startedAt }];
  }
  const applied = state.itemEffects.applied ?? {};
  const holders = new Set(timed.map((entry) => entry.ownerId));
  const entityStats = Object.fromEntries(Object.entries(state.entityStats ?? {}).map(([id, stats]) => [id, holders.has(id)
    ? withEffectDeltas(withItemDeltas(stats, itemBoundDeltas(applied, id, items)), effectBoundDeltas(ledger[id] ?? [], effects))
    : stats]));
  const { timed: _converted, ...itemEffects } = state.itemEffects;
  const effectsOut = Object.keys(ledger).length ? { effects: ledger } : {};
  const { effects: _was, ...rest } = state;
  return { state: { ...rest, itemEffects, ...effectsOut, ...(state.entityStats && { entityStats }) }, dropped };
}
