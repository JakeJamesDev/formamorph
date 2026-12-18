/**
 * @vitest-environment node
 * (Node has a MessageChannel and real task breaks, which the probe test needs.)
 */
import { describe, expect, it } from 'vitest';
import { createSliceRecorder, summarize } from './devScriptSlices';

/** A recorder over a clock the test sets. */
function recorderAt() {
  let t = 0;
  const recorder = createSliceRecorder({ now: () => t });
  return { recorder, at: (ms: number) => { t = ms; } };
}

describe('the slice recorder', () => {
  it('holds a chain with no task break in one slice, as long as the chain', () => {
    const { recorder, at } = recorderAt();
    const chain = recorder.begin('after');
    for (const t of [5, 10]) { at(t); chain.touch(); }
    at(12);
    chain.end();
    const [record] = recorder.chains();
    expect(record.slices.map((s) => s.ms)).toEqual([12]);
    expect(record.wallMs).toBe(12);
  });

  it('starts a new slice after a break, and leaves the gap in no slice', () => {
    const { recorder, at } = recorderAt();
    const chain = recorder.begin('after');
    at(5);
    chain.touch();
    recorder.broke();
    at(40);
    chain.touch();
    at(47);
    chain.end();
    const [record] = recorder.chains();
    expect(record.slices.map((s) => [s.start, s.ms])).toEqual([[0, 5], [40, 7]]);
    expect(record.wallMs).toBe(47);
  });

  it('reports host-call time apart from run time', () => {
    const { recorder, at } = recorderAt();
    const chain = recorder.begin('after');
    at(2);
    const done = chain.hostCall();
    at(6);
    done();
    at(10);
    chain.end();
    const [slice] = recorder.chains()[0].slices;
    expect([slice.ms, slice.hostMs, slice.runMs]).toEqual([10, 4, 6]);
  });

  it('counts a host call that waits across a break in no slice', () => {
    const { recorder, at } = recorderAt();
    const chain = recorder.begin('after');
    at(2);
    const done = chain.hostCall();
    recorder.broke();
    at(500);
    done();
    at(503);
    chain.end();
    const { slices, runs } = recorder.chains()[0];
    expect(slices.map((s) => [s.ms, s.hostMs])).toEqual([[2, 0], [3, 0]]);
    expect(runs).toEqual([]);
  });

  it('records each evaluation with its program size and the host time inside it', () => {
    const { recorder, at } = recorderAt();
    const chain = recorder.begin('before');
    chain.enter();
    recorder.program(2048);
    at(1);
    const done = chain.hostCall();
    at(3);
    done();
    at(8);
    chain.evaluated(8);
    chain.end();
    const [record] = recorder.chains();
    expect(record.runs).toEqual([{ programBytes: 2048, evalMs: 8, hostMs: 2, waitMs: 0 }]);
    expect(record.slices[0].runs).toBe(1);
  });

  it('takes the wait on the player out of the evaluation time and the host time, for the chain it waits in', () => {
    const { recorder, at } = recorderAt();
    const before = recorder.begin('before');
    const other = recorder.begin('after');
    before.enter();
    recorder.program(1024);
    at(1);
    const host = before.hostCall();
    const wait = recorder.waitCall();
    at(41);
    wait();
    host();
    at(50);
    before.evaluated(50);
    other.evaluated(5);
    before.end();
    other.end();
    const [first, second] = recorder.chains();
    expect(first.runs).toEqual([{ programBytes: 1024, evalMs: 10, hostMs: 0, waitMs: 40 }]);
    expect(second.runs.map((run) => run.waitMs)).toEqual([0]);
    expect(summarize(recorder.chains()).timings.before.avgEvalMs).toBe(10);
  });

  it('keeps two chains that overlap in time apart: each run, host call and engine load goes to its own chain', () => {
    const { recorder, at } = recorderAt();
    const output = recorder.begin('output');
    const onCall = recorder.begin('after');
    // The output run enters, then the On Call run starts while the output run's host call waits.
    output.enter();
    expect(recorder.take()).toBe(output);
    const waiting = output.hostCall();
    onCall.enter();
    const taken = recorder.take();
    at(4);
    taken?.engineLoad(3);
    taken?.evaluated(4);
    at(10);
    waiting();
    output.evaluated(10);
    onCall.end();
    output.end();
    const byTiming = Object.fromEntries(recorder.chains().map((chain) => [chain.timing, chain]));
    expect(byTiming.output.runs.map((run) => run.hostMs)).toEqual([10]);
    expect(byTiming.after.runs.map((run) => run.hostMs)).toEqual([0]);
    expect([byTiming.output.engineLoadMs, byTiming.after.engineLoadMs]).toEqual([0, 3]);
  });

  it('takes an entered chain once, so a later run outside any chain records to none', () => {
    const { recorder } = recorderAt();
    const chain = recorder.begin('after');
    chain.enter();
    expect(recorder.take()).toBe(chain);
    expect(recorder.take()).toBeUndefined();
    chain.end();
  });

  it('splits a chain at a real task break when probing, and holds a synchronous stretch in one', async () => {
    const recorder = createSliceRecorder({ probe: true });
    const chain = recorder.begin('output');
    chain.touch();
    chain.touch();
    await new Promise((resolve) => setTimeout(resolve, 5));
    chain.touch();
    chain.end();
    expect(recorder.chains()[0].slices).toHaveLength(2);

    const sync = createSliceRecorder({ probe: true });
    const syncChain = sync.begin('output');
    syncChain.touch();
    await Promise.resolve();
    syncChain.touch();
    syncChain.end();
    expect(sync.chains()[0].slices).toHaveLength(1);
  });

  it('summarizes runs, program size, evaluation time and engine load per Timing, and the longest slice', () => {
    const { recorder, at } = recorderAt();
    for (const [timing, bytes, evalMs] of [['before', 1024, 4], ['before', 3072, 8], ['after', 2048, 6]] as const) {
      const chain = recorder.begin(timing);
      chain.program(bytes);
      at(evalMs);
      chain.evaluated(evalMs);
      chain.engineLoad(1);
      chain.end();
      at(0);
    }
    const { timings, longestSliceMs, engineLoadMs } = summarize(recorder.chains());
    expect(timings.before).toEqual({ runs: 2, avgProgramKb: 2, avgEvalMs: 6 });
    expect(timings.after.runs).toBe(1);
    expect(longestSliceMs).toBe(8);
    expect(engineLoadMs).toBe(3);
  });
});
