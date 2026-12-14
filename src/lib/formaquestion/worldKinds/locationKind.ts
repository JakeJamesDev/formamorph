import { LOCATION_PANEL_TABS } from '@/views/locationPanelTabs';
import { tabbedFacts } from './fieldTable';
import { LOCATION_FIELDS } from './locationFields';
import type { FocusPlaces, WorldKind } from './worldKind';

export const locationKind: WorldKind<FocusPlaces> = {
  name: 'Location',
  tabs: LOCATION_PANEL_TABS,
  focus: { noun: 'location', ledgers: ['worldEditorLocation'], tabs: { 'worldEditor.openings': 'openings' } },
  pages: (page) => page.world.locations.map((location) =>
    page.page('location', { id: location.id, name: location.name, kindLine: 'Location', body: tabbedFacts(LOCATION_FIELDS, location, page) })),
  open: (id, editor) => editor.select('locations', id),
};
