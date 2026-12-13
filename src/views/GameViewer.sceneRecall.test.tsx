import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { serializeTurnContent } from '@/lib/turnDigest';
import { embedTexts, loadEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { putVector } from '@/lib/embeddingCache';
import { vectorKey } from '@/lib/memoryRelevance';
import { estimateTokens } from '@/lib/memoryUtils';
import { presetStoreCodec, type PromptPresetStore } from '@/lib/promptPresets';
import type { ChatMessage, PlayerStat } from '@/types';

/** What Scene Recall puts in the narration request, with the stored settings of a player. */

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

const ACTION = 'I ask Morrow about the coin.';
const TURNS = 16;
/** The old scene that the action returns to. */
const TARGET = 4;
/** A stat, so a finished turn shows Regenerate Stats. */
const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] };
const digest = (n: number) => `Memory ${n}. ${'The tide rose and the boats came in. '.repeat(6)}`.trim();
const scene = (n: number) => `Scene ${n}. ${'Morrow turned the coin over in the lamp light. '.repeat(6)}`.trim();
const numbers = Array.from({ length: TURNS }, (_, i) => i + 1);

/** The player's own text for the target's memory. */
const REWRITE = `Memory ${TARGET}. The coin was the ferryman's.`;

/** The target is close to the action. Every other memory sits on its own axis, so none is a near-duplicate. */
const vectorOf = (text: string): Float32Array => {
  const v = new Float32Array(TURNS + 1);
  const n = text === REWRITE ? TARGET : numbers.find((number) => text === digest(number));
  if (n === undefined) { v[0] = 1; return v; }
  const sim = n === TARGET ? 0.9 : 0.1;
  v[0] = sim;
  v[n] = Math.sqrt(1 - sim * sim);
  return v;
};

let seed: (memory?: { drop?: number[]; letGo?: number[]; rewrite?: number[] }) => void;
function Seed() {
  const play = useGameplay();
  seed = ({ drop = [], letGo = [], rewrite = [] } = {}) => {
    play.setFullMessageHistory(numbers.flatMap((n): ChatMessage[] => [
      { role: 'user', content: `Action ${n}.` },
      { role: 'assistant', content: serializeTurnContent({ narration: scene(n), choices: [], stat_changes: [], turnId: `t${n}`, summary: digest(n) }) },
    ]));
    play.setMemoryPins(Object.fromEntries(drop.map((n) => [`t${n}`, 'drop' as const])));
    play.setTurnTextEdits(Object.fromEntries(rewrite.map((n) => [`t${n}`, { memory: { text: REWRITE, source: 'player' as const } }])));
    const seen = numbers.map((n) => `t${n}`);
    play.setMilestoneSelection({ seen, selected: seen.filter((id) => !letGo.some((n) => id === `t${n}`)) });
    play.setIsGameStarted(true);
  };
  return null;
}

type Message = { role: string; content: string };

/** The scripted endpoint. Returns the messages of every narration request. */
function stubEndpoint() {
  const narrations: Message[][] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: Message[] };
    if (messages[0].content.startsWith('NARRATOR')) narrations.push(messages);
    return sseResponse(sseReply('The tide turns.'));
  }));
  return narrations;
}

const store = (settings: Record<string, string>) =>
  Object.entries(settings).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));

/** Plays one turn and returns what its narration request holds of the old turns. */
async function play({ memory, indexed = true }: { memory?: Parameters<typeof seed>[0]; indexed?: boolean } = {}) {
  renderGameViewer(harborWorld({ stats: [vigor] }), { inGameplay: <Seed /> });
  const box = await screen.findByPlaceholderText(/Type your action/);
  const narrations = stubEndpoint();
  act(() => seed(memory));
  if (indexed) await waitFor(() => numbers.forEach((n) => expect(putVector).toHaveBeenCalledWith(vectorKey(memory?.rewrite?.includes(n) ? REWRITE : digest(n)), expect.anything())));
  fireEvent.change(box, { target: { value: ACTION } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(narrations).toHaveLength(1));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)).toBeEnabled());
  const [messages] = narrations;
  const recall = messages.findIndex(({ content }) => content === 'RECALL');
  const recap = messages.findIndex(({ content }) => content === 'RECAP');
  const found = (text: string, word: string) => [...text.matchAll(new RegExp(`${word} (\\d+)\\.`, 'g'))].map((m) => Number(m[1]));
  return {
    scenes: recall < 0 ? [] : found(messages[recall + 1].content, 'Scene'),
    memories: recap < 0 ? [] : found(messages[recap + 1].content, 'Memory'),
    tokens: estimateTokens(JSON.stringify(messages).length),
  };
}

