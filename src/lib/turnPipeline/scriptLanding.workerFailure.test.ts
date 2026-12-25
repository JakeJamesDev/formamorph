/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 *
 * The sandbox Worker crashing mid-chain: the landing stops, lands nothing, and tells the player once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import { assembleScriptRun, runScriptRun, type ScriptRunInput } from './scriptLanding';
import { authoredData, livePlaythrough, strength } from '@/test/scriptLandingFixture';
import { fakeScriptLanding, type FakeLanding } from '@/test/scriptLandingFake';
import { crashSandboxOnRun } from '@/test/sandboxCrash';
import type { Script } from '@/types';

vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }));

/** Three After the AI scripts, each raising Strength by 1. */
const RAISES: Script[] = [0, 1, 2].map((i) => ({ id: `after${i}`, timing: 'after', code: 'stats.Strength.value += 1;' }));
const input: ScriptRunInput = { before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after' };
const runOf = () => assembleScriptRun(authoredData(RAISES, { stats: [strength(0)] }), livePlaythrough([strength(6)], []), input);
const strengthOf = (fake: FakeLanding) => fake.state().globalStats.find((s) => s.id === 'strength')?.value;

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

describe('a sandbox Worker that crashes mid-chain', () => {
  it('stops the landing: no later Script runs, nothing lands, and the player sees one error', async () => {
    const fake = fakeScriptLanding({ stats: [strength(6)] });
    expect(await runScriptRun(fake.landing, runOf(), { mode: 'live' })).toBeNull();
    expect(crash.runs()).toBe(2);
    expect(fake.lands()).toBe(0);
    expect(strengthOf(fake)).toBe(6);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("The world's scripts stopped before they finished. Their changes didn't apply.", expect.anything());
  });

  it('runs the next landing on a fresh Worker', async () => {
    const fake = fakeScriptLanding({ stats: [strength(6)] });
    await runScriptRun(fake.landing, runOf(), { mode: 'live' });
    await runScriptRun(fake.landing, runOf(), { mode: 'live' });
    expect(crash.workers()).toBe(2);
    expect(strengthOf(fake)).toBe(9);
  });
});
