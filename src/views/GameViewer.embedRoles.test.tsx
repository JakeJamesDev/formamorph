import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseFrame, sseReply, sseResponse } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { serializeTurnContent } from '@/lib/turnDigest';
import type { EmbedRole } from '@/lib/embedder';
import { embedTexts } from '@/lib/embeddingWorkerClient';
import { vectorKey } from '@/lib/memoryRelevance';
import { putVector } from '@/lib/embeddingCache';
import { presetStoreCodec, type PromptPresetStore } from '@/lib/promptPresets';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import type { ChatMessage, DiscoveredEntity, PlayerStat } from '@/types';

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
  embedTexts: vi.fn(),
}));
vi.mock('@/lib/embeddingCache', () => ({ getVectors: vi.fn(async () => new Map()), putVector: vi.fn(async () => {}) }));

const ENDPOINT = 'http://127.0.0.1:5190/v1/chat/completions';
const MODEL = 'm';
const ACTION = 'I look for the ferry.';
const RECALLED = 'the promise at the pier';
const DIGEST = 'You promised Morrow a coin.';
const DIARY = 'The stranger owes me a coin.';
const MORROW: DiscoveredEntity = { entity: { id: 'morrow', name: 'Morrow', aiDescription: 'A gruff sailor.' }, locationId: 'harbor', sourceTurnId: 't0' };
/** A stat, so a finished turn shows Regenerate Stats. */
const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };

const turn = (turnId: string, over: Partial<Parameters<typeof serializeTurnContent>[0]> = {}): ChatMessage[] => [
  { role: 'user', content: 'I wait.' },
  { role: 'assistant', content: serializeTurnContent({ narration: 'Morrow nods.', choices: [], stat_changes: [], turnId, summary: 'You waited.', entities: ['Morrow'], ...over }) },
];
/** The promise, then enough turns that the recall Tool searches it: the newest turns ride in full. */
const HISTORY = [turn('t0', { summary: DIGEST, diaries: { Morrow: DIARY } }), ...Array.from({ length: 12 }, (_, i) => turn(`t${i + 1}`))].flat();

let seed: () => void;
function Seed() {
  const play = useGameplay();
  seed = () => {
    play.setFullMessageHistory(HISTORY);
    play.setDiscoveredEntities([MORROW]);
    play.setVisibleEntities([{ name: 'Morrow', revealed: true }]);
    play.setIsGameStarted(true);
  };
  return null;
}

/** The scripted endpoint. The first request offered the recall Tool calls it once. */
function stubEndpoint() {
  let recalled = false;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: MODEL }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse(init.body as string) as { messages: { role: string; content: string }[]; tools?: { function: { name: string } }[] };
    if (!recalled && body.tools?.some((tool) => tool.function.name === 'recall')) {
      recalled = true;
      return sseResponse([
        sseFrame({ tool_calls: [{ index: 0, id: 'call-0', type: 'function', function: { name: 'recall', arguments: JSON.stringify({ query: RECALLED }) } }] }),
        sseFrame({}, 'tool_calls'),
        'data: [DONE]\n\n',
      ]);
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
  const prompts: PromptPresetStore = {
    activeId: 'mine',
    presets: [{ id: 'mine', name: 'Mine', values: {} as never, style: 'markdown', enabledTools: { recall: true } }],
  };
  const settings = {
    endpointUrl: ENDPOINT, modelName: MODEL, thinkingMode: 'off', toolsEnabled: 'true',
    characterDiaries: 'true', semanticMemory: 'true',
    reasoningSupport: JSON.stringify({
      [`${ENDPOINT}|${MODEL}`]: { ...UNKNOWN_REASONING_CAPABILITY, reasons: false, levels: [], tools: true, sources: { reasons: 'native', levels: 'native', tools: 'native' } },
    }),
    promptPresets: presetStoreCodec.serialize(prompts),
  };
  Object.entries(settings).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
});

async function enter() {
  renderGameViewer(harborWorld({ stats: [vigor] }), { inGameplay: <Seed /> });
  const box = await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  act(() => seed());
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
    await userEvent.click(screen.getByRole('tab', { name: 'Entities' }));
    const row = () => within(screen.getByRole('tabpanel', { name: 'Entities' })).getByRole('button', { name: 'Morrow' });
    // The first click selects the row and the next one opens the popup; a row that starts selected opens at once.
    if (row().getAttribute('aria-current') !== 'true') await userEvent.click(row());
    await userEvent.click(row());
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Regenerate' }));
    await waitFor(() => expect(roles('Morrow. A gruff sailor.')).toEqual(['query']));
    // The rewrite ends before the view unmounts.
    await within(screen.getByRole('dialog')).findByText('The tide turns.');
  });
});
