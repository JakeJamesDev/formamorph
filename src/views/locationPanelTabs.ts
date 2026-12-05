/** The location detail panel's own tabs, in order. Single source of truth: `LocationManager`'s `PanelTabsList`
 *  renders from this, and the dev-router ledger (`DEV_MODAL_TABS.worldEditorLocation`) is guarded against it
 *  in `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { ImageIcon, Pin, Waypoints } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { isOpeningFieldKey } from '@/lib/openings';
import { isTravelHintFieldKey } from '@/lib/connectionEditing';
import { tabForField } from './findFocus';
import { withTabLabels } from './tabLabels';

export const LOCATION_PANEL_TABS = [
  { value: 'details', label: fixedEnglish('Details'), icon: ELEMENT_ICONS.location },
  { value: 'presence', label: fixedEnglish('Presence'), icon: ELEMENT_ICONS.entities },
  { value: 'connections', label: fixedEnglish('Connections'), icon: Waypoints },
  { value: 'items', label: fixedEnglish('Items'), icon: ELEMENT_ICONS.item },
  { value: 'media', label: fixedEnglish('Media'), icon: ImageIcon },
  { value: 'pins', label: fixedEnglish('Pins'), icon: Pin, advancedOnly: true },
  { value: 'openings', label: fixedEnglish('Openings'), icon: ELEMENT_ICONS.opening, advancedOnly: true },
] as const;

export type LocationPanelTab = (typeof LOCATION_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function locationPanelTabLabel(tab: LocationPanelTab): string {
  switch (tab) {
    case 'details': return i18n.t(($) => $.game.editorTabs.location.details);
    case 'presence': return i18n.t(($) => $.game.editorTabs.location.presence);
    case 'connections': return i18n.t(($) => $.game.editorTabs.location.connections);
    case 'items': return i18n.t(($) => $.game.editorTabs.location.items);
    case 'media': return i18n.t(($) => $.game.editorTabs.location.media);
    case 'pins': return i18n.t(($) => $.game.editorTabs.location.pins);
    case 'openings': return i18n.t(($) => $.game.editorTabs.location.openings);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones, as the editor's own strip does. */
export function locationPanelTabsFor(advanced: boolean) {
  return withTabLabels(LOCATION_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), locationPanelTabLabel);
}

/** Which tab holds each searchable field. The prose sits with Name rather than on a tab of its own, which
 *  is where the location panel parts company with the entity one. */
const tabByField: Record<string, LocationPanelTab> = {
  name: 'details',
  playerDescription: 'details',
  aiDescription: 'details',
  aiSummary: 'details',
  imageTags: 'media',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims. */
export function locationTabForField(fieldKey: string): LocationPanelTab | null {
  if (isOpeningFieldKey(fieldKey)) return 'openings';
  if (isTravelHintFieldKey(fieldKey)) return 'connections';
  return tabForField(fieldKey, tabByField);
}
