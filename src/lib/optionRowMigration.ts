/**
 * An Option value's Stat Changes become its Modifier rows: a Starting change a value row, a min, max or regen change
 * the same facet. The owner stays; `interval`, `target` and a change with no type, which moved nothing, go. Raw JSON.
 * Idempotent. A row's id is its Option's id, its value's id or state, and its place.
 */
import { statChangeRows } from './traitRowMigration';
import { BOOLEAN_OFF, BOOLEAN_ON } from './worldOptions';

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);

/** `raw` with its `from` Stat Changes moved into its `to` rows; the same record when it has none. An empty list goes. */
function migrateList(raw: Raw, from: string, to: string, idPrefix: string): Raw {
  if (!(from in raw)) return raw;
  const { [from]: changes, [to]: held, ...rest } = raw;
  const rows = [
    ...(Array.isArray(held) ? held : []),
    ...statChangeRows(changes, idPrefix, ({ ownerId }) => (typeof ownerId === 'string' && ownerId ? { ownerId } : {})),
  ];
  return rows.length ? { ...rest, [to]: rows } : rest;
}

function migrateOption(option: unknown): unknown {
  if (!isRecord(option)) return option;
  const on = migrateList(option, 'onStatChanges', 'onModifiers', `${option.id}:${BOOLEAN_ON}`);
  const out = migrateList(on, 'offStatChanges', 'offModifiers', `${option.id}:${BOOLEAN_OFF}`);
  if (!Array.isArray(out.values)) return out;
  // eslint-disable-next-line i18next/no-literal-string -- stored field names and an id, not text
  return { ...out, values: out.values.map((value) => (isRecord(value) ? migrateList(value, 'statChanges', 'modifiers', `${option.id}:${value.id}`) : value)) };
}

/** Every Option's Stat Changes as Modifier rows. In place, as the other `migrateWorld` steps run. Not version-gated,
 *  since shipped worlds carry Stat Changes under the current version. */
export function migrateOptionRows(world: Raw): void {
  if (Array.isArray(world.options)) world.options = world.options.map(migrateOption);
}
