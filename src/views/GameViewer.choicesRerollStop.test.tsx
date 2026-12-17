import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { parseTurnContent } from '@/lib/turnDigest';
import { callingTool, offerToolsToNarration } from '@/test/moveTurns';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { PlayerStat, Script, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A Stop during a choices re-roll puts the turn's own choices back, and the stopped re-roll writes nothing more. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
/** Holds the script runs of one kind open, as a slow script would, until the test lets them end. */
const gate = vi.hoisted(() => {
  const state: { on: string; started: number; open: () => void; opened: Promise<void> } = { on: '', started: 0, open: () => {}, opened: Promise.resolve() };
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
    runSwitchScripts: async (...args: Parameters<typeof actual.runSwitchScripts>) => {
      const result = await actual.runSwitchScripts(...args);
      await gate.pass('switch');
      return result;
    },
  };
});
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: -1, max: 100, value: 50, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const brave: Trait = {
  id: 'brave', name: 'Brave', modifiers: [], playerToggle: true,
  scripts: [script('sw', 'switch', 'stats.Vigor.value = 80; stats.Seen.value = turn.narration.length; memory.add("Brave now.");')],
};
const BOARD = script('board', 'after', 'turn.choices.push("Board " + turn.number);');
/** An On Call run of a new turn switches Brave, whose script reads that turn's page: still empty, so any text is another turn's. */
const PEEK = { ...scriptWorldTool('peek', 'peek', 'traits.Brave.enabled = true;', 'call'), offeredTo: ['narration'] };
/** A before box gives the replay a run to be held in. */
const BOX = script('box', 'before', 'stats.Vigor.value += 1;');

// The world's older optional arrays have no place here, so the literal is cast.
const worldOf = (scripts: readonly Script[]): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor'), stat('seen', 'Seen')] }),
  traits: [brave],
  tools: [PEEK],
  scripts,
} as unknown as World);

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const statValue = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;

/** The choices on screen, the turns as stored, and every page snapshot. */
const turnState = () => {
  const g = gameplay();
  return structuredClone({ choices: g.choices, history: g.fullMessageHistory, pages: g.gameStates, stats: g.globalStats });
};
const stored = (turn: ReturnType<typeof turnState>) => parseTurnContent(turn.history.at(-1)!.content)?.choices;

let choiceCalls = 0;
/** Whether the endpoint leaves each choices request open: 'bare' answers nothing, 'partial' streams one row first. */
let holdChoices: '' | 'bare' | 'partial' = '';
/** Holds every narration until `answer` is called. */
let heldNarration: { wait: Promise<void>; answer: () => void } | null = null;
const holdNarration = () => {
  let answer = () => {};
  heldNarration = { wait: new Promise<void>((resolve) => { answer = resolve; }), answer };
  return () => { answer(); heldNarration = null; };
};
/** The new turn's scripts before the AI ran, and its narration request is out. */
const narrating = () => waitFor(() => expect(gameplay().fullMessageHistory.at(-1)?.role).toBe('user'));

function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      const frames = sseReply(`1. Wait ${choiceCalls}\n2. Go ${choiceCalls}`);
      if (!holdChoices) return sseResponse(frames);
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          if (holdChoices === 'partial') for (const frame of frames.slice(0, -1)) controller.enqueue(new TextEncoder().encode(frame));
          init.signal?.addEventListener('abort', () => controller.error(new DOMException('Aborted', 'AbortError')));
        },
      }), { headers: { 'Content-Type': 'text/event-stream' } });
    }
    if (system.includes('stat tracker')) return sseResponse(sseReply('No changes.'));
    await heldNarration?.wait;
    return sseResponse(sseReply('The bell rings.'));
  }));
}

const stop = () => fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
const rerollButton = () => screen.getAllByRole('button', { name: 'Regenerate Choices' }).at(-1)!;
const idle = async () => {
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(false));
  await waitFor(() => expect(rerollButton()).toBeEnabled());
};
/** Lets every promise and render a stopped re-roll still has queued run out. */
const runOut = () => act(async () => { for (let n = 0; n < 50; n += 1) await new Promise((resolve) => setTimeout(resolve, 2)); });
const letGo = async () => {
  gate.on = '';
  gate.open();
  await runOut();
};
const send = (action: string) => {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: action } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
};
const landed = async (turns: number) => {
  await waitFor(() => expect(gameplay().gameStates).toHaveLength(turns));
  await idle();
};

