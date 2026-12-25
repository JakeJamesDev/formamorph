import { useState } from 'react';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import {
  ENDPOINT, endpointTakesTools, MODEL, modelList, MORROW_QUERY, presetWithRecall, recallCall, regenerateMorrow, storeSettings, storySeed, turn, vigor,
} from '@/test/morrowStory';
import { withMemoryText, type TurnTextEdits } from '@/lib/turnTextEdits';
import { SettingsModal } from '@/components/modals/SettingsModal';
import { deleteModelVectors } from '@/lib/embeddingCache';
import { downloads, useDownloadsSync } from '@/lib/downloads/downloadsApp';
import { disposeEmbeddingModel, isEmbeddingModelReady, loadEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';

/** The recall Tool and the rewrite of a discovered character, with every semantic setting off: each uses a model
 *  that is on the device, and neither downloads one. */

const rewriteBound = vi.hoisted(() => {
  vi.stubEnv('VITE_DEFAULT_ENDPOINT', '');
  return { ms: 10_000 };
});
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
vi.mock('@/lib/memoryRelevance', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/memoryRelevance')>(),
  get REWRITE_EMBED_BOUND_MS() { return rewriteBound.ms; },
}));

/** What recall searches for. It shares no word with any memory but `WORDED`. */
const QUERY = 'an old debt';
const DIGEST = 'You promised Morrow a coin.';
/** `DIGEST` as the player rewrote it. */
const REWRITTEN = 'You swore to pay Morrow back.';
const DIARY = 'The stranger swore to pay me.';
const WORDED = 'The debt collector left the harbor.';
const CLOSE = new Set([QUERY, DIGEST, REWRITTEN, DIARY, MORROW_QUERY]);
/** The promise first, then enough turns that it is in neither the verbatim turns nor the newest eight summaries. */
const HISTORY = [
  turn('intro', { summary: 'You met a sailor.', narration: 'A sailor steps ashore.' }),
  turn('t0', { summary: DIGEST, diaries: { Morrow: DIARY } }),
  turn('t1', { summary: WORDED }),
  ...Array.from({ length: 11 }, (_, i) => turn(`t${i + 2}`)),
].flat();

let device: FakeEmbeddingDevice;
const story = storySeed(HISTORY, 'intro');
let showSettings: (open: boolean) => void;
function SettingsBeside() {
  useDownloadsSync(); // as the app root does
  const [open, setOpen] = useState(false);
  showSettings = setOpen;
  return open ? <SettingsModal isOpen onOpenChange={setOpen} initialTab="output" forcedMode="advanced" /> : null;
}

const toolReplies: string[] = [];
const rewriteRequests: string[] = [];
/** The scripted endpoint. The narrator calls recall once a turn when it is offered. */
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return modelList();
    const { messages, tools } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[]; tools?: { function: { name: string } }[] };
    const reply = messages.findLast((m) => m.role === 'tool');
    if (reply) toolReplies.push(reply.content);
    else if (tools?.some((tool) => tool.function.name === 'recall')) return recallCall(QUERY);
    const last = messages.at(-1)?.content ?? '';
    if (last.includes('A sailor steps ashore.') && !last.includes('I look around.')) rewriteRequests.push(last);
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    return sseResponse(sseReply(system.includes('stat tracker') ? 'No changes' : 'The tide turns.'));
  }));
}

const embedded = () => device.posted.filter(({ cmd, role }) => cmd === 'embed' && role === 'document').flatMap(({ texts }) => texts ?? []);
const indexed = (text: string) => waitFor(() => expect(embedded()).toContain(text));
/** Gives a load or an index that must not start the time to start. */
const idle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));

