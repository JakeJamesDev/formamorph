import { openingsRules } from './openings/rules';
import { mediaRules } from './media/rules';
import { entitiesRules } from './entities/rules';
import { locationsRules } from './locations/rules';
import { itemsRules } from './items/rules';
import { traitsRules } from './traits/rules';
import { statsRules } from './stats/rules';
import { effectsRules } from './effects/rules';
import { skillsRules } from './skills/rules';
import { dictionaryRules } from './dictionary/rules';
import { placeholdersRules } from './placeholders/rules';
import { scriptsRules } from './scripts/rules';
import { toolsRules } from './tools/rules';
import { optionsRules } from './options/rules';
import type { RevealTab } from '@/lib/historyReveal';
import type { TabRules } from './rules';

/** Every tab that keeps a selection. */
export const TAB_RULES: Record<Exclude<RevealTab, 'overview'>, TabRules> = {
  openings: openingsRules,
  media: mediaRules,
  entities: entitiesRules,
  locations: locationsRules,
  items: itemsRules,
  traits: traitsRules,
  stats: statsRules,
  effects: effectsRules,
  skills: skillsRules,
  dictionary: dictionaryRules,
  placeholders: placeholdersRules,
  scripts: scriptsRules,
  tools: toolsRules,
  options: optionsRules,
};
