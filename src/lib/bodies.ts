/**
 * Bodies: which slots each owner equips into, with each slot's capacity. `bodyInForce` is the one resolver
 * every slot reader takes.
 */
import { boxLabel, parseAspect, parseBackdrop, parseEntryLayout, type BoxRef } from '@/lib/bodyLayout';
import { itemsInSlot, occupiedSlots, ruleGaps, ruleKeeps } from '@/lib/items';
import { usedByText } from '@/lib/usedByText';
import type { Body, BodyEntry, BodyPick, Effect, EffectBodyRow, Item, ItemInstance, ItemInstanceWhere, PersonaRef, Slot, SlotRule, Trait } from '@/types';

/** The authored slice the resolver reads. An absent slice reads as empty. */
export interface BodyWorld {
  bodies?: readonly Body[];
  entities?: readonly { id: string; name?: string; body?: BodyPick; customPersona?: boolean }[];
  /** Each owner's winning Body Modifier pick, by {@link slotOwnerKey}. Absent = none. */
  modifierPicks?: BodyPicks;
  /** Each owner's base Body a script or an Instant row wrote, by {@link slotOwnerKey}. It yields to a Body Modifier (Q14). Absent = none. */
  basePicks?: BodyPicks;
}

/** Owner key → the Body pick its winning Body Modifier sets. */
export type BodyPicks = Readonly<Record<string, BodyPick>>;

/** One slot of a Body, as the panel and the validator read it. */
export interface BodySlot {
  slot: Slot;
  capacity: number;
}

/** An owner that can equip: the played Persona or an entity. */
export type SlotOwner = Exclude<ItemInstanceWhere, { kind: 'location' }>;

/** The key an owner's Body pick sits under: the empty string for the played Persona, else the entity id. */
export const slotOwnerKey = (owner: SlotOwner): string => (owner.kind === 'you' ? '' : owner.id);

/** A Body's name as the editor shows it. */
export const bodyLabel = (body: Body): string => body.name || 'Unnamed Body';

export const entryCapacity = (entry: BodyEntry): number => entry.capacity ?? 1;

/** A Slot Box's editor label under its entry's capacity. */
export const bodyBoxLabel = (body: Body, slotName: string, { slotId, unit }: BoxRef): string => {
  const entry = body.entries.find((e) => e.slotId === slotId);
  return boxLabel(slotName, entry ? entryCapacity(entry) : 1, unit);
};

/** The Body a pick names: the Default when absent or when its Body is gone (Q33), none for None. */
const bodyOfPick = (bodies: readonly Body[], pick: BodyPick | undefined): Body | undefined => {
  if (pick?.kind === 'none') return undefined;
  return (pick && bodies.find((body) => body.id === pick.id)) ?? bodies[0];
};

/**
 * The Body in force for an owner: its winning Body Modifier's pick first, then the base a script or an Instant row wrote (Q14).
 * Otherwise an entity reads its own pick; one the world lacks, such as a library or AI-introduced character,
 * takes the Default. The played Persona reads
 * a world persona's own pick, and under None or a library persona the Custom Persona entity's (Q9, Q31).
 * Undefined = no slots.
 */
export function bodyInForce(world: BodyWorld, owner: SlotOwner, persona: PersonaRef | undefined): Body | undefined {
  const bodies = world.bodies ?? [];
  if (!bodies.length) return undefined;
  const forced = world.modifierPicks?.[slotOwnerKey(owner)] ?? world.basePicks?.[slotOwnerKey(owner)];
  if (forced) return bodyOfPick(bodies, forced);
  const entities = world.entities ?? [];
  const entity = owner.kind === 'entity' ? entities.find((e) => e.id === owner.id)
    : persona?.source === 'world' ? entities.find((e) => e.id === persona.entityId)
      : entities.find((e) => e.customPersona);
  return bodyOfPick(bodies, entity?.body);
}

