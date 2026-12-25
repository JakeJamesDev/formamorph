import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';

import { serializeTurnContent } from '@/lib/turnDigest';
import { embedTexts, loadEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { putVector } from '@/lib/embeddingCache';
import { vectorKey } from '@/lib/memoryRelevance';
import trained from '@/lib/memoryFilterWeights.json';
import { decodeVector } from '@/lib/vectorBase64';
import { estimateTokens } from '@/lib/memoryUtils';
import { presetStoreCodec, type PromptPresetStore } from '@/lib/promptPresets';
import type { ChatMessage, PlayerStat } from '@/types';
import { useTestGameplay } from '@/test/testGameplay';

/** Which memories and scenes a turn's requests hold, with the stored settings of a player. */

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

let seed: (memory?: { drop?: number[]; rewrite?: number[] }) => void;
function Seed() {
  const play = useTestGameplay();
  seed = ({ drop = [], rewrite = [] } = {}) => {
    play.setFullMessageHistory(numbers.flatMap((n): ChatMessage[] => [
      { role: 'user', content: `Action ${n}.` },
      { role: 'assistant', content: serializeTurnContent({ narration: scene(n), choices: [], stat_changes: [], turnId: `t${n}`, summary: digest(n) }) },
    ]));
    play.setMemoryPins(Object.fromEntries(drop.map((n) => [`t${n}`, 'drop' as const])));
    play.setTurnTextEdits(Object.fromEntries(rewrite.map((n) => [`t${n}`, { memory: { text: REWRITE, source: 'player' as const } }])));
    play.setIsGameStarted(true);
  };
  return null;
}

type Message = { role: string; content: string };

/** The scripted endpoint. Returns the messages of every narration request and every Planning request. */
function stubEndpoint() {
  const narrations: Message[][] = [];
  const plans: Message[][] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: Message[] };
    if (messages[0].content.startsWith('NARRATOR')) narrations.push(messages);
    if (messages[0].content.startsWith('PLANNER')) plans.push(messages);
    return sseResponse(sseReply('The tide turns.'));
  }));
  return { narrations, plans };
}

const store = (settings: Record<string, string>) =>
  Object.entries(settings).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));

