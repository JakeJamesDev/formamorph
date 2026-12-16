/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rerunChoiceScripts, type TurnReplayPort } from './turnReplay';
import { withReplayView } from './scriptLanding';
import { fakeScriptLandingPort } from './scriptLandingFakePort';
import { playedSideOf } from '@/lib/starvation';
import { positionWorld } from '@/lib/positionPlay';
import { authoredData, livePlaythrough, stat } from '@/test/scriptLandingFixture';
import type { AITurnResult, GameState, PlayerStat, Script, ScriptTiming } from '@/types';

/** Trace records start before before-box; Nerve and Mark record the order of the runs that write them. */
const trace = (value: number) => stat({ id: 'trace', name: 'Trace', value });
const nerve = (value: number) => stat({ id: 'nerve', name: 'Nerve', value });
const mark = (value: number) => stat({ id: 'mark', name: 'Mark', value });
const STATS: PlayerStat[] = [trace(1), nerve(0), mark(0)];

const script = (timing: ScriptTiming, code: string): Script => ({ id: timing, timing, code });
const WORLD = [
  script('start', 'stats.Trace.value = stats.Trace.value * 10 + 2; stats.Nerve.value = 7;'),
  script('before', 'stats.Trace.value = stats.Trace.value * 10 + 3; stats.Nerve.value = 9; stats.Mark.value = 3;'),
  script('after', 'turn.choices = [`Trace ${stats.Trace.value}`, `Nerve ${stats.Nerve.value}`, `Mark ${stats.Mark.value}`];'),
];

const write = (values: Record<string, number>) => ({ stats: [{ owner: null, writes: Object.entries(values).map(([id, value]) => ({ id, value })) }] });
const call = (values: Record<string, number>) => ({ toolId: 'tool', args: {}, timing: 'call' as const, writes: write(values) });

const turnWith = (over: Partial<AITurnResult> = {}): AITurnResult => ({
  narration: 'The bell rings.', choices: ['Wait'], stat_changes: [], startLocationId: 'dock', locationId: 'dock',
  toolCalls: [call({ nerve: 1, mark: 4 }), call({ nerve: 2, mark: 5 })], outputWrites: [{ name: 'Ink', writes: write({ mark: 6 }) }],
  ...over,
} as AITurnResult);

const preTurnState = {
  gameTime: 0, locationId: 'dock', globalStats: STATS, globalTraits: [], disabledTraitIds: [], ownedTraits: {}, entityStats: {}, itemInstances: [],
} as unknown as GameState;

// Each cast below stands for a value no run in these tests reads past the fields given.
function fakeReplayPort(scripts: Script[] = WORLD, over: Partial<TurnReplayPort> = {}) {
  const landing = fakeScriptLandingPort({ stats: STATS });
  const playthrough = livePlaythrough(STATS, []);
  const reads: string[] = [];
  const inventoryPasses: unknown[] = [];
  const port: TurnReplayPort = {
    script: landing.port,
    read: (preTurn, { replayView, ...runReads }) => {
      reads.push(runReads.source ?? 'live');
      return withReplayView({ ...playthrough, ...runReads, source: 'preTurn', base: preTurn, latestOptions: runReads.latestOptions ?? runReads.optionValues }, replayView);
    },
    authored: () => authoredData(scripts, { stats: STATS, locations: [{ id: 'dock', name: 'Dock' }] as never }),
    calendar: () => undefined,
    history: () => [], priorHistory: () => [],
    liveState: () => preTurnState, pageState: () => undefined, preTurnState: () => preTurnState,
    heldMemory: () => ({ pins: {}, textEdits: {}, notes: [] }) as unknown as ReturnType<TurnReplayPort['heldMemory']>,
    scriptMemories: () => [], metEntities: () => [], metIdsOf: () => [], discovered: () => [], cast: () => [],
    currentLocation: () => null, choicesEnabled: () => true, newPlaythrough: () => true,
    rerolledAction: (action) => action, inSceneBeforeTurn: () => [], strangerLabels: () => new Map() as never,
    positionWorldAt: (now, playerAt) => positionWorld([], now, playerAt, [], []),
    worldTools: () => [], statGatesOffAt: () => ({ global: new Set(), owners: {} }),
    gatedWorld: playthrough.gatedWorld,
    settleWorldOf: (world) => playthrough.inventoryAt()!.settleWorldOf(world),
    runtimeItems: () => [], gameTime: () => 0, runClock: () => 0,
    inventoryPass: (ops) => { inventoryPasses.push(ops); return null; },
    playedSideFor: (global, owned) => playedSideOf(global, owned, [], (_id, rows) => rows),
    pinsFor: playthrough.pinsFor, resolvePH: (text) => text, resolveFor: (_pins, text) => text, resolveEntityFor: (_p, _e, text) => text,
    // The choices rerun never re-rolls stats.
    reroll: {} as never,
    ...over,
  };
  return { port, landing, reads, inventoryPasses };
}

