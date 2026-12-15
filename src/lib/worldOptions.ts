// World Options: setup switches that act through placeholder pins and stat rows, and never add text to the AI.

import type { ActionRef } from './actionList';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from './fixedEnglish';
import type {
  BooleanWorldOption, OptionStatRows, Placement, PlaceholderPin, PresetWorldOption, Trait, ValuedWorldOption, WorldOption, WorldOptionType, WorldOptionValueOf, WorldOptionValues,
} from '@/types';

/** The value ids a boolean Option's pin lists sit under. */
// eslint-disable-next-line no-restricted-syntax -- option value id
export const BOOLEAN_ON = 'on';
// eslint-disable-next-line no-restricted-syntax -- option value id
export const BOOLEAN_OFF = 'off';

export const NO_WORLD_OPTION_VALUES: WorldOptionValues = {};

/** Whether `option` is a Preset, which stores no value. */
export const isPreset = (option: WorldOption): option is PresetWorldOption => option.type === 'preset';

/** The Options that hold a value: every one but the Presets, in Options-tab order. */
export const valuedOptions = (options: readonly WorldOption[] | undefined): ValuedWorldOption[] =>
  (options ?? []).filter((o): o is ValuedWorldOption => !isPreset(o));

/** The Options a world file holds, or none. */
export const parseWorldOptions = (raw: unknown): WorldOption[] =>
  (Array.isArray(raw) ? raw.filter((o): o is WorldOption => !!o && typeof o === 'object' && typeof o.id === 'string') : []);

/** A number Option's step: a whole number of at least 1. */
export const optionStep = (option: { step?: number }) => (option.step && option.step > 0 ? Math.round(option.step) : 1);

/** A number Option's bounds, low first, whichever way the author typed them. */
export const optionRange = (option: { min: number; max: number }): { lo: number; hi: number } =>
  ({ lo: Math.min(option.min, option.max), hi: Math.max(option.min, option.max) });

/** The value id a choice starts on: its default when that names a value, else its first. */
export const choiceDefault = (values: readonly { id: string }[], defaultId: string): string =>
  (values.some((v) => v.id === defaultId) ? defaultId : values[0]?.id ?? '');

/** `n` as a number Option holds it: a whole number on the step grid from `min`, inside `min`–`max`. */
export function snapNumber(option: { min: number; max: number; step?: number }, n: number): number {
  const { lo, hi } = optionRange(option);
  if (!Number.isFinite(n)) return lo;
  const step = optionStep(option);
  const snapped = lo + Math.round((n - lo) / step) * step;
  return Math.min(Math.max(snapped, lo), hi);
}

/** The value a new game starts an Option on. A choice whose default names no value falls to its first. */
export function optionDefault(option: ValuedWorldOption): WorldOptionValueOf {
  switch (option.type) {
    case 'choice': return choiceDefault(option.values, option.default);
    case 'boolean': return option.default;
    case 'number': return snapNumber(option, option.default);
  }
}

/** Whether `value` is one the Option accepts as it stands. A Preset accepts none. */
export function acceptsValue(option: WorldOption, value: unknown): value is WorldOptionValueOf {
  switch (option.type) {
    case 'preset': return false;
    case 'choice': return typeof value === 'string' && option.values.some((v) => v.id === value);
    case 'boolean': return typeof value === 'boolean';
    case 'number': {
      const { lo, hi } = optionRange(option);
      return typeof value === 'number' && Number.isInteger(value) && value >= lo && value <= hi;
    }
  }
}

/** The value a playthrough reads for an Option: its own, else the default. */
export const optionValue = (option: ValuedWorldOption, values: WorldOptionValues | undefined): WorldOptionValueOf => {
  const held = values?.[option.id];
  return acceptsValue(option, held) ? held : optionDefault(option);
};

/** `values` with each write laid on in order, the later write to an Option winning. The same record with none. */
export function withOptionWrites(values: WorldOptionValues | undefined, writes: readonly { id: string; value: WorldOptionValueOf }[] | undefined): WorldOptionValues {
  if (!writes?.length) return values ?? NO_WORLD_OPTION_VALUES;
  return { ...values, ...Object.fromEntries(writes.map((write) => [write.id, write.value])) };
}

/** The pins one Option value lays: under `valueId`, the choice value's id or a boolean's on/off. */
export interface OptionPins {
  optionId: string;
  valueId: string;
  pins: readonly PlaceholderPin[];
}

