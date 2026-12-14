import type { WorldOption } from '@/types';
import { plainFacts, type PlainTable } from './fieldTable';
import { OPTION_FIELDS } from './optionFields';
import type { PageContext } from './pageContext';
import type { FocusPlaces, WorldKind } from './worldKind';

// The Option's own type picks its table, which TypeScript cannot follow over a union.
const optionBody = (option: WorldOption, page: PageContext): string =>
  plainFacts(OPTION_FIELDS[option.type] as unknown as PlainTable<WorldOption>, option, page);

export const optionKind: WorldKind<FocusPlaces> = {
  name: 'World Option',
  tabs: [],
  focus: { noun: 'World Option', ledgers: [], tabs: { 'worldEditor.options': null } },
  pages: (page) => (page.world.options ?? []).map((option) => page.page('option', { id: option.id, name: option.name, body: optionBody(option, page) })),
  open: (id, editor) => editor.select('options', id),
};
