/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 *
 * The sandbox Worker crashing during a reply's During AI Output round (Q-C of ticket 11).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import { openOutputRun } from './outputRun';
import { statCodeTurnOf } from '@/test/statCodeTurnFixture';
import { crashSandboxOnRun } from '@/test/sandboxCrash';
import type { PlayerStat, Script } from '@/types';

vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }));

const health: PlayerStat = {
  id: 'h', name: 'Health', type: 'number', description: '', min: 0, max: 100, value: 10, regen: 0, descriptors: [],
};
const shout: Script = { id: 'shout', timing: 'output', code: 'stats.Health.value += 1; narration.sentence = narration.sentence.toUpperCase();' };
const turn = () => statCodeTurnOf({
  stats: [health], enabled: {}, previous: [health], asks: [], regenApplied: {}, clock: {}, worldScripts: [shout],
  ownerTraits: { acquired: [], disabledTraitIds: [], appliedValues: {}, world: { traits: [], groups: [] } },
  statNameOf: (s) => s.name, traitNameOf: (t) => t.name,
});

type Run = NonNullable<ReturnType<typeof openOutputRun>>;
async function play(run: Run, sentences: string[]) {
  const out: string[] = [];
  for (const [index, sentence] of sentences.entries()) {
    out.push(await run.rewrite(sentence, { index, full: sentences.slice(0, index + 1).join(' '), earlier: [...out] }));
  }
  return out;
}

let crash: ReturnType<typeof crashSandboxOnRun>;
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  crash = crashSandboxOnRun(2);
});
afterEach(() => {
  crash.restore();
  vi.restoreAllMocks();
  vi.mocked(toast.error).mockClear();
});

describe('a sandbox Worker that crashes during a During AI Output round', () => {
  it('keeps each later sentence as streamed, runs no more Scripts that round, lands nothing, and tells the player once', async () => {
    const run = openOutputRun(turn())!;
    expect(await play(run, ['One.', 'Two.', 'Three.'])).toEqual(['ONE.', 'Two.', 'Three.']);
    expect(crash.runs()).toBe(2);
    expect(run.result()).toBeNull();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('runs its Scripts again after a retract starts a new round', async () => {
    const run = openOutputRun(turn())!;
    await play(run, ['One.', 'Two.']);
    run.listener({ type: 'retract', hadPartial: true });
    expect(await play(run, ['Again.'])).toEqual(['AGAIN.']);
    expect(run.result()?.stats.find((s) => s.id === 'h')?.value).toBe(11);
  });
});
