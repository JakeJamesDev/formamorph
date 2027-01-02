/**
 * The Inventory module: every change to Item Instances goes through here. Pure: no React, no AI, no storage. Ids
 * come from an injected maker, as the turn commit's do.
 */
import { fixedEnglish } from '@/lib/fixedEnglish';
import { i18n } from '@/i18n/instance';
import {
  byEquipOrder, isUnidentified, itemStackable, itemUsable, occupiedSlots, ruleGaps, ruleSlots, sameState, sameWhere, seededState, slotRuleOf, stateWord, usesLeft, whenEmptyOf,
} from '@/lib/items';
import { slotsInForce, type BodyWorld } from '@/lib/bodies';
import { inCast, playsAs } from '@/lib/owners';
import { optionPlacements } from '@/lib/worldOptions';
import type {
  Entity, GameLocation, Item, ItemInstance, ItemInstanceState, ItemInstanceVisibility, ItemInstanceWhere, ItemRef, ItemScriptTiming, PersonaRef, Placement,
  InventoryUseAfter, RuntimeItem, Slot, WorldOption, WorldOptionValues,
} from '@/types';
import type { ItemEventArgs, TriggerCause, TriggerPurchase } from '@/lib/triggerArgs';
import type { ItemUse } from './effects';

export {
  heldWants, settleHeldItems, type ItemUse, type ItemEffectWorld, type OwnerStatTraits,
} from './effects';
export {
  applyInventoryPass, inventoryPassSchema, itemNameKey, parseInventoryLines, parseInventoryReply, INVENTORY_JSON_FORMAT,
  INVENTORY_TEXT_FORMAT, PASS_OP_KINDS, passOwners, type InventoryPassResult, type PassMoney, type PassOwner, type PassScene,
} from './pass';
export {
  equipRequirement, hasBrokenEquip, settleInventory, settleTraitsWithItems, bodyPicksInPlay, SETTLE_CAP, type InventorySettleResult, type InventorySettleState, type InventorySettleWorld,
} from './settle';

/** Makes a fresh Item Instance id. */
export type NewId = () => string;

/** The authored slice the seed reads. An absent slice reads as empty. */
export interface SeedWorld {
  items?: readonly Item[];
  placements?: readonly Placement[];
  entities?: readonly Entity[];
  locations?: readonly Pick<GameLocation, 'id'>[];
  /** The Options whose picked values add placements. Absent values = each Option's default. */
  options?: readonly WorldOption[];
  optionValues?: WorldOptionValues;
}

/** The Item Instances at `where`: one owner's, or the ones lying at one location. */
export const instancesAt = (instances: readonly ItemInstance[], where: ItemInstanceWhere): ItemInstance[] =>
  instances.filter((instance) => sameWhere(instance.where, where));

/** The Item Instances at `where` the player can see worn. */
export const visibleWorn = (instances: readonly ItemInstance[], where: ItemInstanceWhere): ItemInstance[] =>
  instancesAt(instances, where).filter((c) => c.equipped && c.visibility === 'visible').sort(byEquipOrder);

/** Whether the stat request names `item`: it has a stat row of its own. */
export const itemMovesStats = (item: Pick<Item, 'modifiers'>): boolean => item.modifiers.some((row) => row.kind === 'stat');

/**
 * The items with stat effects that the stat request names (Q53, Q149): visible Item Instances held by you or a
 * present entity, or lying at `scene.locationId`. In authored order.
 */
export function statEffectItems(
  instances: readonly ItemInstance[], items: readonly Item[], scene: { locationId?: string; entityIds: readonly string[] },
): Item[] {
  const here = (where: ItemInstanceWhere) => where.kind === 'you'
    || (where.kind === 'entity' ? scene.entityIds.includes(where.id) : where.id === scene.locationId);
  const ids = new Set(instances.flatMap((c) => (c.item.kind === 'item' && c.visibility === 'visible' && here(c.where) ? [c.item.itemId] : [])));
  return items.filter((item) => ids.has(item.id) && itemMovesStats(item));
}

/** Where a placement's Item Instances go under `persona`, or null when its owner is not in play (Q54, Q82). */
export function placementRecipient(placement: Placement, world: Pick<SeedWorld, 'entities' | 'locations'>, persona: PersonaRef | undefined): ItemInstanceWhere | null {
  const { where } = placement;
  switch (where.kind) {
    case 'you': return where;
    case 'location': return world.locations?.some((l) => l.id === where.id) ? where : null;
    case 'entity': {
      const entity = world.entities?.find((e) => e.id === where.id);
      if (!entity) return null;
      if (playsAs(entity, persona)) return { kind: 'you' };
      return inCast(entity, persona) ? where : null;
    }
  }
}

