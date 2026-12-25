import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderGameViewer } from '@/test/gameViewer';
import { playTurn, resetMoveTurnStorage, stubMoveEndpoint } from '@/test/moveTurns';

import { usePresence } from '@/lib/usePresence';
import type { Presence } from '@/lib/presence';
import type { World } from '@/types';
import { world } from '@/test/enabledGateWorld';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/**
 * A location's Enabled gate in play, through the real resolver: a gate on the global Veil stat takes Oldtown and
 * the Lane inside it out of the world (Q2). Pell, who lives only in the Lane, is stranded: offstage, his stats
 * still running (Q27, Q50).
 */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

let live: TestGameplay | null = null;
let presence: Presence | null = null;
const Probe = () => { live = useTestGameplay(); presence = usePresence(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const inPresence = (id: string) => {
  if (!presence) throw new Error('no presence yet');
  const { byId, lookAround, inScene, met, known } = presence;
  return byId.has(id) || [...lookAround, ...inScene, ...met, ...known].some((p) => p.entity.id === id);
};
const global = (name: string) => gameplay().globalStats.find((s) => s.name === name)?.value;
const pellStat = (id: string) => gameplay().entityStats.pell?.find((s) => s.id === id)?.value;

async function start(on: World) {
  renderGameViewer(on, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  await waitFor(() => expect(gameplay().currentLocation).not.toBeNull());
}
/** Every message one turn sent the AI, as one text. */
async function turnText() {
  const sent: string[] = [];
  stubMoveEndpoint('The tide turns.', {});
  const answer = vi.mocked(fetch);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.body) sent.push(init.body as string);
    return answer(url, init);
  }));
  await playTurn(gameplay, 'Look around');
  return sent.join('\n');
}

beforeEach(async () => {
  await resetMoveTurnStorage();
  live = null;
  presence = null;
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('a disabled parent location', () => {
  it('reaches no reader with its child, and strands the one who lives there with his stats running', async () => {
    await start(world(0));
    const energy = pellStat('energy') ?? 0;
    const text = await turnText();
    expect(text).toContain('Harbor');
    expect(text).toContain('Mira');
    for (const hidden of ['Oldtown', 'Lanternlane', 'Pell']) expect(text).not.toContain(hidden);
    expect(inPresence('pell')).toBe(false);
    expect(global('ProbeA')).toBe(0);
    expect(global('ProbeB')).toBe(0);
    // Stranded, not off: the script globals keep him and his own script and regen run.
    expect(global('ProbeC')).toBe(1);
    expect(pellStat('count')).toBe(1);
    expect(pellStat('energy')).toBeGreaterThan(energy);
  });

  it('reaches every reader while its gate holds', async () => {
    await start(world(1));
    const text = await turnText();
    for (const shown of ['Oldtown', 'Lanternlane', 'Pell']) expect(text).toContain(shown);
    expect(inPresence('pell')).toBe(true);
    expect(global('ProbeA')).toBe(1);
    expect(global('ProbeB')).toBe(1);
  });
});

describe('a position in a place that turns off (Q52)', () => {
  const setVeil = (value: number) => act(() => {
    gameplay().setGlobalStats(gameplay().globalStats.map((s) => (s.id === 'veil' ? { ...s, value } : s)));
  });

  it('drops at the next turn, stays dropped across a save and load, and the routine places him again', async () => {
    await start(world(1));
    await waitFor(() => expect(gameplay().entityPositions.pell).toBe('lane'));
    await setVeil(0);
    await turnText();
    expect(gameplay().entityPositions.pell).toBeUndefined();

    await act(async () => { await gameplay().saveGame('slot', { overwriteId: 'save-lane-off' }); });
    cleanup();
    live = null;
    renderGameViewer(world(1), { inGameplay: <Probe />, initialSaveId: 'save-lane-off' });
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().entityPositions).toHaveProperty('mira'));
    expect(gameplay().entityPositions.pell).toBeUndefined();

    await setVeil(1);
    await turnText();
    expect(gameplay().entityPositions.pell).toBe('lane');
  });
});
