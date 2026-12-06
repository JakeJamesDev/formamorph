/**
 * An item's Stat Effects, Trait Effects and After Use Effects become one list of Modifier rows, each under its When
 * (Q24). Raw JSON, in place, after `migrateTimedRows` has moved timed rows into Effects. Idempotent.
 */
type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);
const rowsOf = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** One raw item with its old row lists moved into `modifiers`; the same item when it has none. */
function migrateItem(item: Raw): Raw {
  if (!('statEffects' in item) && !('traitEffects' in item) && !('effectApplies' in item)) return item;
  const { statEffects, traitEffects, effectApplies, ...rest } = item;
  const kept = rowsOf(item.modifiers);
  const modifiers = [
    ...kept,
    ...rowsOf(statEffects).map((row) => ({ id: row.id, when: row.timing, kind: 'stat', statId: row.statId, facet: row.facet, amount: row.amount })),
    ...rowsOf(traitEffects).map((row) => ({ id: row.id, when: row.timing, kind: 'trait', traitId: row.traitId })),
    ...rowsOf(effectApplies).map((row) => ({
      // eslint-disable-next-line i18next/no-literal-string -- stored timing id
      id: row.id, when: 'used', kind: 'effect', effectId: row.effectId,
      ...(isRecord(row.duration) && { duration: row.duration }), ...(row.power !== undefined && { power: row.power }),
    })),
  ];
  return { ...rest, modifiers };
}

/** Moves every item's old row lists into `modifiers`. In place, as the other `migrateWorld` steps run. Not
 *  version-gated, since shipped worlds carry the old lists under the current version. */
export function migrateItemRows(world: Raw): void {
  if (!Array.isArray(world.items)) return;
  const items = world.items.map((item) => (isRecord(item) ? migrateItem(item) : item));
  if (items.some((item, i) => item !== (world.items as unknown[])[i])) world.items = items;
}
