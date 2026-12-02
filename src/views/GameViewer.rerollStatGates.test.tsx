import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';
import { callingTool, offerToolsToNarration } from '@/test/moveTurns';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import { useGameplay } from '@/contexts/GameplayContext';
import { closedTurns } from '@/lib/memoryView';
import type { Entity, PlayerStat, Script, Stat, Trait, World, WorldOption } from '@/types';

/** A re-roll reads the Stat Enabled gates the turn landed under (Q31, Q36). */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const number = (id: string, name: string, value: number, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 1000, value, regen: 0, descriptors: [], ...over });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

let play: ReturnType<typeof useGameplay> | null = null;
function Probe() {
  play = useGameplay();
  return null;
}
const live = () => {
  if (!play) throw new Error('gameplay not mounted');
  return play;
};
const valueOf = (id: string) => live().globalStats.find((s) => s.id === id)?.value;

let statCalls = 0;
let choiceCalls = 0;
let statBodies: string[] = [];
function stubEndpoint() {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const { messages } = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) {
      statCalls += 1;
      statBodies.push(init.body as string);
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
  statBodies = [];
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});

const rerollReady = () => waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());

async function playTurn(world: World, tool?: string) {
  renderGameViewer(world, { inGameplay: <Probe /> });
  await screen.findByPlaceholderText(/Type your action/);
  stubEndpoint();
  if (tool) callingTool(tool);
  await playNext(1);
}

