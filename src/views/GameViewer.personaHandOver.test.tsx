import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';

import { deleteSaveRecord, getAllSaveRecords } from '@/components/modals/dbUtils';
import type { Entity, Item, ItemInstance, OwnedTraitStates, Placement, Trait, World } from '@/types';
import { useTestGameplay } from '@/test/testGameplay';

/** A persona change hands the possessions over and gives a first-played owner its start (Q2, Q3, Q8). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [], isDefault: true, playerToggle: true };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true };
const mira: Entity = { id: 'mira', name: 'Mira', persona: true, personaOnly: true, traits: [brave] };
const rope: Item = { id: 'rope', name: 'Rope', modifiers: [], equipRequires: [] };
const lamp: Item = { id: 'lamp', name: 'Lamp', modifiers: [], equipRequires: [], stackable: false };
const placements: Placement[] = [
  { id: 'p-rope', where: { kind: 'entity', id: 'ash' }, quantity: 1, source: { kind: 'item', itemId: 'rope' } },
  { id: 'p-lamp', where: { kind: 'entity', id: 'mira' }, quantity: 1, source: { kind: 'item', itemId: 'lamp' } },
];
const world: World = { ...harborWorld({ entities: [ash, mira] }), items: [rope, lamp], placements };

let instances: readonly ItemInstance[] = [];
let owned: OwnedTraitStates = {};
let seeded: readonly string[] | null = null;
function Probe() {
  const play = useTestGameplay();
  instances = play.itemInstances;
  owned = play.ownedTraits;
  seeded = play.seededOwnerIds;
  return null;
}
const holderOf = (itemId: string) => instances.filter((c) => c.item.kind === 'item' && c.item.itemId === itemId).map((c) => c.where);

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => vi.restoreAllMocks());

async function changePersona(name: string) {
  const row = await screen.findByTestId('persona-row');
  fireEvent.click(within(row).getByRole('button', { name: 'Change' }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(await within(dialog).findByRole('radio', { name }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Change' }));
}

describe('a persona change hands over', () => {
  it('the player slot to the persona it left, and the new persona its starting items and default picks', async () => {
    renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'world', entityId: 'ash' } } });
    await screen.findByPlaceholderText(/Type your action/);
    expect(holderOf('rope')).toEqual([{ kind: 'you' }]);
    expect(holderOf('lamp')).toEqual([]);
    await changePersona('Mira');
    await waitFor(() => expect(holderOf('lamp')).toEqual([{ kind: 'you' }]));
    expect(holderOf('rope')).toEqual([{ kind: 'entity', id: 'ash' }]);
    expect(owned.mira?.chosen).toEqual(['brave']);
    // The seeded pick keeps the rows it applied, as a new game's do (Q7).
    expect(owned.mira?.modifiers).toEqual({ brave: brave.modifiers });
    expect(seeded).toContain('mira');
  });
});