/**
 * The Item Instances a new game starts with, from the world's placements in authored order. A stackable item
 * placed twice on one owner forms one stack; hidden placements stack apart from shown ones. Each instance of an item that
 * isn't stackable is its own Item Instance with full uses. Seeded instances start carried, and unidentified when the item
 * has an unidentified face (Q16). Runs for a new game only (Q59).
 */
export const seedItemInstances = (world: SeedWorld, persona: PersonaRef | undefined, newId: NewId): ItemInstance[] =>
  seedPlacements(world, persona, newId).instances;

/** The authored slice the starting instances read. */
export type StartWorld = SeedWorld & InventoryWorld;

/**
 * The Item Instances a new game starts with: the seed, then each Equipped placement equipped as the panel would
 * (Q36, Q51). A refused equip stays carried. `requirement` is the new game's equip check; previews pass none.
 */
export function startingInstances(
  world: StartWorld, persona: PersonaRef | undefined, newId: NewId, requirement?: InventoryCall['requirement'],
): ItemInstance[] {
  const { instances, equips } = seedPlacements(world, persona, newId);
  if (!equips.length) return instances;
  return applyInventoryOps(instances, equips, { world, source: 'panel', newId, persona, runtimeItems: [], ...(requirement && { requirement }) }).instances;
}

/** The seeded Item Instances, and one equip per unit of each Equipped owner placement, in placement order (Q36). */
function seedPlacements(world: SeedWorld, persona: PersonaRef | undefined, newId: NewId): { instances: ItemInstance[]; equips: InventoryOp[] } {
  const items = new Map((world.items ?? []).map((item) => [item.id, item]));
  const instances: ItemInstance[] = [];
  const equips: InventoryOp[] = [];
  // The validator refuses an equip at a location, so a stray flag there is harmless.
  const equip = (placement: Placement, item: Item, instanceId: string, unit: number) => {
    if (!placement.equipped) return;
    // Only the first unit takes the named slot (Q78). A slot the rule no longer lists falls back to the first free one.
    const slotId = unit === 0 && placement.slotId && item.slotRule?.slotIds.includes(placement.slotId) ? placement.slotId : undefined;
    equips.push({ kind: 'equip', instanceId, ...(slotId && { slotId }) });
  };
  for (const placement of [...world.placements ?? [], ...optionPlacements(world.options, world.optionValues)]) {
    const item = items.get(placement.source.itemId);
    const where = placementRecipient(placement, world, persona);
    const quantity = Math.floor(placement.quantity);
    if (!item || !where || !(quantity > 0)) continue;
    const visibility: ItemInstance['visibility'] = placement.hidden ? 'hidden' : 'visible';
    const ref = { kind: 'item', itemId: item.id } as const;
    const state = seededState(item);
    if (itemStackable(item)) {
      const stack = instances.find((c) => c.item.kind === 'item' && c.item.itemId === item.id
        && c.visibility === visibility && sameWhere(c.where, where));
      const id = stack ? stack.id : newId();
      if (stack) stack.quantity += quantity;
      else instances.push({ id, item: ref, where, quantity, visibility, ...(state && { state }) });
      // Each equip splits one instance off the stack, which keeps its id.
      for (let i = 0; i < quantity; i += 1) equip(placement, item, id, i);
      continue;
    }
    for (let i = 0; i < quantity; i += 1) {
      const id = newId();
      instances.push({ id, item: ref, where, quantity: 1, visibility, ...(state && { state }) });
      equip(placement, item, id, i);
    }
  }
  return { instances, equips };
}

/** Who sent a list of operations. Bound stops the panel only (Q58). */
export type InventorySource = 'pass' | 'panel' | 'script';

/** One inventory change. A missing `quantity` on lose or transfer means the whole Item Instance. A gain's `itemId`
 *  names an authored item or one of the call's runtime items. */
export type InventoryOp =
  | { kind: 'gain'; itemId: string; quantity: number; to: ItemInstanceWhere; /** Absent = visible. */ visibility?: ItemInstanceVisibility; purchase?: TriggerPurchase }
  | { kind: 'lose'; instanceId: string; quantity?: number; purchase?: TriggerPurchase }
  | { kind: 'transfer'; instanceId: string; to: ItemInstanceWhere; quantity?: number; purchase?: TriggerPurchase }
  /** `slotId` names one of the item's slots; absent = the first free one (Q37). */
  | { kind: 'equip'; instanceId: string; slotId?: string }
  | { kind: 'unequip'; instanceId: string }
  /** `after` is read only for a runtime item; absent = used up (Q10, Q56). `targetInstanceId` is the instance it is used on. */
  | { kind: 'use'; instanceId: string; after?: InventoryUseAfter; targetInstanceId?: string }
  | { kind: 'reveal'; instanceId: string; quantity?: number }
  | { kind: 'setUses'; instanceId: string; uses: number }
  /** Sets one instance's State; a blank `state` clears it. */
  | { kind: 'change'; instanceId: string; state: string };

