/** The placeholder panel's own tabs, in order. Single source of truth: `PlaceholderManager`'s `PanelTabs`
 *  renders from this, and the dev-router ledger (`DEV_MODAL_TABS.worldEditorPlaceholder`) is guarded against
 *  it in `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { Pin } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { withTabLabels } from './tabLabels';

export const PLACEHOLDER_PANEL_TABS = [
  { value: 'details', label: fixedEnglish('Details'), icon: ELEMENT_ICONS.placeholder },
  { value: 'pins', label: fixedEnglish('Pins'), icon: Pin, advancedOnly: true },
] as const;

export type PlaceholderPanelTab = (typeof PLACEHOLDER_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function placeholderPanelTabLabel(tab: PlaceholderPanelTab): string {
  switch (tab) {
    case 'details': return i18n.t(($) => $.game.editorTabs.placeholder.details);
    case 'pins': return i18n.t(($) => $.game.editorTabs.placeholder.pins);
  }
}

/** The tabs one panel shows. Pins needs Advanced mode and a world to gather pins from, so Simple mode and the
 *  library's editors keep one tab and no strip. */
export function placeholderPanelTabsFor(advanced: boolean, hasWorld: boolean) {
  return withTabLabels(PLACEHOLDER_PANEL_TABS.filter((t) => (advanced && hasWorld) || !('advancedOnly' in t && t.advancedOnly)), placeholderPanelTabLabel);
}
