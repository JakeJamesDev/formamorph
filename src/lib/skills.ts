/** Authored Skills: parsing a world file's list, a new Skill, and the rows and lists that name an Effect or a Skill. */
import { i18n } from '@/i18n/instance';
import { parseDuration, parseTimedScript } from '@/lib/effects';
import { grantsSkill } from '@/lib/grantRows';
import { directedAmount, signedAmount, STAT_TERM_DIRECTIONS, STAT_TERM_PARTS, STAT_TERM_SIDES } from '@/lib/statTerms';
import { randomUUID } from '@/lib/uuid';
import type {
  Entity, ItemEffectDuration, ModifierRow, PowerScale, Skill, SkillCost, SkillEffectRow, SkillRemovePick, SkillRow, SkillStatRow, SkillTargetKind,
  SkillWhere, StatTerm, Trait, TraitLink, Requirement, TraitRow,
} from '@/types';

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* eslint-disable no-restricted-syntax -- target, Where and facet ids */
/** The target kinds, in the order the editor lists them. */
export const SKILL_TARGETS = ['self', 'one', 'allies', 'enemies', 'everyone'] as const satisfies readonly SkillTargetKind[];
/** The Where choices, in the order the editor lists them. */
export const SKILL_WHERES = ['both', 'combat', 'outOfCombat'] as const satisfies readonly SkillWhere[];
/** The stat facets a result row can change. */
export const SKILL_FACETS = ['value', 'max'] as const satisfies readonly SkillStatRow['facet'][];
/** The target a new Skill takes, and one whose target can't be read. */
export const DEFAULT_SKILL_TARGET: SkillTargetKind = 'one';

/** Whether one use can reach more than one target. */
export const reachesManyTargets = (target: SkillTargetKind): boolean => target === 'allies' || target === 'enemies' || target === 'everyone';
/* eslint-enable no-restricted-syntax */

const oneOf = <T extends string>(choices: readonly T[], value: unknown): T | undefined => choices.find((choice) => choice === value);

const parseTerm = (raw: unknown): StatTerm[] => {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.statId !== 'string' || !isNumber(raw.multiplier)) return [];
  const of = oneOf(STAT_TERM_SIDES, raw.of);
  const part = oneOf(STAT_TERM_PARTS, raw.part);
  return of && part ? [{ id: raw.id, of, statId: raw.statId, part, multiplier: raw.multiplier }] : [];
};

const scaleRecord = (raw: unknown): Record<string, unknown> | undefined => (isRecord(raw) && !Array.isArray(raw) ? raw : undefined);

/** A scale's terms and limits, each unusable one dropped. */
function parseScale(raw: Record<string, unknown>): PowerScale {
  const atLeast = isNumber(raw.atLeast) && raw.atLeast >= 0 ? raw.atLeast : undefined;
  const atMost = isNumber(raw.atMost) && raw.atMost > 0 && raw.atMost >= (atLeast ?? 0) ? raw.atMost : undefined;
  return { terms: listOf(raw.terms).flatMap(parseTerm), ...(atLeast !== undefined && { atLeast }), ...(atMost !== undefined && { atMost }) };
}

/** A stat row's amount and scale. With no readable term, the base becomes a plain amount. */
function amountFields(amount: number, rawScale: unknown): Pick<SkillStatRow, 'amount' | 'scale'> {
  const raw = scaleRecord(rawScale);
  if (!raw) return { amount };
  const known = oneOf(STAT_TERM_DIRECTIONS, raw.direction);
  const { direction, base } = known ? { direction: known, base: amount } : directedAmount(amount);
  const scale = parseScale(raw);
  if (!scale.terms.length) return { amount: signedAmount(direction, Math.max(0, base)) };
  return { amount: base, scale: { ...scale, direction, ...(raw.round === false && { round: false }) } };
}

/** An Apply Effect row's power and scale. Null for a base with no readable term and no plain form: it never becomes full power. */
function powerFields(rawPower: unknown, rawScale: unknown): Pick<SkillEffectRow, 'power' | 'scale'> | null {
  const base = isNumber(rawPower) ? { power: rawPower } : {};
  const usable = base.power === undefined || base.power > 0;
  const raw = scaleRecord(rawScale);
  if (!raw) return usable ? base : {};
  const scale = parseScale(raw);
  if (scale.terms.length) return { ...base, scale };
  return usable ? base : null;
}

function parsePick(raw: unknown): SkillRemovePick | undefined {
  if (!isRecord(raw)) return undefined;
  if (raw.kind === 'effect' && typeof raw.effectId === 'string') return { kind: 'effect', effectId: raw.effectId };
  return raw.kind === 'tag' && typeof raw.tag === 'string' ? { kind: 'tag', tag: raw.tag } : undefined;
}

