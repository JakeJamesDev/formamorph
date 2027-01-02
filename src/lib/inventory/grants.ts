/**
 * Item trait grants: which owner traits the Item Instances hold on (Q52). A grant reaches only the owner's own
 * tree: an entity's, or for `you` the played entity's (Q117). Pure.
 */
import { fixedEnglish } from '@/lib/fixedEnglish';
import { i18n } from '@/i18n/instance';
import { instanceSighting, faceName, foldSighting, isUnidentified, seenItemName, type SourceSighting, type StoredSighting } from '@/lib/items';
import { playedEntityIds } from '@/lib/scope';
import { isAlwaysOn } from '@/lib/traitEffects';
import type { GateOwner } from '@/lib/traitGates';
import { hiddenItemName, type EffectTraitHold, type SettleNames } from '@/lib/modifierSettle';
import type { Item, ItemInstance, ItemInstanceWhere, ItemTiming, PersonaRef, TraitModifierRow } from '@/types';
import type { ItemUse } from './effects';

/** The slice the grants read. */
export interface GrantWorld {
  items: ReadonlyMap<string, Item>;
  /** The owners in play, whose trees a grant reaches. */
  owners: readonly Pick<GateOwner, 'id' | 'traits'>[];
  persona?: PersonaRef;
  entities?: readonly { id: string; customPersona?: boolean }[];
  /** How a diagnostic names a holder and a trait. Absent ⇒ by id. */
  names?: SettleNames;
}

export interface WantedGrants {
  /** Owner id → the trait ids grants hold, in instance order. */
  held: Record<string, string[]>;
  /** `<owner id>:<trait id>` → the first item holding it, and whether every Item Instance behind it is hidden. */
  sources: Map<string, SourceSighting & { item: Item }>;
  /** `<owner id>:<trait id>` → every item holding it While Owned or Equipped, each with how its Item Instances look. */
  granters: Map<string, (SourceSighting & { item: Item })[]>;
  /** Owner id → the traits On First Obtain and After Use rows granted for good, this settle's included. */
  firstObtainTraits: Record<string, string[]>;
  diagnostics: string[];
  /** The lines from Hidden Effects and of Hidden traits, which only an author surface shows. */
  hiddenDiagnostics: string[];
}

export const grantKey = (ownerId: string, traitId: string): string => `${ownerId}:${traitId}`;

/** The trait rows of `item` the grants hold at `timing`: every one While Owned or Equipped, the Instant ones once. */
const rowsOf = (item: Item, timing: ItemTiming): (TraitModifierRow & { when: ItemTiming })[] => item.modifiers.filter(
  (row): row is TraitModifierRow & { when: ItemTiming } => row.kind === 'trait' && row.when === timing
    && (timing === 'owned' || timing === 'equipped' || !(row.duration?.kind === 'time' && row.duration.hours > 0)),
);

/** The owner whose tree holds `traitId` for an instance at `where`, or null. */
function treeOwnerOf(where: ItemInstanceWhere, traitId: string, world: GrantWorld): string | null {
  const holds = (id: string) => !!world.owners.find((o) => o.id === id)?.traits.some((t) => t.id === traitId);
  if (where.kind === 'location') return null;
  if (where.kind === 'entity') return holds(where.id) ? where.id : null;
  const played = world.persona ? playedEntityIds(world.persona, world.entities) : [];
  return played.find(holds) ?? null;
}

/** The owner whose list an Effect Copy on `holderId` holds `traitId` on: for a played holder, the played entity whose
 *  tree has it; otherwise, or when none has it, the holder. */
export function effectTraitOwnerOf(holderId: string, traitId: string, world: Pick<GrantWorld, 'owners' | 'persona' | 'entities'>): string {
  const played = world.persona ? playedEntityIds(world.persona, world.entities) : [];
  if (!played.includes(holderId)) return holderId;
  return played.find((id) => !!world.owners.find((o) => o.id === id)?.traits.some((t) => t.id === traitId)) ?? holderId;
}

/** An item's owner as a diagnostic names it: the played entity for `you`. By id without `names`. */
const whereText = (where: ItemInstanceWhere, { names, persona, entities }: GrantWorld): string => {
  if (!names) return where.kind === 'you' ? fixedEnglish('you') : where.id;
  return names.holder(where.kind === 'you' ? (persona && playedEntityIds(persona, entities)[0]) ?? where.kind : where.id);
};

/**
 * The grants the Item Instances put in force: While Owned rows once per owner and item, While Equipped rows per
 * equipped Item Instance, and every trait an On First Obtain row ever granted (Q121). A row whose owner lacks the
 * trait, or names an Automatic trait, is skipped with a diagnostic. Hidden Item Instances count (Q63).
 */
