import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { capabilityCheckReply, isCapabilityCheck, sseReply, sseResponse } from '@/test/aiTextFixtures';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { scriptPrompts } from '@/lib/scriptPrompts';
import { parseTurnContent } from '@/lib/turnDigest';
import type { Effect, Entity, PlayerStat, Script, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A live turn whose landing ends after the player loaded a save, or after a Stop and a newer turn. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
/** Holds the script runs of one kind open, as a slow script would, until the test lets them end. */
const gate = vi.hoisted(() => {
  const state: { on: string | null; started: number; open: () => void; opened: Promise<void> } = { on: null, started: 0, open: () => {}, opened: Promise.resolve() };
  return Object.assign(state, {
    hold(kind: string) {
      state.on = kind;
      state.started = 0;
      state.opened = new Promise<void>((resolve) => { state.open = resolve; });
    },
    async pass(kind: string) {
      if (state.on !== kind) return;
      state.started += 1;
      await state.opened;
    },
  });
});
vi.mock('@/lib/statCodeTurn', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/statCodeTurn')>();
  return {
    ...actual,
    runStatCodeTurn: async (...args: Parameters<typeof actual.runStatCodeTurn>) => {
      const result = await actual.runStatCodeTurn(...args);
      await gate.pass(String(args[0].timing));
      return result;
    },
    runItemScripts: async (...args: Parameters<typeof actual.runItemScripts>) => {
      const result = await actual.runItemScripts(...args);
      await gate.pass('item');
      return result;
    },
    runEffectTick: async (...args: Parameters<typeof actual.runEffectTick>) => {
      const result = await actual.runEffectTick(...args);
      await gate.pass('eachTurn');
      return result;
    },
  };
});
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 1, descriptors: [] };
const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [] };
const poison: Effect = {
  id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: [{ id: 'tick', timing: 'eachTurn', code: 'stats.Vigor.value -= 1;' }],
};
const dread: Effect = {
  id: 'dread', name: 'Dread', description: '', duration: { kind: 'permanent' }, modifiers: [{ id: 'b', kind: 'trait', traitId: 'bold' }],
};
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [bold] };
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const worldOf = (scripts: readonly Script[]): World => ({
  ...harborWorld({ stats: [vigor], entities: [ash] }), effects: [poison, dread],
  items: [{ id: 'gem', name: 'Gem', equipRequires: [], modifiers: [], scripts: [script('got', 'gained', 'stats.Vigor.value += 1;')] }],
  scripts,
} as unknown as World);

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const state = () => {
  const g = gameplay();
  return structuredClone({
    stats: g.globalStats, entityStats: g.entityStats, traits: g.globalTraits, owned: g.ownedTraits, items: g.itemInstances, modifiers: g.modifiers,
    notes: g.memoryNotes, gameTime: g.gameTime, choices: g.choices, tells: g.scriptTells, history: g.fullMessageHistory, pages: g.gameStates,
  });
};
const turnAt = (index: number) => parseTurnContent(gameplay().fullMessageHistory.filter((m) => m.role === 'assistant').at(index)?.content ?? '');

let narrations = 0;
/** Set, the next narrations send their text and never end until aborted. */
let holdNarration = false;
let finishNarration = () => {};
const endpoint = async (_url: string, init?: RequestInit) => {
  if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const body = JSON.parse(init.body as string) as { messages?: { role: string; content: string }[] };
  if (isCapabilityCheck(body)) return capabilityCheckReply();
  const messages = body.messages ?? [];
  const system = messages.find((m) => m.role === 'system')?.content ?? '';
  if (system.includes('stat tracker')) return sseResponse(sseReply(JSON.stringify({ 'Global Stats': { Vigor: -9 } })));
  if (system.includes('inventory keeper')) return sseResponse(sseReply(JSON.stringify({ operations: [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'you' }] })));
  if (system.includes('player choice writer')) return sseResponse(sseReply('1. Wait\n2. Go'));
  narrations += 1;
  const text = `The bell rings ${narrations}. The tide turns.`;
  if (!holdNarration) return sseResponse(sseReply(text));
  return new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
      finishNarration = () => {
        controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
        controller.close();
      };
      init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError')));
    },
  }), { headers: { 'Content-Type': 'text/event-stream' } });
};

