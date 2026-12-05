/** The trait detail panel's own tabs, in order. Single source of truth: `TraitManager`'s `PanelTabsList`
 *  renders from this, and the dev-router ledger (`DEV_MODAL_TABS.worldEditorTrait`) is guarded against it in
 *  `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { Code, ListChecks, Palette, Pin, Tag, TrendingUpDown } from 'lucide-react';

import { tabForField } from './findFocus';
import { withTabLabels } from './tabLabels';

export const TRAIT_PANEL_TABS = [
  { value: 'details', label: fixedEnglish('Details'), icon: Tag },
  { value: 'availability', label: fixedEnglish('Availability'), icon: ListChecks },
  { value: 'stats', label: fixedEnglish('Modifiers'), icon: TrendingUpDown },
  { value: 'appearance', label: fixedEnglish('Appearance'), icon: Palette },
  { value: 'pins', label: fixedEnglish('Pins'), icon: Pin, advancedOnly: true },
  { value: 'scripts', label: fixedEnglish('Scripts'), icon: Code, advancedOnly: true },
] as const;

export type TraitPanelTab = (typeof TRAIT_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function traitPanelTabLabel(tab: TraitPanelTab): string {
  switch (tab) {
    case 'details': return i18n.t(($) => $.game.editorTabs.trait.details);
    case 'availability': return i18n.t(($) => $.game.editorTabs.trait.availability);
    case 'stats': return i18n.t(($) => $.game.editorTabs.trait.stats);
    case 'appearance': return i18n.t(($) => $.game.editorTabs.trait.appearance);
    case 'pins': return i18n.t(($) => $.game.editorTabs.trait.pins);
    case 'scripts': return i18n.t(($) => $.game.editorTabs.trait.scripts);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones, as the editor's own strip does. */
export function traitPanelTabsFor(advanced: boolean) {
  return withTabLabels(TRAIT_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), traitPanelTabLabel);
}

/** Which tab holds each searchable field. A pin hit arrives with its row's index, since the hit is on one
 *  row, so it is listed in the bracket form `tabForField` matches those against. */
const tabByField: Record<string, TraitPanelTab> = {
  name: 'details',
  playerDescription: 'details',
  aiDescription: 'details',
  'placeholderPins[].value': 'pins',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims. */
export function traitTabForField(fieldKey: string): TraitPanelTab | null {
  return tabForField(fieldKey, tabByField);
}