/** The Body's slots in entry order. An entry whose slot is gone is skipped. */
export function bodySlots(body: Body | undefined, slots: readonly Slot[]): BodySlot[] {
  if (!body) return [];
  const byId = new Map(slots.map((slot) => [slot.id, slot]));
  return body.entries.flatMap((entry) => {
    const slot = byId.get(entry.slotId);
    return slot ? [{ slot, capacity: entryCapacity(entry) }] : [];
  });
}

/** The slots of the owner's Body in force, in entry order. */
export const slotsInForce = (world: BodyWorld & { slots?: readonly Slot[] }, owner: SlotOwner, persona: PersonaRef | undefined): BodySlot[] =>
  bodySlots(bodyInForce(world, owner, persona), world.slots ?? []);

/** Every Body of the world with its slots by name, as a script's `body` reads them. */
export const bodyDefsOf = (world: BodyWorld & { slots?: readonly Slot[] }): { id: string; name: string; slots: { name: string; capacity: number }[] }[] =>
  (world.bodies ?? []).map((body) => ({
    id: body.id, name: body.name, slots: bodySlots(body, world.slots ?? []).map(({ slot, capacity }) => ({ name: slot.name, capacity })),
  }));

/** The owner's Body in force as a script reads it: its id (null = none), and whether a Body Modifier forces it so a script's write waits (Q14). */
export function bodyReadingOf(world: BodyWorld, owner: SlotOwner, persona: PersonaRef | undefined): { id: string | null; locked: boolean } {
  return { id: bodyInForce(world, owner, persona)?.id ?? null, locked: !!world.modifierPicks?.[slotOwnerKey(owner)] };
}

/** Why the owner's authored Body refuses a starting equip: no Body, or it lacks the slots the rule needs. */
export type StartingEquipGap =
  | { kind: 'noBody' }
  | { kind: 'noSlot'; body: Body; slotIds: string[] };

/** The editor's read of a starting equip under `rule` (Q2, Q57), or null when it fits. The played Persona reads
 *  the Custom Persona entity's pick. */
export function startingEquipGap(world: BodyWorld, owner: SlotOwner, rule: SlotRule, namedSlotId?: string): StartingEquipGap | null {
  const body = bodyInForce(world, owner, undefined);
  if (!body) return { kind: 'noBody' };
  // A named slot the Body lacks is a gap whatever else the rule could use (Q76).
  if (namedSlotId && rule.slotIds.includes(namedSlotId) && !body.entries.some((e) => e.slotId === namedSlotId)) {
    return { kind: 'noSlot', body, slotIds: [namedSlotId] };
  }
  const slotIds = ruleGaps(rule, (slotId) => body.entries.some((e) => e.slotId === slotId));
  return slotIds.length ? { kind: 'noSlot', body, slotIds } : null;
}

/** The entities whose Body picks play reads: the cast, plus the persona entities the cast leaves out. */
export const bodyPickEntities = <E>(cast: readonly E[], worldPersonas: readonly E[], customPersona: E | null): E[] =>
  [...cast, ...worldPersonas, ...(customPersona ? [customPersona] : [])];

/** `bodies` without their entries for the slot. */
export function withoutSlotEntries(bodies: Body[], slotId: string): Body[] {
  if (!bodies.some((body) => body.entries.some((e) => e.slotId === slotId))) return bodies;
  return bodies.map((body) => ({ ...body, entries: body.entries.filter((e) => e.slotId !== slotId) }));
}

/** How many Body entries hold the slot. */
export const slotEntryCount = (bodies: readonly Body[], slotId: string): number =>
  bodies.reduce((n, body) => n + body.entries.filter((e) => e.slotId === slotId).length, 0);

/** Whether the entity picks the Body by id. */
export const picksBody = (entity: { body?: BodyPick }, bodyId: string): boolean => picksBodyId(entity.body, bodyId);

