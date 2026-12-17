import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { phValues } from '@/test/placeholderValues';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';

import { encodePlaceholderToken } from '@/lib/placeholders';
import { closedTurns } from '@/lib/memoryView';
import type { Entity, PlayerStat, Script, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** A re-roll reads the starvation threshold from the pre-turn stats, as the turn did (Q11, Q28). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const number = (id: string, name: string, value: number): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

let play: TestGameplay | null = null;
function Probe() {
  play = useTestGameplay();
  return null;
}
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const valueOf = (id: string) => live().globalStats.find((s) => s.id === id)?.value;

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

const rerollReady = () => waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());

async function playTurn(world: World, persona?: string) {
  renderGameViewer(world, { inGameplay: <Probe />, ...(persona && { initialPersona: { ref: { source: 'world' as const, entityId: persona } } }) });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(1));
  await rerollReady();
}

async function rerollStats() {
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
  await waitFor(() => expect(statCalls).toBe(2));
  await rerollReady();
}

// The narration's hour costs a starving player 5 Health.
const crossings = [
  { name: 'fed past the threshold', from: 10, to: 60, health: 495 },
  { name: 'starved past the threshold', from: 60, to: 10, health: 500 },
];

describe('a stat re-roll of a turn whose before box moved Hunger across the starvation threshold', () => {
  it.each(crossings)('costs the Health the turn cost: $name', async ({ from, to, health }) => {
    await playTurn({
      ...harborWorld({ stats: [number('health', 'Health', 500), number('hunger', 'Hunger', from)] }),
      scripts: [script('eat', 'before', `stats.Hunger.value = ${to};`)],
    });
    await waitFor(() => expect([valueOf('health'), valueOf('hunger')]).toEqual([health, to]));
    await rerollStats();
    await waitFor(() => expect([valueOf('health'), valueOf('hunger')]).toEqual([health, to]));
  });

  it('counts a stat whose name chip resolved to Hunger before the turn pinned it to another value', async () => {
    const chip = encodePlaceholderToken({ id: 'ph-need', mode: 'world', placementId: 'p1' });
    await playTurn({
      ...harborWorld({ stats: [number('health', 'Health', 500), number('hunger', chip, 10)] }),
      placeholders: [{ id: 'ph-need', name: 'Need', values: phValues(['Hunger']) }],
      scripts: [script('rename', 'after', 'placeholders.Need.pin("Thirst");')],
    });
    await waitFor(() => expect(valueOf('health')).toBe(495));
    await waitFor(() => expect(live().codePins).not.toEqual({}));
    await rerollStats();
    await waitFor(() => expect(valueOf('health')).toBe(495));
  });
});

describe('a played persona that owns Hunger and Health', () => {
  const ash: Entity = {
    id: 'ash', name: 'Ash', persona: true, personaOnly: true, stats: [number('ash-health', 'Health', 500), number('ash-hunger', 'Hunger', 10)],
  } as Entity;
  const ownValueOf = (id: string) => live().entityStats.ash?.find((s) => s.id === id)?.value;

  it('starves on its own stats, through the turn and its stat re-roll', async () => {
    await playTurn(harborWorld({ stats: [number('health', 'Health', 500), number('hunger', 'Hunger', 60)], entities: [ash] }), 'ash');
    await waitFor(() => expect(ownValueOf('ash-health')).toBe(495));
    expect(valueOf('health')).toBe(500);
    await rerollStats();
    await waitFor(() => expect(ownValueOf('ash-health')).toBe(495));
    expect(valueOf('health')).toBe(500);
  });
});

describe('a choices re-roll of a turn whose before box moved Hunger across the starvation threshold', () => {
  // Switching Spark settles the traits over the run's stats, so Hale goes off when the penalty lands.
  const spark: Trait = { id: 'spark', name: 'Spark', modifiers: [] };
  const hale: Trait = {
    id: 'hale', name: 'Hale', modifiers: [],
    requires: [{ all: [{ kind: 'stat', id: 'health', operator: '>=', value: 498, unit: 'raw' }] }],
  };

  it('gives a choice script the same list as the turn', async () => {
    await playTurn({
      ...harborWorld({ stats: [number('health', 'Health', 500), number('hunger', 'Hunger', 10)] }),
      traits: [spark, hale],
      scripts: [
        script('eat', 'before', 'stats.Hunger.value = 60; traits.Hale.enabled = true;'),
        script('settle', 'after', 'traits.Spark.enabled = true;'),
        script('offer', 'after', 'turn.choices.push(traits.Hale.enabled ? "Run" : "Rest");'),
      ],
    });
    await waitFor(() => expect(live().choices).toEqual(['Wait', 'Go', 'Rest']));
    // The button shows with the last choice row, which streams in after the turn ends.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Choices' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(choiceCalls).toBe(2));
    await rerollReady();
    await waitFor(() => expect(live().choices).toEqual(['Wait', 'Go', 'Rest']));
  });
});
