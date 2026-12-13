import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { serializeTurnContent } from '@/lib/turnDigest';
import { embedTexts } from '@/lib/embeddingWorkerClient';
import { putVector } from '@/lib/embeddingCache';
import { vectorKey } from '@/lib/memoryRelevance';
import { presetStoreCodec, type PromptPresetStore } from '@/lib/promptPresets';
import type { ChatMessage, Entity, PlayerStat } from '@/types';

/** Diary Recall in play: which diary entries a character's own request carries. */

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

const ACTION = 'I draw my blade.';
const PROMPTS = { directorPrompt: 'DIRECTOR', characterPrompt: 'CHARACTER', storyboardPrompt: 'STORYBOARD', systemPrompt: 'NARRATOR' };
/** Ten entries, oldest first. The lower the number, the closer the entry is to the action. */
const DIARY = Array.from({ length: 10 }, (_, i) => `Gull entry ${i + 1}.`);
const DIMS = 11;
/** A stat, so a finished turn shows Regenerate Stats. */
const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };

/** Each entry sits on its own axis, so none is a near-duplicate; its share of the action's axis ranks it. */
const vectorOf = (text: string): Float32Array => {
  const v = new Float32Array(DIMS);
  const at = DIARY.indexOf(text);
  if (at < 0) { v[0] = 1; return v; }
  const sim = 0.3 - at * 0.02;
  v[0] = sim;
  v[at + 1] = Math.sqrt(1 - sim * sim);
  return v;
};

let seedHistory: (history: ChatMessage[]) => void;
function Seed() {
  const { setFullMessageHistory, setIsGameStarted } = useGameplay();
  seedHistory = (history) => { setFullMessageHistory(history); setIsGameStarted(true); };
  return null;
}

const history = (): ChatMessage[] => DIARY.flatMap((text, i): ChatMessage[] => [
  { role: 'user', content: 'I wait.' },
  {
    role: 'assistant',
    content: serializeTurnContent({ narration: 'Gull nods.', choices: [], stat_changes: [], turnId: `t${i}`, summary: 'You waited.', entities: ['Gull'], diaries: { Gull: text } }),
  },
]);

/** The scripted endpoint. Returns the user message of every character request. */
function stubEndpoint() {
  const character: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.startsWith('DIRECTOR')) return sseResponse(sseReply('The pier is quiet.\nCast:\n- Gull - watching the water'));
    if (system.startsWith('CHARACTER')) {
      character.push(messages.find((m) => m.role === 'user')?.content ?? '');
      return sseResponse(sseReply('Gull keeps watch.'));
    }
    return sseResponse(sseReply('The tide turns.'));
  }));
  return character;
}

/** Plays one turn on the stored diary and returns the numbers of the entries Gull's request carries, in order. */
async function entriesSent({ embedded = true } = {}): Promise<number[]> {
  const gull = { id: 'gull', name: 'Gull', aiDescription: 'A dock hand.' } as Entity;
  renderGameViewer(harborWorld({ stats: [vigor], entities: [gull] }), { inGameplay: <Seed /> });
  const box = await screen.findByPlaceholderText(/Type your action/);
  const character = stubEndpoint();
  act(() => seedHistory(history()));
  if (embedded) await waitFor(() => DIARY.forEach((text) => expect(putVector).toHaveBeenCalledWith(vectorKey(text), expect.anything())));
  fireEvent.change(box, { target: { value: ACTION } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(character).toHaveLength(1));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)).toBeEnabled());
  return [...character[0].matchAll(/- Gull entry (\d+)\./g)].map((m) => Number(m[1]));
}

const store = (settings: Record<string, string>) =>
  Object.entries(settings).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));

beforeEach(() => {
  localStorage.clear();
  vi.mocked(putVector).mockClear();
  vi.mocked(embedTexts).mockReset().mockImplementation(async (texts) => texts.map(vectorOf));
  const prompts: PromptPresetStore = { activeId: 'mine', presets: [{ id: 'mine', name: 'Mine', values: PROMPTS as never, style: 'markdown' }] };
  store({
    endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions', modelName: 'm', thinkingMode: 'staged',
    characterDiaries: 'true', semanticMemory: 'true', semanticDiaries: 'true',
    promptPresets: presetStoreCodec.serialize(prompts),
  });
});

describe('the diary entries a character is sent', () => {
  it('are the newest three plus the chosen number of older entries closest to the action', async () => {
    store({ diaryOlderEntries: '4' });
    expect(await entriesSent()).toEqual([1, 2, 3, 4, 8, 9, 10]);
  });

  it('are the newest three plus two on a fresh install', async () => {
    expect(await entriesSent()).toEqual([1, 2, 8, 9, 10]);
  });

  it('are the newest three plus the chosen number when the action has no vector', async () => {
    store({ diaryOlderEntries: '4' });
    vi.mocked(embedTexts).mockImplementation(async (texts) => {
      if (texts.includes(ACTION)) throw new Error('timed out');
      return texts.map(vectorOf);
    });
    expect(await entriesSent()).toEqual([4, 5, 6, 7, 8, 9, 10]);
  });

  it('are the newest five with Semantic Memory off and Diary Recall still stored as on', async () => {
    // Semantic Lore still embeds the action, so a missing vector is not what stops the recall.
    store({ semanticMemory: 'false', semanticLore: 'true', diaryOlderEntries: '4' });
    expect(await entriesSent({ embedded: false })).toEqual([6, 7, 8, 9, 10]);
    expect(embedTexts).toHaveBeenCalledWith([ACTION], expect.any(Number));
  });
});
