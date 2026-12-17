import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';

import { closedTurns } from '@/lib/memoryView';
import { partOf } from '@/lib/scope';
import type { PlayerStat, Script, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** After a stat re-roll the bars hold the changes the turn left: the before box's share, and no trait-switch movement (Q26). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const number = (id: string, name: string): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const spark: Trait = { id: 'spark', name: 'Spark', modifiers: [] };

// The before box moves Nerve and switches Spark on; the switch script then moves Calm.
const WORLD: World = {
  ...harborWorld({ stats: [number('nerve', 'Nerve'), number('calm', 'Calm')] }),
  traits: [spark],
  scripts: [
    script('before', 'before', 'stats.Nerve.value += 7; traits.Spark.enabled = true;'),
    script('switch', 'switch', 'stats.Calm.value += trait.enabled ? 9 : 0; stats.Nerve.value += trait.enabled ? 3 : 0;'),
  ],
};

let play: TestGameplay | null = null;
function Probe() {
  play = useTestGameplay();
  return null;
}
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const heldNow = () => ({ ...partOf(live().statDeltas.held, null) });

let statCalls = 0;
beforeEach(() => {
  play = null;
  statCalls = 0;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});

function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      return sseResponse(sseReply('No changes.'));
    }
    if (system.includes('player choice writer')) return sseResponse(sseReply('1. Wait\n2. Go'));
    return sseResponse(sseReply('The ferry bell rings.'));
  }));
}

const rerollReady = () => waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());

describe('a stat re-roll of a turn whose before box moved a stat and switched a trait that moved another', () => {
  it('holds the bar deltas the turn held', async () => {
    renderGameViewer(WORLD, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    stubEndpoint();
    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(1));
    await rerollReady();
    const turn = heldNow();
    // The before box's 7 and the switch run's 3 on Nerve, and its 9 on Calm.
    expect(turn).toEqual({ nerve: 10, calm: 9 });

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    await waitFor(() => expect(statCalls).toBe(2));
    await rerollReady();
    await waitFor(() => expect(heldNow()).toEqual(turn));
  });
});