const INSTANT: ItemEffectDuration = { kind: 'instant' };

/** Whom a row acts on, stored only for the user. */
const onUser: Pick<SkillRow, 'on'> = { on: 'user' };

/** One result row by kind. A kind a Skill can't hold is dropped, and so is a stat row that lasts. */
const parseRow = (raw: unknown): SkillRow[] => {
  if (!isRecord(raw) || typeof raw.id !== 'string') return [];
  const base = { id: raw.id, ...(raw.on === 'user' && onUser) };
  if (raw.kind === 'stat') {
    const facet = oneOf(SKILL_FACETS, raw.facet);
    return typeof raw.statId === 'string' && facet && isNumber(raw.amount) && parseDuration(raw.duration, INSTANT).kind === 'instant'
      ? [{ ...base, kind: 'stat', statId: raw.statId, facet, ...amountFields(raw.amount, raw.scale) }] : [];
  }
  if (raw.kind === 'effect') {
    const duration = parseDuration(raw.duration, undefined);
    const power = powerFields(raw.power, raw.scale);
    return typeof raw.effectId === 'string' && power ? [{ ...base, kind: 'effect', effectId: raw.effectId, ...(duration && { duration }), ...power }] : [];
  }
  const pick = raw.kind === 'removeEffects' ? parsePick(raw.pick) : undefined;
  return pick ? [{ ...base, kind: 'removeEffects', pick }] : [];
};

const parseCost = (raw: unknown): SkillCost | undefined =>
  (isRecord(raw) && typeof raw.statId === 'string' && isNumber(raw.amount) && raw.amount > 0 ? { statId: raw.statId, amount: raw.amount } : undefined);

const parseRequires = (raw: unknown): Requirement[] =>
  // Conditions inside a Requirement are read as they are, as an item's Equip Requirements are.
  listOf(raw).filter((row): row is Requirement & Record<string, unknown> => isRecord(row) && Array.isArray(row.all));

/** The stored success chance: a percent under 100. Always hits stores nothing. */
export const chanceField = (chance: unknown): Pick<Skill, 'successChance'> =>
  (isNumber(chance) && chance < 100 ? { successChance: Math.max(0, chance) } : {});

/** The stored Where. Both stores nothing. */
export const whereField = (raw: unknown): Pick<Skill, 'where'> => {
  const where = oneOf(SKILL_WHERES, raw);
  return where && where !== 'both' ? { where } : {};
};

/** A world file's Skills, in order. A record without an id is dropped; its other fields read their defaults. */
export const parseSkills = (raw: unknown): Skill[] => listOf(raw).flatMap((value) => {
  if (!isRecord(value) || typeof value.id !== 'string') return [];
  const cost = parseCost(value.cost);
  const requires = parseRequires(value.requires);
  const scripts = listOf(value.scripts).flatMap((script) => parseTimedScript(script, 'used'));
  return [{
    id: value.id,
    name: typeof value.name === 'string' ? value.name : '',
    description: typeof value.description === 'string' ? value.description : '',
    ...(typeof value.aiDescription === 'string' && value.aiDescription && { aiDescription: value.aiDescription }),
    ...(cost && { cost }),
    ...(isNumber(value.cooldown) && value.cooldown > 0 && { cooldown: value.cooldown }),
    ...(requires.length > 0 && { requires }),
    target: oneOf(SKILL_TARGETS, value.target) ?? DEFAULT_SKILL_TARGET,
    ...whereField(value.where),
    ...chanceField(value.successChance),
    rows: listOf(value.rows).flatMap(parseRow),
    ...(scripts.length > 0 && { scripts }),
    ...(typeof value.groupId === 'string' && { groupId: value.groupId }),
    ...(isNumber(value.order) && { order: value.order }),
  }];
});

/** An entity's Skill ids from untrusted input: each id once, in order. */
export const parseSkillIds = (raw: unknown): string[] =>
  [...new Set(listOf(raw).filter((id): id is string => typeof id === 'string' && !!id))];

/** `{ skills }` as an entity stores it; empty when it has none. */
export const skillIdsField = (ids: string[]): { skills?: string[] } => (ids.length ? { skills: ids } : {});

/** `entity` with a readable Skill list, from a world file. */
export const parseEntitySkills = (entity: Entity): Entity => {
  if (entity.skills === undefined) return entity;
  const { skills, ...rest } = entity;
  return { ...rest, ...skillIdsField(parseSkillIds(skills)) };
};

/** When `skill` can be used. */
export const skillWhere = (skill: Pick<Skill, 'where'>): SkillWhere => skill.where ?? 'both';

