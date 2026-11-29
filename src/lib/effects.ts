/** Authored Effects: parsing a world file's list, a new Effect, and the item rows that name one. */
import { randomUUID } from '@/lib/uuid';
import type { Effect, EffectStatRow, EffectTraitRow, Item, ItemEffectDuration } from '@/types';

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
    ...(value.hidden === true && { hidden: true }),
  }];
});

/** A new, empty Effect. */
export const blankEffect = (name = 'New Effect'): Effect =>
  ({ id: randomUUID(), name, description: '', duration: NEW_EFFECT_DURATION, statRows: [], traitRows: [] });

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