const ANSWER = 200;
/** A context with no space for the target's memory, as the test with Scene Recall off shows. */
const FULL = 1200;
const contextOf = (tokens: number) => store({ endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions', modelName: 'm', contextWindowOverride: String(tokens), maxTokens: String(ANSWER) });

beforeEach(() => {
  localStorage.clear();
  vi.mocked(putVector).mockClear();
  vi.mocked(loadEmbeddingModel).mockClear();
  vi.mocked(embedTexts).mockReset().mockImplementation(async (texts) => texts.map(vectorOf));
  const prompts: PromptPresetStore = {
    activeId: 'mine',
    presets: [{ id: 'mine', name: 'Mine', values: { systemPrompt: 'NARRATOR', recapUserPrompt: 'RECAP', rehydrateUserPrompt: 'RECALL' } as never, style: 'markdown' }],
  };
  contextOf(32000);
  store({ thinkingMode: 'off', promptPresets: presetStoreCodec.serialize(prompts) });
});

/** The memories older than the four newest turns, which ride word for word by default. */
const OLDER = numbers.slice(0, -4);

describe('the narration request with Scene Recall on', () => {
  beforeEach(() => store({ sceneRecall: 'true' }));

  it('holds the old scene that the action returns to, once, with every other semantic setting off', async () => {
    const { scenes, memories } = await play();
    expect(scenes).toEqual([TARGET]);
    expect(memories).toEqual(OLDER.filter((n) => n !== TARGET));
  });

  it('holds the scene of a memory that the player wrote again', async () => {
    const { scenes, memories } = await play({ memory: { rewrite: [TARGET] } });
    expect(scenes).toEqual([TARGET]);
    expect(memories).toEqual(OLDER.filter((n) => n !== TARGET));
  });

  it('holds a scene whose memory the cap left out, beside as many memories as the cap allows', async () => {
    store({ semanticMemory: 'true', semanticBandCap: '3' });
    const { scenes, memories } = await play();
    expect(scenes).toEqual([TARGET]);
    expect(memories).toEqual([1, ...OLDER.slice(-2)]);
  });

  it('holds a scene whose memory the space left out, and memories leave around the opening and the newest two', async () => {
    contextOf(FULL);
    const { scenes, memories, tokens } = await play();
    expect(scenes).toEqual([TARGET]);
    expect(memories[0]).toBe(1);
    expect(memories.slice(-2)).toEqual(OLDER.slice(-2));
    expect(memories.length).toBeLessThan(OLDER.length - 1);
    expect(tokens).toBeLessThanOrEqual(FULL - ANSWER);
  });

  it.each([
    ['the story let go', { letGo: [TARGET] }],
    ['the player let go', { drop: [TARGET] }],
  ])('holds no scene that %s', async (_, memory) => {
    const { scenes, memories } = await play({ memory });
    expect(scenes).toEqual([]);
    expect(memories).toEqual(OLDER.filter((n) => n !== TARGET));
  });
});

describe('the narration request without Scene Recall', () => {
  it('holds no scene while Semantic Memory is on', async () => {
    store({ semanticMemory: 'true', semanticBandCap: '0' });
    expect(await play()).toMatchObject({ scenes: [], memories: OLDER });
  });

  it('ranks the memories by meaning, also with one that the player wrote again', async () => {
    store({ semanticMemory: 'true', semanticBandCap: '4' });
    expect(await play({ memory: { rewrite: [TARGET] } })).toMatchObject({ scenes: [], memories: [1, TARGET, ...OLDER.slice(-2)] });
  });

  it('holds only the newest memories in a full context', async () => {
    contextOf(FULL);
    const { scenes, memories } = await play({ indexed: false });
    expect(scenes).toEqual([]);
    expect(memories).toEqual(OLDER.slice(-memories.length));
    expect(memories).not.toContain(TARGET);
  });

  it('holds no memory and no scene with Memory Summaries off, and play leaves the model alone', async () => {
    store({ sceneRecall: 'true', memoryDigests: 'false' });
    expect(await play({ indexed: false })).toMatchObject({ scenes: [], memories: [] });
    expect(loadEmbeddingModel).not.toHaveBeenCalled();
    expect(embedTexts).not.toHaveBeenCalled();
  });
});
