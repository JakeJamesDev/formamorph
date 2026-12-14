import { EQUIPMENT_SOURCE_ID } from '../sharedPages';
import { equipmentText } from './equipmentFields';
import type { FocusPlaces, WorldKind } from './worldKind';

export const EQUIPMENT_NAME = 'Equipment';

export const equipmentKind: WorldKind<FocusPlaces> = {
  name: 'Items',
  tabs: [],
  focus: { noun: null, ledgers: [], tabs: { 'worldEditor.items': null } },
  pages: (page) => [page.page('equipment', { id: EQUIPMENT_SOURCE_ID, name: EQUIPMENT_NAME, body: equipmentText(page) })],
  open: (id, editor) => editor.select('items', id),
};
