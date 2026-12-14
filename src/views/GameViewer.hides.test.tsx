import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { capabilityCheckReply, isCapabilityCheck, sseReply, sseResponse } from '@/test/aiTextFixtures';
import { resetMoveTurnStorage } from '@/test/moveTurns';
import { oneRoutine } from '@/test/routines';
import { useGameplay } from '@/contexts/GameplayContext';
import { closedTurns } from '@/lib/memoryView';
import type { Entity, Item, PlayerStat, World } from '@/types';

/** A hide in the live game: what the next request holds, and what a failed turn, a re-roll, a rewind and an undo leave. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const unique = (id: string, name: string): Entity =>
  ({ id, name, kind: 'unique', routines: oneRoutine([{ id: `${id}-start`, place: 'harbor', weight: 1, schedule: [] }], []) });
const crows: Entity = {
  id: 'crows', name: 'Crows', kind: 'generic', routines: oneRoutine([{ id: 'flock', place: 'harbor', weight: 1, schedule: [] }]),
};
const perched: PlayerStat = { id: 'perched', name: 'Perched', type: 'number', description: '', min: 0, max: 9, value: 0, regen: 0, descriptors: [] };
const found: PlayerStat = { ...perched, id: 'found', name: 'Found' };
const tonic: Item = { id: 'tonic', name: 'Tonic', modifiers: [], equipRequires: [], uses: 1 };
const world = {
  ...harborWorld({ stats: [perched, found], entities: [unique('hesk', 'Hesk'), unique('bram', 'Bram'), { ...unique('odo', 'Odo'), strangerName: 'a tall diver' }, crows] }),
  locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }, { id: 'market', name: 'Market' }],
  connections: [{ id: 'quay', a: 'harbor', b: 'market', aToB: {}, bToA: {} }],
  scripts: [
    { id: 'count', timing: 'before', code: 'stats.Perched.value = entities.Crows.instances.filter((crow) => crow.location).length;' },
    { id: 'find', timing: 'after', code: 'stats.Found.value = entities.Hesk.location ? 1 : 2;' }],
  items: [tonic], placements: [{ id: 'p1', where: { kind: 'you' }, quantity: 3, source: { kind: 'item', itemId: 'tonic' } }],
} as unknown as World;

let play: ReturnType<typeof useGameplay>;
const Probe = () => { play = useGameplay(); return null; };

let narrationFails = false;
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
    }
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
