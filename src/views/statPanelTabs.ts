/** The stat detail panel's own tabs, in order. Single source of truth: `StatManager`'s `PanelTabsList`
 *  renders from this, and the dev-router ledger (`DEV_MODAL_TABS.worldEditorStat`) is guarded against it in
 *  `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { Code, ListOrdered, Palette } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { tabForField } from './findFocus';
import { withTabLabels } from './tabLabels';

export const STAT_PANEL_TABS = [
  { value: 'details', label: fixedEnglish('Details'), icon: ELEMENT_ICONS.stat },
  { value: 'appearance', label: fixedEnglish('Appearance'), icon: Palette },
  { value: 'descriptors', label: fixedEnglish('Descriptors'), icon: ListOrdered, advancedOnly: true },
  { value: 'code', label: fixedEnglish('Scripts'), icon: Code, advancedOnly: true },
] as const;

export type StatPanelTab = (typeof STAT_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function statPanelTabLabel(tab: StatPanelTab): string {
  switch (tab) {
    case 'details': return i18n.t(($) => $.game.editorTabs.stat.details);
    case 'appearance': return i18n.t(($) => $.game.editorTabs.stat.appearance);
    case 'descriptors': return i18n.t(($) => $.game.editorTabs.stat.descriptors);
    case 'code': return i18n.t(($) => $.game.editorTabs.stat.code);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones, which leaves it Details and
 *  Appearance. */
export function statPanelTabsFor(advanced: boolean) {
  return withTabLabels(STAT_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), statPanelTabLabel);
}

/** Which tab holds each searchable field. A descriptor hit arrives with its row's index, since the hit is on
 *  one band, so it is listed in the bracket form `tabForField` matches those against. */
const tabByField: Record<string, StatPanelTab> = {
  name: 'details',
  description: 'details',
  'descriptors[].description': 'descriptors',
  morphBindings: 'appearance',
  colorBindings: 'appearance',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims. */
export function statTabForField(fieldKey: string): StatPanelTab | null {
  return tabForField(fieldKey, tabByField);
}