/** The cause an operation's events read, by who sent the list. */
const sourceCause: Readonly<Record<InventorySource, TriggerCause>> = { pass: 'story', panel: 'player', script: 'script' };

/** One Item Instance event an item's scripts of that timing run on (Q33). `where` is the owner or location it
 *  happened at; `quantity` is how many it moved. */
export interface ItemScriptEvent extends Pick<ItemEventArgs, 'from' | 'to' | 'purchase'> {
  timing: ItemScriptTiming;
  itemId: string;
  instanceId: string;
  where: ItemInstanceWhere;
  quantity: number;
  by: TriggerCause;
  /** The Item Instance as it stood before a When Lost or When Used event, which can leave it gone. */
  was?: ItemInstance;
  /** The Item Instance a use acted on, as it stood before the use. */
  target?: ItemInstance;
}

/** The authored slice the operations read. An absent slice reads as empty. */
export interface InventoryWorld extends BodyWorld {
  items?: readonly Item[];
  slots?: readonly Slot[];
}

/** Who is present after this turn's moves (Q62). Absent = presence is not checked. */
export interface Presence {
  locationId: string | null | undefined;
  entityIds: ReadonlySet<string>;
}

export interface InventoryCall {
  world: InventoryWorld;
  source: InventorySource;
  newId: NewId;
  /** Who `you` is, for the played Persona's Body. */
  persona?: PersonaRef;
  presence?: Presence;
  /** The runtime items a gain may name. */
  runtimeItems: readonly RuntimeItem[];
  /** Why the owner cannot equip `instance` under `instances` (Q49), or null. Absent ⇒ no requirement is checked. */
  requirement?: (instance: ItemInstance, instances: readonly ItemInstance[]) => string | null;
}

export interface InventoryResult {
  instances: ItemInstance[];
  /** One per use of an authored item, in order: what starts its After Use effects. */
  itemUses: ItemUse[];
  /** The place in the call's operations of the one that made each of `itemUses`. */
  useOps: number[];
  /** Each authored item an operation brought to an owner, `at` that operation's place in the call. */
  gains: (Pick<ItemScriptEvent, 'itemId' | 'where'> & { at: number })[];
  /** One line per skipped operation (Q22). */
  diagnostics: string[];
  /** How many of the operations were skipped. */
  skipped: number;
  /** The events of authored items, in order. Runtime items have no scripts. */
  events: ItemScriptEvent[];
}

const isPresent = (where: ItemInstanceWhere, presence: Presence | undefined): boolean => {
  if (!presence) return true;
  switch (where.kind) {
    case 'you': return true;
    case 'entity': return presence.entityIds.has(where.id);
    case 'location': return !!presence.locationId && where.id === presence.locationId;
  }
};

const sameRef = (a: ItemRef, b: ItemRef): boolean =>
  (a.kind === 'item' ? b.kind === 'item' && a.itemId === b.itemId : b.kind === 'runtime' && a.runtimeItemId === b.runtimeItemId);

/** Runtime items always stack (Q56). */
const refStacks = (ref: ItemRef, items: ReadonlyMap<string, Item>): boolean => {
  if (ref.kind === 'runtime') return true;
  const item = items.get(ref.itemId);
  return !!item && itemStackable(item);
};

/** Whether carried `c` is a stack `instance` merges into: same item, visibility, place, uses left (Q27), State and identity (Q18). */
export function sameStackRow(c: ItemInstance, instance: ItemInstance, items: ReadonlyMap<string, Item>): boolean {
  const itemOf = (row: ItemInstance) => (row.item.kind === 'item' ? items.get(row.item.itemId) : undefined);
  return !c.equipped && sameRef(c.item, instance.item)
    && c.visibility === instance.visibility && sameWhere(c.where, instance.where)
    && usesLeft(c, itemOf(c)) === usesLeft(instance, itemOf(instance))
    && sameState(c, instance) && isUnidentified(c) === isUnidentified(instance);
}

/** `instances` with `instance` placed: merged into a carried stack it matches, else in place or appended. */
export function putInstance(instances: readonly ItemInstance[], instance: ItemInstance, items: ReadonlyMap<string, Item>): ItemInstance[] {
  const stack = !instance.equipped && refStacks(instance.item, items) && instances.find((c) => c.id !== instance.id && sameStackRow(c, instance, items));
  if (stack) {
    return instances.filter((c) => c.id !== instance.id)
      .map((c) => (c === stack ? { ...c, quantity: c.quantity + instance.quantity } : c));
  }
  return instances.some((c) => c.id === instance.id) ? instances.map((c) => (c.id === instance.id ? instance : c)) : [...instances, instance];
}

