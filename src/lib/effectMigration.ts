/**
 * A save's item ledger from before Modifiers moves into the Modifier ledger: each running timed After Use row becomes an
 * Effect Copy of the Effect `migrateTimedRows` made, and each While Owned or While Equipped record becomes a held copy,
 * keeping their end times and value deltas. Idempotent.
 */
import { copyIdFor, effectsById, heldCopyId, lookupOf, modifierBoundDeltas, withModifierDeltas } from '@/lib/modifierSettle';
import { statOwnerOf } from '@/lib/inventory/effects';
import { storedSighting } from '@/lib/items';
import { playedEntityIds } from '@/lib/scope';
import type {
  Effect, EntityStatValues, GameState, HeldItemSource, Item, LegacyItemEffectLedger, ModifierCopy, ModifierLedger, PersonaRef, PlayerStat, TimedItemEffect,
} from '@/types';

/** The world a save conversion reads: the migrated items and Effects, and who the player is. */
export interface TimedConversionWorld {
  items: readonly Item[];
  effects: readonly Effect[];
  persona?: PersonaRef;
  entities?: readonly { id: string; customPersona?: boolean }[];
}

/** The Effect the entry's row moved into: one its item applies that holds the row. A gone row's entry gets an id no
 *  Effect has, so its copy still ends on time. */
function effectOf(entry: TimedItemEffect, items: ReadonlyMap<string, Item>, effects: ReadonlyMap<string, Effect>): string {
  const found = (items.get(entry.itemId)?.modifiers ?? []).flatMap((row) => (row.kind === 'effect' ? [effects.get(row.effectId)] : []))
    .find((effect) => effect && effect.modifiers.some((row) => row.kind === entry.row && row.id === entry.rowId));
  // eslint-disable-next-line i18next/no-literal-string -- an Effect id no Effect has
  return found?.id ?? `${entry.itemId}:gone`;
}

/** A converted state, and the keys of the timed rows it dropped because their owner is gone. */
export interface TimedConversion {
  state: GameState;
  dropped: string[];
}

/** A stat as a save before Modifiers stores it, with the item bound deltas apart. */
type LegacyItemDeltaStat = PlayerStat & { itemDelta?: unknown };

/**
 * `state` with its item ledger in the Modifier ledger. Running timed rows become Effect Copies: one per holder and
 * migrated Effect, ending at the latest end time among its rows and carrying their value deltas; a played entity's row
 * goes on the player's stat owner (R18). Each While Owned and While Equipped record becomes a held copy with the values
 * it moved. A record whose owner `held` rejects is dropped. Every stat's item bound delta folds into its Modifier delta,
 * so the bounds in force are unchanged. The same state when it holds no such record.
 */
export function convertTimedRows(state: GameState, world: TimedConversionWorld, held: (ownerId: string) => boolean = () => true): TimedConversion {
  const legacy = state.itemEffects as LegacyItemEffectLedger | undefined;
  const hasItemDelta = Object.values(state.entityStats ?? {}).some((stats) => stats.some((stat) => 'itemDelta' in stat));
  if (!legacy?.timed && !legacy?.applied && !hasItemDelta) return { state, dropped: [] };
  const entries = Object.entries(legacy?.timed ?? {});
  const dropped = entries.filter(([, entry]) => !held(entry.ownerId)).map(([key]) => key);
  const played = world.persona ? playedEntityIds(world.persona, world.entities) : [];
  const statOwner = statOwnerOf({ kind: 'you' }, world, state.entityStats ?? {});
  const timed = entries.filter(([key]) => !dropped.includes(key))
    .map(([, entry]) => (statOwner !== null && played.includes(entry.ownerId) ? { ...entry, ownerId: statOwner } : entry));
  const effects = effectsById(world.effects);
  const items = new Map(world.items.map((item) => [item.id, item]));
  const ledger: ModifierLedger = Object.fromEntries(Object.entries(state.modifiers ?? {}).map(([id, copies]) => [id, [...copies]]));
  const made = new Map<string, ModifierCopy>();
  for (const entry of timed) {
    const effectId = effectOf(entry, items, effects);
    const key = `${entry.ownerId}\u0000${effectId}`;
    const seen = made.get(key);
    const values = { ...seen?.values };
    for (const [statId, delta] of Object.entries(entry.values ?? {})) values[statId] = (values[statId] ?? 0) + delta;
    const endsAt = Math.max(seen?.endsAt ?? -Infinity, entry.endsAt);
    made.set(key, seen ? { ...seen, endsAt, values } : {
      copyId: '', origin: { kind: 'effect', effectId }, startedAt: 0, endsAt, values, itemId: entry.itemId, ...storedSighting(entry),
    });
  }
  for (const [key, copy] of made) {
    const holderId = key.slice(0, key.indexOf('\u0000'));
    const effectId = copy.origin.kind === 'effect' ? copy.origin.effectId : '';
    const duration = effects.get(effectId)?.duration;
    const startedAt = duration?.kind === 'time' ? copy.endsAt! - duration.hours : copy.endsAt!;
    const copies = ledger[holderId] ?? [];
    ledger[holderId] = [...copies, { ...copy, copyId: copyIdFor(copies, holderId, effectId, startedAt), startedAt }];
  }
  for (const [key, entry] of Object.entries(legacy?.applied ?? {})) {
    if (!held(entry.ownerId)) continue;
    // eslint-disable-next-line i18next/no-literal-string -- a ledger key prefix
    const instanceId = key.slice(`equipped:${entry.ownerId}:`.length);
    const source: HeldItemSource = entry.timing === 'equipped'
      ? { itemId: entry.itemId, when: 'equipped', instanceId }
      : { itemId: entry.itemId, when: 'owned' };
    const origin: ModifierCopy['origin'] = { kind: 'held', ...source };
    const copyId = heldCopyId(source);
    const copies = ledger[entry.ownerId] ?? [];
    if (copies.some((copy) => copy.copyId === copyId)) continue;
    ledger[entry.ownerId] = [...copies, { copyId, origin, startedAt: 0, values: { ...entry.values }, itemId: entry.itemId, ...storedSighting(entry) }];
  }
  const lookup = lookupOf(world);
  const entityStats: EntityStatValues = Object.fromEntries(Object.entries(state.entityStats ?? {}).map(([id, stats]) => {
    const stripped = stats.map((stat) => {
      if (!('itemDelta' in stat)) return stat;
      const { itemDelta: _folded, ...rest } = stat as LegacyItemDeltaStat;
      return rest;
    });
    return [id, withModifierDeltas(stripped, modifierBoundDeltas(ledger[id] ?? [], lookup))];
  }));
  const { timed: _timed, applied: _applied, ...itemEffects } = legacy ?? {};
  const { modifiers: _was, itemEffects: _old, ...rest } = state;
  return {
    state: {
      ...rest, ...(Object.keys(itemEffects).length && { itemEffects }), ...(Object.keys(ledger).length && { modifiers: ledger }),
      ...(state.entityStats && { entityStats }),
    },
    dropped,
  };
}
