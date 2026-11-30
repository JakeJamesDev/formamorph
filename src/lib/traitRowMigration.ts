/**
 * A trait's Stat Changes become its Modifier rows: a Starting row a value row, a min, max or regen row the same facet.
 * `target: 'global'` stays, the legacy `player` read as it; `interval` and a row with no facet, which moved nothing,
 * go. A trait's Body row becomes a Body row last. Raw JSON. Idempotent. A row's id is its trait's id and its place,
 * so a Link's override and the blueprint side it was made against agree on ids.
 */
import type { ItemStatFacet, StatChange, TraitRow } from '@/types';

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);

/** The facet each Stat Change type moves. */
export const STAT_CHANGE_FACET = { starting: 'value', min: 'min', max: 'max', regen: 'regen' } as const satisfies Record<NonNullable<StatChange['type']>, ItemStatFacet>;

/** Stat Changes as trait rows, `idOf` naming each by its place. A change with no type moves nothing. */
export const statChangeRows = (changes: readonly StatChange[], idOf: (index: number) => string): TraitRow[] =>
  changes.flatMap((change, index) => (change.type ? [{
    id: idOf(index), kind: 'stat' as const, statId: change.statId, facet: STAT_CHANGE_FACET[change.type], amount: change.value,
    ...(change.target && { target: change.target }),
  }] : []));

/** `raw` with its `from` key replaced, in place in the key order, by `to` holding `value`. */
const renamed = (raw: Raw, from: string, to: string, value: unknown): Raw =>
  Object.fromEntries(Object.entries(raw).flatMap(([key, old]) => (key === from ? [[to, value]] : key === to ? [] : [[key, old]])));

/** Old Stat Changes as Modifier rows of the trait `traitId`. */
function rowsOf(changes: unknown, traitId: string): Raw[] {
  if (!Array.isArray(changes)) return [];
  return changes.flatMap((change, index) => {
    if (!isRecord(change) || typeof change.type !== 'string' || !Object.hasOwn(STAT_CHANGE_FACET, change.type)) return [];
    return [{
      id: `${traitId}:${index}`, kind: 'stat', statId: change.statId, facet: STAT_CHANGE_FACET[change.type as keyof typeof STAT_CHANGE_FACET], amount: change.value,
      ...((change.target === 'global' || change.target === 'player') && { target: 'global' }),
    }];
  });
}

/** One raw trait with its Stat Changes moved into `modifiers`; the same trait when it has none. */
function migrateStatChanges(trait: Raw): Raw {
  if (!('statChanges' in trait)) return trait;
  const kept = Array.isArray(trait.modifiers) ? trait.modifiers : [];
  return renamed(trait, 'statChanges', 'modifiers', [...kept, ...rowsOf(trait.statChanges, String(trait.id))]);
}

/** One raw trait with its Body row moved into `modifiers` as a Body row; a blank row stays blank. */
function migrateBodyRow(trait: Raw): Raw {
  if (!('body' in trait)) return trait;
  const { body, ...rest } = trait;
  if (!isRecord(body)) return rest;
  const kept = Array.isArray(rest.modifiers) ? rest.modifiers : [];
  return { ...rest, modifiers: [...kept, { id: `${String(trait.id)}:body`, kind: 'body', ...(isRecord(body.pick) && { pick: body.pick }) }] };
}

/** One raw trait with its Stat Changes and Body row as Modifier rows; the same trait when it has neither. */
function migrateTrait(trait: unknown): unknown {
  return isRecord(trait) ? migrateBodyRow(migrateStatChanges(trait)) : trait;
}

const mapped = (list: unknown, fn: (item: unknown) => unknown): unknown => {
  if (!Array.isArray(list)) return list;
  const out = list.map(fn);
  return out.every((item, i) => item === list[i]) ? list : out;
};

/** A trait list with every trait's Stat Changes as Modifier rows. The same list when none has any. */
export const migrateTraitListRows = <T>(traits: T): T => mapped(traits, migrateTrait) as T;

/** Original trait id → the Body row its migration made, which a Link's `modifiers` override carries on. */
type BodyRowsOf = ReadonlyMap<string, Raw>;

/** The Body rows of migrated originals, by trait id. */
const bodyRowsOf = (traits: unknown): BodyRowsOf => new Map((Array.isArray(traits) ? traits : []).flatMap((trait) => {
  if (!isRecord(trait) || !Array.isArray(trait.modifiers)) return [];
  const row = trait.modifiers.find((one) => isRecord(one) && one.kind === 'body');
  return isRecord(row) ? [[String(trait.id), row]] : [];
}));

/** One Link's overrides with each `statChanges` override, both sides, as a `modifiers` override. Both sides keep the
 *  original's Body row, which the old override never covered. */
function migrateLink(link: unknown, bodyRows: BodyRowsOf): unknown {
  if (!isRecord(link) || !isRecord(link.overrides)) return link;
  let changed = false;
  const overrides = Object.fromEntries(Object.entries(link.overrides).map(([traitId, fields]) => {
    if (!isRecord(fields) || !isRecord(fields.statChanges)) return [traitId, fields];
    changed = true;
    const { value, blueprint } = fields.statChanges;
    const body = bodyRows.get(traitId);
    const side = (rows: unknown) => [...rowsOf(rows, traitId), ...(body ? [body] : [])];
    return [traitId, renamed(fields, 'statChanges', 'modifiers', { value: side(value), blueprint: side(blueprint) })];
  }));
  return changed ? { ...link, overrides } : link;
}

/** One raw entity with its traits' and Links' Stat Changes as Modifier rows. A library entity never passes through
 *  `migrateWorld`, so its read boundary calls this too. Idempotent. */
export function migrateEntityTraitRows<T>(entity: T, bodyRows: BodyRowsOf = new Map()): T {
  if (!isRecord(entity)) return entity;
  const traits = migrateTraitListRows(entity.traits);
  const traitLinks = mapped(entity.traitLinks, (link) => migrateLink(link, bodyRows));
  if (traits === entity.traits && traitLinks === entity.traitLinks) return entity;
  return { ...entity, ...(traits !== undefined && { traits }), ...(traitLinks !== undefined && { traitLinks }) } as T;
}

/** Every world trait's and entity's Stat Changes as Modifier rows. In place, as the other `migrateWorld` steps run.
 *  Not version-gated, since shipped worlds carry Stat Changes under the current version. */
export function migrateTraitRows(world: Raw): void {
  if (Array.isArray(world.traits)) world.traits = migrateTraitListRows(world.traits);
  const bodyRows = bodyRowsOf(world.traits);
  if (Array.isArray(world.entities)) world.entities = mapped(world.entities, (entity) => migrateEntityTraitRows(entity, bodyRows));
}