const unequipped = (instance: ItemInstance): ItemInstance => {
  const { equipped: _off, ...rest } = instance;
  return rest;
};

/** `instance` without the unidentified flag. */
const identified = (instance: ItemInstance): ItemInstance => {
  const { unidentified: _off, ...state } = instance.state ?? {};
  const { state: _was, ...rest } = instance;
  return Object.keys(state).length ? { ...rest, state } : rest;
};

/** A place as a log line names it: `you`, or its kind and id. */
const whereText = (where: ItemInstanceWhere): string => (where.kind === 'you' ? fixedEnglish('you') : fixedEnglish(`${where.kind} ${where.id}`));

/** Why `applyInventoryOps` skipped one operation. `op` is the operation's kind, a protocol word the line shows. */
type OpSkip =
  | { kind: 'gainNoItem'; item: string }
  | { kind: 'gainQuantity'; quantity: number }
  | { kind: 'gainNotPresent'; where: string }
  | { kind: 'noInstance'; op: string; instance: string }
  | { kind: 'notPresent'; op: string; instance: string }
  | { kind: 'bound'; op: string; instance: string }
  | { kind: 'quantityNotFit'; op: string; quantity: string; held: number }
  | { kind: 'transferNotPresent'; where: string }
  | { kind: 'transferAlreadyAt'; instance: string; where: string }
  | { kind: 'revealNeither'; instance: string }
  | { kind: 'noOwner'; op: string; instance: string }
  | { kind: 'cantUse'; instance: string }
  | { kind: 'noUsesLeft'; instance: string }
  | { kind: 'noUses'; instance: string }
  | { kind: 'usesNotNumber'; uses: string }
  | { kind: 'alreadyState'; instance: string; state: string | undefined }
  | { kind: 'notEquipped'; instance: string }
  | { kind: 'alreadyEquipped'; instance: string }
  | { kind: 'noSlot'; instance: string }
  | { kind: 'cantGoIn'; instance: string; slot: string }
  | { kind: 'lacksSlot'; slot: string; where: string }
  | { kind: 'noRoom'; slot: string; where: string }
  | { kind: 'requirement'; refusal: string };

/** The Logs line for a skipped operation, in the UI Language of the moment. */
function opSkipLine(source: InventorySource, skip: OpSkip): string {
  switch (skip.kind) {
    case 'gainNoItem': return i18n.t(($) => $.game.inventoryLog.op.gainNoItem, { source, item: skip.item });
    case 'gainQuantity': return i18n.t(($) => $.game.inventoryLog.op.gainQuantity, { source, quantity: skip.quantity });
    case 'gainNotPresent': return i18n.t(($) => $.game.inventoryLog.op.gainNotPresent, { source, where: skip.where });
    case 'noInstance': return i18n.t(($) => $.game.inventoryLog.op.noInstance, { source, op: skip.op, instance: skip.instance });
    case 'notPresent': return i18n.t(($) => $.game.inventoryLog.op.notPresent, { source, op: skip.op, instance: skip.instance });
    case 'bound': return i18n.t(($) => $.game.inventoryLog.op.bound, { source, op: skip.op, instance: skip.instance });
    case 'quantityNotFit':
      return i18n.t(($) => $.game.inventoryLog.op.quantityNotFit, { source, op: skip.op, quantity: skip.quantity, held: skip.held });
    case 'transferNotPresent': return i18n.t(($) => $.game.inventoryLog.op.transferNotPresent, { source, where: skip.where });
    case 'transferAlreadyAt': return i18n.t(($) => $.game.inventoryLog.op.transferAlreadyAt, { source, instance: skip.instance, where: skip.where });
    case 'revealNeither': return i18n.t(($) => $.game.inventoryLog.op.revealNeither, { source, instance: skip.instance });
    case 'noOwner': return i18n.t(($) => $.game.inventoryLog.op.noOwner, { source, op: skip.op, instance: skip.instance });
    case 'cantUse': return i18n.t(($) => $.game.inventoryLog.op.cantUse, { source, instance: skip.instance });
    case 'noUsesLeft': return i18n.t(($) => $.game.inventoryLog.op.noUsesLeft, { source, instance: skip.instance });
    case 'noUses': return i18n.t(($) => $.game.inventoryLog.op.noUses, { source, instance: skip.instance });
    case 'usesNotNumber': return i18n.t(($) => $.game.inventoryLog.op.usesNotNumber, { source, uses: skip.uses });
    case 'alreadyState':
      return skip.state === undefined
        ? i18n.t(($) => $.game.inventoryLog.op.alreadyNoState, { source, instance: skip.instance })
        : i18n.t(($) => $.game.inventoryLog.op.alreadyState, { source, instance: skip.instance, state: skip.state });
    case 'notEquipped': return i18n.t(($) => $.game.inventoryLog.op.notEquipped, { source, instance: skip.instance });
    case 'alreadyEquipped': return i18n.t(($) => $.game.inventoryLog.op.alreadyEquipped, { source, instance: skip.instance });
    case 'noSlot': return i18n.t(($) => $.game.inventoryLog.op.noSlot, { source, instance: skip.instance });
    case 'cantGoIn': return i18n.t(($) => $.game.inventoryLog.op.cantGoIn, { source, instance: skip.instance, slot: skip.slot });
    case 'lacksSlot': return i18n.t(($) => $.game.inventoryLog.op.lacksSlot, { source, slot: skip.slot, where: skip.where });
    case 'noRoom': return i18n.t(($) => $.game.inventoryLog.op.noRoom, { source, slot: skip.slot, where: skip.where });
    case 'requirement': return i18n.t(($) => $.game.inventoryLog.op.requirement, { source, refusal: skip.refusal });
  }
}

