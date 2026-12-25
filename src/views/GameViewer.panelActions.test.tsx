import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';

import type { InventoryPanelSettle } from '@/components/game/useInventoryPanel';
import type { Entity, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** The inventory settle keeps its identity while choices and history stream, and its writes read the newest game. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
// Recorded, not replaced: the panel runs on the real hook.
const settles = vi.hoisted(() => [] as (InventoryPanelSettle | undefined)[]);
vi.mock('@/components/game/useInventoryPanel', async (original) => {
  const real = await original<typeof import('@/components/game/useInventoryPanel')>();
  return {
    ...real,
    useInventoryPanel: (...args: Parameters<typeof real.useInventoryPanel>) => {
      settles.push(args[0]);
      return real.useInventoryPanel(...args);
    },
  };
});

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const latestSettle = () => {
  const settle = settles.at(-1);
  if (!settle) throw new Error('no inventory settle yet');
  return settle;
};

const mira = { id: 'mira', name: 'Mira', locations: ['harbor'] } as Entity;
const worldWithCoin = {
  ...harborWorld({ entities: [mira] }),
  items: [{ id: 'coin', name: 'Coin', modifiers: [], equipRequires: [] }],
  placements: [{ id: 'p-coin', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'coin' } }],
} as World;

describe('panel actions through a turn', () => {
  beforeEach(() => {
    settles.length = 0;
    live = null;
  });

  it('keep their identity through streamed choices and a history write, and snapshot the current state', async () => {
    renderGameViewer(harborWorld(), { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    const settle = latestSettle();
    const { act: listAct, runUnlisted } = settle;
    const rendersBefore = settles.length;

    for (const lines of [['Wave'], ['Wave', 'Ask about the ship'], ['Wave', 'Ask about the ship', 'Leave']]) {
      act(() => { gameplay().setChoices(lines); });
      // The memoized right panel renders on a write it reads, not on choices; the clock is one it reads.
      act(() => { gameplay().setGameTime(gameplay().gameTime + 1); });
    }
    expect(settles.length).toBeGreaterThan(rendersBefore);
    expect(latestSettle()).toBe(settle);

    act(() => { gameplay().setFullMessageHistory((history) => [...history, { role: 'user', content: 'Look around' }]); });
    expect(latestSettle().act).toBe(listAct);
    expect(latestSettle().runUnlisted).toBe(runUnlisted);
    act(() => { listAct({ kind: 'clock', from: gameplay().gameTime, to: gameplay().gameTime + 1 }); });
    const { state } = gameplay().actionList[0].snapshots[0];
    expect(state.choices).toEqual(['Wave', 'Ask about the ship', 'Leave']);
    expect(state.fullMessageHistory?.at(-1)?.content).toBe('Look around');
  });

  it('keep the inventory settle through streamed sentences, and give only to who the scene has named', async () => {
    renderGameViewer(worldWithCoin, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    const partial = (narration: string) => ({ role: 'assistant' as const, content: JSON.stringify({ narration, choices: [], stat_changes: [] }) });
    act(() => { gameplay().setFullMessageHistory((history) => [...history, { role: 'user', content: 'Look around' }, partial('The tide turns.')]); });
    const settle = latestSettle();

    for (const narration of ['The tide turns. Gulls wheel.', 'The tide turns. Gulls wheel. A bell rings.']) {
      act(() => { gameplay().setFullMessageHistory((history) => [...history.slice(0, -1), partial(narration)]); });
    }
    expect(latestSettle()).toBe(settle);

    const give = () => {
      const instanceId = gameplay().itemInstances[0].id;
      let outcome = '';
      act(() => {
        outcome = latestSettle().act({
          kind: 'give', item: { key: 'item:coin', name: 'Coin' }, quantity: 1, to: { id: 'mira', name: 'Mira' },
          op: { kind: 'transfer', instanceId, to: { kind: 'entity', id: 'mira' }, quantity: 1 },
        });
      });
      return outcome;
    };
    // She stands here, but no turn has named her: not In Scene (Q18).
    expect(give()).toBe('unlanded');

    act(() => {
      gameplay().setFullMessageHistory((history) => [...history.slice(0, -1), {
        role: 'assistant',
        content: JSON.stringify({ narration: 'The tide turns. Gulls wheel. Mira waves.', choices: [], stat_changes: [], entities: ['Mira'] }),
      }]);
    });
    expect(give()).toBe('landed');
    expect(gameplay().itemInstances.map((c) => c.where)).toEqual([{ kind: 'entity', id: 'mira' }]);
  });
});
