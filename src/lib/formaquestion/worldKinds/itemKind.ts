import { ITEM_PANEL_TABS, type ItemPanelTab } from '@/views/itemPanelTabs';
import { tabbedFacts } from './fieldTable';
import { ITEM_FIELDS } from './itemFields';
import type { FocusPlaces, WorldKind } from './worldKind';

export const itemKind: WorldKind<FocusPlaces> = {
  name: 'Item',
  tabs: ITEM_PANEL_TABS,
  focus: { noun: 'item', ledgers: ['worldEditorItem'], tabs: { 'worldEditor.scripts': 'scripts' satisfies ItemPanelTab } },
  pages: (page) => (page.world.items ?? []).map((item) =>
    page.page('item', { id: item.id, name: item.name, kindLine: 'Item', body: tabbedFacts(ITEM_FIELDS, item, page) })),
  open: (id, editor) => editor.select('items', id),
};