/** The Logs line for a used-up item whose Becomes item could not be gained; only a gain's skips reach here. */
function goneLine(source: InventorySource, instance: string, skip: OpSkip): string {
  switch (skip.kind) {
    case 'gainNoItem': return i18n.t(($) => $.game.inventoryLog.gone.noItem, { source, instance, item: skip.item });
    case 'gainQuantity': return i18n.t(($) => $.game.inventoryLog.gone.quantity, { source, instance, quantity: skip.quantity });
    case 'gainNotPresent': return i18n.t(($) => $.game.inventoryLog.gone.notPresent, { source, instance, where: skip.where });
    default: return i18n.t(($) => $.game.inventoryLog.gone.other, { source, instance, line: opSkipLine(source, skip) });
  }
}

/**
 * Applies `ops` in order: the one validator every writer uses (Q45 hook 4). An invalid operation is skipped
 * with a diagnostic; the valid ones still apply (Q22). Never changes `instances` or its Item Instances.
 */
export function applyInventoryOps(instances: readonly ItemInstance[], ops: readonly InventoryOp[], call: InventoryCall): InventoryResult {
  const items = new Map((call.world.items ?? []).map((item) => [item.id, item]));
  const slots = call.world.slots ?? [];
  let list: ItemInstance[] = [...instances];
  const diagnostics: string[] = [];
  const itemUses: ItemUse[] = [];
  const useOps: number[] = [];
  const gains: InventoryResult['gains'] = [];
  const events: ItemScriptEvent[] = [];
  /** Records an event of `ref`'s item; none for a runtime item. */
  const fire = (
    timing: ItemScriptTiming, ref: ItemRef, instanceId: string, where: ItemInstanceWhere, quantity: number,
    side: Pick<ItemScriptEvent, 'by' | 'from' | 'to' | 'purchase' | 'was' | 'target'>,
  ) => {
    if (ref.kind === 'item') events.push({ timing, itemId: ref.itemId, instanceId, where, quantity, ...side });
  };
  const sameRow = (c: ItemInstance, instance: ItemInstance): boolean => sameStackRow(c, instance, items);
  /** The row `instance` ended in after a `put`: its own, or the stack it merged into. */
  const rowOf = (instance: ItemInstance): string => (list.some((c) => c.id === instance.id) ? instance.id
    : list.find((c) => sameRow(c, instance))?.id ?? instance.id);
  let order = Math.max(0, ...list.map((c) => c.equipped?.order ?? 0));

  /** `next` with `instance` in its row (a new one goes last), or merged into a matching carried stack when its
   *  item stacks and it is carried (Q94). */
  const put = (next: ItemInstance[], instance: ItemInstance): ItemInstance[] => putInstance(next, instance, items);

  /** `list` with one instance of `instance`'s stack given `state`: in place when it is alone, else split off as its own
   *  row, which merges into any stack it now matches. */
  const withOneInstance = (instance: ItemInstance, state: ItemInstanceState): ItemInstance[] => {
    // An undefined field clears it; an instance with nothing left keeps no state.
    const merged = Object.fromEntries(Object.entries({ ...instance.state, ...state }).filter(([, v]) => v !== undefined)) as ItemInstanceState;
    const { state: _old, ...bare } = instance;
    const changed: ItemInstance = Object.keys(merged).length ? { ...bare, state: merged } : bare;
    if (instance.quantity <= 1) return put(list, changed);
    const rest = list.map((c) => (c === instance ? { ...c, quantity: c.quantity - 1 } : c));
    return put(rest, { ...changed, id: call.newId(), quantity: 1 });
  };

  const one = (op: InventoryOp, by: TriggerCause = sourceCause[call.source]): OpSkip | null => {
    if (op.kind === 'gain') {
      const item = items.get(op.itemId);
      const runtime = item ? undefined : call.runtimeItems.find((r) => r.id === op.itemId);
      const quantity = Math.floor(op.quantity);
      if (!item && !runtime) return { kind: 'gainNoItem', item: op.itemId };
      if (!(quantity > 0)) return { kind: 'gainQuantity', quantity: op.quantity };
      if (!isPresent(op.to, call.presence)) return { kind: 'gainNotPresent', where: whereText(op.to) };
      if (runtime) {
        list = put(list, { id: call.newId(), item: { kind: 'runtime', runtimeItemId: runtime.id }, where: op.to, quantity, visibility: 'visible' });
        return null;
      }
      if (!item) return { kind: 'gainNoItem', item: op.itemId };
      const ref = { kind: 'item', itemId: item.id } as const;
      const state = seededState(item);
      if (itemStackable(item)) {
        const gained: ItemInstance = { id: call.newId(), item: ref, where: op.to, quantity, visibility: op.visibility ?? 'visible', ...(state && { state }) };
        list = put(list, gained);
        fire('gained', ref, rowOf(gained), op.to, quantity, { by, from: null, purchase: op.purchase ?? null });
        return null;
      }
      const first = list.length;
      for (let i = 0; i < quantity; i += 1) {
        list.push({ id: call.newId(), item: ref, where: op.to, quantity: 1, visibility: op.visibility ?? 'visible', ...(state && { state }) });
      }
      fire('gained', ref, list[first].id, op.to, quantity, { by, from: null, purchase: op.purchase ?? null });
      return null;
    }

    const instance = list.find((c) => c.id === op.instanceId);
    if (!instance) return { kind: 'noInstance', op: op.kind, instance: op.instanceId };
    if (!isPresent(instance.where, call.presence)) return { kind: 'notPresent', op: op.kind, instance: instance.id };
    const item = instance.item.kind === 'item' ? items.get(instance.item.itemId) : undefined;
    // Bound stops the panel letting go of an Item Instance, never picking one up.
    const bound = call.source === 'panel' && !!item?.bound && instance.where.kind !== 'location';

    switch (op.kind) {
      case 'lose':
      case 'transfer': {
        if (bound) return { kind: 'bound', op: op.kind, instance: instance.id };
        const quantity = op.quantity === undefined ? instance.quantity : Math.floor(op.quantity);
        if (!(quantity > 0) || quantity > instance.quantity) return { kind: 'quantityNotFit', op: op.kind, quantity: String(op.quantity), held: instance.quantity };
        if (op.kind === 'transfer') {
          if (!isPresent(op.to, call.presence)) return { kind: 'transferNotPresent', where: whereText(op.to) };
          if (sameWhere(op.to, instance.where)) return { kind: 'transferAlreadyAt', instance: instance.id, where: whereText(op.to) };
        }
        const left = instance.quantity - quantity;
        list = left > 0
          ? list.map((c) => (c === instance ? { ...c, quantity: left } : c))
          : list.filter((c) => c !== instance);
        if (instance.equipped) fire('unequipped', instance.item, instance.id, instance.where, instance.quantity, { by });
        const purchase = op.purchase ?? null;
        fire('lost', instance.item, instance.id, instance.where, quantity, { by, to: op.kind === 'transfer' ? op.to : null, purchase, was: instance });
        if (op.kind === 'transfer') {
          const moved = { ...unequipped(instance), where: op.to, quantity, ...(left > 0 && { id: call.newId() }) };
          list = put(list, moved);
          fire('gained', instance.item, rowOf(moved), op.to, quantity, { by, from: instance.where, purchase });
        }
        return null;
      }
      case 'reveal': {
        // A hidden instance comes into view and stays unidentified; a visible unidentified one is identified (Q8).
        const hidden = instance.visibility === 'hidden';
        if (!hidden && !isUnidentified(instance)) return { kind: 'revealNeither', instance: instance.id };
        const quantity = op.quantity === undefined ? instance.quantity : Math.floor(op.quantity);
        if (!(quantity > 0) || quantity > instance.quantity) return { kind: 'quantityNotFit', op: op.kind, quantity: String(op.quantity), held: instance.quantity };
        const shown = (c: ItemInstance): ItemInstance => (hidden ? { ...c, visibility: 'visible' } : identified(c));
        // A revealed row merges into a carried stack it now matches, in the same place (Q18, Q65, Q94).
        if (quantity === instance.quantity) {
          list = put(list, shown(instance));
        } else {
          list = list.map((c) => (c === instance ? { ...c, quantity: instance.quantity - quantity } : c));
          list = put(list, shown({ ...unequipped(instance), id: call.newId(), quantity }));
        }
        return null;
      }
      case 'use': {
        if (instance.where.kind === 'location') return { kind: 'noOwner', op: op.kind, instance: instance.id };
        // Runtime items can always be used; a use removes one unless the pass says it was kept (Q10, Q56).
        if (item && !itemUsable(item)) return { kind: 'cantUse', instance: instance.id };
        const left = usesLeft(instance, item);
        if (left !== undefined && !(left > 0)) return { kind: 'noUsesLeft', instance: instance.id };
        const target = op.targetInstanceId !== undefined ? list.find((c) => c.id === op.targetInstanceId && c !== instance) : undefined;
        if (op.targetInstanceId !== undefined && !target) {
          diagnostics.push(i18n.t(($) => $.game.inventoryLog.usedOnNothing, { source: call.source, instance: instance.id, target: op.targetInstanceId }));
        }
        if (item) itemUses.push({ itemId: item.id, where: instance.where, hidden: instance.visibility === 'hidden', ...(isUnidentified(instance) && { unidentified: true }) });
        fire('used', instance.item, instance.id, instance.where, 1, { by, was: instance, ...(target && { target }) });
        const empty = item ? (left === 1 ? whenEmptyOf(item) : undefined) : op.after === 'kept' ? undefined : { kind: 'gone' as const };
        if (left !== undefined && left > 1) list = withOneInstance(instance, { uses: left - 1 });
        else if (empty?.kind === 'stays') list = withOneInstance(instance, { uses: 0 });
        else if (empty?.kind === 'changesState') list = withOneInstance(instance, { uses: 0, state: stateWord(empty.state) });
        else if (empty) {
          list = instance.quantity > 1 ? list.map((c) => (c === instance ? { ...instance, quantity: instance.quantity - 1 } : c)) : list.filter((c) => c !== instance);
          if (empty.kind === 'becomes') {
            // The result is carried by the same owner, keeps the instance's visibility and seeds like any gain (Q12, Q28).
            const missing = one({ kind: 'gain', itemId: empty.itemId, quantity: 1, to: instance.where, visibility: instance.visibility }, 'rule');
            if (missing) diagnostics.push(goneLine(call.source, instance.id, missing));
          }
        }
        return null;
      }
      case 'setUses': {
        const max = item?.uses;
        if (max === undefined) return { kind: 'noUses', instance: instance.id };
        if (!Number.isFinite(op.uses)) return { kind: 'usesNotNumber', uses: String(op.uses) };
        const uses = Math.min(max, Math.max(0, Math.floor(op.uses)));
        // An instance that now matches a stack's uses merges into it.
        list = put(list, { ...instance, state: { ...instance.state, uses } });
        return null;
      }
      case 'change': {
        const state = stateWord(op.state);
        if (sameState(instance, { state: { state } })) return { kind: 'alreadyState', instance: instance.id, state };
        // One instance of a stack splits off and merges with any row it now matches.
        list = withOneInstance(instance, { state });
        return null;
      }
      case 'unequip': {
        if (!instance.equipped) return { kind: 'notEquipped', instance: instance.id };
        list = put(list, unequipped(instance));
        fire('unequipped', instance.item, rowOf(instance), instance.where, instance.quantity, { by });
        return null;
      }
      case 'equip': {
        if (instance.equipped) return { kind: 'alreadyEquipped', instance: instance.id };
        if (instance.where.kind === 'location') return { kind: 'noOwner', op: op.kind, instance: instance.id };
        const rule = slotRuleOf(instance.item, call.world.items ?? [], call.runtimeItems);
        if (!rule) return { kind: 'noSlot', instance: instance.id };
        const slotName = (slotId: string) => slots.find((s) => s.id === slotId)?.name ?? slotId;
        if (op.slotId !== undefined && !rule.slotIds.includes(op.slotId)) return { kind: 'cantGoIn', instance: instance.id, slot: slotName(op.slotId) };
        // Capacity comes from the owner's Body in force; a slot that Body lacks refuses the equip (Q8, Q39).
        const capacities = new Map(slotsInForce(call.world, instance.where, call.persona).map((s) => [s.slot.id, s.capacity]));
        const held = rule.slotIds.filter((id) => capacities.has(id));
        const lacks = op.slotId !== undefined && !capacities.has(op.slotId) ? op.slotId : ruleGaps(rule, (id) => capacities.has(id))[0];
        if (lacks !== undefined) return { kind: 'lacksSlot', slot: slotName(lacks), where: whereText(instance.where) };
        // The owner's equipped items, longest equipped first (Q14, Q96).
        const worn = list.filter((c) => c.equipped && sameWhere(c.where, instance.where)).sort(byEquipOrder);
        const slotsOf = (c: ItemInstance) => occupiedSlots(c, { slotRule: slotRuleOf(c.item, call.world.items ?? [], call.runtimeItems) });
        const unitsLeft = (slotId: string, gone: readonly ItemInstance[]) => (capacities.get(slotId) ?? 0)
          - worn.filter((c) => !gone.includes(c) && slotsOf(c).includes(slotId)).length;
        const taken = ruleSlots(rule, op.slotId ?? held.find((id) => unitsLeft(id, []) > 0) ?? held[0]);
        const leaving: ItemInstance[] = [];
        for (const slotId of taken) {
          while (unitsLeft(slotId, leaving) < 1) {
            const next = worn.find((c) => !leaving.includes(c) && slotsOf(c).includes(slotId));
            if (!next) break;
            leaving.push(next);
          }
        }
        const full = taken.find((id) => unitsLeft(id, leaving) < 1);
        if (full !== undefined) return { kind: 'noRoom', slot: slotName(full), where: whereText(instance.where) };
        // A later swap-out can free an earlier one's unit, so one that still fits stays on.
        for (const out of [...leaving]) {
          const without = leaving.filter((c) => c !== out);
          if (slotsOf(out).every((id) => unitsLeft(id, without) >= (taken.includes(id) ? 1 : 0))) leaving.splice(leaving.indexOf(out), 1);
        }
        const swapped = leaving.reduce((next, out) => put(next, unequipped(out)), list);
        // The Requirements read the slot after the swap-out, so an item leaving it never counts.
        const refused = call.requirement?.(swapped.find((c) => c.id === instance.id) ?? instance, swapped);
        if (refused) return { kind: 'requirement', refusal: refused };
        list = swapped;
        // A full slot forces the swap-out, so it reads as a rule's.
        for (const out of leaving) fire('unequipped', out.item, rowOf(unequipped(out)), out.where, out.quantity, { by: 'rule' });
        order += 1;
        const equipped = { slotId: taken[0], order };
        // A swapped-out instance can merge into this stack, so read its quantity now. One splits off (Q65).
        if ((list.find((c) => c.id === instance.id)?.quantity ?? 1) > 1) {
          const split = call.newId();
          list = list.map((c) => (c.id === instance.id ? { ...c, quantity: c.quantity - 1 } : c));
          list.push({ ...instance, id: split, quantity: 1, equipped });
          fire('equipped', instance.item, split, instance.where, 1, { by });
        } else {
          list = list.map((c) => (c.id === instance.id ? { ...c, equipped } : c));
          fire('equipped', instance.item, instance.id, instance.where, instance.quantity, { by });
        }
        return null;
      }
    }
  };

  let skipped = 0;
  for (const [at, op] of ops.entries()) {
    const fired = events.length;
    const skip = one(op);
    for (const { timing, itemId, where } of events.slice(fired)) if (timing === 'gained') gains.push({ at, itemId, where });
    while (useOps.length < itemUses.length) useOps.push(at);
    if (!skip) continue;
    skipped += 1;
    diagnostics.push(opSkipLine(call.source, skip));
  }
  return { instances: list, itemUses, useOps, gains, diagnostics, events, skipped };
}

