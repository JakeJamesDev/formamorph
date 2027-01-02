import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { passTime, useMovingClock } from '@/test/fakeClock';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { accentText } from '../../electron/generatedLanguage.cjs';
import { ENGLISH, i18n } from '@/i18n/instance';
import { DEFAULT_WORLDS, tombstoneDefaultWorld } from '@/lib/defaultWorlds';
import { resetEndpointModelCache } from '@/lib/endpointModels';
import { resetProbeMemo } from '@/lib/probeMemo';
import { resetEndpointReachableCache } from '@/lib/useEndpointReachable';
import type { PlayerStat } from '@/types';

// The AI reads fixed English whatever the UI Language is (Q7): every request body is byte-equal under the test language.

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const ENDPOINT = 'http://127.0.0.1:5190/v1/chat/completions';
const MODEL = 'm';

const mark: PlayerStat = { id: 'mark', name: 'Mark', value: 3, type: 'number', description: 'How marked you are.', min: 0, max: 100, regen: 0, descriptors: [] };

const CAPABILITY_KEY = 'FORMAMORPH_reasoningSupport';

/** Every body sent to the chat endpoint, in the order sent. */
function stubEndpoint() {
  const bodies: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!init?.body || url !== ENDPOINT) return new Response(JSON.stringify({ data: [{ id: MODEL }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    bodies.push(init.body as string);
    const body = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) return sseResponse(sseReply('No changes'));
    return sseResponse(sseReply('The tide turns.\n1. Wait\n2. Go'));
  }));
  return bodies;
}

beforeEach(() => {
  useMovingClock();
  localStorage.clear();
  // The library seeds no bundled world, so no load outlives the test.
  DEFAULT_WORLDS.forEach(({ id }) => tombstoneDefaultWorld(id));
  localStorage.setItem('FORMAMORPH_endpointUrl', ENDPOINT);
  localStorage.setItem('FORMAMORPH_modelName', MODEL);
  localStorage.setItem('FORMAMORPH_timeContext', 'true');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A control's English text, or its test-language text once the text is in the catalog. */
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const either = (english: string) => new RegExp(`^(?:${escaped(english)}|${escaped(accentText(english))})$`);

/** One turn's request bodies, with the UI in `language` before the game view mounts. */
async function bodiesOfTurn(language: string, thinkingMode: string) {
  localStorage.removeItem('FORMAMORPH_gameStates');
  localStorage.setItem('FORMAMORPH_thinkingMode', thinkingMode);
  // Each arm meets the endpoint for the first time.
  localStorage.removeItem(CAPABILITY_KEY);
  resetProbeMemo();
  resetEndpointModelCache();
  resetEndpointReachableCache();
  await act(() => i18n.changeLanguage(language));
  const view = renderGameViewer(harborWorld({ stats: [mark] }));
  // Installed before the first await, so the endpoint check that mount schedules is recorded too.
  const bodies = stubEndpoint();
  const input = await screen.findByPlaceholderText(either('Type your action. Text in [square brackets] directs the story as the author.'));
  const send = screen.getByRole('button', { name: either('Send') });
  const regenerate = screen.getByRole('button', { name: either('Regenerate Stats') });
  // The settings check the endpoint a second after mount. The check changes what a request carries, so the turn
  // waits for its stored answer.
  await passTime(1000);
  await waitFor(() => expect(localStorage.getItem(CAPABILITY_KEY) ?? '').toContain(ENDPOINT), { timeout: 10_000 });
  fireEvent.change(input, { target: { value: 'I wait.' } });
  fireEvent.click(send);
  await waitFor(() => expect(bodies.length).toBeGreaterThan(0));
  await waitFor(() => expect(regenerate).toBeEnabled());
  view.unmount();
  return bodies;
}

describe('the AI requests under another UI Language', () => {
  it.each(['off', 'precall', 'staged'])('are byte-equal to English with thinking mode %s', async (thinkingMode) => {
    const english = await bodiesOfTurn(ENGLISH, thinkingMode);
    const other = await bodiesOfTurn(TEST_LANGUAGE, thinkingMode);
    expect(i18n.language).toBe(TEST_LANGUAGE);
    expect(other).toEqual(english);
  });
});
