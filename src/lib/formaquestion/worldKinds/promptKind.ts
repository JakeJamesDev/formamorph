import { overviewPlaceFor } from '@/views/overviewPanelTabs';
import { facts, lines } from './pageText';
import type { WorldKind } from './worldKind';

/** The world prompts, by source id: the AI-Facing Description, then the overrides. */
const PROMPT_NAMES = { systemPrompt: 'AI-Facing Description', narration: 'Narration Prompt', choices: 'Choices Prompt', statUpdates: 'Stat Updates Prompt' } as const;

export const promptKind: WorldKind<null> = {
  name: 'World Prompt',
  tabs: [],
  focus: null,
  pages: (page) => {
    const { systemPrompt, promptOverrides: overrides = {} } = page.world.worldOverview;
    const prompts: [keyof typeof PROMPT_NAMES, string | undefined, boolean | undefined][] = [
      ['systemPrompt', systemPrompt, undefined],
      ['narration', overrides.systemPrompt, overrides.systemPromptEnabled],
      ['choices', overrides.choicesPrompt, overrides.choicesPromptEnabled],
      ['statUpdates', overrides.statUpdatesPrompt, overrides.statUpdatesPromptEnabled],
    ];
    return prompts.flatMap(([id, value, enabled]) =>
      (value?.trim() ? [page.page('prompt', { id, name: PROMPT_NAMES[id], body: lines(facts('World Prompt', enabled === false && 'Not applied'), value) })] : []));
  },
  // The AI-Facing Description is a Details field; every other prompt sits on Custom Prompts.
  open: (id, editor) => {
    const place = overviewPlaceFor(id, editor.overviewPlace.kind);
    if (place.tab === 'prompts') editor.showAdvanced();
    editor.showOverview(place);
  },
};
