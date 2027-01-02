import { act, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { useSettings } from '@/contexts/SettingsContext';
import { turnWork } from '@/lib/turnActivity';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { playTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import type { World } from '@/types';

/** The Item Descriptions prompt as the off switch of the live game: cleared, no request goes out and the item still lands. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

let play: TestGameplay;
let settings: ReturnType<typeof useSettings>;
const Probe = () => { play = useTestGameplay(); settings = useSettings(); return null; };

/** The Inventory pass runs only in a world that has items. */
const WORLD: World = { ...harborWorld({}), items: [{ id: 'lantern', name: 'Lantern', modifiers: [], equipRequires: [] }] };
const GAIN = JSON.stringify({ operations: [{ op: 'gain', item: 'Tide Map', quantity: 1, owner: '', to: 'you' }] });
const ITEM_BLOCK = '## Item\\nTide Map';
const describeRequests = () => vi.mocked(fetch).mock.calls.filter(([, init]) => String(init?.body ?? '').includes(ITEM_BLOCK));

beforeEach(async () => {
  await resetMoveTurnStorage();
  localStorage.setItem('FORMAMORPH_promptPresets', JSON.stringify({
    activeId: 'mine', presets: [{ id: 'mine', name: 'Mine', style: 'markdown', values: { ...PROMPT_TEXT_DEFAULTS, itemDescriptionPrompt: '' } }],
  }));
});

it('adds a new item and asks for no description while the prompt is empty, then describes it once the prompt has text', async () => {
  renderGameViewer(WORLD, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubMoveEndpoint('Wren hands you a stained map.', {});
  const others = vi.mocked(fetch);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = String(init?.body ?? '');
    if (body.includes(ITEM_BLOCK)) return sseResponse(sseReply('A stained map of the tides.'));
    return body.includes('inventory keeper') ? sseResponse(sseReply(GAIN)) : others(url, init);
  }));
  await playTurn(() => play, 'I wait.');

  await waitFor(() => expect(play.runtimeItems.map(({ name }) => name)).toEqual(['Tide Map']));
  await waitFor(() => expect(turnWork.get()).toBe(false));
  expect(describeRequests()).toHaveLength(0);
  expect(play.runtimeItems[0].description ?? '').toBe('');

  act(() => settings.setItemDescriptionPrompt('Describe the item.'));
  await waitFor(() => expect(play.runtimeItems[0].description).toBe('A stained map of the tides.'));
  expect(describeRequests()).toHaveLength(1);
});
