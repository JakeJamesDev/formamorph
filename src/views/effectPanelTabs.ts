/** The Effect panel's tabs, in order. `EffectManager` renders from these, and the dev-router ledger
 *  (`DEV_MODAL_TABS.worldEditorEffect`) is guarded against them in `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { Code, TrendingUpDown } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { tabForField } from './findFocus';
import { withTabLabels } from './tabLabels';

export const EFFECT_PANEL_TABS = [
  { value: 'profile', label: fixedEnglish('Profile'), icon: ELEMENT_ICONS.effect },
  { value: 'changes', label: fixedEnglish('Modifiers'), icon: TrendingUpDown },
  { value: 'scripts', label: fixedEnglish('Scripts'), icon: Code, advancedOnly: true },
] as const;

export type EffectPanelTab = (typeof EFFECT_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function effectPanelTabLabel(tab: EffectPanelTab): string {
  switch (tab) {
    case 'profile': return i18n.t(($) => $.game.editorTabs.effect.profile);
    case 'changes': return i18n.t(($) => $.game.editorTabs.effect.changes);
    case 'scripts': return i18n.t(($) => $.game.editorTabs.effect.scripts);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones. */
export function effectPanelTabsFor(advanced: boolean) {
  return withTabLabels(EFFECT_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), effectPanelTabLabel);
}

/** Which tab holds each searchable field. */
const tabByField: Record<string, EffectPanelTab> = {
  name: 'profile',
  description: 'profile',
  'tags[]': 'profile',
  modifiers: 'changes',
  'scripts[].name': 'scripts',
  'scripts[].code': 'scripts',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims. */
export function effectTabForField(fieldKey: string): EffectPanelTab | null {
  return tabForField(fieldKey, tabByField);
}
