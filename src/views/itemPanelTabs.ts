/** The item panel's tabs, in order. `ItemManager` renders from these, and the dev-router ledger
 *  (`DEV_MODAL_TABS.worldEditorItem`) is guarded against them in `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { AlignLeft, Code, ListChecks, SlidersHorizontal, TrendingUpDown } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { tabForField } from './findFocus';
import { withTabLabels } from './tabLabels';

export const ITEM_PANEL_TABS = [
  { value: 'profile', label: fixedEnglish('Profile'), icon: ELEMENT_ICONS.item },
  { value: 'descriptions', label: fixedEnglish('Descriptions'), icon: AlignLeft },
  { value: 'properties', label: fixedEnglish('Properties'), icon: SlidersHorizontal },
  { value: 'effects', label: fixedEnglish('Modifiers'), icon: TrendingUpDown },
  { value: 'requirements', label: fixedEnglish('Requirements'), icon: ListChecks },
  { value: 'scripts', label: fixedEnglish('Scripts'), icon: Code, advancedOnly: true },
  { value: 'placeholders', label: fixedEnglish('Placeholders'), icon: ELEMENT_ICONS.placeholder, advancedOnly: true },
] as const;

export type ItemPanelTab = (typeof ITEM_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function itemPanelTabLabel(tab: ItemPanelTab): string {
  switch (tab) {
    case 'profile': return i18n.t(($) => $.game.editorTabs.item.profile);
    case 'descriptions': return i18n.t(($) => $.game.editorTabs.item.descriptions);
    case 'properties': return i18n.t(($) => $.game.editorTabs.item.properties);
    case 'effects': return i18n.t(($) => $.game.editorTabs.item.effects);
    case 'requirements': return i18n.t(($) => $.game.editorTabs.item.requirements);
    case 'scripts': return i18n.t(($) => $.game.editorTabs.item.scripts);
    case 'placeholders': return i18n.t(($) => $.game.editorTabs.item.placeholders);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones. */
export function itemPanelTabsFor(advanced: boolean) {
  return withTabLabels(ITEM_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), itemPanelTabLabel);
}

/** Which tab holds each searchable field. */
const tabByField: Record<string, ItemPanelTab> = {
  name: 'profile',
  imageTags: 'profile',
  playerDescription: 'descriptions',
  aiDescription: 'descriptions',
  aiSummary: 'descriptions',
  unidentifiedName: 'profile',
  unidentifiedDescription: 'descriptions',
  'scripts[].name': 'scripts',
  'scripts[].code': 'scripts',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims. */
export function itemTabForField(fieldKey: string): ItemPanelTab | null {
  return tabForField(fieldKey, tabByField);
}
