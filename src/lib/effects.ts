/** Authored Effects: parsing a world file's list, a new Effect, and the item rows that name one. */
import { i18n } from '@/i18n/instance';
import { grantRows } from '@/lib/grantRows';
import { rowRegenUnit } from '@/lib/regenUnits';
import { randomUUID } from '@/lib/uuid';
import type {
  BodyModifierRow, Effect, EffectRow, Item, ItemEffectDuration, Script, StatModifierRow, Trait, TraitModifierRow, TraitRow, UntimedRow,
} from '@/types';

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
// eslint-disable-next-line no-restricted-syntax -- stat facet ids
const FACETS = new Set(['value', 'min', 'max', 'regen']);

/** A duration from untrusted input; anything unreadable reads as `fallback`. */
export function parseDuration<T extends ItemEffectDuration | undefined>(raw: unknown, fallback: T): ItemEffectDuration | T {
  if (!isRecord(raw)) return fallback;
  if (raw.kind === 'permanent') return { kind: 'permanent' };
  if (raw.kind === 'instant') return { kind: 'instant' };
  return raw.kind === 'time' && typeof raw.hours === 'number' && raw.hours > 0 ? { kind: 'time', hours: raw.hours } : fallback;
}

/** One Effect row by kind; a kind an Effect can't hold is dropped. A Body pick that is neither None nor a Body id
 *  leaves the row blank. */
const parseRow = (raw: unknown): EffectRow[] => {
  if (!isRecord(raw) || typeof raw.id !== 'string') return [];
  const { id } = raw;
  if (raw.kind === 'stat') {
    return typeof raw.statId === 'string' && FACETS.has(raw.facet as string) && typeof raw.amount === 'number'
      ? [{ id, kind: 'stat', statId: raw.statId, facet: raw.facet as StatModifierRow['facet'], amount: raw.amount, ...rowRegenUnit(raw) }] : [];
  }
  if (raw.kind === 'trait') return typeof raw.traitId === 'string' ? [{ id, kind: 'trait', traitId: raw.traitId }] : [];
  if (raw.kind === 'skill') return typeof raw.skillId === 'string' ? [{ id, kind: 'skill', skillId: raw.skillId }] : [];
  if (raw.kind !== 'body') return [];
  const pick = isRecord(raw.pick) && (raw.pick.kind === 'none' ? { kind: 'none' as const }
    : raw.pick.kind === 'body' && typeof raw.pick.id === 'string' ? { kind: 'body' as const, id: raw.pick.id } : undefined);
  return [{ id, kind: 'body', ...(pick && { pick }) }];
};

/** An Effect's rows, in order, with only the first Body row. */
const parseRows = (raw: unknown): EffectRow[] => {
  const rows = listOf(raw).flatMap(parseRow);
  const body = rows.find((row) => row.kind === 'body');
  return rows.filter((row) => row.kind !== 'body' || row === body);
};

/** A script of the one timing its holder runs, from untrusted input; anything else is dropped. */
export const parseTimedScript = (raw: unknown, timing: Script['timing']): Script[] =>
  (isRecord(raw) && typeof raw.id === 'string' && raw.timing === timing && typeof raw.code === 'string' ? [{
    id: raw.id, timing, code: raw.code,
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
    modifiers: parseRows(value.modifiers),
    ...stackFields(value.stackMode, value.maxCopies),
    ...(value.perSource === true && { perSource: true as const }),
    ...(value.hidden === true && { hidden: true }),
    ...withTags(listOf(value.tags).filter((tag): tag is string => typeof tag === 'string')),
    ...(value.tellNarrator === false && { tellNarrator: false as const }),
    ...scriptsField(listOf(value.scripts).flatMap((script) => parseTimedScript(script, 'eachTurn'))),
    ...(typeof value.groupId === 'string' && { groupId: value.groupId }),
    ...(typeof value.order === 'number' && { order: value.order }),
  }];
});

const scriptsField = (scripts: Script[]): Pick<Effect, 'scripts'> => (scripts.length ? { scripts } : {});

type EffectRows = Pick<Effect, 'modifiers'> | undefined;

/** An Effect's stat rows. */
export const effectStatRows = (effect: EffectRows): UntimedRow<StatModifierRow>[] =>
  (effect?.modifiers ?? []).filter((row): row is UntimedRow<StatModifierRow> => row.kind === 'stat');

/** An Effect's trait rows that name a trait. */
export const effectTraitRows = (effect: EffectRows): UntimedRow<TraitModifierRow>[] =>
  (effect?.modifiers ?? []).filter((row): row is UntimedRow<TraitModifierRow> => row.kind === 'trait' && !!row.traitId);

/** An Effect's Body row. */
export const effectBodyRow = (effect: EffectRows): UntimedRow<BodyModifierRow> | undefined =>
  effect?.modifiers.find((row): row is UntimedRow<BodyModifierRow> => row.kind === 'body');

/** The ids of the Skills an Effect grants. */
export const effectSkillIds = (effect: EffectRows): string[] =>
  grantRows(effect?.modifiers).map((row) => row.skillId);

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
export const blankEffect = (name?: string): Effect =>
  ({ id: randomUUID(), name: name ?? i18n.t(($) => $.game.effects.newEffect), description: '', duration: NEW_EFFECT_DURATION, modifiers: [] });

/** An Effect copy with fresh row ids, so its rows never share an id with its source's. */
export const remintEffectCopy = (effect: Effect): Effect =>
  ({ ...effect, modifiers: effect.modifiers.map((row) => ({ ...row, id: randomUUID() })) });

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
