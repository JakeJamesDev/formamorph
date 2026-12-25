import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { playTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import EntityStorageService from '@/services/EntityStorageService';
import type { Entity, Stat, Trait } from '@/types';

/** The steps after a load run once per load, never on a later render of the game. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
const settles = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/lib/settleOnLoad', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/settleOnLoad')>();
  return {
    ...real,
    settleOnLoad: (...args: Parameters<typeof real.settleOnLoad>) => {
      settles.count += 1;
      return real.settleOnLoad(...args);
    },
  };
});

let live: TestGameplay | null = null;
const gameplay = () => {
  if (!live) throw new Error('gameplay not mounted');
  return live;
};
function Probe() {
  live = useTestGameplay();
  return null;
}

beforeEach(async () => {
  live = null;
  settles.count = 0;
  await resetMoveTurnStorage();
});

describe('the steps after a load', () => {
  it('settle once for the load, and not again as the game renders a turn', async () => {
    const world = harborWorld();
    renderGameViewer(world, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    await act(async () => { await gameplay().saveGame('slot', { overwriteId: 'kept' }); });
    cleanup();

    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: 'kept' });
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(settles.count).toBe(1));

    stubMoveEndpoint('The tide turns over the harbor.', {});
    await playTurn(gameplay, 'Wait for the tide');
    expect(settles.count).toBe(1);
  });

  it("settle a library persona's traits only once its entry is in, against the traits it carries", async () => {
    const grit: Stat = { id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 100, value: 5, starting: 5, regen: 0, descriptors: [] };
    const wren: Entity = { id: 'l-wren', name: 'Wren', persona: true, stats: [grit], traits: [] };
    for (const meta of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(meta.id);
    await EntityStorageService.storeEntity({ id: wren.id, name: wren.name, data: wren });
    const world = harborWorld();
    renderGameViewer(world, { inGameplay: <Probe />, initialPersona: { ref: { source: 'library', entityId: wren.id }, libraryEntity: wren } });
    await screen.findByPlaceholderText(/Type your action/);
    await act(async () => { await gameplay().saveGame('slot', { overwriteId: 'as-wren' }); });
    cleanup();
    // Since the save, the player gave Wren an Always On trait.
    const sworn: Trait = { id: 'sworn', name: 'Sworn', mode: 'alwaysOn', modifiers: [{ id: 's1', kind: 'stat', statId: 'grit', facet: 'value', amount: 4 }] };
    await EntityStorageService.storeEntity({ id: wren.id, name: wren.name, data: { ...wren, traits: [sworn] } });

    renderGameViewer(world, { inGameplay: <Probe />, initialSaveId: 'as-wren' });
    await waitFor(() => expect(settles.count).toBe(1));
    expect(gameplay().entityStats[wren.id]?.find((s) => s.id === 'grit')?.value).toBe(9);
  });
});
