/** The words of a Modifier row's parts, shared by every page that prints rows. */
import { durationText } from '@/lib/timedRowMigration';
import type { BodyModifierRow, EffectModifierRow, ItemEffectDuration, ItemTiming, SkillModifierRow, TraitModifierRow } from '@/types';
import type { PageContext } from './pageContext';

export const traitWord = (row: Pick<TraitModifierRow, 'traitId'>, page: PageContext): string => `Trait ${page.traitName(row.traitId)}`;

export const effectWord = (row: Pick<EffectModifierRow, 'effectId'>, page: PageContext): string => `Effect ${page.effectName(row.effectId)}`;

export const powerWord = (row: Pick<EffectModifierRow, 'power'>): string | undefined => (row.power !== undefined ? `at power ${row.power}` : undefined);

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
