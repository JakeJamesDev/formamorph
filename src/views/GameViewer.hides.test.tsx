import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { capabilityCheckReply, isCapabilityCheck, sseFrame, sseReply, sseResponse } from '@/test/aiTextFixtures';
import { parseTurnContent } from '@/lib/turnDigest';
import { resetMoveTurnStorage } from '@/test/moveTurns';
import { oneRoutine } from '@/test/routines';

import { closedTurns } from '@/lib/memoryView';
import { stubChatLayout } from '@/test/gamePanels';
import type { Entity, Item, PlayerStat, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A hide in the live game: what the next request holds, and what a failed turn, a re-roll, a rewind and an undo leave. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const unique = (id: string, name: string): Entity =>
  ({ id, name, kind: 'unique', routines: oneRoutine([{ id: `${id}-start`, place: 'harbor', weight: 1, schedule: [] }], ['market']) });
const crows: Entity = {
  id: 'crows', name: 'Crows', kind: 'generic', routines: oneRoutine([{ id: 'flock', place: 'harbor', weight: 1, schedule: [] }]),
};
const perched: PlayerStat = { id: 'perched', name: 'Perched', type: 'number', description: '', min: 0, max: 9, value: 0, regen: 0, descriptors: [] };
const found: PlayerStat = { ...perched, id: 'found', name: 'Found' };
const lamp: PlayerStat = { ...perched, id: 'lamp', name: 'Lamp' };
const tonic: Item = { id: 'tonic', name: 'Tonic', modifiers: [], equipRequires: [], uses: 1 };
const world = {
  ...harborWorld({ stats: [perched, found, lamp], entities: [unique('hesk', 'Hesk'), unique('bram', 'Bram'), { ...unique('odo', 'Odo'), strangerName: 'a tall diver' }, crows] }),
  locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }, { id: 'market', name: 'Market' }],
  connections: [{ id: 'quay', a: 'harbor', b: 'market', aToB: {}, bToA: {} }],
  scripts: [
    { id: 'count', timing: 'before', code: 'stats.Perched.value = entities.Crows.instances.filter((crow) => crow.location).length;' },
    { id: 'light', timing: 'before', code: 'stats.Lamp.value = entities.Odo.location ? 1 : 2;' },
    { id: 'find', timing: 'after', code: 'stats.Found.value = entities.Hesk.location ? 1 : 2;' }],
  items: [tonic], placements: [{ id: 'p1', where: { kind: 'you' }, quantity: 3, source: { kind: 'item', itemId: 'tonic' } }],
} as unknown as World;

let play: TestGameplay;
const Probe = () => { play = useTestGameplay(); return null; };

let narrationFails = false;
let narrationHangs = false;
/** The narrator streams its sentence and never closes. */
let narrationStaysOpen = false;
/** Where the story takes the player, in a turn that asks. */
let storyMoves: string | null = null;
/** Where the router takes the player, before the narration. */
let routerMoves: string | null = null;
const narrated: string[] = [];
let narration = '';
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse(init.body as string) as { messages?: { role: string; content: unknown }[] };
    if (isCapabilityCheck(body)) return capabilityCheckReply();
    const system = JSON.stringify(body.messages?.find((m) => m.role === 'system')?.content ?? '');
    if (system.includes('You are the narrator stage')) {
      narrated.push(system);
      if (narrationFails) return new Response('upstream down', { status: 500 });
      if (narrationHangs) {
        return new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        });
      }
      if (narrationStaysOpen) {
        return new Response(new ReadableStream({
          start(stream) {
            stream.enqueue(new TextEncoder().encode(sseFrame({ content: `${narration} ` })));
            init.signal?.addEventListener('abort', () => stream.error(new DOMException('Aborted', 'AbortError')));
          },
        }), { headers: { 'Content-Type': 'text/event-stream' } });
      }
    }
    if (system.includes('You are the location router')) return sseResponse(sseReply(routerMoves ?? 'NONE'));
    if (storyMoves && system.includes('answer one question about the player character')) return sseResponse(sseReply('Yes'));
    if (storyMoves && system.includes('You keep track of where the player character is')) return sseResponse(sseReply(storyMoves));
    return sseResponse(sseReply(narration));
  }));
}

const send = (action: string) => {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: action } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
};
const idle = () => waitFor(() => {
  expect(play.isWaitingForAI).toBe(false);
  expect(play.narrationSettled).toBe(true);
});
async function playTurn(action: string) {
  const before = closedTurns(play.fullMessageHistory);
  send(action);
  await waitFor(() => expect(closedTurns(play.fullMessageHistory)).toBe(before + 1));
  await idle();
}
/** The latest turn as the history stores it. */
const storedTurn = () => parseTurnContent(play.fullMessageHistory.at(-1)!.content)!;
const openEntities = async () => { fireEvent.mouseDown(await screen.findByRole('tab', { name: /Entities/ })); };
const toggle = async (name: string) => { fireEvent.click(await screen.findByRole('button', { name })); };

