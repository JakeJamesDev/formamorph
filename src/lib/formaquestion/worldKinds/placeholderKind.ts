import { PLACEHOLDER_PANEL_TABS } from '@/views/placeholderPanelTabs';
import { tabbedFacts } from './fieldTable';
import { PLACEHOLDER_FIELDS } from './placeholderFields';
import type { FocusPlaces, WorldKind } from './worldKind';

const NAME = 'Placeholder';

export const placeholderKind: WorldKind<FocusPlaces> = {
  name: NAME,
  tabs: PLACEHOLDER_PANEL_TABS,
  focus: { noun: 'placeholder', ledgers: ['worldEditorPlaceholder'], tabs: {} },
  pages: (page) => page.placeholders.map((placeholder) => {
    const owner = page.placeholderOwners.get(placeholder.id)?.name
      ?? (placeholder.ownerId ? page.placeholderName(placeholder.ownerId) : undefined);
    return page.page('placeholder', {
      id: placeholder.id,
      name: page.placeholderName(placeholder.id) || NAME,
      trail: owner ? [owner] : [],
      kindLine: owner ? `${NAME} of ${owner}` : NAME,
      body: tabbedFacts(PLACEHOLDER_FIELDS, placeholder, page),
    });
  }),
  open: (id, editor) => {
    // Simple mode has no Placeholders tab, on the screen or on an owner.
    editor.showAdvanced();
    editor.openPlaceholder(id);
  },
};
