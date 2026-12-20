import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { playTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';

import EntityStorageService from '@/services/EntityStorageService';
import { getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import type { Entity, Item, Placement, Stat, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A library persona the player switched away from keeps its items, stats and picks through a save and a reload (Q9). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const grit = (value: number, regen: number): Stat => ({
  id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 100, value, starting: value, regen, descriptors: [],
});
const oath: Trait = { id: 'oath', name: 'Oath', modifiers: [], playerToggle: true };
// Both regen, so a turn that passes time moves the played one's and must not move the departed one's.
const wren: Entity = { id: 'l-wren', name: 'Wren', persona: true, stats: [grit(5, 10)], traits: [oath] };
const mira: Entity = { id: 'mira', name: 'Mira', persona: true, personaOnly: true, stats: [grit(20, 10)] };
const rope: Item = {
  id: 'rope', name: 'Rope', stackable: false, equipRequires: [],
  modifiers: [{ id: 'r1', kind: 'stat', statId: 'grit', facet: 'value', when: 'owned', amount: 3 }],
};
const placements: Placement[] = [{ id: 'p-rope', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'rope' } }];
const world: World = { ...harborWorld({ entities: [mira] }), items: [rope], placements };

let live: TestGameplay | null = null;
const gameplay = () => {
  if (!live) throw new Error('gameplay not mounted');
  return live;
};
function Probe() {
  live = useTestGameplay();
  return null;
}
const ropeHolders = () => gameplay().itemInstances.filter((c) => c.item.kind === 'item' && c.item.itemId === 'rope').map((c) => c.where);
const gritOf = (owner: string) => gameplay().entityStats[owner]?.find((s) => s.id === 'grit')?.value;

async function changePersona(name: string) {
  const row = await screen.findByTestId('persona-row');
  fireEvent.click(within(row).getByRole('button', { name: 'Change' }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(await within(dialog).findByRole('radio', { name }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Change' }));
}

beforeEach(async () => {
  live = null;
  await resetMoveTurnStorage();
  for (const meta of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(meta.id);
  await EntityStorageService.storeEntity({ id: wren.id, name: wren.name, data: wren });
});
afterEach(() => vi.restoreAllMocks());

describe('a departed library persona', () => {
  it('keeps its items, stats and picks through a save and a reload, inert until it is played again', async () => {
    renderGameViewer(world, {
      inGameplay: <Probe />,
      initialPersona: { ref: { source: 'library', entityId: wren.id }, libraryEntity: wren },
      initialOwnedTraits: { [wren.id]: ['oath'] },
    });
    await screen.findByPlaceholderText(/Type your action/);
    expect(ropeHolders()).toEqual([{ kind: 'you' }]);
    // The rope's held row lands on Wren while Wren is played.
    expect(gritOf(wren.id)).toBe(8);

    await changePersona('Mira');
    await waitFor(() => expect(ropeHolders()).toEqual([{ kind: 'entity', id: wren.id }]));
    // Wren still owns the rope, so its +3 stands; nothing new applies, ticks or regens while Wren is away.
    expect(gritOf(wren.id)).toBe(8);
    const departedStats = gameplay().entityStats[wren.id];
    expect(gameplay().ownedTraits[wren.id]?.chosen).toEqual(['oath']);

    await act(async () => { await gameplay().saveGame('slot', { overwriteId: 'departed' }); });
    cleanup();
    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: 'departed' });
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().personaRef).toEqual({ source: 'world', entityId: 'mira' }));
    await waitFor(() => expect(gameplay().currentLocation).not.toBeNull());

    expect(gameplay().logEntries.map((e) => e.text).join('\n')).not.toMatch(/no longer exists/);
    expect(ropeHolders()).toEqual([{ kind: 'entity', id: wren.id }]);
    expect(gameplay().entityStats[wren.id]).toEqual(departedStats);
    expect(gameplay().ownedTraits[wren.id]?.chosen).toEqual(['oath']);

    // A turn that passes time: the played persona's Grit regens, the departed one's stays put.
    const miraBefore = gritOf('mira')!;
    stubMoveEndpoint('An hour slips by on the harbor.', {});
    await playTurn(gameplay, 'Wait an hour');
    expect(gritOf('mira')).toBeGreaterThan(miraBefore);
    expect(gameplay().entityStats[wren.id]).toEqual(departedStats);
    expect(gritOf(wren.id)).toBe(8);

    await changePersona('Wren');
    await waitFor(() => expect(ropeHolders()).toEqual([{ kind: 'you' }]));
    expect(gameplay().ownedTraits[wren.id]?.chosen).toEqual(['oath']);
    expect(gritOf(wren.id)).toBe(8);
  });

  it('is recorded on the switch away from it in a save written before the record', async () => {
    renderGameViewer(world, {
      inGameplay: <Probe />, initialPersona: { ref: { source: 'library', entityId: wren.id }, libraryEntity: wren },
    });
    await screen.findByPlaceholderText(/Type your action/);
    await act(async () => { await gameplay().saveGame('slot', { overwriteId: 'shipped' }); });
    const record = await getSaveRecord('shipped');
    if (!record) throw new Error('no save written');
    const { playedLibraryPersonaIds: _new, ...old } = record.currentState;
    await putSaveRecord({ ...record, currentState: old, stateHistory: [] });
    cleanup();

    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: 'shipped' });
    await waitFor(() => expect(gameplay().personaRef).toEqual({ source: 'library', entityId: wren.id }));
    await screen.findByTestId('persona-row');
    await changePersona('Mira');
    await waitFor(() => expect(ropeHolders()).toEqual([{ kind: 'entity', id: wren.id }]));
    await act(async () => { await gameplay().saveGame('slot', { overwriteId: 'switched' }); });
    cleanup();

    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: 'switched' });
    await waitFor(() => expect(gameplay().personaRef).toEqual({ source: 'world', entityId: 'mira' }));
    expect(ropeHolders()).toEqual([{ kind: 'entity', id: wren.id }]);
  });
});