async function travelTo(name: string, id: string) {
  act(() => play.setActiveTab('location'));
  const open = await screen.findByRole('button', { name: /^Current Location:/ });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.click(open);
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: new RegExp(`^${name}`) }));
  await waitFor(() => expect(play.currentLocation?.id).toBe(id));
}

/** A game one turn in, its Entities tab open. */
async function start() {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  await playTurn('I wait.');
  await openEntities();
}

beforeEach(async () => {
  await resetMoveTurnStorage();
  narrationFails = false;
  narrationHangs = false;
  narrationStaysOpen = false;
  storyMoves = null;
  routerMoves = null;
  localStorage.removeItem('FORMAMORPH_narrationLayout');
  narrated.length = 0;
  narration = 'The tide turns under the pier.';
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('an entity the player hides in a game', () => {
  it('is out of the next narration request, and back in the one after it is shown', async () => {
    await start();
    expect(narrated.at(-1)).toContain('Hesk');
    await toggle('Hide Hesk');
    await playTurn('I look around.');
    expect(narrated.at(-1)).not.toContain('Hesk');
    expect(narrated.at(-1)).toContain('Bram');
    await toggle('Show Hesk');
    await playTurn('I look again.');
    expect(narrated.at(-1)).toContain('Hesk');
  });

  it('is not met by a narration that names it, as an entity that is here is', async () => {
    await start();
    await toggle('Hide a tall diver');
    narration = 'Odo calls across the water.';
    await playTurn('I look around.');
    expect(play.metEntities).not.toContain('odo');
    await toggle('Show a tall diver');
    await playTurn('I look again.');
    expect(play.metEntities).toContain('odo');
  });

  it('takes no part in a turn whose narration names it, and shows again in Also Here', async () => {
    await start();
    await toggle('Hide Hesk');
    narration = 'Hesk mends a net beside Bram.';
    await playTurn('I look around.');
    expect(storedTurn().entities).toEqual(['Bram']);
    expect(storedTurn().hiddenEntityIds).toEqual(['hesk']);
    expect(play.visibleEntities.map((row) => row.name)).not.toContain('Hesk');
    expect(play.entityHides).toEqual({ hesk: 'harbor' });
    await toggle('Show Hesk');
    // An In Scene row has no eye.
    expect(await screen.findByRole('button', { name: 'Hide Hesk' })).toBeInTheDocument();
    // Saving an edit reads the turn again, with the Hides it ran with.
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(storedTurn().entities).toEqual(['Bram']);
  });

  it('takes no part when the story moves the player away in the turn that names it', async () => {
    await start();
    await toggle('Hide Hesk');
    narration = 'You leave Hesk behind and reach the market.';
    storyMoves = 'Market';
    await playTurn('I head off.');
    expect(play.currentLocation?.id).toBe('market');
    expect(play.entityHides).toEqual({});
    expect(storedTurn().entities).not.toContain('Hesk');
    expect(storedTurn().hiddenEntityIds).toEqual(['hesk']);
    // Naming it does not call it after the player either.
    expect(play.entityPositions.hesk).toBe('harbor');
  });

  it('is no longer hidden for a narration written after the router took the player away', async () => {
    await start();
    await toggle('Hide Hesk');
    narration = 'You reach the market and think of Hesk.';
    routerMoves = 'Market';
    await playTurn('I head to the market.');
    expect(play.currentLocation?.id).toBe('market');
    expect(storedTurn().hiddenEntityIds).toBeUndefined();
  });

  it('gets no scene row while the narration that names it streams', async () => {
    await start();
    await toggle('Hide Hesk');
    narration = 'Hesk mends a net beside Bram.';
    narrationStaysOpen = true;
    send('I look around.');
    await waitFor(() => expect(play.visibleEntities.map((row) => row.name)).toContain('Bram'));
    expect(play.visibleEntities.map((row) => row.name)).not.toContain('Hesk');
    fireEvent.click(screen.getByRole('button', { name: /Stop/ }));
    await waitFor(() => expect(play.isWaitingForAI).toBe(false));
  });

  it('leaves a Generic entity no copy at the place in a script', async () => {
    await start();
    const count = () => play.globalStats.find((s) => s.id === 'perched')?.value;
    expect(count()).toBe(1);
    await toggle('Hide Crows');
    await playTurn('I look around.');
    expect(count()).toBe(0);
  });

  it('stays hidden through a turn that fails', async () => {
    await start();
    await toggle('Hide Hesk');
    narrationFails = true;
    const requests = narrated.length;
    send('I look around.');
    await waitFor(() => expect(narrated.length).toBeGreaterThan(requests));
    await waitFor(() => expect(play.isWaitingForAI).toBe(false));
    expect(play.entityHides).toEqual({ hesk: 'harbor' });
    expect(await screen.findByRole('button', { name: 'Show Hesk' })).toBeInTheDocument();
  });

  it.each([
    ['by name', 'Hide Hesk', 'i ask hesk about the tide.', 'Hesk'],
    ['by the label its row shows', 'Hide a tall diver', 'i wave to the tall diver.', 'Odo'],
  ])('is in the narration request of a turn whose action names it %s', async (_how, eye, action, name) => {
    await start();
    await toggle(eye);
    await playTurn(action);
    expect(narrated.at(-1)).toContain(name);
    expect(play.entityHides).toEqual({});
  });

  it.each([
    ['fails', () => { narrationFails = true; }],
    ['is canceled', () => { narrationHangs = true; }],
  ])('is hidden again when a turn that names it %s', async (_how, breakTurn) => {
    await start();
    await toggle('Hide Hesk');
    breakTurn();
    const requests = narrated.length;
    send('I call to Hesk.');
    await waitFor(() => expect(narrated.length).toBeGreaterThan(requests));
    expect(narrated.at(-1)).toContain('Hesk');
    if (narrationHangs) fireEvent.click(await screen.findByRole('button', { name: /Stop/ }));
    await waitFor(() => expect(play.entityHides).toEqual({ hesk: 'harbor' }));
    expect(play.isWaitingForAI).toBe(false);
  });

  it('is shown again by the re-roll of a turn whose action named it', async () => {
    await start();
    await toggle('Hide Hesk');
    await playTurn('I call to Hesk.');
    const requests = narrated.length;
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Narration' }));
    await waitFor(() => expect(narrated.length).toBeGreaterThan(requests));
    await idle();
    expect(narrated.at(-1)).toContain('Hesk');
    expect(play.entityHides).toEqual({});
  });

  /** Hides Hesk with a listed action pending, so the next send keeps the state it was sent from. */
  async function hideWithAListedAction() {
    act(() => play.setActiveTab('inventory'));
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(play.actionList).toHaveLength(1));
    await openEntities();
    await toggle('Hide Hesk');
  }
  const regenerate = () => fireEvent.click(screen.getAllByRole('button', { name: 'Regenerate Narration' }).at(-1)!);

  it('is hidden again when Regenerate reopens the list of a turn that named it, and shown by the next send', async () => {
    await start();
    await hideWithAListedAction();
    await playTurn('I call to Hesk.');
    regenerate();
    await waitFor(() => expect(play.actionList).toHaveLength(1));
    expect(play.entityHides).toEqual({ hesk: 'harbor' });
    await playTurn('I call to Hesk.');
    expect(narrated.at(-1)).toContain('Hesk');
    expect(play.entityHides).toEqual({});
  });

  it('is hidden again when a reopened Chat turn that named it is sent again and canceled', async () => {
    localStorage.setItem('FORMAMORPH_narrationLayout', 'chat');
    const scrollTo = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = () => {};
    onTestFinished(stubChatLayout());
    onTestFinished(() => { HTMLElement.prototype.scrollTo = scrollTo; });
    await start();
    await hideWithAListedAction();
    await playTurn('I call to Hesk.');
    // The regenerate reopens the turn at its start, before the name showed him.
    regenerate();
    await waitFor(() => expect(play.entityHides).toEqual({ hesk: 'harbor' }));
    narrationHangs = true;
    const requests = narrated.length;
    send('I call to Hesk.');
    await waitFor(() => expect(narrated.length).toBeGreaterThan(requests));
    expect(play.entityHides).toEqual({});
    expect(narrated.at(-1)).toContain('Hesk');
    fireEvent.click(await screen.findByRole('button', { name: /Stop/ }));
    await waitFor(() => expect(play.entityHides).toEqual({ hesk: 'harbor' }));
  });

  it.each([
    ['by name', 'Hide Crows', 'I shoo the crows.', 'perched', {}],
    // The turn's narration meets him, so the live rows no longer show the alias.
    ['by a story alias, met in that turn', 'Hide the lamp man', 'I call to the lamp man.', 'lamp', { odo: 'the lamp man' }],
  ])('reads as here in a stats re-roll of a turn that named it %s', async (_how, eye, action, stat, aliases) => {
    await start();
    act(() => play.setStrangerAliases(aliases));
    await playTurn('I wait.');
    await toggle(eye);
    narration = 'Odo lifts a lamp.';
    await playTurn(action);
    const read = () => play.globalStats.find((s) => s.id === stat)?.value;
    expect(read()).toBe(1);
    const snapshot = play.gameStates.at(-1);
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate Stats' }));
    await waitFor(() => expect(play.gameStates.at(-1)).not.toBe(snapshot));
    await idle();
    expect(read()).toBe(1);
  });

  it('is here to a re-roll of the opening turn that named it, and hidden again by its regenerate', async () => {
    renderGameViewer(world, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    stubEndpoint();
    await openEntities();
    await toggle('Hide Crows');
    await playTurn('I shoo the crows.');
    const count = () => play.globalStats.find((s) => s.id === 'perched')?.value;
    const snapshot = play.gameStates.at(-1);
    fireEvent.click(await screen.findByRole('button', { name: 'Regenerate Stats' }));
    await waitFor(() => expect(play.gameStates.at(-1)).not.toBe(snapshot));
    await idle();
    expect(count()).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Narration' }));
    await waitFor(() => expect(play.entityHides).toEqual({ crows: 'harbor' }));
  });

  it('is hidden again by a re-roll of the turn it was hidden for', async () => {
    await start();
    await toggle('Hide Hesk');
    await playTurn('I look around.');
    await toggle('Show Hesk');
    await toggle('Hide Bram');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Narration' }));
    await waitFor(() => expect(play.entityHides).toEqual({ hesk: 'harbor' }));
    await idle();
  });

  it('leaves a stats re-roll what the turn\'s own scripts read, hidden or shown after the turn', async () => {
    await start();
    const read = () => play.globalStats.find((s) => s.id === 'found')?.value;
    const reroll = async () => {
      const snapshot = play.gameStates.at(-1);
      fireEvent.click(await screen.findByRole('button', { name: 'Regenerate Stats' }));
      // The re-roll ends by arming the page's snapshot.
      await waitFor(() => expect(play.gameStates.at(-1)).not.toBe(snapshot));
      await idle();
    };
    expect(read()).toBe(1);
    await toggle('Hide Hesk');
    await reroll();
    expect(read()).toBe(1);
    expect(play.entityHides).toEqual({ hesk: 'harbor' });
    // The first re-roll replaced the page's snapshot and the stored cast.
    await reroll();
    expect(read()).toBe(1);

    await playTurn('I look around.');
    expect(read()).toBe(2);
    await toggle('Show Hesk');
    await toggle('Hide Hesk');
    await toggle('Show Hesk');
    await reroll();
    expect(read()).toBe(2);
    expect(play.entityHides).toEqual({});
  });

  it('returns to how the page rewound to left it', async () => {
    await start();
    await toggle('Hide Hesk');
    await playTurn('I look around.');
    await toggle('Show Hesk');
    await playTurn('I look again.');
    const rewindTo = async (page: number) => {
      act(() => play.setUserPage(page));
      fireEvent.click(await screen.findByRole('button', { name: 'Rewind to Here' }));
      fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
      await waitFor(() => expect(closedTurns(play.fullMessageHistory)).toBe(page));
    };
    // The eye writes to the page it is pressed on: shown on page two, hidden on page one.
    await toggle('Hide Bram');
    await rewindTo(2);
    expect(play.entityHides).toEqual({});
    await rewindTo(1);
    expect(play.entityHides).toEqual({ hesk: 'harbor' });
  });

  it('stays hidden through a trip the player cancels by going straight back', async () => {
    await start();
    await toggle('Hide Hesk');
    await travelTo('Market', 'market');
    expect(play.entityHides).toEqual({});
    await travelTo('Harbor', 'harbor');
    expect(play.actionList).toEqual([]);
    expect(play.entityHides).toEqual({ hesk: 'harbor' });
    expect(await screen.findByRole('button', { name: 'Show Hesk' })).toBeInTheDocument();
  });

  it('shows on a return after a turn at another place', async () => {
    await start();
    await toggle('Hide Hesk');
    await travelTo('Market', 'market');
    await playTurn('I browse the stalls.');
    await travelTo('Harbor', 'harbor');
    expect(play.entityHides).toEqual({});
    expect(await screen.findByRole('button', { name: 'Hide Hesk' })).toBeInTheDocument();
    await playTurn('I look around.');
    expect(narrated.at(-1)).toContain('Hesk');
  });

  it('keeps a hide made after a listed action through that action\'s undo', async () => {
    await start();
    act(() => play.setActiveTab('inventory'));
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tonic' }));
    const tray = await screen.findByRole('region', { name: 'Since Last Turn' });
    await toggle('Hide Hesk');
    fireEvent.click(within(tray).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(play.actionList).toEqual([]));
    expect(play.entityHides).toEqual({ hesk: 'harbor' });
  });
});
