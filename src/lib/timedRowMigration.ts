/**
 * Timed After Use rows become Effects (Q15): each item's timed rows move into one Effect per duration, and the item
 * applies it. Raw JSON, in place, as the other `migrateWorld` steps run. Idempotent.
 */
import { i18n } from '@/i18n/instance';

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);

/** 32-bit FNV-1a of `text` from `seed`, as 8 hex digits. */
const fnv = (text: string, seed: number): string => {
  let hash = seed;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
};

/** The id of the Effect an item's timed rows of `hours` migrate to. Under 40 characters, so the bundled fingerprint
 *  reads it as an id, not as authored text. */
export const migratedEffectId = (itemId: string, hours: number): string => {
  const key = `${itemId}:${hours}`;
  return `effect-${fnv(key, 0x811c9dc5)}${fnv(key, 0x050c5d1f)}`;
};

/** Whole hours and the minutes left over, rounded to the minute. */
const hoursAndMinutes = (hours: number): { h: number; m: number } => {
  const total = Math.round(hours * 60);
  return { h: Math.floor(total / 60), m: total % 60 };
};

/* eslint-disable i18next/no-literal-string -- fixed English: migrated Effect names and the help prompt read it (Q7) */
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** "1 hour", "30 minutes", "1 hour 30 minutes", in fixed English. */
export function durationText(hours: number): string {
  const { h, m } = hoursAndMinutes(hours);
  return [h ? plural(h, 'hour') : '', m || !h ? plural(m, 'minute') : ''].filter(Boolean).join(' ');
}
/* eslint-enable i18next/no-literal-string */

/** {@link durationText} in the UI Language, for a screen. */
export function durationLabel(hours: number): string {
  const { h, m } = hoursAndMinutes(hours);
  const hoursText = i18n.t(($) => $.game.timedRowMigration.hours, { count: h });
  const minutesText = i18n.t(($) => $.game.timedRowMigration.minutes, { count: m });
  if (!h) return minutesText;
  return m ? i18n.t(($) => $.game.timedRowMigration.hoursAndMinutes, { hours: hoursText, minutes: minutesText }) : hoursText;
}

/** A row's story-time hours, when it is a timed After Use row. */
const timedHours = (row: Raw): number | null => {
  const duration = row.duration;
  return row.timing === 'used' && isRecord(duration) && duration.kind === 'time' && typeof duration.hours === 'number' && duration.hours > 0
    ? duration.hours : null;
};

interface Group { stat: Raw[]; trait: Raw[] }

/** One raw item with its timed After Use rows moved into new Effects, and every row's `duration` dropped. */
function migrateItem(item: Raw, taken: Set<string>): { item: Raw; effects: Raw[] } {
  if (typeof item.id !== 'string') return { item, effects: [] };
  const groups = new Map<number, Group>();
  let changed = false;
  const strip = (raw: unknown, kind: keyof Group): unknown[] => (Array.isArray(raw) ? raw : []).flatMap((row) => {
    if (!isRecord(row) || !('duration' in row)) return [row];
    changed = true;
    const { duration: _gone, ...rest } = row;
    const hours = timedHours(row);
    if (hours === null) return [rest];
    const group = groups.get(hours) ?? { stat: [], trait: [] };
    groups.set(hours, group);
    group[kind].push(rest);
    return [];
  });
  const statEffects = strip(item.statEffects, 'stat');
  const traitEffects = strip(item.traitEffects, 'trait');
  if (!changed) return { item, effects: [] };
  const name = typeof item.name === 'string' ? item.name : '';
  const effects: Raw[] = [];
  const applies: Raw[] = [];
  for (const hours of [...groups.keys()].sort((a, b) => a - b)) {
    const group = groups.get(hours)!;
    let id = migratedEffectId(item.id, hours);
    for (let n = 2; taken.has(id); n += 1) id = `${migratedEffectId(item.id, hours)}-${n}`;
    taken.add(id);
    effects.push({
      id, name: groups.size > 1 ? `${name} (${durationText(hours)})` : name, description: '', duration: { kind: 'time', hours },
      modifiers: [
        ...group.stat.map((row) => ({ id: row.id, kind: 'stat', statId: row.statId, facet: row.facet, amount: row.amount })),
        ...group.trait.map((row) => ({ id: row.id, kind: 'trait', traitId: row.traitId })),
      ],
    });
    applies.push({ id: `${id}-apply`, effectId: id });
  }
  const kept = Array.isArray(item.effectApplies) ? item.effectApplies : [];
  return {
    item: {
      ...item, ...(Array.isArray(item.statEffects) && { statEffects }), ...(Array.isArray(item.traitEffects) && { traitEffects }),
      ...(applies.length && { effectApplies: [...kept, ...applies] }),
    },
    effects,
  };
}

/** Moves every item's timed After Use rows into Effects and drops `duration` from item rows. In place, as the other
 *  `migrateWorld` steps run. Not version-gated, since shipped worlds carry timed rows under the current version. */
export function migrateTimedRows(world: Raw): void {
  if (!Array.isArray(world.items)) return;
  const effects = Array.isArray(world.effects) ? world.effects : [];
  const taken = new Set(effects.flatMap((effect) => (isRecord(effect) && typeof effect.id === 'string' ? [effect.id] : [])));
  const added: Raw[] = [];
  const items = world.items.map((item) => {
    if (!isRecord(item)) return item;
    const migrated = migrateItem(item, taken);
    added.push(...migrated.effects);
    return migrated.item;
  });
  if (items.some((item, i) => item !== (world.items as unknown[])[i])) world.items = items;
  if (added.length) world.effects = [...effects, ...added];
}
