/** Authored Effects: parsing a world file's list, a new Effect, and the item rows that name one. */
import { randomUUID } from '@/lib/uuid';
import type { Effect, EffectBodyRow, EffectStatRow, EffectTraitRow, Item, ItemEffectDuration, Script, Trait, TraitRow } from '@/types';

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const FACETS = new Set(['value', 'min', 'max', 'regen']);

/** A duration from untrusted input; anything unreadable reads as `fallback`. */
export function parseDuration(raw: unknown, fallback: ItemEffectDuration): ItemEffectDuration {
  if (!isRecord(raw)) return fallback;
  if (raw.kind === 'permanent') return { kind: 'permanent' };
  if (raw.kind === 'instant') return { kind: 'instant' };
  return raw.kind === 'time' && typeof raw.hours === 'number' && raw.hours > 0 ? { kind: 'time', hours: raw.hours } : fallback;
}

const parseStatRow = (raw: unknown): EffectStatRow[] =>
  (isRecord(raw) && typeof raw.id === 'string' && typeof raw.statId === 'string' && FACETS.has(raw.facet as string) && typeof raw.amount === 'number'
    ? [{ id: raw.id, statId: raw.statId, facet: raw.facet as EffectStatRow['facet'], amount: raw.amount }] : []);

const parseTraitRow = (raw: unknown): EffectTraitRow[] =>
  (isRecord(raw) && typeof raw.id === 'string' && typeof raw.traitId === 'string' ? [{ id: raw.id, traitId: raw.traitId }] : []);

/** An Effect's Body row; a pick that is neither None nor a Body id leaves it blank. */
const parseBodyRow = (raw: unknown): EffectBodyRow[] => {
  if (!isRecord(raw) || typeof raw.id !== 'string') return [];
  const pick = isRecord(raw.pick) && (raw.pick.kind === 'none' ? { kind: 'none' as const }
    : raw.pick.kind === 'body' && typeof raw.pick.id === 'string' ? { kind: 'body' as const, id: raw.pick.id } : undefined);
  return [{ id: raw.id, ...(pick && { pick }) }];
};

/** An Effect's Each Turn script from untrusted input; anything else is dropped. */
const parseScript = (raw: unknown): Script[] =>
  (isRecord(raw) && typeof raw.id === 'string' && raw.timing === 'eachTurn' && typeof raw.code === 'string' ? [{
    id: raw.id, timing: 'eachTurn', code: raw.code,
    ...(typeof raw.name === 'string' && { name: raw.name }), ...(typeof raw.order === 'number' && Number.isFinite(raw.order) && { order: raw.order }),
  }] : []);

/** The stored stack fields: Refresh stores nothing, and only Stack keeps a cap, a whole number of 1 or more. */
export function stackFields(mode: unknown, maxCopies?: unknown): Pick<Effect, 'stackMode' | 'maxCopies'> {
  if (mode === 'extend') return { stackMode: 'extend' };
  if (mode !== 'stack') return {};
  return { stackMode: 'stack', ...(typeof maxCopies === 'number' && Number.isInteger(maxCopies) && maxCopies >= 1 && { maxCopies }) };
}

/** The duration a new Effect takes. */
export const NEW_EFFECT_DURATION: ItemEffectDuration = { kind: 'time', hours: 1 };

/** A world file's Effects, in order. A record without an id is dropped; its other fields read their defaults. */
export const parseEffects = (raw: unknown): Effect[] => listOf(raw).flatMap((value) => {
  if (!isRecord(value) || typeof value.id !== 'string') return [];
  return [{
    id: value.id,
    name: typeof value.name === 'string' ? value.name : '',
    description: typeof value.description === 'string' ? value.description : '',
    duration: parseDuration(value.duration, NEW_EFFECT_DURATION),
    statRows: listOf(value.statRows).flatMap(parseStatRow),
    traitRows: listOf(value.traitRows).flatMap(parseTraitRow),
    ...bodyRowsField(listOf(value.bodyRows).flatMap(parseBodyRow).slice(0, 1)),
    ...stackFields(value.stackMode, value.maxCopies),
    ...(value.perSource === true && { perSource: true as const }),
    ...(value.hidden === true && { hidden: true }),
    ...withTags(listOf(value.tags).filter((tag): tag is string => typeof tag === 'string')),
    ...(value.tellNarrator === false && { tellNarrator: false as const }),
    ...scriptsField(listOf(value.scripts).flatMap(parseScript)),
    ...(typeof value.groupId === 'string' && { groupId: value.groupId }),
    ...(typeof value.order === 'number' && { order: value.order }),
  }];
});