/** The pin lists the Options' current values lay, in Options-tab order. A number Option lays none. */
export function optionPinLists(options: readonly WorldOption[] | undefined, values?: WorldOptionValues): OptionPins[] {
  const out: OptionPins[] = [];
  for (const option of valuedOptions(options)) {
    const value = optionValue(option, values);
    if (option.type === 'choice') {
      const picked = option.values.find((v) => v.id === value);
      if (picked?.placeholderPins?.length) out.push({ optionId: option.id, valueId: picked.id, pins: picked.placeholderPins });
    } else if (option.type === 'boolean') {
      const pins = value ? option.onPins : option.offPins;
      if (pins?.length) out.push({ optionId: option.id, valueId: value ? BOOLEAN_ON : BOOLEAN_OFF, pins });
    }
  }
  return out;
}

/** The Starting Item Instances the Options' current values add, in Options-tab order. */
export function optionPlacements(options: readonly WorldOption[] | undefined, values?: WorldOptionValues): Placement[] {
  return valuedOptions(options).flatMap((option) => {
    const value = optionValue(option, values);
    if (option.type === 'choice') return option.values.find((v) => v.id === value)?.placements ?? [];
    if (option.type === 'boolean') return (value ? option.onPlacements : option.offPlacements) ?? [];
    return [];
  });
}

/** `options` with every value's placement list passed through `edit`; an Option it leaves alone stays the same object. */
export function withOptionPlacements(options: WorldOption[], edit: (placements: Placement[]) => Placement[]): WorldOption[] {
  const fix = (list: Placement[] | undefined) => {
    if (!list) return list;
    const next = edit(list);
    return next.length === list.length && next.every((p, i) => p === list[i]) ? list : next.length ? next : undefined;
  };
  return options.map((option) => {
    if (option.type === 'choice') {
      const values = option.values.map((v) => { const placements = fix(v.placements); return placements === v.placements ? v : { ...v, placements }; });
      return values.every((v, i) => v === option.values[i]) ? option : { ...option, values };
    }
    if (option.type !== 'boolean') return option;
    const onPlacements = fix(option.onPlacements);
    const offPlacements = fix(option.offPlacements);
    return onPlacements === option.onPlacements && offPlacements === option.offPlacements ? option : { ...option, onPlacements, offPlacements };
  });
}

/** The stat rows one Option value lays: under `valueId`, as {@link OptionPins}. */
export interface OptionRows extends Required<OptionStatRows> {
  optionId: string;
  valueId: string;
}

/** The stat rows the Options' current values lay, in Options-tab order, hidden Options included. A number Option
 *  lays none, and a value with no rows is left out. */
export function optionStatRowLists(options: readonly WorldOption[] | undefined, values?: WorldOptionValues): OptionRows[] {
  const out: OptionRows[] = [];
  for (const option of valuedOptions(options)) {
    const value = optionValue(option, values);
    let rows: OptionStatRows | undefined;
    let valueId = String(value);
    if (option.type === 'choice') rows = option.values.find((v) => v.id === value);
    else if (option.type === 'boolean') {
      rows = booleanRows(option, value === true);
      valueId = value ? BOOLEAN_ON : BOOLEAN_OFF;
    }
    const modifiers = rows?.modifiers ?? [];
    if (modifiers.length) out.push({ optionId: option.id, valueId, modifiers });
  }
  return out;
}

/** A world's Options and the values in force. Absent values = each Option's default. */
export interface OptionStatWorld {
  options?: readonly WorldOption[];
  optionValues?: WorldOptionValues;
}

/** The id prefix of an Option value's stat source, which no authored trait carries. */
// eslint-disable-next-line no-restricted-syntax -- source id prefix
const OPTION_SOURCE = 'option:';

/** The Option id an Option value's stat source id names, or null for any other id. */
export const optionOfSource = (id: string): string | null => (id.startsWith(OPTION_SOURCE) ? id.slice(OPTION_SOURCE.length).split(':')[0] : null);

/** An Option's rows that move `ownerId`'s stats (undefined = the global stats), with the owner field dropped. */
const ownerOptionRows = <R extends { ownerId?: string }>(rows: readonly R[], ownerId: string | undefined): Omit<R, 'ownerId'>[] =>
  rows.filter((row) => row.ownerId === ownerId).map(({ ownerId: _owner, ...row }) => row);

/** Each current Option value's stat rows on one scope as one stat source, in Options-tab order: the global stats,
 *  or with `ownerId` that entity's own stats. Only the stat sets read it, never a trait list. */
export function optionStatTraits(world: OptionStatWorld, ownerId?: string): Trait[] {
  return optionStatRowLists(world.options, world.optionValues).flatMap(({ optionId, valueId, modifiers }) => {
    const rows = ownerOptionRows(modifiers, ownerId);
    return rows.length ? [{ id: `${OPTION_SOURCE}${optionId}:${valueId}`, name: '', modifiers: rows }] : [];
  });
}