async function mount(scripts: readonly Script[], over: Partial<Parameters<typeof renderGameViewer>[1]> = {}) {
  renderGameViewer(worldOf(scripts), { inGameplay: <Probe />, ...over });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
}

/** A game whose second turn just ended. */
async function start(scripts: readonly Script[]) {
  await mount(scripts);
  send('I wait.');
  await landed(1);
  send('I wait again.');
  await landed(2);
  const turn = turnState();
  expect(turn.choices.length).toBeGreaterThan(0);
  expect(stored(turn)).toEqual(turn.choices);
  return turn;
}

async function rerollHeldAtRequest(how: 'bare' | 'partial' = 'bare') {
  const asked = choiceCalls;
  holdChoices = how;
  fireEvent.click(rerollButton());
  await waitFor(() => expect(choiceCalls).toBe(asked + 1));
  await waitFor(() => expect(gameplay().isWaitingForAI).toBe(true));
}
async function rerollHeldAt(kind: string) {
  gate.hold(kind);
  fireEvent.click(rerollButton());
  await waitFor(() => expect(gate.started).toBe(1));
}
/** The Traits tab's checkbox for Brave. */
async function braveBox() {
  act(() => gameplay().setActiveTab('traits'));
  const section = await screen.findByRole('group', { name: 'Global' });
  const header = within(section).getByRole('button', { name: /^Global,/ });
  if (header.getAttribute('aria-expanded') !== 'true') fireEvent.click(header);
  const folded = within(section).queryByRole('button', { name: /^Disabled/ });
  if (folded?.getAttribute('aria-expanded') === 'false') fireEvent.click(folded);
  const box = await within(section).findByRole('checkbox', { name: /Brave/ });
  await waitFor(() => expect(box).toBeEnabled());
  return box;
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  choiceCalls = 0;
  holdChoices = '';
  heldNarration = null;
  gate.on = '';
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  offerToolsToNarration();
});
afterEach(() => { gate.open(); heldNarration?.answer(); vi.unstubAllGlobals(); });

describe('a Stop while the choices request runs', () => {
  it.each<[string, Script[], 'bare' | 'partial']>([
    ['partial reply, no choices script', [], 'partial'], ['bare reply, a choices script', [BOARD], 'bare'],
  ])('puts the turn’s choices back at the press (%s)', async (_label, scripts, how) => {
    const turn = await start(scripts);
    await rerollHeldAtRequest(how);
    await waitFor(() => expect(gameplay().choices).toEqual(how === 'partial' ? ['Wait 3', 'Go 3'] : []));
    stop();
    expect(gameplay().isWaitingForAI).toBe(false);
    expect(turnState()).toEqual(turn);
    await runOut();
    await idle();
    expect(turnState()).toEqual(turn);
  });

  it('shows the turn’s choices when the player pages back and forward, and once a newer turn passes it', async () => {
    const turn = await start([BOARD]);
    await rerollHeldAtRequest();
    stop();
    await idle();
    await runOut();
    act(() => gameplay().setUserPage(1));
    await waitFor(() => expect(gameplay().isViewingPast).toBe(true));
    act(() => gameplay().setUserPage(null));
    await waitFor(() => expect(gameplay().isViewingPast).toBe(false));
    expect(gameplay().viewChoices).toEqual(turn.choices);
    expect(gameplay().gameStates[1].choices).toEqual(turn.choices);
    holdChoices = '';
    send('I go on.');
    await landed(3);
    act(() => gameplay().setUserPage(2));
    await waitFor(() => expect(gameplay().isViewingPast).toBe(true));
    expect(gameplay().viewChoices).toEqual(turn.choices);
  });
});