/** `entities` with picks of the Body set back to Default. */
export function withoutBodyPicks<E extends { body?: BodyPick }>(entities: E[], bodyId: string): E[] {
  if (!entities.some((e) => picksBody(e, bodyId))) return entities;
  return entities.map((entity) => {
    if (!picksBody(entity, bodyId)) return entity;
    const { body: _drop, ...rest } = entity;
    return rest as E;
  });
}

/** The confirm line for deleting a slot: the Body entries it deletes and the items it leaves without a slot. */
export const slotUsedBy = (items: readonly Item[], bodies: readonly Body[], slotId: string): string | null => usedByText([
  { count: slotEntryCount(bodies, slotId), one: 'Body entry', many: 'Body entries' },
  { count: itemsInSlot(items, slotId), one: 'item', many: 'items', clause: (n) => `clears the slot on ${n}` },
]);

/** A source whose rows can set a Body. */
type BodyRowSource = { modifiers?: readonly { kind: string; pick?: BodyPick }[] };
type BodyPicker = { body?: BodyPick; traits?: readonly BodyRowSource[] };

/** Whether the pick names the Body by id. */
const picksBodyId = (pick: BodyPick | undefined, bodyId: string): boolean => pick?.kind === 'body' && pick.id === bodyId;

/** Whether the row is a Body row that picks the Body by id. */
const rowPicksBody = (row: { kind: string; pick?: BodyPick }, bodyId: string): boolean => row.kind === 'body' && picksBodyId(row.pick, bodyId);

/** How many of the source's Body rows pick the Body. */
const bodyRowsIn = (source: BodyRowSource, bodyId: string): number => (source.modifiers ?? []).filter((row) => rowPicksBody(row, bodyId)).length;

/** The Body rows that pick the Body: on the world's traits, items and Effects, and on the traits entities own. */
export const bodyRowCount = (
  traits: readonly BodyRowSource[], entities: readonly BodyPicker[], bodyId: string, items: readonly BodyRowSource[] = [],
  effects: readonly Pick<Effect, 'bodyRows'>[] = [],
): number =>
  [...traits, ...entities.flatMap((e) => e.traits ?? []), ...items].reduce((n, source) => n + bodyRowsIn(source, bodyId), 0)
  + effects.reduce((n, effect) => n + (effect.bodyRows ?? []).filter((row) => picksBodyId(row.pick, bodyId)).length, 0);

/** `sources` with their Body rows for the Body blanked. */
export function withoutBodyRows<T extends { modifiers: readonly { kind: string; pick?: BodyPick }[] }>(sources: T[], bodyId: string): T[] {
  if (!sources.some((source) => bodyRowsIn(source, bodyId))) return sources;
  return sources.map((source) => (bodyRowsIn(source, bodyId)
    ? { ...source, modifiers: source.modifiers.map((row) => (rowPicksBody(row, bodyId) ? (({ pick: _gone, ...rest }) => rest)(row) : row)) }
    : source));
}

/** `effects` with their Body rows for the Body blanked. */
export function withoutEffectBodyRows<T extends Pick<Effect, 'bodyRows'>>(effects: T[], bodyId: string): T[] {
  const picks = (row: EffectBodyRow) => picksBodyId(row.pick, bodyId);
  if (!effects.some((effect) => effect.bodyRows?.some(picks))) return effects;
  return effects.map((effect) => (effect.bodyRows?.some(picks)
    ? { ...effect, bodyRows: effect.bodyRows.map((row) => (picks(row) ? { id: row.id } : row)) }
    : effect));
}

/** `entities` with their picks of the Body back to Default and their own traits' rows for it blanked. */
export function withoutEntityBodyRefs<E extends { body?: BodyPick; traits?: Trait[] }>(entities: E[], bodyId: string): E[] {
  const picked = withoutBodyPicks(entities, bodyId);
  if (!picked.some((e) => e.traits?.some((t) => bodyRowsIn(t, bodyId)))) return picked;
  return picked.map((e) => (e.traits ? { ...e, traits: withoutBodyRows(e.traits, bodyId) } : e));
}

