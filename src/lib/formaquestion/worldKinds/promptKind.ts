import { overviewPlaceFor } from '@/views/overviewPanelTabs';
import type { PageContext, WorldPage } from './pageContext';
import { facts, lines } from './pageText';
import { DESCRIPTION_PROMPT, OVERRIDE_FIELDS, type PromptField } from './promptFields';
import type { FocusPlaces, WorldKind } from './worldKind';

function promptPage(page: PageContext, { id, name }: PromptField, value: unknown, applied: boolean): WorldPage[] {
  if (typeof value !== 'string' || !value.trim()) return [];
  return [page.page('prompt', { id, name, body: lines(facts('World Prompt', !applied && 'Not applied'), value) })];
}

/** A page for each prompt the World details holds: the AI-Facing Description, then each custom prompt. */
function promptPages(page: PageContext): WorldPage[] {
  const overview = page.world.worldOverview;
  const overrides = overview.promptOverrides ?? {};
  return [
    ...promptPage(page, DESCRIPTION_PROMPT, overview.systemPrompt, true),
    ...(Object.keys(OVERRIDE_FIELDS) as (keyof typeof OVERRIDE_FIELDS)[]).flatMap((name) => {
      const prompt = OVERRIDE_FIELDS[name];
      return 'in' in prompt ? [] : promptPage(page, prompt, overrides[name], !prompt.enabledBy || overrides[prompt.enabledBy] !== false);
    }),
  ];
}

export const promptKind: WorldKind<FocusPlaces> = {
  name: 'World Prompt',
  tabs: [],
  focus: { noun: 'world prompt', ledgers: ['worldEditorOverview'], tabs: {} },
  pages: promptPages,
  // The AI-Facing Description is a Details field; every other prompt sits on Custom Prompts.
  open: (id, editor) => {
    const place = overviewPlaceFor(id, editor.overviewPlace.kind);
    if (place.tab === 'prompts') editor.showAdvanced();
    editor.showOverview(place);
  },
};
