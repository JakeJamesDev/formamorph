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
    const end = recorder.begin('after');
    for (const t of [5, 10]) { at(t); recorder.touch(); }
    at(12);
    end();
    const [chain] = recorder.chains();
    expect(chain.slices.map((s) => s.ms)).toEqual([12]);
    expect(chain.wallMs).toBe(12);
  });

  it('starts a new slice after a break, and leaves the gap in no slice', () => {
    const { recorder, at } = recorderAt();
    const end = recorder.begin('after');
    at(5);
    recorder.touch();
    recorder.broke();
    at(40);
    recorder.touch();
    at(47);
    end();
    const [chain] = recorder.chains();
    expect(chain.slices.map((s) => [s.start, s.ms])).toEqual([[0, 5], [40, 7]]);
    expect(chain.wallMs).toBe(47);
  });

  it('reports host-call time apart from run time', () => {
    const { recorder, at } = recorderAt();
    const end = recorder.begin('after');
    at(2);
    const done = recorder.hostCall();
    at(6);
    done();
    at(10);
    end();
    const [slice] = recorder.chains()[0].slices;
    expect([slice.ms, slice.hostMs, slice.runMs]).toEqual([10, 4, 6]);
  });

  it('counts a host call that waits across a break in no slice', () => {
    const { recorder, at } = recorderAt();
    const end = recorder.begin('after');
    at(2);
    const done = recorder.hostCall();
    recorder.broke();
    at(500);
    done();
    at(503);
    end();
    const { slices, runs } = recorder.chains()[0];
    expect(slices.map((s) => [s.ms, s.hostMs])).toEqual([[2, 0], [3, 0]]);
    expect(runs).toEqual([]);
  });

  it('records each evaluation with its program size and the host time inside it', () => {
    const { recorder, at } = recorderAt();
    const end = recorder.begin('before');
    recorder.program(2048);
    at(1);
    const done = recorder.hostCall();
    at(3);
    done();
    at(8);
    recorder.evaluated(8);
    end();
    const [chain] = recorder.chains();
    expect(chain.runs).toEqual([{ programBytes: 2048, evalMs: 8, hostMs: 2, waitMs: 0 }]);
    expect(chain.slices[0].runs).toBe(1);
  });

  it('takes the wait on the player out of the evaluation time and the host time', () => {
    const { recorder, at } = recorderAt();
    const end = recorder.begin('before');
    recorder.program(1024);
    at(1);
    const host = recorder.hostCall();
    const wait = recorder.waitCall();
    at(41);
    wait();
    host();
    at(50);
    recorder.evaluated(50);
    end();
    expect(recorder.chains()[0].runs).toEqual([{ programBytes: 1024, evalMs: 10, hostMs: 0, waitMs: 40 }]);
    expect(summarize(recorder.chains()).timings.before.avgEvalMs).toBe(10);
  });

  it('ignores a touch outside any chain', () => {
    const { recorder } = recorderAt();
    recorder.touch();
    recorder.evaluated(3);
    expect(recorder.chains()).toEqual([]);
  });

  it('splits a chain at a real task break when probing, and holds a synchronous stretch in one', async () => {
    const recorder = createSliceRecorder({ probe: true });
    const end = recorder.begin('output');
    recorder.touch();
    recorder.touch();
    await new Promise((resolve) => setTimeout(resolve, 5));
    recorder.touch();
    end();
    expect(recorder.chains()[0].slices).toHaveLength(2);

    const sync = createSliceRecorder({ probe: true });
    const endSync = sync.begin('output');
    sync.touch();
    await Promise.resolve();
    sync.touch();
    endSync();
    expect(sync.chains()[0].slices).toHaveLength(1);
  });

  it('summarizes runs, program size and evaluation time per Timing, and the longest slice', () => {
    const { recorder, at } = recorderAt();
    for (const [timing, bytes, evalMs] of [['before', 1024, 4], ['before', 3072, 8], ['after', 2048, 6]] as const) {
      const end = recorder.begin(timing);
      recorder.program(bytes);
      at(evalMs);
      recorder.evaluated(evalMs);
      end();
      at(0);
    }
    const { timings, longestSliceMs } = summarize(recorder.chains());
    expect(timings.before).toEqual({ runs: 2, avgProgramKb: 2, avgEvalMs: 6 });
    expect(timings.after.runs).toBe(1);
    expect(longestSliceMs).toBe(8);
  });
});