/** The confirm line for deleting a Body: the picks that go back to Default and the Body rows it blanks. */
export const bodyUsedBy = (
  entities: readonly BodyPicker[], traits: readonly BodyRowSource[], bodyId: string, items: readonly BodyRowSource[] = [], effects: readonly Pick<Effect, 'bodyRows'>[] = [],
): string | null => usedByText([
  { count: entities.filter((e) => picksBody(e, bodyId)).length, one: 'pick', many: 'picks', clause: (n) => `resets ${n} to Default` },
  { count: bodyRowCount(traits, entities, bodyId, items, effects), one: 'Body row', many: 'Body rows', clause: (n) => `clears ${n}` },
]);

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';

/** A world file's Bodies. Records without an id, and entries without a slot, are dropped. An absent Backdrop, aspect or
 *  box takes the new-Body default. */
export const parseBodies = (raw: unknown): Body[] => (Array.isArray(raw) ? raw : [])
  .filter((value): value is Record<string, unknown> & { id: string } => isRecord(value) && typeof value.id === 'string')
  .map((body) => {
    const aspect = parseAspect(body.aspect);
    return {
      ...body,
      name: typeof body.name === 'string' ? body.name : '',
      entries: (Array.isArray(body.entries) ? body.entries : [])
        .filter((e): e is Record<string, unknown> & { slotId: string } => isRecord(e) && typeof e.slotId === 'string')
        .map((e) => parseEntryLayout(e, aspect)),
      backdrop: parseBackdrop(body.backdrop),
      aspect,
    };
  });

/** The equipped Item Instances the owners' Bodies in force no longer hold: every instance that occupies a slot its Body
 *  lacks, the most recently equipped where a capacity dropped (Q12, Q40), and an instance its item's rule no longer
 *  allows (Q55). */
export function bodyMisfits(
  instances: readonly ItemInstance[], world: BodyWorld & { slots?: readonly Slot[]; items: readonly Item[] }, persona: PersonaRef | undefined,
): ItemInstance[] {
  const items = new Map(world.items.map((item) => [item.id, item]));
  const itemOf = (instance: ItemInstance) => (instance.item.kind === 'item' ? items.get(instance.item.itemId) : undefined);
  const worn = instances.flatMap((instance) => (instance.equipped && instance.where.kind !== 'location' ? [{ instance, owner: instance.where, stored: instance.equipped.slotId }] : []));
  const used = new Map<string, number>();
  const ownerSlotKey = (owner: SlotOwner, slotId: string) => `${slotOwnerKey(owner)}|${slotId}`;
  const count = (owner: SlotOwner, slotId: string, by: number) => used.set(ownerSlotKey(owner, slotId), (used.get(ownerSlotKey(owner, slotId)) ?? 0) + by);
  for (const { instance, owner } of worn) for (const slotId of occupiedSlots(instance, itemOf(instance))) count(owner, slotId, 1);
  const bodySlotsOf = new Map<string, readonly BodySlot[]>();
  const capacityOf = (owner: SlotOwner, slotId: string) => {
    const held = bodySlotsOf.get(slotOwnerKey(owner)) ?? slotsInForce(world, owner, persona);
    bodySlotsOf.set(slotOwnerKey(owner), held);
    return held.find((s) => s.slot.id === slotId)?.capacity ?? 0;
  };
  const out: ItemInstance[] = [];
  for (const { instance, owner, stored } of worn.sort((a, b) => (b.instance.equipped?.order ?? 0) - (a.instance.equipped?.order ?? 0))) {
    const item = itemOf(instance);
    const taken = occupiedSlots(instance, item);
    const allowed = !item || ruleKeeps(item.slotRule, stored);
    if (allowed && taken.every((slotId) => (used.get(ownerSlotKey(owner, slotId)) ?? 0) <= capacityOf(owner, slotId))) continue;
    out.push(instance);
    for (const slotId of taken) count(owner, slotId, -1);
  }
  return instances.filter((instance) => out.includes(instance));
}