export function wantedGrants(
  instances: readonly ItemInstance[], world: GrantWorld, firstObtained: Readonly<Record<string, readonly string[]>> = {}, itemUses: readonly ItemUse[] = [],
  effectHolds: readonly EffectTraitHold[] = [], instantHolds: readonly EffectTraitHold[] = [],
  /** Whether an Item Instance's first gain has yet to land, so its First Obtain rows grant nothing here. */
  firstObtainWaits: (instance: ItemInstance) => boolean = () => false,
): WantedGrants {
  const held: Record<string, string[]> = {};
  const sources = new Map<string, SourceSighting & { item: Item }>();
  const granters = new Map<string, (SourceSighting & { item: Item })[]>();
  const firstObtainTraits: Record<string, string[]> = Object.fromEntries(Object.entries(firstObtained).map(([id, ids]) => [id, [...ids]]));
  const diagnostics = new Set<string>();
  const hold = (ownerId: string, traitId: string, item: Item | null, sighting: SourceSighting, whileHeld = false) => {
    if (!(held[ownerId] ??= []).includes(traitId)) held[ownerId].push(traitId);
    if (!item) return;
    const key = grantKey(ownerId, traitId);
    if (whileHeld) {
      const list = granters.get(key) ?? [];
      const same = list.find((one) => one.item === item);
      if (same) foldSighting(same, sighting);
      else granters.set(key, [...list, { item, ...sighting }]);
    }
    const seen = sources.get(key);
    if (!seen) sources.set(key, { item, ...sighting });
    else if (seen.item === item) foldSighting(seen, sighting);
  };
  const hiddenDiagnostics = new Set<string>();
  /** Reports the trait `traitId` a holder lacks, as `line` words it. */
  const reportNoTrait = (traitId: string, line: (trait: string) => string, hidden?: boolean) => {
    const name = world.names ? world.names.trait(traitId) : traitId;
    (hidden || name === null ? hiddenDiagnostics : diagnostics).add(line(name ?? traitId));
  };
  const itemFace = (item: Item, sighting: StoredSighting) => seenItemName(item, sighting) ?? hiddenItemName();
  const traitOf = (ownerId: string, traitId: string) => world.owners.find((o) => o.id === ownerId)?.traits.find((t) => t.id === traitId);
  for (const itemUse of itemUses) {
    const item = world.items.get(itemUse.itemId);
    if (!item) continue;
    for (const row of rowsOf(item, 'used')) {
      const ownerId = treeOwnerOf(itemUse.where, row.traitId, world);
      const trait = ownerId === null ? undefined : traitOf(ownerId, row.traitId);
      if (ownerId === null || !trait) {
        reportNoTrait(row.traitId, (name) => i18n.t(($) => $.game.inventoryLog.grants.noTrait, { item: itemFace(item, itemUse), owner: whereText(itemUse.where, world), trait: name }));
        continue;
      }
      if (isAlwaysOn(trait)) {
        diagnostics.add(i18n.t(($) => $.game.inventoryLog.grants.automatic, { item: faceName(item, !!itemUse.unidentified), trait: trait.name }));
        continue;
      }
      const forGood = (firstObtainTraits[ownerId] ??= []);
      if (!forGood.includes(trait.id)) forGood.push(trait.id);
    }
  }
  /** The trait an Effect's row names on the owner whose list holds it; undefined, with a diagnostic, when none can. */
  const effectTrait = ({ holderId: copyHolderId, traitId, sourceLabel, hidden }: EffectTraitHold) => {
    const holderId = effectTraitOwnerOf(copyHolderId, traitId, world);
    const trait = traitOf(holderId, traitId);
    const report = (line: string) => { (hidden ? hiddenDiagnostics : diagnostics).add(line); };
    if (!trait) {
      const holder = world.names?.holder(holderId) ?? holderId;
      reportNoTrait(traitId, (name) => i18n.t(($) => $.game.inventoryLog.grants.holderNoTrait, { source: sourceLabel, holder, trait: name }), hidden);
    } else if (isAlwaysOn(trait)) report(i18n.t(($) => $.game.inventoryLog.grants.holderAutomatic, { source: sourceLabel, trait: trait.name }));
    else return { holderId, trait };
    return undefined;
  };
  // An Instant Effect's trait rows grant for good, as After Use rows do.
  for (const found of instantHolds.flatMap((one) => effectTrait(one) ?? [])) {
    const forGood = (firstObtainTraits[found.holderId] ??= []);
    if (!forGood.includes(found.trait.id)) forGood.push(found.trait.id);
  }
  for (const [ownerId, ids] of Object.entries(firstObtainTraits)) for (const id of ids) hold(ownerId, id, null, { hidden: true, unidentified: false });
  for (const found of effectHolds.flatMap((one) => effectTrait(one) ?? [])) hold(found.holderId, found.trait.id, null, { hidden: true, unidentified: false });
  for (const instance of instances) {
    if (instance.item.kind !== 'item' || !(instance.quantity > 0) || instance.where.kind === 'location') continue;
    const item = world.items.get(instance.item.itemId);
    if (!item) continue;
    const rows = [...rowsOf(item, 'owned'), ...(instance.equipped ? rowsOf(item, 'equipped') : []), ...(firstObtainWaits(instance) ? [] : rowsOf(item, 'firstObtain'))];
    for (const row of rows) {
      const ownerId = treeOwnerOf(instance.where, row.traitId, world);
      const trait = ownerId === null ? undefined : world.owners.find((o) => o.id === ownerId)?.traits.find((t) => t.id === row.traitId);
      if (ownerId === null || !trait) {
        reportNoTrait(row.traitId, (name) => i18n.t(($) => $.game.inventoryLog.grants.noTrait, { item: itemFace(item, instanceSighting(instance)), owner: whereText(instance.where, world), trait: name }));
        continue;
      }
      if (isAlwaysOn(trait)) {
        diagnostics.add(i18n.t(($) => $.game.inventoryLog.grants.automatic, { item: faceName(item, isUnidentified(instance)), trait: trait.name }));
        continue;
      }
      if (row.when === 'firstObtain') {
        const forGood = (firstObtainTraits[ownerId] ??= []);
        if (!forGood.includes(trait.id)) forGood.push(trait.id);
      }
      hold(ownerId, trait.id, item, instanceSighting(instance), row.when !== 'firstObtain');
    }
  }
  return { held, sources, granters, firstObtainTraits, diagnostics: [...diagnostics], hiddenDiagnostics: [...hiddenDiagnostics] };
}