async function enter(edits?: TurnTextEdits) {
  const view = renderGameViewer(harborWorld({ stats: [vigor] }), { children: <SettingsBeside />, inGameplay: <story.Seed /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  act(() => story.seed(edits));
  return view;
}

/** Plays one turn and returns what recall gave the narrator. `during` runs after the action is sent. */
async function recallReply(during?: () => Promise<void>): Promise<string> {
  const before = toolReplies.length;
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I look around.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await during?.();
  await waitFor(() => expect(toolReplies).toHaveLength(before + 1));
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Regenerate Stats' }).at(-1)).toBeEnabled());
  return toolReplies[before];
}

beforeEach(async () => {
  // A vector that an earlier test stored would need no embedding.
  await deleteModelVectors(EMBEDDING_MODEL_ID);
  localStorage.clear();
  toolReplies.length = 0;
  rewriteRequests.length = 0;
  rewriteBound.ms = 10_000;
  device = stubEmbeddingDevice({ cached: true });
  device.vectorOf = (text) => Float32Array.from(CLOSE.has(text) ? [1, 0] : [0, 1]);
  storeSettings({
    endpointUrl: ENDPOINT, modelName: MODEL, thinkingMode: 'off', memoryDigests: 'true', toolsEnabled: 'true',
    memoryDefaultsMigrated: '1', semanticLore: 'false', memoryPriority: '0', reasoningSupport: endpointTakesTools(true), promptPresets: presetWithRecall(true),
  });
});
afterEach(async () => {
  cleanup();
  device.silentOn = null;
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

describe('the Downloads list during a game', () => {
  it('gives its download to the recall Tool, which keeps the model in memory', async () => {
    device.cached = [];
    await enter();
    await idle();
    expect(device.loads()).toBe(0);
    act(() => downloads().download('semanticModel'));
    await waitFor(() => expect(device.loads()).toBe(1));
    await act(async () => device.finish());
    await indexed(DIGEST);
    expect(isEmbeddingModelReady()).toBe(true);
    expect(await recallReply()).toContain(DIGEST);
  });

  it('deletes the model in the middle of a turn: the turn finishes, the setting is off, and recall matches by words', async () => {
    storeSettings({ semanticLore: 'true' });
    await enter();
    await indexed(DIGEST);
    // The turn now waits for the vector of its action.
    device.silentOn = 'embed';
    const asked = device.posted.length;
    const reply = await recallReply(async () => {
      await waitFor(() => expect(device.posted.slice(asked).map(({ cmd }) => cmd)).toContain('embed'));
      expect(downloads().getItems()[0].usedBy).toEqual(['Semantic Lore']);
      await act(() => downloads().remove('semanticModel'));
      device.silentOn = null;
    });
    expect(reply).toContain(WORDED);
    expect(reply).not.toContain(DIGEST);
    expect(localStorage.getItem('FORMAMORPH_semanticLore')).toBe('false');
    expect(device.cached).toEqual([]);
    expect(await recallReply()).toContain(WORDED);
    expect(device.loads()).toBe(1);
  });
});

describe('the recall Tool with every semantic setting off', () => {
  it('finds a memory that shares no word with the query', async () => {
    await enter();
    await indexed(DIGEST);
    const reply = await recallReply();
    expect(reply).toContain(DIGEST);
    expect(reply).not.toContain('You waited');
  });

  it('finds a diary entry that shares no word with the query while Character Diaries is on', async () => {
    storeSettings({ characterDiaries: 'true' });
    await enter();
    await indexed(DIARY);
    const reply = await recallReply();
    expect(reply).toContain(DIARY);
  });

  it('indexes no diary entry while Character Diaries is off', async () => {
    await enter();
    await indexed(DIGEST);
    await idle();
    expect(embedded()).not.toContain(DIARY);
  });

  it('matches by words and asks for no model file without the model', async () => {
    device.cached = [];
    await enter();
    const reply = await recallReply();
    expect(reply).toContain(WORDED);
    expect(reply).not.toContain(DIGEST);
    expect(device.loads()).toBe(0);
  });

  it('matches by meaning after the help window downloads the model', async () => {
    device.cached = [];
    await enter();
    expect(await recallReply()).not.toContain(DIGEST);

    const help = loadEmbeddingModel('help');
    await waitFor(() => expect(device.loads()).toBe(1));
    await act(async () => { device.finish(); await help; });
    await indexed(DIGEST);
    expect(await recallReply()).toContain(DIGEST);
    expect(device.loads()).toBe(1);
  });

  it('keeps a model that the help window lets go of', async () => {
    device.cached = [];
    await enter();
    const help = loadEmbeddingModel('help');
    await waitFor(() => expect(device.loads()).toBe(1));
    await act(async () => { device.finish(); await help; });
    await indexed(DIGEST);
    await act(() => disposeEmbeddingModel('help'));
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('has the memories of a resumed story indexed before the first action', async () => {
    device.holdLoads = true;
    await enter();
    await waitFor(() => expect(device.loads()).toBe(1));
    expect(embedded()).toEqual([]);
    await act(async () => device.finish());
    await indexed(DIGEST);
    expect(toolReplies).toEqual([]);
  });

  it('does not embed the action, which no semantic setting reads', async () => {
    await enter();
    await indexed(DIGEST);
    await recallReply();
    expect(device.posted.filter(({ role }) => role === 'query').flatMap(({ texts }) => texts)).toEqual([QUERY]);
  });
});

describe('a cached model that recall cannot use', () => {
  it.each([
    ['Tools is off', { toolsEnabled: 'false' }],
    ['the preset has recall off', { promptPresets: presetWithRecall(false) }],
    ['Memory Summaries is off', { memoryDigests: 'false' }],
    ['the endpoint takes no Tools', { reasoningSupport: endpointTakesTools(false) }],
  ])('stays closed while %s', async (_name, settings: Record<string, string>) => {
    storeSettings(settings);
    await enter();
    await idle();
    expect(device.loads()).toBe(0);
  });

  it('closes when the player turns Tools off, and opens again with Tools on', async () => {
    await enter();
    await indexed(DIGEST);
    act(() => showSettings(true));
    const tools = screen.getByRole('checkbox', { name: 'Tools' });
    fireEvent.click(tools);
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
    fireEvent.click(tools);
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
  });

  it('closes when the player leaves the game', async () => {
    const { unmountView } = await enter();
    await indexed(DIGEST);
    unmountView();
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });
});

it('the recall Tool keeps the model when the last semantic setting goes off', async () => {
  storeSettings({ semanticLore: 'true' });
  await enter();
  await indexed(DIGEST);
  act(() => showSettings(true));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Semantic Lore' }));
  await idle();
  expect(isEmbeddingModelReady()).toBe(true);
  expect(device.loads()).toBe(1);
});

describe('the rewrite of a discovered character with Tools and every semantic setting off', () => {
  beforeEach(() => storeSettings({ toolsEnabled: 'false' }));

  /** Rewrites the character and returns what the request carried. */
  async function rewrite(): Promise<string> {
    await regenerateMorrow();
    await waitFor(() => expect(rewriteRequests).toHaveLength(1));
    await within(screen.getByRole('dialog')).findByText('The tide turns.');
    return rewriteRequests[0];
  }

  it('uses that character’s closest memories, then closes the model', async () => {
    await enter();
    await idle();
    expect(device.loads()).toBe(0);
    expect(await rewrite()).toContain(DIGEST);
    expect(device.loads()).toBe(1);
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('puts the closest memories before the diary', async () => {
    storeSettings({ characterDiaries: 'true' });
    await enter();
    const sent = await rewrite();
    expect(sent).toContain(DIGEST);
    expect(sent).not.toContain(DIARY);
  });

  it('uses a memory as the player rewrote it', async () => {
    await enter(withMemoryText({}, 't0', REWRITTEN, 'player'));
    const sent = await rewrite();
    expect(sent).toContain(REWRITTEN);
    expect(sent).not.toContain(DIGEST);
  });

  it('uses the stored memories with Memory Summaries off', async () => {
    storeSettings({ memoryDigests: 'false' });
    await enter();
    expect(await rewrite()).toContain(DIGEST);
  });

  it('keeps a model that the help window holds', async () => {
    await loadEmbeddingModel('help');
    await enter();
    expect(await rewrite()).toContain(DIGEST);
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it.each([
    ['the diary, with Character Diaries on', { characterDiaries: 'true' }, DIARY],
    ['the newest summaries', {}, 'You waited at t12.'],
    ['the newest narration, with Memory Summaries off', { memoryDigests: 'false' }, 'Morrow nods at t12.'],
  ])('uses %s, and asks for no model file, without the model', async (_name, settings: Record<string, string>, source) => {
    storeSettings(settings);
    device.cached = [];
    await enter();
    const sent = await rewrite();
    expect(sent).toContain(source);
    expect(sent).not.toContain(DIGEST);
    expect(device.loads()).toBe(0);
  });

  it.each(['load', 'embed'])('uses the diary when the model is slow to %s', async (step) => {
    storeSettings({ characterDiaries: 'true' });
    rewriteBound.ms = 200;
    device.silentOn = step;
    await enter();
    const sent = await rewrite();
    expect(sent).toContain(DIARY);
    expect(sent).not.toContain(DIGEST);
  });

  it('stops after a cancel, sends nothing, and closes the model', async () => {
    device.silentOn = 'embed';
    await enter();
    await regenerateMorrow();
    await waitFor(() => expect(device.posted.some(({ cmd }) => cmd === 'embed')).toBe(true));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
    await idle();
    expect(rewriteRequests).toEqual([]);
  });
});
