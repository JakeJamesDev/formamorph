/** Authored Effects: parsing a world file's list, a new Effect, and the item rows that name one. */
import { randomUUID } from '@/lib/uuid';
import type { Effect, EffectStatRow, EffectTraitRow, Item, ItemEffectDuration, Script } from '@/types';

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const FACETS = new Set(['value', 'min', 'max', 'regen']);

/** A duration from untrusted input; anything unreadable reads as `fallback`. */
export function parseDuration(raw: unknown, fallback: ItemEffectDuration): ItemEffectDuration {
  if (!isRecord(raw)) return fallback;
  if (raw.kind === 'permanent') return { kind: 'permanent' };
  return raw.kind === 'time' && typeof raw.hours === 'number' && raw.hours > 0 ? { kind: 'time', hours: raw.hours } : fallback;
}

const parseStatRow = (raw: unknown): EffectStatRow[] =>
  (isRecord(raw) && typeof raw.id === 'string' && typeof raw.statId === 'string' && FACETS.has(raw.facet as string) && typeof raw.amount === 'number'
    ? [{ id: raw.id, statId: raw.statId, facet: raw.facet as EffectStatRow['facet'], amount: raw.amount }] : []);

const parseTraitRow = (raw: unknown): EffectTraitRow[] =>
  (isRecord(raw) && typeof raw.id === 'string' && typeof raw.traitId === 'string' ? [{ id: raw.id, traitId: raw.traitId }] : []);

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
    ...stackFields(value.stackMode, value.maxCopies),
    ...(value.hidden === true && { hidden: true }),
    ...withTags(listOf(value.tags).filter((tag): tag is string => typeof tag === 'string')),
    ...(value.tellNarrator === false && { tellNarrator: false as const }),
    ...scriptsField(listOf(value.scripts).flatMap(parseScript)),
  }];
});

const scriptsField = (scripts: Script[]): Pick<Effect, 'scripts'> => (scripts.length ? { scripts } : {});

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

/** `effects` with a copy of `id` right after it, named "(Copy)" and with fresh row ids; null for an unknown id. */
export function duplicateEffect(effects: readonly Effect[], id: string): { effects: Effect[]; newId: string } | null {
  const at = effects.findIndex((effect) => effect.id === id);
  if (at < 0) return null;
  const source = structuredClone(effects[at]);
  const fresh = <T extends { id: string }>(rows: T[]) => rows.map((row) => ({ ...row, id: randomUUID() }));
  const copy: Effect = {
    ...source, id: randomUUID(), name: `${source.name} (Copy)`, statRows: fresh(source.statRows), traitRows: fresh(source.traitRows),
  };
  return { effects: [...effects.slice(0, at + 1), copy, ...effects.slice(at + 1)], newId: copy.id };
}

/** `items` without the After Use rows that apply `effectId`; the same array when none did. */
export function withoutEffectApplies(items: Item[], effectId: string): Item[] {
  if (!items.some((item) => item.effectApplies?.some((row) => row.effectId === effectId))) return items;
  return items.map((item) => {
    if (!item.effectApplies?.some((row) => row.effectId === effectId)) return item;
    const { effectApplies, ...rest } = item;
    const kept = effectApplies.filter((row) => row.effectId !== effectId);
    return kept.length ? { ...rest, effectApplies: kept } : rest;
  });
}