const rerun = (port: TurnReplayPort, prev = turnWith(), signal = new AbortController().signal, page = 1) =>
  rerunChoiceScripts(port, { prev, action: 'wait', drawn: ['Swim', 'Turn back'], page, signal });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the scripted choices rerun', () => {
  it('runs the start scripts, the before box, each On Call write and the During AI Output writes, in that order', async () => {
    const { port } = fakeReplayPort();
    expect(await rerun(port)).toEqual({ ran: true, changed: true, choices: ['Trace 123', 'Nerve 2', 'Mark 6'] });
  });

  it('runs the start scripts on page one of a fresh game only', async () => {
    const later = await rerun(fakeReplayPort().port, turnWith(), new AbortController().signal, 2);
    const loaded = await rerun(fakeReplayPort(WORLD, { newPlaythrough: () => false }).port);
    expect(later).toMatchObject({ choices: ['Trace 13', 'Nerve 2', 'Mark 6'] });
    expect(loaded).toMatchObject({ choices: ['Trace 13', 'Nerve 2', 'Mark 6'] });
  });

  it('writes nothing through the port, though its runs write stats', async () => {
    const { port, landing } = fakeReplayPort();
    await rerun(port, turnWith({ scriptMemory: undefined, inventoryOps: [] }));
    expect(landing.steps()).toEqual([]);
    expect(landing.state.stats).toEqual(STATS);
    expect(landing.state.optionValues).toEqual({});
  });

  it('gates the runs after an On Call write under the Options that write left', async () => {
    const gated: (boolean | undefined)[] = [];
    const { port } = fakeReplayPort(WORLD, {
      statGatesOffAt: ({ optionValues }) => { gated.push(optionValues?.lit as boolean | undefined); return { global: new Set(), owners: {} }; },
    });
    const lit = { toolId: 'tool', args: {}, timing: 'call' as const, writes: { options: [{ id: 'lit', value: true }] } };
    await rerun(port, turnWith({ toolCalls: [lit] }));
    // The sent gates read before any run; the last gates read after the write.
    expect(gated[0]).toBeUndefined();
    expect(gated.at(-1)).toBe(true);
  });

  it('reports the new draw unchanged when no script edits it', async () => {
    const { port, inventoryPasses } = fakeReplayPort([script('after', 'stats.Mark.value = 1;')]);
    expect(await rerun(port)).toEqual({ ran: true, changed: false });
    expect(inventoryPasses).toHaveLength(1);
  });

  it('lays the Inventory pass under the After the AI batch', async () => {
    // The pass leaves the whole code state, as the view's own settle does.
    const state = {
      globalStats: [trace(1), nerve(0), mark(40)], codePins: {}, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [],
      appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
    };
    const { port } = fakeReplayPort(WORLD, { inventoryPass: () => ({ state, settled: { instances: [], ledger: {}, bodies: { base: {} } } }) });
    expect(await rerun(port)).toMatchObject({ choices: ['Trace 1', 'Nerve 0', 'Mark 40'] });
  });

  it('cannot run without a pre-turn state', async () => {
    const { port, reads } = fakeReplayPort(WORLD, { preTurnState: () => null });
    expect(await rerun(port)).toEqual({ ran: false });
    expect(reads).toEqual([]);
  });

  it('ends at a Stop, assembling no later run', async () => {
    const controller = new AbortController();
    const { port } = fakeReplayPort();
    const read = port.read;
    let runs = 0;
    port.read = (preTurn, reads) => {
      runs += 1;
      // The second run is the before box.
      if (runs === 2) controller.abort();
      return read(preTurn, reads);
    };
    expect(await rerun(port, turnWith(), controller.signal)).toEqual({ ran: false });
    expect(runs).toBe(2);
  });
});
