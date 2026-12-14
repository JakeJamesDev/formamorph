import { overviewPlaceFor } from '@/views/overviewPanelTabs';
import type { WorldOverview } from '@/types';
import type { PageContext, WorldPage } from './pageContext';
import { facts, lines } from './pageText';
import { OVERVIEW_FIELDS, type PromptField } from './promptFields';
import { isSkip } from './skips';
import type { WorldKind } from './worldKind';

function promptPage(page: PageContext, { id, name }: PromptField, value: unknown, applied: boolean): WorldPage[] {
  if (typeof value !== 'string' || !value.trim()) return [];
  return [page.page('prompt', { id, name, body: lines(facts('World Prompt', !applied && 'Not applied'), value) })];
}

/** A page for each prompt the World details holds, in the table's order. */
function promptPages(page: PageContext): WorldPage[] {
  const overview = page.world.worldOverview;
  return (Object.keys(OVERVIEW_FIELDS) as (keyof WorldOverview)[]).flatMap((key) => {
    const entry = OVERVIEW_FIELDS[key];
    if (isSkip(entry)) return [];
    if (!('overrides' in entry)) return promptPage(page, entry, overview[key], true);
    const overrides = overview.promptOverrides ?? {};
    return (Object.keys(entry.overrides) as (keyof typeof entry.overrides)[]).flatMap((name) => {
      const prompt = entry.overrides[name];
      return 'in' in prompt ? [] : promptPage(page, prompt, overrides[name], !prompt.enabledBy || overrides[prompt.enabledBy] !== false);
    });
  });
}

export const promptKind: WorldKind<null> = {
  name: 'World Prompt',
  tabs: [],
  focus: null,
  pages: promptPages,
  // The AI-Facing Description is a Details field; every other prompt sits on Custom Prompts.
  open: (id, editor) => {
    const place = overviewPlaceFor(id, editor.overviewPlace.kind);
    if (place.tab === 'prompts') editor.showAdvanced();
    editor.showOverview(place);
  },
};
