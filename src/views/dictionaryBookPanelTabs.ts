/** The World Editor dictionary book panel's own tabs, in order. Single source of truth:
 *  `DictionaryBookManager`'s `PanelTabsList` renders from this, and the dev-router ledger
 *  (`DEV_MODAL_TABS.worldEditorBook`) is guarded against it in `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { tabForField } from './findFocus';
import { withTabLabels } from './tabLabels';

export const DICTIONARY_BOOK_PANEL_TABS = [
  { value: 'details', label: fixedEnglish('Details'), icon: ELEMENT_ICONS.dictionary },
  { value: 'placeholders', label: fixedEnglish('Placeholders'), icon: ELEMENT_ICONS.placeholder, advancedOnly: true },
] as const;

export type DictionaryBookPanelTab = (typeof DICTIONARY_BOOK_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function dictionaryBookPanelTabLabel(tab: DictionaryBookPanelTab): string {
  switch (tab) {
    case 'details': return i18n.t(($) => $.game.editorTabs.dictionaryBook.details);
    case 'placeholders': return i18n.t(($) => $.game.editorTabs.dictionaryBook.placeholders);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones, which leaves it a single tab and
 *  so no strip at all. */
export function dictionaryBookPanelTabsFor(advanced: boolean) {
  return withTabLabels(DICTIONARY_BOOK_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), dictionaryBookPanelTabLabel);
}

/** Which tab holds each searchable field. */
const tabByField: Record<string, DictionaryBookPanelTab> = {
  name: 'details',
  description: 'details',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims. */
export function dictionaryBookTabForField(fieldKey: string): DictionaryBookPanelTab | null {
  return tabForField(fieldKey, tabByField);
}
