import { cleanup, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderGameViewer } from '@/test/gameViewer';

import { deleteSaveRecord, getAllSaveRecords, putSaveRecord } from '@/components/modals/dbUtils';
import { lantern, placements, worldWith } from '@/test/itemSeedWorld';
import type { GameState, ItemInstance, SaveRecord, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** Starting items on a mounted game: a loaded save never gains any (Q59, Q60). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  live = null;
  localStorage.clear();
});

/** A save of `world` as a new game left it, written straight to storage. */
async function saveOf(world: World, over: Partial<GameState> = {}): Promise<string> {
  const view = renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  const state = { ...gameplay().saveCurrentGameState(), fullMessageHistory: undefined, ...over };
  view.unmount();
  cleanup();
  await putSaveRecord({ id: 'older', name: 'older', version: '3.0.1', currentState: state, stateHistory: [] } as unknown as SaveRecord);
  return 'older';
}

describe('a loaded save', () => {
  it('gains no Item Instances from placements the world added after it was written', async () => {
    const saveId = await saveOf(worldWith());
    renderGameViewer(worldWith({ placements }), { inGameplay: <Probe />, initialSaveId: saveId });
    await waitFor(() => expect(gameplay().logEntries.some((e) => e.text.startsWith('Game loaded'))).toBe(true));
    expect(gameplay().itemInstances).toEqual([]);
  });

  it('drops an Item Instance of an item the world deleted, with a log line', async () => {
    const kept: ItemInstance = { id: 'k', item: { kind: 'item', itemId: 'lantern' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible' };
    const gone: ItemInstance = { ...kept, id: 'g', item: { kind: 'item', itemId: 'oar' } };
    const saveId = await saveOf(worldWith(), { itemInstances: [kept, gone] });
    renderGameViewer(worldWith({ items: [lantern] }), { inGameplay: <Probe />, initialSaveId: saveId });
    await waitFor(() => expect(gameplay().logEntries.some((e) => e.text.startsWith('Game loaded'))).toBe(true));
    expect(gameplay().itemInstances).toEqual([kept]);
    expect(gameplay().logEntries.map((e) => e.text)).toContain('Removed 1 item whose item, owner or location no longer exists');
  });
});
