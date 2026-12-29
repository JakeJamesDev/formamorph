/** The words of a Modifier row's parts, shared by every page that prints rows. */
import { durationText } from '@/lib/timedRowMigration';
import type { BodyModifierRow, EffectModifierRow, ItemEffectDuration, ItemTiming, PowerScale, SkillModifierRow, StatTerm, TraitModifierRow } from '@/types';
import type { PageContext } from './pageContext';

export const traitWord = (row: Pick<TraitModifierRow, 'traitId'>, page: PageContext): string => `Trait ${page.traitName(row.traitId)}`;

export const effectWord = (row: Pick<EffectModifierRow, 'effectId'>, page: PageContext): string => `Effect ${page.effectName(row.effectId)}`;

const TERM_PART_WORDS: Record<StatTerm['part'], (name: string) => string> = {
  value: (name) => name, max: (name) => `max ${name}`, missing: (name) => `missing ${name}`, percent: (name) => `${name} percent`,
};

/** A scaled amount or power before its limits: "20 + 0.5 × Strength of the user - 0.25 × Armor of the target". */
export const equationText = (base: number, { terms }: PowerScale, page: PageContext): string => terms.reduce((text, term) => {
  const { multiplier, part, statId, of } = term;
  return `${text} ${multiplier < 0 ? '-' : '+'} ${Math.abs(multiplier)} × ${TERM_PART_WORDS[part](page.statName(statId))} of the ${of}`;
}, String(base));

/** A scale's limits as one clause, so a list of clauses stays readable. */
export const limitWords = ({ atLeast, atMost }: PowerScale): string | undefined =>
  [atLeast !== undefined && `at least ${atLeast}`, atMost !== undefined && `at most ${atMost}`].filter(Boolean).join(' and ') || undefined;

export function powerWord(row: Pick<EffectModifierRow, 'power'> & { scale?: PowerScale }, page: PageContext): string | undefined {
  const { power, scale } = row;
  if (!scale) return power !== undefined ? `at power ${power}` : undefined;
  // A scale with no stored power starts from 1.
  return [`at power ${equationText(power ?? 1, scale, page)}`, limitWords(scale)].filter(Boolean).join(', ');
}

export const bodyWord = (row: Pick<BodyModifierRow, 'pick'>, page: PageContext): string => `Body ${page.bodyName(row.pick)}`;

export const skillWord = (row: Pick<SkillModifierRow, 'skillId'>, page: PageContext): string => `Skill ${page.skillName(row.skillId)}`;

/** Whether an item row acts once, the one case where the engine reads its duration. */
export const actsOnce = ({ when }: { when: ItemTiming }): boolean => when === 'used' || when === 'firstObtain';

/** An Effect's duration, as a fact: "2 hours", "Until Removed", "Instant". */
export const durationWord = (duration: ItemEffectDuration): string =>
  (duration.kind === 'time' ? durationText(duration.hours) : duration.kind === 'instant' ? 'Instant' : 'Until Removed');

/** How long a row lasts, after the row: "for 2 hours", "until removed", "instantly". */
export const spanWord = (duration: ItemEffectDuration): string =>
  (duration.kind === 'time' ? `for ${durationText(duration.hours)}` : duration.kind === 'instant' ? 'instantly' : 'until removed');
