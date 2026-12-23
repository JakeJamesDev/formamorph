/** The Skill panel's tabs, in order. `SkillManager` renders from these, and the dev-router ledger
 *  (`DEV_MODAL_TABS.worldEditorSkill`) is guarded against them in `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { Code, SlidersHorizontal, TrendingUpDown } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { tabForField } from './findFocus';
import { withTabLabels } from './tabLabels';

export const SKILL_PANEL_TABS = [
  { value: 'profile', label: fixedEnglish('Profile'), icon: ELEMENT_ICONS.skill },
  { value: 'use', label: fixedEnglish('Use'), icon: SlidersHorizontal },
  { value: 'results', label: fixedEnglish('Results'), icon: TrendingUpDown },
  { value: 'scripts', label: fixedEnglish('Scripts'), icon: Code, advancedOnly: true },
] as const;

export type SkillPanelTab = (typeof SKILL_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function skillPanelTabLabel(tab: SkillPanelTab): string {
  switch (tab) {
    case 'profile': return i18n.t(($) => $.game.editorTabs.skill.profile);
    case 'use': return i18n.t(($) => $.game.editorTabs.skill.use);
    case 'results': return i18n.t(($) => $.game.editorTabs.skill.results);
    case 'scripts': return i18n.t(($) => $.game.editorTabs.skill.scripts);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones. */
export function skillPanelTabsFor(advanced: boolean) {
  return withTabLabels(SKILL_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), skillPanelTabLabel);
}

/** Which tab holds each searchable field. */
const tabByField: Record<string, SkillPanelTab> = {
  name: 'profile',
  description: 'profile',
  aiDescription: 'profile',
  'scripts[].name': 'scripts',
  'scripts[].code': 'scripts',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims. */
export function skillTabForField(fieldKey: string): SkillPanelTab | null {
  return tabForField(fieldKey, tabByField);
}
