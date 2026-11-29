/**
 * Item trait grants: which owner traits the Item Instances hold on (Q52). A grant reaches only the owner's own
 * tree: an entity's, or for `you` the played entity's (Q117). Pure.
 */
import { instanceSighting, faceName, foldSighting, isUnidentified, storedSighting, type SourceSighting } from '@/lib/items';
import { playedEntityIds } from '@/lib/scope';
import { isAlwaysOn } from '@/lib/traitEffects';
import type { GateOwner } from '@/lib/traitGates';
import type { EffectTraitHold } from '@/lib/effectSettle';
import type { Item, ItemInstance, ItemInstanceWhere, ItemTraitEffect, PersonaRef, TimedItemEffect } from '@/types';
import { timedKey, timedTraitRow, type ItemUse } from './effects';

/** The slice the grants read. */
export interface GrantWorld {
  items: ReadonlyMap<string, Item>;
  /** The owners in play, whose trees a grant reaches. */
  owners: readonly Pick<GateOwner, 'id' | 'traits'>[];
  persona?: PersonaRef;
  entities?: readonly { id: string; customPersona?: boolean }[];
}

export interface WantedGrants {
  /** Owner id → the trait ids grants hold, in instance order. */
  held: Record<string, string[]>;
  /** `<owner id>:<trait id>` → the first item holding it, and whether every Item Instance behind it is hidden. */
  sources: Map<string, SourceSighting & { item: Item }>;
  /** Owner id → the traits On First Obtain and Permanent After Use rows granted for good, this settle's included. */
  firstObtainTraits: Record<string, string[]>;
  /** The trait rows still running after this settle's expiry and uses, keyed as the ledger keys them. */
  timedTraits: Record<string, TimedItemEffect>;
  diagnostics: string[];
  /** The lines from Hidden Effects, which only an author surface shows. */
  hiddenDiagnostics: string[];
}

/** The running After Use trait rows a settle reads, and the uses it starts. */
export interface TimedGrants {
  entries?: Readonly<Record<string, TimedItemEffect>>;
  itemUses?: readonly ItemUse[];
  /** The story clock's `gameTime`. Absent: no timed grant ends. */
  now?: number;
}

export const grantKey = (ownerId: string, traitId: string): string => `${ownerId}:${traitId}`;

const rowsOf = (item: Item, timing: ItemTraitEffect['timing']) => (item.traitEffects ?? []).filter((row) => row.timing === timing);

/** The owner whose tree holds `traitId` for an instance at `where`, or null. */
function treeOwnerOf(where: ItemInstanceWhere, traitId: string, world: GrantWorld): string | null {
  const holds = (id: string) => !!world.owners.find((o) => o.id === id)?.traits.some((t) => t.id === traitId);
  if (where.kind === 'location') return null;
  if (where.kind === 'entity') return holds(where.id) ? where.id : null;
  const played = world.persona ? playedEntityIds(world.persona, world.entities) : [];
  return played.find(holds) ?? null;
}

const whereText = (where: ItemInstanceWhere): string => (where.kind === 'you' ? 'you' : where.id);

/**
 * The grants the Item Instances put in force: While Owned rows once per owner and item, While Equipped rows per
 * equipped Item Instance, and every trait an On First Obtain row ever granted (Q121). A row whose owner lacks the
 * trait, or names an Automatic trait, is skipped with a diagnostic. Hidden Item Instances count (Q63).
 */