/** What still exists for Item Instances to point at. */
export interface InstanceTargets {
  itemIds: ReadonlySet<string>;
  /** The save's runtime items. Absent ⇒ runtime Item Instances are kept. */
  runtimeItemIds?: ReadonlySet<string>;
  entityIds: ReadonlySet<string>;
  locationIds: ReadonlySet<string>;
}

const isOrphan = (instance: ItemInstance, targets: InstanceTargets): boolean => {
  if (instance.item.kind === 'item' && !targets.itemIds.has(instance.item.itemId)) return true;
  if (instance.item.kind === 'runtime' && targets.runtimeItemIds && !targets.runtimeItemIds.has(instance.item.runtimeItemId)) return true;
  switch (instance.where.kind) {
    case 'you': return false;
    case 'entity': return !targets.entityIds.has(instance.where.id);
    case 'location': return !targets.locationIds.has(instance.where.id);
  }
};

/** `instances` without the ones whose item, owner entity or location no longer exists (Q60), and the dropped ones.
 *  The same array when none is dropped. */
export function withoutOrphanInstances(
  instances: readonly ItemInstance[], targets: InstanceTargets,
): { instances: readonly ItemInstance[]; dropped: ItemInstance[] } {
  const dropped = instances.filter((instance) => isOrphan(instance, targets));
  return dropped.length ? { instances: instances.filter((instance) => !dropped.includes(instance)), dropped } : { instances, dropped };
}
