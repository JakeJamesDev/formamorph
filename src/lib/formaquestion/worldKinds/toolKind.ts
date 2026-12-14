import { plainFacts } from './fieldTable';
import { TOOL_FIELDS } from './toolFields';
import type { FocusPlaces, WorldKind } from './worldKind';

export const toolKind: WorldKind<FocusPlaces> = {
  name: 'Tool',
  tabs: [],
  focus: { noun: 'World Tool', ledgers: [], tabs: { 'worldEditor.tools': null, 'worldEditor.scripts': null } },
  pages: (page) => (page.world.tools ?? []).map((tool) => page.page('tool', { id: tool.id, name: tool.name, body: plainFacts(TOOL_FIELDS, tool, page, 'World Tool') })),
  open: (id, editor) => {
    editor.showAdvanced();
    editor.select('tools', id);
  },
};