const scriptsField = (scripts: Script[]): Pick<Effect, 'scripts'> => (scripts.length ? { scripts } : {});
const bodyRowsField = (bodyRows: EffectBodyRow[]): Pick<Effect, 'bodyRows'> => (bodyRows.length ? { bodyRows } : {});

/** `{ tags }` with each tag trimmed, blanks and repeats dropped; empty when none is left. */
export function withTags(tags: readonly string[]): { tags?: string[] } {
  const kept = new Map<string, string>();
  for (const tag of tags.map((one) => one.trim())) if (tag && !kept.has(tagKey(tag))) kept.set(tagKey(tag), tag);
  return kept.size ? { tags: [...kept.values()] } : {};
}

/** The form two tags compare in: trimmed, case folded. */
export const tagKey = (tag: string): string => tag.trim().toLowerCase();

/** Whether `effect` carries `tag`. */
export function hasTag(effect: Pick<Effect, 'tags'>, tag: string): boolean {
  const key = tagKey(tag);
  return !!key && (effect.tags ?? []).some((own) => tagKey(own) === key);
}

/** A new, empty Effect. */
export const blankEffect = (name = 'New Effect'): Effect =>
  ({ id: randomUUID(), name, description: '', duration: NEW_EFFECT_DURATION, statRows: [], traitRows: [] });

/** An Effect copy with fresh row ids, so its rows never share an id with its source's. */
export function remintEffectCopy(effect: Effect): Effect {
  const fresh = <T extends { id: string }>(rows: T[]) => rows.map((row) => ({ ...row, id: randomUUID() }));
  return {
    ...effect, statRows: fresh(effect.statRows), traitRows: fresh(effect.traitRows), ...(effect.bodyRows && { bodyRows: fresh(effect.bodyRows) }),
  };
}

/** `traits`, and each entity's own traits, without the Apply Effect rows that apply `effectId`; the same array when none did. */
export function withoutTraitEffectApplies<T extends { modifiers: readonly TraitRow[] }>(traits: T[], effectId: string): T[] {
  const applies = (row: TraitRow) => row.kind === 'effect' && row.effectId === effectId;
  if (!traits.some((trait) => trait.modifiers.some(applies))) return traits;
  return traits.map((trait) => (trait.modifiers.some(applies) ? { ...trait, modifiers: trait.modifiers.filter((row) => !applies(row)) } : trait));
}

/** `entities` whose own traits apply `effectId` without those rows; the same array when none did. */
export function withoutEntityEffectApplies<E extends { traits?: Trait[] }>(entities: E[], effectId: string): E[] {
  const next = entities.map((entity) => {
    const traits = entity.traits && withoutTraitEffectApplies(entity.traits, effectId);
    return traits === entity.traits ? entity : { ...entity, traits };
  });
  return next.some((entity, i) => entity !== entities[i]) ? next : entities;
}

/** `items` without the Apply Effect rows that apply `effectId`; the same array when none did. */
export function withoutEffectApplies(items: Item[], effectId: string): Item[] {
  const applies = (row: Item['modifiers'][number]) => row.kind === 'effect' && row.effectId === effectId;
  if (!items.some((item) => item.modifiers.some(applies))) return items;
  return items.map((item) => (item.modifiers.some(applies) ? { ...item, modifiers: item.modifiers.filter((row) => !applies(row)) } : item));
}
