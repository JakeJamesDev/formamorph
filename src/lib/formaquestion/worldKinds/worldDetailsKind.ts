import { DETAILS_SOURCE_ID } from '../sharedPages';
import { tabbedFacts } from './fieldTable';
import { WORLD_DETAILS_FIELDS, WORLD_DETAILS_TABS } from './worldDetailsFields';
import type { FocusPlaces, WorldKind } from './worldKind';

export const WORLD_DETAILS_NAME = 'World Details';

export const worldDetailsKind: WorldKind<FocusPlaces> = {
  name: 'World',
  tabs: WORLD_DETAILS_TABS,
  focus: { noun: null, ledgers: ['worldEditorOverview'], tabs: { 'worldEditor.overview': 'details', 'worldEditor.openings': 'openings' } },
  pages: (page) => [page.page('details', {
    id: DETAILS_SOURCE_ID, name: WORLD_DETAILS_NAME, kindLine: 'World', body: tabbedFacts(WORLD_DETAILS_FIELDS, page.world.worldOverview, page),
  })],
  open: (_id, editor) => editor.showOverview({ tab: 'details', kind: editor.overviewPlace.kind }),
};
