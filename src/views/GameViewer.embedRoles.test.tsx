import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import {
  ENDPOINT, endpointTakesTools, MODEL, modelList, MORROW_QUERY, presetWithRecall, recallCall, regenerateMorrow, storeSettings, storySeed, turn, vigor,
} from '@/test/morrowStory';
import type { EmbedRole } from '@/lib/embedder';
import { embedTexts } from '@/lib/embeddingWorkerClient';
import { vectorKey } from '@/lib/memoryRelevance';
import { putVector } from '@/lib/embeddingCache';

/** The role play gives each text it embeds: what it searches with is a query, what it stores is a document. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
vi.mock('@/lib/embeddingWorkerClient', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/embeddingWorkerClient')>(),
  isEmbeddingModelReady: () => true,
  loadEmbeddingModel: vi.fn(async () => {}),
  openCachedEmbeddingModel: vi.fn(async () => true),
  embedTexts: vi.fn(),
}));
vi.mock('@/lib/embeddingCache', () => ({ getVectors: vi.fn(async () => new Map()), putVector: vi.fn(async () => {}) }));

const ACTION = 'I look for the ferry.';
const RECALLED = 'the promise at the pier';
const DIGEST = 'You promised Morrow a coin.';
const DIARY = 'The stranger owes me a coin.';
/** The promise, then enough turns that the recall Tool searches it: the newest turns ride in full. */
const HISTORY = [turn('t0', { summary: DIGEST, diaries: { Morrow: DIARY } }), ...Array.from({ length: 12 }, (_, i) => turn(`t${i + 1}`))].flat();

const story = storySeed(HISTORY, 't0');

/** The scripted endpoint. The first request offered the recall Tool calls it once. */
function stubEndpoint() {
  let recalled = false;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return modelList();
    const body = JSON.parse(init.body as string) as { messages: { role: string; content: string }[]; tools?: { function: { name: string } }[] };
    if (!recalled && body.tools?.some((tool) => tool.function.name === 'recall')) {
      recalled = true;
      return recallCall(RECALLED);
    }
    const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
    return sseResponse(sseReply(system.includes('stat tracker') ? 'No changes' : 'The tide turns.'));
  }));
}

/** Every role each text was embedded with. */
const roles = (text: string): EmbedRole[] =>
  vi.mocked(embedTexts).mock.calls.filter(([texts]) => texts.includes(text)).map(([, role]) => role);

beforeEach(() => {
  localStorage.clear();
  vi.mocked(putVector).mockClear();
  vi.mocked(embedTexts).mockReset().mockImplementation(async (texts) => texts.map(() => new Float32Array([1, 0])));
  storeSettings({
    endpointUrl: ENDPOINT, modelName: MODEL, thinkingMode: 'off', toolsEnabled: 'true', characterDiaries: 'true', semanticMemory: 'true',
    reasoningSupport: endpointTakesTools(true), promptPresets: presetWithRecall(true),
  });
});

async function enter() {
  renderGameViewer(harborWorld({ stats: [vigor] }), { inGameplay: <story.Seed /> });
  const box = await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  act(() => story.seed());
  await waitFor(() => expect(putVector).toHaveBeenCalledWith(vectorKey(DIGEST), expect.anything()));
  return box;
}

describe('the role of each text play embeds', () => {
  it('is document for a digest and a diary entry, and query for the action and what the recall Tool looks for', async () => {
    const box = await enter();
    fireEvent.change(box, { target: { value: ACTION } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(roles(RECALLED)).toEqual(['query']));
    expect(roles(ACTION)).toEqual(['query']);
    expect(roles(DIGEST)).toEqual(['document']);
    expect(roles(DIARY)).toEqual(['document']);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)).toBeEnabled());
  });

  it('is query for the character text that ranks memories when a discovered character is rewritten', async () => {
    await enter();
    await regenerateMorrow();
    await waitFor(() => expect(roles(MORROW_QUERY)).toEqual(['query']));
    // The rewrite ends before the view unmounts.
    await within(screen.getByRole('dialog')).findByText('The tide turns.');
  });
});
