/**
 * Item rows on the Modifier settle: which item sources hold on which owner while their Item Instances do. Value
 * changes are recorded on held copies and reverse exactly what they moved (Q6); min, max and regen derive from the
 * copies as trait contributions do (Q51), and a cap carry rides on the value record (Q110). Pure.
 */
import { fixedEnglish } from '@/lib/fixedEnglish';
import { i18n } from '@/i18n/instance';
import { foldSighting, instanceSighting, type SourceSighting } from '@/lib/items';
import { playedEntityIds } from '@/lib/scope';
import { settleModifiers, type HeldEffectWant, type HeldWant, type ModifierSettleResult } from '@/lib/modifierSettle';
import type { Effect, EntityStatValues, HeldItemSource, Item, ItemInstance, ItemInstanceWhere, ItemStatFacet, ModifierLedger, PersonaRef, Trait } from '@/types';

/** One use of an authored item: what starts its After Use rows on the Item Instance's owner. */
export interface ItemUse {
  itemId: string;
  where: ItemInstanceWhere;
  hidden: boolean;
  /** Absent = identified. */
  unidentified?: boolean;
}

/** The authored slice the item sources read. An absent slice reads as empty. */
export interface ItemEffectWorld {
  items?: readonly Item[];
  /** Who `you` is. Absent ⇒ `you` has no stats. */
  persona?: PersonaRef;
  /** The world entities, for the Custom Persona entity a `you` owner can resolve to. */
  entities?: readonly { id: string; customPersona?: boolean }[];
}

/** Each owner's stat traits in force, which bounds derive from. */
export type OwnerStatTraits = (ownerId: string) => readonly Trait[];

/** The entity whose own stats a `where` moves: the entity, or for `you` the played entity holding stats (Q107).
 *  `you` with no played entity keeps the key `you`, which holds no stats. */
export function statOwnerOf(where: ItemInstanceWhere, world: ItemEffectWorld, entityStats: EntityStatValues): string | null {
  if (where.kind === 'location') return null;
  if (where.kind === 'entity') return where.id;
  const played = world.persona ? playedEntityIds(world.persona, world.entities) : [];
  // eslint-disable-next-line i18next/no-literal-string -- the persona's slot-owner id
  return played.find((id) => entityStats[id]) ?? played[0] ?? 'you';
}

/** `rows` grouped by the holder each goes to, in first-seen order. A row with no holder is left out. */
export function rowsByHolder<R>(rows: readonly R[], holderOf: (row: R) => string | null): Map<string, R[]> {
  const out = new Map<string, R[]>();
  for (const row of rows) {
    const holder = holderOf(row);
    if (holder !== null) out.set(holder, [...out.get(holder) ?? [], row]);
  }
  return out;
}

/** The entity an item stat row on `where` moves: for `you`, the first played entity owning that stat (library entity first,
 *  Q4), else `statOwnerOf`'s holder, so the settle reports the missing stat. */
export function statRowOwnerOf(where: ItemInstanceWhere, statId: string, world: ItemEffectWorld, entityStats: EntityStatValues): string | null {
  if (where.kind === 'you' && world.persona) {
    const owner = playedEntityIds(world.persona, world.entities).find((id) => entityStats[id]?.some((s) => s.id === statId));
    if (owner) return owner;
  }
  return statOwnerOf(where, world, entityStats);
}

/** The item sources the Item Instances hold, in instance order: While Owned once per owner and item (Q11), While Equipped
 *  per equipped Item Instance (Q109). Stat rows hold one copy per source; each Apply Effect row holds its own Effect
 *  Copy. Hidden Item Instances count (Q63). */
export function heldWants(
  instances: readonly ItemInstance[], world: ItemEffectWorld, entityStats: EntityStatValues,
): { held: HeldWant[]; heldEffects: HeldEffectWant[] } {
  const items = new Map((world.items ?? []).map((item) => [item.id, item]));
  const held = new Map<string, HeldWant & { sighting: SourceSighting }>();
  const heldEffects = new Map<string, HeldEffectWant & { sighting: SourceSighting }>();
  const want = (holderId: string, item: Item, source: HeldItemSource, sighting: SourceSighting, where: ItemInstanceWhere) => {
    const rows = item.modifiers.filter((row) => row.when === source.when);
    const suffix = `\u0000${source.itemId}\u0000${source.when === 'equipped' ? source.instanceId : ''}`;
    const base = `${holderId}${suffix}`;
    // Each stat row goes to the entity that owns its stat, so a `you` item can hold on more than one.
    const statRows = rows.filter((row) => row.kind === 'stat');
    const byHolder = rowsByHolder(statRows, (row) => statRowOwnerOf(where, row.statId, world, entityStats));
    for (const [owner, own] of byHolder) {
      const rowIds = own.map((row) => row.id);
      const statBase = `${owner}${suffix}`;
      const seen = held.get(statBase);
      if (seen) foldSighting(seen.sighting, sighting);
      else held.set(statBase, { holderId: owner, source, sighting: { ...sighting }, rowIds });
    }
    for (const row of rows) {
      if (row.kind !== 'effect' || !row.effectId) continue;
      const key = `${base}\u0000${row.id}`;
      const seen = heldEffects.get(key);
      if (seen) foldSighting(seen.sighting, sighting);
      else {
        heldEffects.set(key, {
          holderId, source, sighting: { ...sighting }, rowId: row.id, effectId: row.effectId, ...(row.power !== undefined && { power: row.power }),
        });
      }
    }
  };
  for (const instance of instances) {
    if (instance.item.kind !== 'item' || !(instance.quantity > 0)) continue;
    const item = items.get(instance.item.itemId);
    const holderId = statOwnerOf(instance.where, world, entityStats);
    if (!item || holderId === null) continue;
    const sighting = instanceSighting(instance);
    want(holderId, item, { itemId: item.id, when: 'owned' }, sighting, instance.where);
    if (instance.equipped) want(holderId, item, { itemId: item.id, when: 'equipped', instanceId: instance.id }, sighting, instance.where);
  }
  return { held: [...held.values()], heldEffects: [...heldEffects.values()] };
}

/** The held copies brought in line with the Item Instances, as a load does: every source no longer held reverses its
 *  record, every new one applies. Never changes its inputs. */
export function settleHeldItems(
  state: { instances: readonly ItemInstance[]; entityStats: EntityStatValues; modifiers: ModifierLedger | undefined; now: number },
  world: ItemEffectWorld & { effects?: readonly Effect[] }, traitsOf: OwnerStatTraits,
): ModifierSettleResult {
  const wants = heldWants(state.instances, world, state.entityStats);
  return settleModifiers(
    { ledger: state.modifiers, entityStats: state.entityStats, now: state.now, ...wants },
    { effects: world.effects, items: world.items }, traitsOf,
  );
}

/** A stat facet's name in a line the AI or a script reads: fixed English (Q7). A screen reads `facetLabel`. */
export const FACET_LABEL: Record<ItemStatFacet, (name: string) => string> = {
  value: (name) => name,
  min: (name) => fixedEnglish(`Min ${name}`),
  max: (name) => fixedEnglish(`Max ${name}`),
  regen: (name) => fixedEnglish(`${name} Regen`),
};

/** A stat facet's name as the player reads it, in the UI Language. */
export function facetLabel(facet: ItemStatFacet, name: string): string {
  switch (facet) {
    case 'value': return name;
    case 'min': return i18n.t(($) => $.game.statFacet.min, { name });
    case 'max': return i18n.t(($) => $.game.statFacet.max, { name });
    case 'regen': return i18n.t(($) => $.game.statFacet.regen, { name });
  }
}
