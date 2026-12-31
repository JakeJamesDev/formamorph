import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import { parseTurnContent } from '@/lib/turnDigest';
import { offerToolsToNarration } from '@/test/moveTurns';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { PlayerStat, Script, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** What the game view shows and lands around a stopped choices re-roll. The Stop itself is in
 *  `src/lib/gameActions/choicesRerollStop.test.ts`. */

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
  gate.on = '';
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  offerToolsToNarration();
});
afterEach(() => { gate.open(); vi.unstubAllGlobals(); });

describe('a Stop while the choices request runs', () => {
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
});