const box = () => screen.getByPlaceholderText(/Type your action/) as HTMLTextAreaElement;
const runOut = () => act(async () => { for (let n = 0; n < 15; n += 1) await new Promise((resolve) => setTimeout(resolve, 2)); });
const letGo = async () => {
  gate.on = null;
  gate.open();
  await runOut();
};
const idle = () => waitFor(() => { expect(gameplay().isWaitingForAI).toBe(false); expect(box()).toBeEnabled(); });
const stop = () => fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
const send = (action: string) => {
  fireEvent.change(box(), { target: { value: action } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
};
async function playTurn(action: string) {
  const turns = gameplay().gameStates.length;
  send(action);
  await waitFor(() => expect(gameplay().gameStates.length).toBe(turns + 1));
  await idle();
}

/** A game two turns in, saved after the second. */
async function start(scripts: readonly Script[]) {
  renderGameViewer(worldOf(scripts), { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  vi.stubGlobal('fetch', vi.fn(endpoint));
  await playTurn('I wait.');
  await playTurn('I wait again.');
  await act(async () => { await gameplay().saveGame('slot', 'Sedge Landing', 'w1'); });
}

/** Loads the save through the menu, as the player does. */
async function loadSlot() {
  fireEvent.click(screen.getAllByRole('button', { name: 'Load Game' })[0]);
  const loads = gameplay().saveLoads;
  fireEvent.click(await screen.findByText('slot'));
  await waitFor(() => expect(gameplay().saveLoads).toBe(loads + 1));
  await runOut();
}

const AFTER = 'if (turn.number === 3) { stats.Vigor.value += 30; memory.add("Third turn."); memory.pin("A third pin."); player.tell("Third."); }';
const poisoned = script('poisoned', 'before', 'stats.Vigor.value += 2; if (turn.number === 2) effects.Poison.apply(persona);');

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  narrations = 0;
  holdNarration = false;
  gate.on = null;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { gate.open(); scriptPrompts.pending().forEach(({ id }) => scriptPrompts.cancel(id)); vi.unstubAllGlobals(); });

describe('a save loaded while a live turn runs', () => {
  it('lands nothing of a turn that waits on an After the AI question', async () => {
    await start([script('after', 'after', `if (turn.number === 3) player.confirm("Board?"); ${AFTER}`)]);
    send('I board.');
    await screen.findByRole('group', { name: 'Board?' });
    await loadSlot();
    const loaded = state();
    expect(loaded.history).toHaveLength(4);
    expect(scriptPrompts.pending()).toEqual([]);
    await runOut();
    expect(state()).toEqual(loaded);
    await idle();
  });

  it.each(['before', 'after', 'item', 'eachTurn'])('lands nothing of a turn whose %s run is open', async (kind) => {
    await start([poisoned, script('after', 'after', AFTER)]);
    gate.hold(kind);
    send('I board.');
    await waitFor(() => expect(gate.started).toBe(1));
    await loadSlot();
    const loaded = state();
    expect(loaded.history).toHaveLength(4);
    expect(gameplay().isWaitingForAI).toBe(false);
    await letGo();
    expect(state()).toEqual(loaded);
    await idle();
    expect(scriptPrompts.pending()).toEqual([]);
  });

  it('leaves a turn sent in the loaded save alone when the old turn unwinds', async () => {
    await start([
      script('early', 'before', 'stats.Vigor.value += 2;'),
      script('output', 'output', 'if (turn.number === 3) memory.add("Output.");'),
    ]);
    gate.hold('before');
    send('I board.');
    await waitFor(() => expect(gate.started).toBe(1));
    await loadSlot();
    gate.on = null;
    holdNarration = true;
    send('I sail.');
    await waitFor(() => expect(gameplay().fullMessageHistory).toHaveLength(6));
    await letGo();
    expect(gameplay().isWaitingForAI).toBe(true);
    holdNarration = false;
    act(() => finishNarration());
    await idle();
    await waitFor(() => expect(gameplay().gameStates).toHaveLength(3));
    expect(gameplay().fullMessageHistory).toHaveLength(6);
    // One line per sentence of the newer turn's narration.
    expect(turnAt(2)?.codeMemory).toEqual(['Output.', 'Output.']);
  });

  it('keeps the turn running when the load fails', async () => {
    await start([script('after', 'after', AFTER)]);
    gate.hold('after');
    send('I board.');
    await waitFor(() => expect(gate.started).toBe(1));
    const slot = (await getAllSaveRecords()).find((record) => record.name === 'slot')!;
    fireEvent.click(screen.getAllByRole('button', { name: 'Load Game' })[0]);
    const row = await screen.findByText('slot');
    await deleteSaveRecord(slot.id);
    fireEvent.click(row);
    await runOut();
    await letGo();
    await idle();
    expect(turnAt(2)?.codeMemory).toEqual(['Third turn.']);
  });

  it('streams nothing of a narration into the loaded story', async () => {
    await start([script('after', 'after', AFTER)]);
    const saved = turnAt(-1)?.turnId;
    holdNarration = true;
    send('I board.');
    await waitFor(() => expect(gameplay().fullMessageHistory).toHaveLength(6));
    await loadSlot();
    expect(gameplay().fullMessageHistory).toHaveLength(4);
    expect(turnAt(-1)?.turnId).toBe(saved);
    await idle();
  });
});

describe('a live turn stopped during its landing', () => {
  it.each(['after', 'item', 'eachTurn'])('lands whole before another turn can start, with its %s run held', async (kind) => {
    await start([poisoned, script('after', 'after', AFTER)]);
    gate.hold(kind);
    send('I board.');
    await waitFor(() => expect(gate.started).toBe(1));
    stop();
    await runOut();
    const third = turnAt(2)?.turnId;
    const sent = narrations;
    fireEvent.change(box(), { target: { value: 'I sail.' } });
    fireEvent.keyDown(box(), { key: 'Enter' });
    await runOut();
    expect(narrations).toBe(sent);
    expect(gameplay().fullMessageHistory).toHaveLength(6);
    expect(gameplay().isWaitingForAI).toBe(true);
    await letGo();
    await idle();
    expect(turnAt(2)).toMatchObject({ turnId: third, codeMemory: ['Third turn.'] });
    expect(gameplay().gameStates).toHaveLength(3);
    expect(gameplay().gameStates[2].globalStats).toEqual(gameplay().globalStats);
    await playTurn('I sail.');
    expect(turnAt(2)).toMatchObject({ turnId: third, codeMemory: ['Third turn.'] });
    expect(gameplay().gameStates).toHaveLength(4);
  });

  it('cancels a question the landing asks after the Stop at the next press', async () => {
    await start([
      script('ask', 'after', 'if (turn.number === 3) player.confirm("Board?");'),
      script('again', 'after', 'if (turn.number === 3) player.confirm("Really?");'),
      script('after', 'after', AFTER),
    ]);
    send('I board.');
    await screen.findByRole('group', { name: 'Board?' });
    stop();
    await screen.findByRole('group', { name: 'Really?' });
    stop();
    await idle();
    expect(scriptPrompts.pending()).toEqual([]);
    expect(turnAt(2)?.codeMemory).toEqual(['Third turn.']);
  });

  it('keeps the lines a between-turn run left while it ran', async () => {
    await start([
      script('grant', 'before', 'if (turn.number === 3) effects.Dread.apply(persona);'),
      script('sw', 'switch', 'memory.add("Switched.");'),
      script('after', 'after', AFTER),
    ]);
    gate.hold('after');
    send('I board.');
    await waitFor(() => expect(gate.started).toBe(1));
    await runOut();
    stop();
    await runOut();
    await letGo();
    await idle();
    await waitFor(() => expect(turnAt(2)?.codeMemory).toEqual(['Third turn.', 'Switched.']));
  });
});
