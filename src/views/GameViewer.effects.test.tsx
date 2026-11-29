import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { useGameplay } from '@/contexts/GameplayContext';
import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { Effect, Entity, Item, Placement, PlayerStat, Trait, World } from '@/types';

/** An item use that applies an Effect, in the live game: the Effects list, the log, and undo. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const brave: Trait = { id: 'brave', name: 'Brave', statChanges: [] };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [brave], stats: [stat('nerve', 'Nerve')] };
const steady: Effect = {
  id: 'steady', name: 'Steady', description: '', duration: { kind: 'time', hours: 2 },
  statRows: [{ id: 'n', statId: 'nerve', facet: 'value', amount: 5 }], traitRows: [{ id: 'b', traitId: 'brave' }],
};
const tonic: Item = { id: 'tonic', name: 'Tonic', uses: 1, equipRequires: [], statEffects: [], traitEffects: [], effectApplies: [{ id: 'a', effectId: 'steady' }] };
const placements: Placement[] = [{ id: 'p-tonic', where: { kind: 'you' }, quantity: 2, source: { kind: 'item', itemId: 'tonic' } }];
const world: World = { ...harborWorld({ entities: [ash] }), items: [tonic], effects: [steady], placements };

let live: ReturnType<typeof useGameplay> | null = null;
const Probe = () => { live = useGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const nerve = () => gameplay().entityStats.ash?.find((s) => s.id === 'nerve')?.value;
const isBrave = () => !!gameplay().ownedTraits.ash?.granted?.includes('brave');
const effectsList = () => screen.queryByRole('list', { name: 'Effects' });

async function start() {
  renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
  await screen.findByPlaceholderText(/Type your action/);
  await waitFor(() => expect(gameplay().itemInstances).toHaveLength(1));
  gameplay().setActiveTab('inventory');
  await screen.findByRole('button', { name: 'Use Tonic' });
}

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  localStorage.clear();
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('an Effect applied from the Inventory tab', () => {
  it('lists the Effect with its stat and time left, and logs its start', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(nerve()).toBe(55));
    expect(gameplay().effects.ash).toMatchObject([{ effectId: 'steady', values: { nerve: 5 } }]);
    await waitFor(() => expect(isBrave()).toBe(true));
    const row = within(await waitFor(() => effectsList()!)).getByRole('listitem');
    expect(row.textContent).toContain('Steady');
    expect(row.textContent).toContain('Nerve +5');
    expect(row.textContent).toContain('2 h left');
    const log = gameplay().logEntries.map((entry) => entry.text);
    expect(log).toEqual(expect.arrayContaining(['Steady started', 'Steady: Nerve +5']));
  });

  it('undoes the use: the Effect Copy and its +5 go', async () => {
    await start();
    fireEvent.click(screen.getByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(nerve()).toBe(55));
    const tray = await screen.findByRole('region', { name: 'Since Last Turn' });
    fireEvent.click(within(tray).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(nerve()).toBe(50));
    expect(gameplay().effects).toEqual({});
    expect(isBrave()).toBe(false);
    expect(effectsList()).toBeNull();
  });
});

describe('an Effect at the end of a turn', () => {
  beforeEach(() => {
    localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
    localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
  });
  /** Answers every request; the stat pass changes nothing. The render stubs fetch, so this runs after it. */
  const stubEndpoint = () => vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const system = (JSON.parse(init.body as string) as { messages: { role: string; content: string }[] }).messages[0]?.content ?? '';
    return sseResponse(sseReply(system.includes('stat tracker') ? 'No changes' : 'The night passes.'));
  }));

  it('ends once the turn\'s time passes its end, and gives back its +5', async () => {
    // The turn takes four hours, past the two the Effect lasts.
    renderGameViewer({ ...world, scripts: [{ id: 'b', name: 'Before', timing: 'before', code: 'clock.advance(240);' }] }, {
      inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } },
    });
    stubEndpoint();
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().itemInstances).toHaveLength(1));
    gameplay().setActiveTab('inventory');
    fireEvent.click(await screen.findByRole('button', { name: 'Use Tonic' }));
    await waitFor(() => expect(nerve()).toBe(55));
    await waitFor(() => expect(isBrave()).toBe(true));

    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I sleep.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    // The Inventory tab stays open, so the turn's end shows as its log line.
    await waitFor(() => expect(gameplay().logEntries.map((entry) => entry.text)).toContain('Steady ended'));
    expect(gameplay().gameTime).toBe(4);
    expect(nerve()).toBe(50);
    expect(gameplay().effects).toEqual({});
    await waitFor(() => expect(isBrave()).toBe(false));
    expect(gameplay().logEntries.map((entry) => entry.text)).toEqual(expect.arrayContaining(['Steady ended', 'Steady: Nerve -5']));
  });
});