export function wantedGrants(
  instances: readonly ItemInstance[], world: GrantWorld, firstObtained: Readonly<Record<string, readonly string[]>> = {}, timed: TimedGrants = {},
  effectHolds: readonly EffectTraitHold[] = [],
): WantedGrants {
  const held: Record<string, string[]> = {};
  const sources = new Map<string, SourceSighting & { item: Item }>();
  const firstObtainTraits: Record<string, string[]> = Object.fromEntries(Object.entries(firstObtained).map(([id, ids]) => [id, [...ids]]));
  const diagnostics = new Set<string>();
  const hold = (ownerId: string, traitId: string, item: Item | null, sighting: SourceSighting) => {
    if (!(held[ownerId] ??= []).includes(traitId)) held[ownerId].push(traitId);
    if (!item) return;
    const key = grantKey(ownerId, traitId);
    const seen = sources.get(key);
    if (!seen) sources.set(key, { item, ...sighting });
    else if (seen.item === item) foldSighting(seen, sighting);
  };
  const traitOf = (ownerId: string, traitId: string) => world.owners.find((o) => o.id === ownerId)?.traits.find((t) => t.id === traitId);
  // A timed grant ends once the clock reaches its end, or once its item, row or trait is gone.
  const timedTraits: Record<string, TimedItemEffect> = {};
  for (const [key, entry] of Object.entries(timed.entries ?? {})) {
    if (entry.row !== 'trait') continue;
    const row = timedTraitRow(entry, world.items);
    const ended = timed.now !== undefined && timed.now >= entry.endsAt;
    if (row && traitOf(entry.ownerId, row.traitId) && !ended) timedTraits[key] = entry;
  }
  for (const itemUse of timed.itemUses ?? []) {
    const item = world.items.get(itemUse.itemId);
    if (!item) continue;
    for (const row of rowsOf(item, 'used')) {
      const ownerId = treeOwnerOf(itemUse.where, row.traitId, world);
      const trait = ownerId === null ? undefined : traitOf(ownerId, row.traitId);
      if (ownerId === null || !trait) {
        diagnostics.add(`Item ${faceName(item, !!itemUse.unidentified)}: owner ${whereText(itemUse.where)} has no trait ${row.traitId}`);
        continue;
      }
      if (isAlwaysOn(trait)) {
        diagnostics.add(`Item ${faceName(item, !!itemUse.unidentified)}: trait ${trait.name} is Automatic`);
        continue;
      }
      if (row.duration?.kind !== 'time') {
        const forGood = (firstObtainTraits[ownerId] ??= []);
        if (!forGood.includes(trait.id)) forGood.push(trait.id);
        continue;
      }
      // A second use restarts the timer (Q64).
      const key = timedKey(ownerId, item.id, row.id);
      const endsAt = (timed.now ?? 0) + row.duration.hours;
      timedTraits[key] = timedTraits[key]
        ? { ...timedTraits[key], endsAt }
        : {
          row: 'trait', ownerId, itemId: item.id, rowId: row.id, endsAt,
          ...storedSighting(itemUse),
        };
    }
  }
  for (const [ownerId, ids] of Object.entries(firstObtainTraits)) for (const id of ids) hold(ownerId, id, null, { hidden: true, unidentified: false });
  for (const entry of Object.values(timedTraits)) {
    const item = world.items.get(entry.itemId);
    const row = timedTraitRow(entry, world.items);
    if (item && row) hold(entry.ownerId, row.traitId, item, { hidden: !!entry.hidden, unidentified: !!entry.unidentified });
  }
  // An Effect Copy holds its trait rows on the holder's own list.
  const hiddenDiagnostics = new Set<string>();
  for (const { holderId, traitId, effectName, hidden } of effectHolds) {
    const trait = traitOf(holderId, traitId);
    const report = (line: string) => { (hidden ? hiddenDiagnostics : diagnostics).add(line); };
    if (!trait) report(`Effect ${effectName}: holder ${holderId} has no trait ${traitId}`);
    else if (isAlwaysOn(trait)) report(`Effect ${effectName}: trait ${trait.name} is Automatic`);
    else hold(holderId, traitId, null, { hidden: true, unidentified: false });
  }
  for (const instance of instances) {
    if (instance.item.kind !== 'item' || !(instance.quantity > 0) || instance.where.kind === 'location') continue;
    const item = world.items.get(instance.item.itemId);
    if (!item) continue;
    const rows = [...rowsOf(item, 'owned'), ...(instance.equipped ? rowsOf(item, 'equipped') : []), ...rowsOf(item, 'firstObtain')];
    for (const row of rows) {
      const ownerId = treeOwnerOf(instance.where, row.traitId, world);
      const trait = ownerId === null ? undefined : world.owners.find((o) => o.id === ownerId)?.traits.find((t) => t.id === row.traitId);
      if (ownerId === null || !trait) {
        diagnostics.add(`Item ${faceName(item, isUnidentified(instance))}: owner ${whereText(instance.where)} has no trait ${row.traitId}`);
        continue;
      }
      if (isAlwaysOn(trait)) {
        diagnostics.add(`Item ${faceName(item, isUnidentified(instance))}: trait ${trait.name} is Automatic`);
        continue;
      }
      if (row.timing === 'firstObtain') {
        const forGood = (firstObtainTraits[ownerId] ??= []);
        if (!forGood.includes(trait.id)) forGood.push(trait.id);
      }
      hold(ownerId, trait.id, item, instanceSighting(instance));
    }
  }
  return { held, sources, firstObtainTraits, timedTraits, diagnostics: [...diagnostics], hiddenDiagnostics: [...hiddenDiagnostics] };
}
