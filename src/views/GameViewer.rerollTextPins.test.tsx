import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';

import { closedTurns } from '@/lib/memoryView';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { phValueId, phValues } from '@/test/placeholderValues';
import type { Dictionary, Script, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A re-roll resolves a replayed script's text under the pins the turn started with (Q28). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

let play: TestGameplay | null = null;
function Probe() {
  play = useTestGameplay();
  return null;
}
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};

let statCalls = 0;
let choiceCalls = 0;
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      return sseResponse(sseReply('No changes.'));
    }
    if (system.includes('inventory keeper')) return sseResponse(sseReply(JSON.stringify({ operations: [] })));
    if (system.includes('player choice writer')) {
      choiceCalls += 1;
      return sseResponse(sseReply('1. Wait\n2. Go'));
    }
    return sseResponse(sseReply('The ferry bell rings.'));
  }));
}

beforeEach(() => {
  play = null;
  statCalls = 0;
  choiceCalls = 0;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});

const ready = (name: string) => waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());

const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const MOOD = encodePlaceholderToken({ id: 'mood', mode: 'world', placementId: 'p1' });
const lore: Dictionary = { id: 'lore', name: 'Lore', entries: [{ id: 'gate', name: 'Gate', key: ['gate'], value: `The gate is ${MOOD}.` }] };
// The turn starts with Mood calm; the After script offers the entry, then pins Mood angry later in the same turn.
const world: World = {
  ...harborWorld({
    stats: [{ id: 'calm', name: 'Calm', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] }],
  }),
  placeholders: [{ id: 'mood', name: 'Mood', values: phValues(['calm', 'angry']), weights: { [phValueId('angry')]: 0 } }],
  dictionaries: [lore],
  scripts: [script('a', 'after', 'turn.choices = [dictionaries.Lore.entries.Gate.value]; placeholders.Mood.value = "angry";')],
} as World;

async function playTurn() {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(1));
  await ready('Regenerate Stats');
  await ready('Regenerate Choices');
}

describe("a re-roll of a turn whose script offered text and then changed its pin", () => {
  it('offers the text the live turn offered, on a choices re-roll', async () => {
    await playTurn();
    expect(live().choices).toEqual(['The gate is calm.']);
    expect(live().codePins.mood).toBe('angry');
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(choiceCalls).toBe(2));
    await ready('Regenerate Choices');
    await waitFor(() => expect(live().choices).toEqual(['The gate is calm.']));
  }, 30_000);

  it('offers the text the live turn offered, on a stat re-roll', async () => {
    await playTurn();
    expect(live().choices).toEqual(['The gate is calm.']);
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    await waitFor(() => expect(statCalls).toBe(2));
    await ready('Regenerate Stats');
    await waitFor(() => expect(live().choices).toEqual(['The gate is calm.']));
    expect(live().codePins.mood).toBe('angry');
  }, 30_000);
});
