/**
 * A fake of the Turn Replay's read port over one small world, and that world: three stats whose values record which
 * runs ran, in which order. The Script Landing under it lands on its own store.
 */
import { withReplayView } from '@/lib/turnPipeline/scriptLanding';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import type { TurnReplayPort } from '@/lib/turnPipeline/turnReplay';
import { playedSideOf } from '@/lib/starvation';
import { positionWorld } from '@/lib/positionPlay';
import { authoredData, livePlaythrough, stat } from '@/test/scriptLandingFixture';
import type { AITurnResult, GameState, PlayerStat, Script, ScriptTiming } from '@/types';

/** Trace records start before before-box; Nerve and Mark record the order of the runs that write them. */
export const trace = (value: number) => stat({ id: 'trace', name: 'Trace', value });
export const nerve = (value: number) => stat({ id: 'nerve', name: 'Nerve', value });
export const mark = (value: number) => stat({ id: 'mark', name: 'Mark', value });
export const STATS: PlayerStat[] = [trace(1), nerve(0), mark(0)];

export const script = (timing: ScriptTiming, code: string): Script => ({ id: timing, timing, code });
export const WORLD = [
  script('start', 'stats.Trace.value = stats.Trace.value * 10 + 2; stats.Nerve.value = 7;'),
  script('before', 'stats.Trace.value = stats.Trace.value * 10 + 3; stats.Nerve.value = 9; stats.Mark.value = 3;'),
  script('after', 'turn.choices = [`Trace ${stats.Trace.value}`, `Nerve ${stats.Nerve.value}`, `Mark ${stats.Mark.value}`];'),
];

const write = (values: Record<string, number>) => ({ stats: [{ owner: null, writes: Object.entries(values).map(([id, value]) => ({ id, value })) }] });
export const call = (values: Record<string, number>) => ({ toolId: 'tool', args: {}, timing: 'call' as const, writes: write(values) });

export const turnWith = (over: Partial<AITurnResult> = {}): AITurnResult => ({
  narration: 'The bell rings.', choices: ['Wait'], stat_changes: [], startLocationId: 'dock', locationId: 'dock',
  toolCalls: [call({ nerve: 1, mark: 4 }), call({ nerve: 2, mark: 5 })], outputWrites: [{ name: 'Ink', writes: write({ mark: 6 }) }],
  ...over,
} as AITurnResult);

// The pre-turn state carries only the fields a replay reads.
export const preTurnState = {
  gameTime: 0, locationId: 'dock', globalStats: STATS, globalTraits: [], disabledTraitIds: [], ownedTraits: {}, entityStats: {}, itemInstances: [],
} as unknown as GameState;

// Each cast below stands for a value no run in these tests reads past the fields given.
export function fakeReplayPort(scripts: Script[] = WORLD, over: Partial<TurnReplayPort> = {}) {
  const landing = fakeScriptLanding({ stats: STATS });
  const playthrough = livePlaythrough(STATS, []);
  const reads: string[] = [];
  const inventoryPasses: unknown[] = [];
  const port: TurnReplayPort = {
    script: landing.landing,
    awaitLandedWrites: async () => {},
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