describe('a stopped choices re-roll', () => {
  it.each([['before'], ['after']])('writes nothing when the %s run the Stop found open ends', async (kind) => {
    const turn = await start([BOX, BOARD]);
    await rerollHeldAt(kind);
    stop();
    expect(turnState()).toEqual(turn);
    await letGo();
    await idle();
    expect(turnState()).toEqual(turn);
  });

  it.each([['before'], ['after']])('writes nothing into a turn sent after it, when its %s run ends under that turn', async (kind) => {
    const turn = await start([BOX, BOARD]);
    await rerollHeldAt(kind);
    stop();
    await idle();
    callingTool('peek', () => heldNarration?.wait);
    const release = holdNarration();
    // The new turn's own runs pass; the old re-roll's run stays held.
    gate.on = '';
    send('I leave.');
    await narrating();
    expect(gameplay().choices).toEqual([]);
    await letGo();
    expect(gameplay().choices).toEqual([]);
    expect(gameplay().isWaitingForAI).toBe(true);
    release();
    await landed(3);
    const after = turnState();
    expect(after.choices).toEqual(['Wait 4', 'Go 4', 'Board 3']);
    expect(stored(after)).toEqual(after.choices);
    expect(after.pages[2].choices).toEqual(after.choices);
    expect(statValue('seen')).toBe(0);
    // The stopped turn is in the past as it was.
    expect(after.history.slice(0, 4)).toEqual(turn.history);
  });

  it('shows nothing of a new turn’s scripted choices before its scripts set them', async () => {
    await start([BOX, BOARD]);
    await rerollHeldAt('before');
    stop();
    await idle();
    const release = holdNarration();
    const open = gate.open;
    gate.hold('after');
    send('I leave.');
    await narrating();
    // The re-roll's run ends while the new turn holds its choices for its script batch.
    open();
    await runOut();
    release();
    await waitFor(() => expect(gate.started).toBe(1));
    await runOut();
    expect(gameplay().choices).toEqual([]);
    await letGo();
    await landed(3);
    expect(gameplay().choices).toEqual(['Wait 4', 'Go 4', 'Board 3']);
  });

  it('leaves a script run between turns the finished turn to read, while the stopped replay is still open', async () => {
    await start([BOX, BOARD]);
    await rerollHeldAt('before');
    stop();
    await idle();
    fireEvent.click(await braveBox());
    await waitFor(() => expect(statValue('seen')).toBe('The bell rings.'.length));
    await letGo();
  });

  it.each([['was open at the Stop', false], ['ended while the re-roll ran', true]])('lands the switch run of a player’s trait toggle that %s', async (_label, early) => {
    const turn = await start([BOARD]);
    const box = await braveBox();
    gate.hold('switch');
    fireEvent.click(box);
    await waitFor(() => expect(gate.started).toBe(1));
    await rerollHeldAtRequest();
    if (early) await letGo();
    stop();
    await idle();
    if (!early) await letGo();
    await waitFor(() => expect(statValue('vigor')).toBe(80));
    await waitFor(() => expect(gameplay().fullMessageHistory.at(-1)!.content).toContain('Brave now.'));
    expect(gameplay().choices).toEqual(turn.choices);
  });

  it('lands nothing and puts nothing back over a save loaded while the re-roll ran', async () => {
    await start([BOX, BOARD]);
    await act(async () => { await gameplay().saveGame('slot', 'Sedge Landing'); });
    const id = (await getAllSaveRecords()).find((record) => record.name === 'slot')!.id;
    send('I go on.');
    await landed(3);
    await rerollHeldAt('before');
    await act(async () => { await gameplay().loadGame(id, [{ id: 'harbor', name: 'Harbor' }]); });
    await runOut();
    const loaded = turnState();
    expect(loaded.choices).toEqual(['Wait 2', 'Go 2', 'Board 2']);
    await letGo();
    expect(turnState()).toEqual(loaded);
    expect(gameplay().isWaitingForAI).toBe(false);
  });

  it('leaves the AI context entries of a loaded save alone', async () => {
    const turn = await start([]);
    await act(async () => { await gameplay().saveGame('slot', 'Sedge Landing'); });
    const id = (await getAllSaveRecords()).find((record) => record.name === 'slot')!.id;
    cleanup();
    live = null;
    await mount([], { initialSaveId: id });
    await waitFor(() => expect(gameplay().gameStates).toHaveLength(2));
    await idle();
    const { __baseline } = window as unknown as { __baseline: { getDebugTurns: () => unknown[] } };
    const entries = __baseline.getDebugTurns();
    await rerollHeldAtRequest();
    stop();
    expect(gameplay().choices).toEqual(turn.choices);
    await idle();
    await runOut();
    expect(__baseline.getDebugTurns()).toEqual(entries);
    expect(gameplay().choices).toEqual(turn.choices);
  });
});
