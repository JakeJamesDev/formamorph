/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { runStatCodeTurn, type StatCodeTurn } from './statCodeTurn';
import { sliceRecorder } from './devScriptSlices';
import { isChainStopped, type ChainPace } from './scriptChainPace';
import type { StatCodeOwners } from './statCodeTraits';
import type { PlayerStat, Script } from '@/types';
import { statCodeTurnOf, type FlatStatCodeTurn } from '@/test/statCodeTurnFixture';
import { neverYield, yieldAfterRun } from '@/test/chainPace';

const script = (id: string, timing: Script['timing']): Script => ({ id, timing, code: 'return 1;' });
const scripts = (count: number, timing: Script['timing']) => Array.from({ length: count }, (_, i) => script(`s${i}`, timing));
const inForce = (): StatCodeOwners => ({ acquired: [], disabledTraitIds: [], appliedValues: {}, world: { traits: [], groups: [] } });

const turnAt = (timing: 'output' | 'after', over: Partial<FlatStatCodeTurn> = {}): StatCodeTurn => statCodeTurnOf({
  timing, stats: [] as PlayerStat[], enabled: {}, previous: [], asks: [], regenApplied: {}, clock: {}, ownerTraits: inForce(),
  statNameOf: (s) => s.name, traitNameOf: (t) => t.name,
  ...(timing === 'output' ? { narration: { sentence: 'The door creaks.', full: 'The door creaks.', index: 0, sent: [], buffered: [] } } : {}),
  ...over,
});

/** The run count of each slice that holds a run, in the first chain. */
const runSlices = () => sliceRecorder.chains()[0].slices.map((slice) => slice.runs).filter((runs) => runs > 0);
const runsOf = (timing: string) => sliceRecorder.chains().filter((chain) => chain.timing === timing).map((chain) => chain.runs.length);

describe('the Script Chain loop yields between runs', () => {
  beforeEach(() => sliceRecorder.reset());

  it('yields where its pace says, and each yield breaks the slice', async () => {
    const yields: number[] = [];
    let runsSeen = 0;
    const pace: ChainPace = {
      due: () => { runsSeen += 1; return runsSeen === 2 || runsSeen === 3; },
      yield: async () => { yields.push(runsSeen); },
    };
    await runStatCodeTurn({ ...turnAt('after', { worldScripts: scripts(3, 'after') }), pace });
    expect(yields).toEqual([2, 3]);
    // The test's yield leaves no task, so only the loop's break call splits the slices: one per run. A first QuickJS
    // load is a real break of its own, with no run in it.
    expect(runSlices()).toEqual([1, 1, 1]);
  });

  it('holds a chain whose pace never yields in one slice', async () => {
    await runStatCodeTurn({ ...turnAt('after', { worldScripts: scripts(3, 'after') }), pace: neverYield });
    expect(runSlices()).toEqual([3]);
  });
});

describe('a stop input read at a yield', () => {
  beforeEach(() => sliceRecorder.reset());

  it('stops the chain there: it throws a stop, and no later script runs', async () => {
    let stopped = false;
    const running = runStatCodeTurn({
      ...turnAt('after', { worldScripts: scripts(3, 'after') }),
      pace: yieldAfterRun(1, () => { stopped = true; }),
      stop: () => stopped,
    });
    await expect(running).rejects.toSatisfy(isChainStopped);
    expect(runsOf('after')).toEqual([1]);
  });

  it('runs on through a yield while no stop input fired', async () => {
    await runStatCodeTurn({ ...turnAt('after', { worldScripts: scripts(3, 'after') }), pace: yieldAfterRun(1), stop: () => false });
    expect(runsOf('after')).toEqual([3]);
  });
});

describe('two chains that overlap in time', () => {
  beforeEach(() => sliceRecorder.reset());

  it('record their runs and host time apart', async () => {
    // The output chain yields after its first run; an On Call chain starts then and pauses after its own first run,
    // so the output chain runs on while the On Call chain is the newer live one.
    let resume = () => {};
    const paused = new Promise<void>((resolve) => { resume = resolve; });
    let onCall: Promise<unknown> = Promise.resolve();
    const output = runStatCodeTurn({
      ...turnAt('output', { worldScripts: scripts(3, 'output') }),
      pace: yieldAfterRun(1, () => {
        onCall = runStatCodeTurn({ ...turnAt('after', { worldScripts: scripts(2, 'after') }), pace: yieldAfterRun(1, () => paused) });
      }),
    });
    await output;
    resume();
    await onCall;
    expect(runsOf('output')).toEqual([3]);
    expect(runsOf('after')).toEqual([2]);
  });
});
