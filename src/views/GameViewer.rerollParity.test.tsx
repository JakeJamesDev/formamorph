import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';

import type { PlayerStat, World } from '@/types';
import { useTestGameplay } from '@/test/testGameplay';

/** A stat re-roll with the same AI answer lands the stats the live turn landed: the AI's value and cap asks, the regen
 *  tick and an After the AI script's write, each once. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const number = (id: string, name: string, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [], ...over });

// Rage regenerates 2 an hour; the AI lowers Rage and raises Focus's cap; a script adds 3 Focus after the AI.
const WORLD: World = {
  ...harborWorld({ stats: [number('rage', 'Rage', { regen: 2 }), number('focus', 'Focus')] }),
  scripts: [{ id: 'steady', timing: 'after', code: 'stats.Focus.value += 3;' }],
};
const REPLY = 'Rage: -5\nFocus: +10 MAX';

/** Each global stat's value and bounds as the game holds them. */
type Shown = Pick<PlayerStat, 'id' | 'value' | 'min' | 'max' | 'regen' | 'baseMax'>;
let shown: Shown[] = [];
let log: string[] = [];
function Probe() {
  const { globalStats, logEntries } = useTestGameplay();
  shown = globalStats.map(({ id, value, min, max, regen, baseMax }) => ({ id, value, min, max, regen, baseMax }));
  log = logEntries.map(({ text }) => text);
  return null;
}

function stubEndpoint() {
  let stats = 0;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      stats += 1;
      return sseResponse(sseReply(REPLY));
    }
    if (system.includes('player choice writer')) return sseResponse(sseReply('1. Wait\n2. Go'));
    return sseResponse(sseReply('The ferry bell rings.'));
  }));
  return { statCalls: () => stats };
}

const reRollReady = () => waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());

beforeEach(() => {
  shown = [];
  log = [];
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});

describe('a stat re-roll with the same AI answer', () => {
  it('lands the stats and log lines the live turn landed', async () => {
    renderGameViewer(WORLD, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    const endpoint = stubEndpoint();
    const start = log.length;

    fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(endpoint.statCalls()).toBe(1));
    await reRollReady();
    // Rage: 50 - 5 + 2 regen. Focus: cap 110 into the base, then 50 + 3 from the script.
    await waitFor(() => expect(shown).toEqual([
      { id: 'rage', value: 47, min: 0, max: 100, regen: 2, baseMax: 100 },
      { id: 'focus', value: 53, min: 0, max: 110, regen: 0, baseMax: 110 },
    ]));
    const live = shown;
    const liveLines = log.slice(start);
    expect(liveLines).toEqual(expect.arrayContaining(['Narration: Rage -5', 'Narration: Max Focus +10', 'Focus +3']));

    const before = log.length;
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    await waitFor(() => expect(endpoint.statCalls()).toBe(2));
    await reRollReady();
    await waitFor(() => expect(shown).toEqual(live));
    expect(log.slice(before)).toEqual(liveLines.filter((line) => /^(Narration: |Focus |Rage )/.test(line)));
  });
});
