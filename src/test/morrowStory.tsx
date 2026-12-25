import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sseFrame, sseResponse } from '@/test/aiTextFixtures';

import { presetStoreCodec, type PromptPresetStore } from '@/lib/promptPresets';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { serializeTurnContent } from '@/lib/turnDigest';
import type { TurnTextEdits } from '@/lib/turnTextEdits';
import type { ChatMessage, DiscoveredEntity, PlayerStat } from '@/types';
import { useTestGameplay } from '@/test/testGameplay';

/** A story in the harbor world with Morrow, a character the story invented, and an endpoint that takes Tools. */

export const ENDPOINT = 'http://127.0.0.1:5190/v1/chat/completions';
export const MODEL = 'm';
/** The text that ranks Morrow's memories for a rewrite. */
export const MORROW_QUERY = 'Morrow. A gruff sailor.';
/** A stat, so a finished turn shows Regenerate Stats. */
export const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };

/** An action and the reply to it, with Morrow in the scene. */
export const turn = (turnId: string, over: Partial<Parameters<typeof serializeTurnContent>[0]> = {}): ChatMessage[] => [
  { role: 'user', content: 'I wait.' },
  { role: 'assistant', content: serializeTurnContent({ narration: `Morrow nods at ${turnId}.`, choices: [], stat_changes: [], turnId, summary: `You waited at ${turnId}.`, entities: ['Morrow'], ...over }) },
];

/** A component for the game, and `seed`, which starts the story with `history` and the player's text edits.
 *  `sourceTurnId` introduced Morrow. */
export function storySeed(history: ChatMessage[], sourceTurnId: string) {
  const morrow: DiscoveredEntity = { entity: { id: 'morrow', name: 'Morrow', aiDescription: 'A gruff sailor.' }, locationId: 'harbor', sourceTurnId };
  const held = { seed: (_edits?: TurnTextEdits) => {}, Seed };
  function Seed() {
    const play = useTestGameplay();
    held.seed = (edits = {}) => {
      play.setFullMessageHistory(history);
      play.setTurnTextEdits(edits);
      play.setDiscoveredEntities([morrow]);
      play.setVisibleEntities([{ name: 'Morrow', revealed: true }]);
      play.setIsGameStarted(true);
    };
    return null;
  }
  return held;
}

/** The narrator's reply that calls the recall Tool. */
export const recallCall = (query: string) => sseResponse([
  sseFrame({ tool_calls: [{ index: 0, id: 'call-0', type: 'function', function: { name: 'recall', arguments: JSON.stringify({ query }) } }] }),
  sseFrame({}, 'tool_calls'),
  'data: [DONE]\n\n',
]);
export const modelList = () => new Response(JSON.stringify({ data: [{ id: MODEL }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });

export const storeSettings = (settings: Record<string, string>) =>
  Object.entries(settings).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
/** The stored record of what the endpoint takes. */
export const endpointTakesTools = (tools: boolean) => JSON.stringify({
  [`${ENDPOINT}|${MODEL}`]: { ...UNKNOWN_REASONING_CAPABILITY, reasons: false, levels: [], tools, sources: { reasons: 'native', levels: 'native', tools: 'native' } },
});
/** A stored preset with the recall Tool on or off. */
export const presetWithRecall = (recall: boolean) => {
  const prompts: PromptPresetStore = {
    activeId: 'mine', presets: [{ id: 'mine', name: 'Mine', values: {} as never, style: 'markdown', enabledTools: { recall } }],
  };
  return presetStoreCodec.serialize(prompts);
};

/** Opens Morrow's dialog and starts the rewrite of the description. */
export async function regenerateMorrow() {
  await userEvent.click(screen.getByRole('tab', { name: 'Entities' }));
  const row = () => within(screen.getByRole('tabpanel', { name: 'Entities' })).getByRole('button', { name: 'Morrow' });
  // The first click selects the row and the next one opens the popup; a row that starts selected opens at once.
  if (row().getAttribute('aria-current') !== 'true') await userEvent.click(row());
  await userEvent.click(row());
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Regenerate' }));
}
