/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 *
 * What may happen at a Script Chain's yield, and what must wait for its landing (Q6): each test forces one yield
 * after a run through the chain's pace port.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, runScriptRun, type ScriptRunInput } from './scriptLanding';
import { authoredData, livePlaythrough, strength } from '@/test/scriptLandingFixture';
import { fakeScriptLanding, type FakeLanding } from '@/test/scriptLandingFake';
import { createOutsideActions } from '@/lib/gameActions/outsideActions';
import { sliceRecorder } from '@/lib/devScriptSlices';
import { yieldAfterRun } from '@/test/chainPace';
import type { ChainPace } from '@/lib/scriptChainPace';
import type { Script } from '@/types';

/** Three After the AI scripts, each raising Strength by 1. */
const RAISES: Script[] = [0, 1, 2].map((i) => ({ id: `after${i}`, timing: 'after', code: 'stats.Strength.value += 1;' }));
const input: ScriptRunInput = { before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after' };
const runOf = () => assembleScriptRun(authoredData(RAISES, { stats: [strength(0)] }), livePlaythrough([strength(6)], []), input);
const strengthOf = (fake: FakeLanding) => fake.state().globalStats.find((s) => s.id === 'strength')?.value;
const afterRuns = () => sliceRecorder.chains().filter((chain) => chain.timing === 'after').map((chain) => chain.runs.length);

beforeEach(() => {
  sliceRecorder.reset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('an unmount at a yield', () => {
  it('stops the chain there, and nothing lands afterwards', async () => {
    let mounted = true;
    const fake = fakeScriptLanding({
      stats: [strength(6)], mounted: () => mounted,
      context: { chainPace: (): ChainPace => yieldAfterRun(1, () => { mounted = false; }) },
    });
    const landed = await runScriptRun(fake.landing, runOf(), { mode: 'live' });
    expect(landed).toBeNull();
    expect(fake.lands()).toBe(0);
    expect(strengthOf(fake)).toBe(6);
    expect(afterRuns()).toEqual([1]);
    // A stop is no script error.
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe('a re-roll stopped at a yield', () => {
  it('stops the chain there, and its landing lands nothing', async () => {
    const signal = { aborted: false };
    const fake = fakeScriptLanding({
      stats: [strength(6)], context: { chainPace: (): ChainPace => yieldAfterRun(1, () => { signal.aborted = true; }) },
    });
    expect(await runScriptRun(fake.landing, runOf(), { mode: 'live', signal })).toBeNull();
    expect(fake.lands()).toBe(0);
    expect(afterRuns()).toEqual([1]);
  });
});

describe('a panel write and a save during a Script Landing (Q6)', () => {
  it('wait for the landing, then apply over it in click order', async () => {
    const outside = createOutsideActions();
    const order: string[] = [];
    let saved: Promise<number | undefined> = Promise.resolve(undefined);
    let fake: FakeLanding | null = null;
    fake = fakeScriptLanding({
      stats: [strength(6)],
      context: {
        holdActions: () => outside.hold(),
        chainPace: (): ChainPace => yieldAfterRun(1, () => {
          // The player sets Strength to 2 by hand, then saves.
          outside.run(() => {
            order.push('stat');
            fake!.store.set('globalStats', [strength(2)]);
          });
          saved = outside.idle().then(() => { order.push('save'); return strengthOf(fake!); });
          atYield = strengthOf(fake!);
        }),
      },
    });
    let atYield: number | undefined;
    await runScriptRun(fake.landing, runOf(), { mode: 'live' });
    expect(atYield).toBe(6);
    expect(fake.lands()).toBe(1);
    // The chain's three raises landed first; the hand edit applied over them, and the save read the result.
    expect(strengthOf(fake)).toBe(2);
    expect(await saved).toBe(2);
    expect(order).toEqual(['stat', 'save']);
    expect(outside.held()).toBe(false);
  });

  it('apply at once when the landing holds nothing', async () => {
    const outside = createOutsideActions();
    const fake: FakeLanding = fakeScriptLanding({
      stats: [strength(6)],
      context: {
        holdActions: () => outside.hold(),
        chainPace: (): ChainPace => yieldAfterRun(1),
      },
    });
    await runScriptRun(fake.landing, runOf(), { mode: 'live' });
    outside.run(() => fake.store.set('globalStats', [strength(2)]));
    expect(strengthOf(fake)).toBe(2);
  });
});

describe('a stop while the landing waits', () => {
  it('lets the panel actions go at once, though the run has not returned yet', async () => {
    const outside = createOutsideActions();
    const reroll = new AbortController();
    let parked = () => {};
    let resume = () => {};
    const atPark = new Promise<void>((resolve) => { parked = resolve; });
    const fake = fakeScriptLanding({
      stats: [strength(6)],
      context: {
        holdActions: (stops) => outside.hold(stops),
        chainPace: (): ChainPace => yieldAfterRun(1, () => new Promise<void>((resolve) => { resume = resolve; parked(); })),
      },
    });
    const landing = runScriptRun(fake.landing, runOf(), { mode: 'live', signal: reroll.signal });
    await atPark;
    expect(outside.held()).toBe(true);
    reroll.abort();
    const ran: string[] = [];
    outside.run(() => ran.push('stat'));
    expect([outside.held(), ran]).toEqual([false, ['stat']]);
    resume();
    expect(await landing).toBeNull();
    expect(fake.lands()).toBe(0);
  });
});
