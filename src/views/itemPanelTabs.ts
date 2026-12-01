/** The item panel's tabs, in order. `ItemManager` renders from these, and the dev-router ledger
 *  (`DEV_MODAL_TABS.worldEditorItem`) is guarded against them in `devRouter.test.ts`. */
import { AlignLeft, Code, ListChecks, SlidersHorizontal, TrendingUpDown } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { tabForField } from './findFocus';

export const ITEM_PANEL_TABS = [
  { value: 'profile', label: 'Profile', icon: ELEMENT_ICONS.item },
  { value: 'descriptions', label: 'Descriptions', icon: AlignLeft },
  { value: 'properties', label: 'Properties', icon: SlidersHorizontal },
  { value: 'effects', label: 'Modifiers', icon: TrendingUpDown },
  { value: 'requirements', label: 'Requirements', icon: ListChecks },
  { value: 'scripts', label: 'Scripts', icon: Code, advancedOnly: true },
  { value: 'placeholders', label: 'Placeholders', icon: ELEMENT_ICONS.placeholder, advancedOnly: true },
] as const;

export type ItemPanelTab = (typeof ITEM_PANEL_TABS)[number]['value'];

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones. */
export function itemPanelTabsFor(advanced: boolean) {
  return ITEM_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly));
}

/** Which tab holds each searchable field. */
const TAB_BY_FIELD: Record<string, ItemPanelTab> = {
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
  return tabForField(fieldKey, TAB_BY_FIELD);
}
