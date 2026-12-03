/** The Effect panel's tabs, in order. `EffectManager` renders from these, and the dev-router ledger
 *  (`DEV_MODAL_TABS.worldEditorEffect`) is guarded against them in `devRouter.test.ts`. */
import { Code, TrendingUpDown } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { tabForField } from './findFocus';

export const EFFECT_PANEL_TABS = [
  { value: 'profile', label: 'Profile', icon: ELEMENT_ICONS.effect },
  { value: 'changes', label: 'Modifiers', icon: TrendingUpDown },
  { value: 'scripts', label: 'Scripts', icon: Code, advancedOnly: true },
] as const;

export type EffectPanelTab = (typeof EFFECT_PANEL_TABS)[number]['value'];

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones. */
export function effectPanelTabsFor(advanced: boolean) {
  return EFFECT_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly));
}

/** Which tab holds each searchable field. */
const TAB_BY_FIELD: Record<string, EffectPanelTab> = {
  name: 'profile',
  description: 'profile',
  'tags[]': 'profile',
  modifiers: 'changes',
  'scripts[].name': 'scripts',
  'scripts[].code': 'scripts',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims. */
export function effectTabForField(fieldKey: string): EffectPanelTab | null {
  return tabForField(fieldKey, TAB_BY_FIELD);
}