/** A boolean Option's rows for one state, as the Options panel edits them. */
export const booleanRows = (option: BooleanWorldOption, on: boolean): OptionStatRows => (on
  ? { modifiers: option.onModifiers }
  : { modifiers: option.offModifiers });

/** `option` with one state's rows replaced. */
export const withBooleanRows = (option: BooleanWorldOption, on: boolean, rows: OptionStatRows): BooleanWorldOption => (on
  ? { ...option, onModifiers: rows.modifiers }
  : { ...option, offModifiers: rows.modifiers });

/** The Options the player sees at new game. A Preset always shows there. */
export const shownOptions = (options: readonly WorldOption[] | undefined): WorldOption[] =>
  (options ?? []).filter((o) => isPreset(o) || o.shownToPlayer);

/** The shown Options that hold a value: those a Preset row can set. */
export const shownValuedOptions = (options: readonly WorldOption[] | undefined): ValuedWorldOption[] =>
  valuedOptions(options).filter((o) => o.shownToPlayer);

/** The Options the in-game tab lists: shown to the player and flagged for change during play (Q26). */
export const midGameOptions = (options: readonly WorldOption[] | undefined): ValuedWorldOption[] =>
  shownValuedOptions(options).filter((o) => o.midGame);

/** `value` of `option` as an id and a display name, for a Listed Action's facts. */
export function optionValueRef(option: ValuedWorldOption, value: WorldOptionValueOf): ActionRef {
  switch (option.type) {
    case 'choice': return { id: String(value), name: option.values.find((v) => v.id === value)?.name ?? String(value) };
    // The facts' names stay English: the Listed Action facts can reach the AI. Screens read `booleanValueLabel`.
    case 'boolean': return value ? { id: BOOLEAN_ON, name: fixedEnglish('On') } : { id: BOOLEAN_OFF, name: fixedEnglish('Off') };
    case 'number': return { id: String(value), name: String(value) };
  }
}

/** The value `optionValueRef` named by `id`; null when `option` no longer accepts it. */
export function optionValueOfRef(option: ValuedWorldOption, id: string): WorldOptionValueOf | null {
  if (option.type === 'boolean') return id === BOOLEAN_ON || id === BOOLEAN_OFF ? id === BOOLEAN_ON : null;
  const value = option.type === 'number' ? Number(id) : id;
  return acceptsValue(option, value) ? value : null;
}

/** A Boolean Option value's id as a screen shows it, or undefined for any other id. */
export function booleanValueLabel(id: string): string | undefined {
  if (id === BOOLEAN_ON) return i18n.t(($) => $.game.worldOptions.on);
  if (id === BOOLEAN_OFF) return i18n.t(($) => $.game.worldOptions.off);
  return undefined;
}

/** A new Option of `type`: shown, set at new game only. `newId` mints a choice's or a Preset's first values. */
export function blankOption(type: WorldOptionType, id: string, name: string, newId: () => string): WorldOption {
  const base = { id, name, shownToPlayer: true, midGame: false };
  switch (type) {
    case 'preset': {
      const values = [1, 2].map((n) => ({ id: newId(), name: i18n.t(($) => $.game.worldOptions.valueName, { n }), description: '', rows: [] }));
      return { id, name, type, mode: 'snapshot', values };
    }
    case 'choice': {
      const values = [1, 2].map((n) => ({ id: newId(), name: i18n.t(($) => $.game.worldOptions.valueName, { n }) }));
      return { ...base, type, values, default: values[0].id };
    }
    case 'boolean': return { ...base, type, default: false };
    case 'number': return { ...base, type, min: 0, max: 10, default: 0 };
  }
}

/** The Option switched to `type`, keeping what every type shares. The type's own fields start blank. */
export function withOptionType(option: WorldOption, type: WorldOptionType, newId: () => string): WorldOption {
  if (option.type === type) return option;
  const { id, name, playerDescription } = option;
  const next = { ...blankOption(type, id, name, newId), ...(playerDescription ? { playerDescription } : {}) };
  if (isPreset(next) || isPreset(option)) return next;
  return { ...next, shownToPlayer: option.shownToPlayer, midGame: option.midGame };
}

/** `options` with `activeId` moved to where `overId` stands. The same list when either is missing. */
export function reorderOptions(options: readonly WorldOption[], activeId: string, overId: string): readonly WorldOption[] {
  const from = options.findIndex((o) => o.id === activeId);
  const to = options.findIndex((o) => o.id === overId);
  if (from < 0 || to < 0 || from === to) return options;
  const next = [...options];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
