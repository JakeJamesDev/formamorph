/** Grant Skill rows on a trait, an item or an Effect: reading them, and keeping them out of what a save copies. Pure. */
import type { ModifierRow, SkillModifierRow, Trait } from '@/types';

const isGrant = (row: ModifierRow): boolean => row.kind === 'skill';

/** The Grant Skill rows that name a Skill. */
export const grantRows = <R extends ModifierRow>(rows: readonly R[] | undefined): (R & SkillModifierRow)[] =>
  (rows ?? []).filter((row): row is R & SkillModifierRow => row.kind === 'skill' && !!row.skillId);

/** Whether a row grants `skillId`. */
export const grantsSkill = (skillId: string) => (row: ModifierRow): boolean => row.kind === 'skill' && row.skillId === skillId;

/** `rows` without the Grant Skill rows; the same list when it has none. */
export const withoutGrants = <R extends ModifierRow>(rows: R[]): R[] => (rows.some(isGrant) ? rows.filter((row) => !isGrant(row)) : rows);

/** A save's copy of a trait's rows with the Grant Skill rows of `authored` in place of its own; the same list when neither has one. */
export const withGrantsOf = <R extends ModifierRow>(copied: R[], authored: readonly R[]): R[] =>
  (copied.some(isGrant) || authored.some(isGrant) ? [...withoutGrants(copied), ...authored.filter(isGrant)] : copied);

/** `traits` as a save copies them, without their Grant Skill rows; the same list when none has one. */
export const withoutTraitGrants = (traits: Trait[]): Trait[] =>
  (traits.some((trait) => trait.modifiers.some(isGrant)) ? traits.map((trait) => ({ ...trait, modifiers: withoutGrants(trait.modifiers) })) : traits);