/** Plays one turn and returns what its narration request holds of the old turns, and the memories in its Planning request. */
async function play({ memory, indexed = true, action = ACTION }: { memory?: Parameters<typeof seed>[0]; indexed?: boolean; action?: string } = {}) {
  renderGameViewer(harborWorld({ stats: [vigor] }), { inGameplay: <Seed /> });
  const box = await screen.findByPlaceholderText(/Type your action/);
  const { narrations, plans } = stubEndpoint();
  act(() => seed(memory));
  if (indexed) await waitFor(() => numbers.forEach((n) => expect(putVector).toHaveBeenCalledWith(vectorKey(memory?.rewrite?.includes(n) ? REWRITE : digest(n)), expect.anything())));
  fireEvent.change(box, { target: { value: action } });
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
    planned: plans.map((plan) => found(plan.at(-1)!.content, 'Memory')),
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
    presets: [{ id: 'mine', name: 'Mine', values: { systemPrompt: 'NARRATOR', thinkingPrompt: 'PLANNER', recapUserPrompt: 'RECAP', rehydrateUserPrompt: 'RECALL' } as never, style: 'markdown' }],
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

  it('holds a scene whose memory the limit left out, beside as many memories as the limit allows', async () => {
    store({ limitMemories: 'true', memoryLimit: '3' });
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

  it('holds no scene that the player let go', async () => {
    const { scenes, memories } = await play({ memory: { drop: [TARGET] } });
    expect(scenes).toEqual([]);
    expect(memories).toEqual(OLDER.filter((n) => n !== TARGET));
  });
});

describe('the narration request without Scene Recall', () => {
  it('holds no scene while Memory Priority is at Most Relevant', async () => {
    store({ memoryPriority: '1' });
    expect(await play()).toMatchObject({ scenes: [], memories: OLDER });
  });

  it('ranks the memories by meaning, also with one that the player wrote again', async () => {
    store({ limitMemories: 'true', memoryLimit: '4', memoryPriority: '1' });
    expect(await play({ memory: { rewrite: [TARGET] } })).toMatchObject({ scenes: [], memories: [1, TARGET, ...OLDER.slice(-2)] });
  });

  it('holds the opening and the newest memories in a full context', async () => {
    contextOf(FULL);
    store({ memoryPriority: '0' });
    const { scenes, memories } = await play({ indexed: false });
    expect(scenes).toEqual([]);
    expect(memories).toEqual([1, ...OLDER.slice(1 - memories.length)]);
    expect(memories.length).toBeLessThan(OLDER.length);
    expect(memories).not.toContain(TARGET);
  });

  it('leaves out more memories for a long action, and stays inside the context', async () => {
    contextOf(FULL);
    const action = `I tell Morrow all of it. ${'Then the boat turned and we lost the oar. '.repeat(24)}`.trim();
    const { memories, tokens } = await play({ indexed: false, action });
    expect(tokens).toBeLessThanOrEqual(FULL - ANSWER);
    expect(memories.length).toBeLessThan(OLDER.length);
  });

  it('holds no memory and no scene with Memory Summaries off, and play leaves the model alone', async () => {
    store({ sceneRecall: 'true', memoryDigests: 'false', memoryDefaultsMigrated: '1', semanticLore: 'false' });
    expect(await play({ indexed: false })).toMatchObject({ scenes: [], memories: [] });
    expect(loadEmbeddingModel).not.toHaveBeenCalled();
    expect(embedTexts).not.toHaveBeenCalled();
  });
});

describe('Limit Memories and Memory Priority', () => {
  it('send the opening and the newest of the rest at Newest, with no model', async () => {
    store({ limitMemories: 'true', memoryLimit: '5', memoryPriority: '0', memoryDefaultsMigrated: '1', semanticLore: 'false' });
    expect(await play({ indexed: false })).toMatchObject({ memories: [1, ...OLDER.slice(-4)] });
    expect(loadEmbeddingModel).not.toHaveBeenCalled();
    expect(embedTexts).not.toHaveBeenCalled();
  });

  it('send the closest memory too at a middle split', async () => {
    store({ limitMemories: 'true', memoryLimit: '5', memoryPriority: '0.5' });
    expect(await play()).toMatchObject({ memories: [1, TARGET, ...OLDER.slice(-3)] });
  });

  it('keep the limit, with the newest, when the action has no vector', async () => {
    store({ limitMemories: 'true', memoryLimit: '5', memoryPriority: '0.5' });
    vi.mocked(embedTexts).mockImplementation(async (texts) => {
      if (texts.includes(ACTION)) throw new Error('timed out');
      return texts.map(vectorOf);
    });
    expect(await play()).toMatchObject({ memories: [1, ...OLDER.slice(-4)] });
  });

  it('keep every memory that fits while Limit Memories is off, whatever number it has', async () => {
    store({ limitMemories: 'false', memoryDefaultsMigrated: '1', memoryLimit: '5' });
    expect(await play({ indexed: false })).toMatchObject({ memories: OLDER });
  });

  it('give Planning the same memories, and the summaries of the turns that narration has word for word', async () => {
    store({ limitMemories: 'true', memoryLimit: '5', memoryPriority: '0.5', thinkingMode: 'precall' });
    const { memories, planned } = await play();
    expect(memories).toEqual([1, TARGET, ...OLDER.slice(-3)]);
    expect(planned).toEqual([[...memories, 13, 14, 15]]);
  });

  describe('with a passing moment', () => {
    const MINOR = 10;
    /** The minor memory points away from the filter's weights. The others lie across them, so they tie above it. */
    beforeEach(() => {
      const weights = decodeVector(trained.weights);
      vi.mocked(embedTexts).mockImplementation(async (texts) => texts.map((text) => {
        const n = numbers.find((number) => text === digest(number));
        if (n === MINOR) return weights.map((w) => -w);
        const v = new Float32Array(weights.length);
        const at = 2 * (n ?? 0);
        const length = Math.hypot(weights[at], weights[at + 1]);
        v[at] = weights[at + 1] / length;
        v[at + 1] = -weights[at] / length;
        return v;
      }));
    });

    it('leave it out of narration and Planning at the default settings, with room to spare', async () => {
      store({ thinkingMode: 'precall' });
      const { memories, planned } = await play();
      expect(memories).toEqual(OLDER.filter((n) => n !== MINOR));
      expect(planned).toEqual([[...memories, 13, 14, 15]]);
    });

    it('send it with no limit', async () => {
      store({ limitMemories: 'false', memoryDefaultsMigrated: '1' });
      expect(await play()).toMatchObject({ memories: OLDER });
    });
  });
});