async function playNext(turn: number) {
  fireEvent.change(screen.getByPlaceholderText(/Type your action/), { target: { value: 'I wait.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(closedTurns(live().fullMessageHistory)).toBe(turn));
  await rerollReady();
}

async function rerollStats(calls = 2) {
  fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
  await waitFor(() => expect(statCalls).toBe(calls));
  await rerollReady();
}

const lit = (on: boolean): WorldOption => ({ id: 'lit', name: 'Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: on });
type Gate = NonNullable<Stat['enabledWhen']>;
const whenLit: Gate = [{ all: [{ kind: 'option', id: 'lit' }] }];
const whenWarm: Gate = [{ all: [{ kind: 'trait', id: 'warm' }] }];
const whenCalm: Gate = [{ all: [{ kind: 'stat', id: 'calm', operator: '>=', value: 50, unit: 'raw' }] }];
const whenDawn: Gate = [{ all: [{ kind: 'time', dayparts: ['dawn'] }] }];
const whenClear: Gate = [{ all: [{ kind: 'weather', kinds: ['clear'] }] }];

/** Hunger, Mood and the golem's Cracks share one gate. An hour with it open costs 5 Health and gives Mood 3 and Cracks 7. */
const gatedWorld = (enabledWhen: Gate, scripts: Script[], on = true): World => ({
  ...harborWorld({
    stats: [
      number('health', 'Health', 500), number('hunger', 'Hunger', 10, { enabledWhen }),
      number('mood', 'Mood', 100, { regen: 3, enabledWhen }), number('calm', 'Calm', 90),
    ],
    // Only the fields a present stat owner reads.
    entities: [{ id: 'golem', name: 'Golem', locations: ['harbor'], stats: [number('cracks', 'Cracks', 100, { regen: 7, enabledWhen })] } as unknown as Entity],
  }),
  traits: [{ id: 'warm', name: 'Warm', modifiers: [] }],
  options: [lit(on)], scripts,
});
const landed = () => [valueOf('health'), valueOf('mood'), live().entityStats.golem?.[0]?.value];
const OPEN = [495, 103, 107];
const SHUT = [500, 100, 100];
// The before box's switch counts for the player's stats, and the entity stats read the gates the turn was sent with.
const cases: { name: string; gate: Gate; timing: Script['timing']; code: string; on?: boolean; turn: number[] }[] = [
  { name: 'switched off by an Option after the AI', gate: whenLit, timing: 'after', code: 'options.Lit = false;', turn: OPEN },
  { name: 'switched on by an Option after the AI', gate: whenLit, timing: 'after', code: 'options.Lit = true;', on: false, turn: SHUT },
  { name: 'switched on by a trait after the AI', gate: whenWarm, timing: 'after', code: 'traits.Warm.enabled = true;', turn: SHUT },
  { name: 'switched off by a stat after the AI', gate: whenCalm, timing: 'after', code: 'stats.Calm.value = 10;', turn: OPEN },
  { name: 'switched off during the output', gate: whenLit, timing: 'output', code: 'options.Lit = false;', turn: OPEN },
  { name: 'switched off by an After script that adds an hour', gate: whenLit, timing: 'after', code: 'options.Lit = false; clock.advance(120);', turn: [490, 106, 114] },
  { name: 'switched off by an Option in the before box', gate: whenLit, timing: 'before', code: 'options.Lit = false;', turn: [500, 100, 107] },
  { name: 'switched on by an Option in the before box', gate: whenLit, timing: 'before', code: 'options.Lit = true;', on: false, turn: [495, 103, 100] },
  { name: 'toggled by an Option in the before box', gate: whenLit, timing: 'before', code: 'options.Lit = !options.Lit;', turn: [500, 100, 107] },
  { name: 'switched off by an Option in a start script', gate: whenLit, timing: 'start', code: 'options.Lit = false;', turn: [500, 100, 107] },
  { name: 'switched on by a trait in the before box', gate: whenWarm, timing: 'before', code: 'traits.Warm.enabled = true;', turn: [495, 103, 100] },
  { name: 'switched off by a stat in the before box', gate: whenCalm, timing: 'before', code: 'stats.Calm.value = 10;', turn: [500, 100, 107] },
];

describe('a stat re-roll of a turn that switched a stat gate', () => {
  it.each(cases)('applies the regen and the penalty the turn applied, twice: $name', async ({ gate, timing, code, on, turn }) => {
    await playTurn(gatedWorld(gate, [script('s', timing, code)], on));
    await waitFor(() => expect(landed()).toEqual(turn));
    const options = live().worldOptionValues;
    for (const calls of [2, 3]) {
      await rerollStats(calls);
      await waitFor(() => expect(landed()).toEqual(turn));
      expect(live().worldOptionValues).toEqual(options);
    }
  });

  it('reads the clock and start hour the turn was sent at', async () => {
    const world = gatedWorld(whenDawn, []);
    await playTurn({ ...world, worldOverview: { ...world.worldOverview, defaultTime: 'dawn' } });
    // The second hour from 06:00 ends at 08:00, in the morning.
    await playNext(2);
    await waitFor(() => expect(landed()).toEqual([490, 106, 114]));
    await rerollStats(3);
    await waitFor(() => expect(landed()).toEqual([490, 106, 114]));
  });

  it('reads the weather the turn was sent under', async () => {
    const world = gatedWorld(whenClear, [script('s', 'after', 'world.weather = "rain";')]);
    await playTurn({ ...world, worldOverview: { ...world.worldOverview, weather: { allowed: ['clear', 'rain'], defaultWeather: 'clear' } } });
    await waitFor(() => expect(live().weather).toBe('rain'));
    expect(landed()).toEqual(OPEN);
    await rerollStats();
    await waitFor(() => expect(landed()).toEqual(OPEN));
  });

  it.each([
    ['an Effect', 'effects.Ward.apply(entities.Golem);'],
    ['an Effect beside a trait', 'effects.Ward.apply(entities.Golem); traits.Warm.enabled = true;'],
  ])('reads a gate that %s opened from the before box', async (_name, code) => {
    const world = gatedWorld([{ all: [{ kind: 'trait', id: 'brave', owner: { kind: 'entity', id: 'golem' } }] }], [script('s', 'before', code)]);
    await playTurn({
      ...world,
      entities: world.entities.map((golem) => ({ ...golem, traits: [{ id: 'brave', name: 'Brave', modifiers: [] }] })),
      effects: [{ id: 'ward', name: 'Ward', description: '', duration: { kind: 'permanent' }, statRows: [], traitRows: [{ id: 'b', traitId: 'brave' }] }],
    });
    const turn = landed();
    expect(turn[1]).toBe(103);
    await rerollStats();
    await waitFor(() => expect(landed()).toEqual(turn));
  });

  it.each([
    ['an Option', whenLit, 'options.Lit = false;'],
    ['a stat', whenCalm, 'stats.Calm.value = 10;'],
  ])('reads a gate that %s shut in an On Call Tool', async (_name, gate, code) => {
    offerToolsToNarration();
    await playTurn({ ...gatedWorld(gate, []), tools: [{ ...scriptWorldTool('dim', 'dim', code, 'call'), offeredTo: ['narration'] }] }, 'dim');
    const turn = landed();
    expect(turn).toEqual([500, 100, 107]);
    await rerollStats();
    await waitFor(() => expect(landed()).toEqual(turn));
  });

  it('asks about the stats the turn did', async () => {
    await playTurn(gatedWorld(whenLit, [script('s', 'after', 'options.Lit = false;')]));
    await rerollStats();
    expect(statBodies[0]).toContain('Mood');
    expect(statBodies[1]).toContain('Mood');
  });

  it('gives the replayed After script the regen the turn gave it, the entity stats included', async () => {
    await playTurn(gatedWorld(whenLit, [
      script('read', 'after', 'stats.Calm.value += (stats.Mood.value > 100 ? 10 : 1) + (entities.Golem.stats.Cracks.value > 100 ? 100 : 1);'),
      script('s', 'after', 'options.Lit = false;'),
    ]));
    await waitFor(() => expect(valueOf('calm')).toBe(200));
    await rerollStats();
    await waitFor(() => expect(valueOf('calm')).toBe(200));
  });
});

describe('a choices re-roll of a turn that switched a stat gate', () => {
  const spark: Trait = { id: 'spark', name: 'Spark', modifiers: [] };
  const hale: Trait = {
    id: 'hale', name: 'Hale', modifiers: [],
    requires: [{ all: [{ kind: 'stat', id: 'health', operator: '>=', value: 498, unit: 'raw' }] }],
  };

  it.each([
    ['after the AI', 'after', 'Rest'],
    ['in the before box', 'before', 'Run'],
  ] as const)('gives a choice script the same list as the turn: switched off %s', async (_name, timing, choice) => {
    const world = gatedWorld(whenLit, [
      script('hale', 'before', 'traits.Hale.enabled = true;'),
      script('settle', 'after', 'traits.Spark.enabled = true;'),
      script('offer', 'after', 'turn.choices.push(traits.Hale.enabled ? "Run" : "Rest");'),
      script('switch', timing, 'options.Lit = false;'),
    ]);
    await playTurn({ ...world, traits: [spark, hale] });
    await waitFor(() => expect(live().choices).toEqual(['Wait', 'Go', choice]));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Choices' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Choices' }));
    await waitFor(() => expect(choiceCalls).toBe(2));
    await rerollReady();
    await waitFor(() => expect(live().choices).toEqual(['Wait', 'Go', choice]));
  });
});