/** `skill`'s chance to hit, in percent. */
export const skillChance = (skill: Pick<Skill, 'successChance'>): number => skill.successChance ?? 100;

/** A new, empty Skill. */
export const blankSkill = (name?: string): Skill =>
  ({ id: randomUUID(), name: name ?? i18n.t(($) => $.game.skills.newSkill), description: '', target: DEFAULT_SKILL_TARGET, rows: [] });

const remintTerms = <S extends PowerScale>(scale: S): S => ({ ...scale, terms: scale.terms.map((term) => ({ ...term, id: randomUUID() })) });

/** `row` with a fresh id, and fresh ids for its Stat Terms. */
const remintRow = (row: SkillRow): SkillRow => {
  const id = randomUUID();
  if (row.kind === 'stat') return { ...row, id, ...(row.scale && { scale: remintTerms(row.scale) }) };
  return row.kind === 'effect' ? { ...row, id, ...(row.scale && { scale: remintTerms(row.scale) }) } : { ...row, id };
};

/** A Skill copy with fresh row, Stat Term and script ids, so none shares an id with its source's. */
export const remintSkillCopy = (skill: Skill): Skill => ({
  ...skill,
  rows: skill.rows.map(remintRow),
  ...(skill.scripts && { scripts: skill.scripts.map((script) => ({ ...script, id: randomUUID() })) }),
});

/** `skills` without the rows that apply or remove `effectId`; the same array when none did. */
export function withoutSkillEffect(skills: Skill[], effectId: string): Skill[] {
  const names = (row: SkillRow) => (row.kind === 'effect' && row.effectId === effectId)
    || (row.kind === 'removeEffects' && row.pick.kind === 'effect' && row.pick.effectId === effectId);
  if (!skills.some((skill) => skill.rows.some(names))) return skills;
  return skills.map((skill) => (skill.rows.some(names) ? { ...skill, rows: skill.rows.filter((row) => !names(row)) } : skill));
}

/** `entities` without `skillId` in their Skill lists; the same array when none had it. */
export function withoutEntitySkill<E extends { skills?: string[] }>(entities: E[], skillId: string): E[] {
  if (!entities.some((entity) => entity.skills?.includes(skillId))) return entities;
  return entities.map((entity) => {
    if (!entity.skills?.includes(skillId)) return entity;
    const { skills, ...rest } = entity;
    // TS cannot see that dropping an optional field leaves an E.
    return { ...rest, ...skillIdsField(skills.filter((id) => id !== skillId)) } as unknown as E;
  });
}

/** `sources` without the Grant Skill rows that name `skillId`; the same array when none did. */
export function withoutSkillGrants<S extends { modifiers: readonly ModifierRow[] }>(sources: S[], skillId: string): S[] {
  const grants = grantsSkill(skillId);
  if (!sources.some((source) => source.modifiers.some(grants))) return sources;
  return sources.map((source) => (source.modifiers.some(grants) ? { ...source, modifiers: source.modifiers.filter((row) => !grants(row)) } : source));
}

/** A Link without the Grant Skill rows its overrides name `skillId` in; the same Link when none did. */
function withoutLinkGrants(link: TraitLink, skillId: string): TraitLink {
  const grants = grantsSkill(skillId);
  const entries = Object.entries(link.overrides ?? {});
  if (!entries.some(([, { modifiers }]) => modifiers && [...modifiers.value, ...modifiers.blueprint].some(grants))) return link;
  const kept = (rows: TraitRow[]) => rows.filter((row) => !grants(row));
  return {
    ...link,
    overrides: Object.fromEntries(entries.map(([id, fields]) => [id, fields.modifiers
      ? { ...fields, modifiers: { value: kept(fields.modifiers.value), blueprint: kept(fields.modifiers.blueprint) } } : fields])),
  };
}

/** `entities` whose own traits or trait Links grant `skillId` without those rows; the same array when none did. */
export function withoutEntitySkillGrants<E extends { traits?: Trait[]; traitLinks?: TraitLink[] }>(entities: E[], skillId: string): E[] {
  const next = entities.map((entity) => {
    const traits = entity.traits && withoutSkillGrants(entity.traits, skillId);
    const links = entity.traitLinks?.map((link) => withoutLinkGrants(link, skillId));
    const linksChanged = links?.some((link, i) => link !== entity.traitLinks![i]);
    return traits === entity.traits && !linksChanged ? entity : { ...entity, ...(traits && { traits }), ...(linksChanged && { traitLinks: links }) };
  });
  return next.some((entity, i) => entity !== entities[i]) ? next : entities;
}
