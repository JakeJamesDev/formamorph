/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assembleScriptRun, castAtStart, replayQuietly, runScriptRun, SCRIPT_MODE_STEPS, withReplayView, type PlaythroughRead, type ScriptRunInput, type TurnCodeState,
} from './scriptLanding';
import { authoredData, held, instance, livePlaythrough, strength, worn } from '@/test/scriptLandingFixture';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import { phValues } from '@/test/placeholderValues';
import { yieldAfterRun } from '@/test/chainPace';
import { sliceRecorder } from '@/lib/devScriptSlices';
import type { Entity, Placeholder, Script, ScriptTiming } from '@/types';

const mood: Placeholder = { id: 'mood', name: 'Mood', values: phValues(['calm', 'angry']) };
const script = (timing: ScriptTiming, code: string, i = 0): Script => ({ id: `${timing}${i}`, timing, code });
const world = (...worldScripts: Script[]) => authoredData(worldScripts, {
  stats: [strength(0)], placeholders: { placeholders: [mood], rolls: { world: { mood: 'calm' } } },
});

const inputOf = (timing: ScriptTiming & ScriptRunInput['timing'], value = 6): ScriptRunInput => ({
  before: [strength(value)], afterAsks: [strength(value)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing,
});

/** The pre-turn state a replay reads: Strength 6, no pins, no traits. */
const preTurn: TurnCodeState = {
  globalStats: [strength(6)], codePins: {}, loreToggles: {}, mediaOverrides: {}, globalTraits: [], disabledTraitIds: [], appliedTraitValues: {},
  cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
};
const preTurnRead = (instances = [worn]): PlaythroughRead => ({ ...livePlaythrough([strength(6)], instances), source: 'preTurn', base: preTurn, items: held(instances) });

const WRITES = 'stats.Strength.value = 9; placeholders.Mood.value = "angry"; items.Gem.give(persona);';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the replay mode', () => {
  it('lands one run as the live mode does; the port calls differ only where a replay takes its run inputs', async () => {
    const landed = async (how: Parameters<typeof runScriptRun>[2]) => {
      const run = assembleScriptRun(world(script('after', WRITES)), preTurnRead(), inputOf('after'));
      const fake = fakeScriptLanding({ stats: [strength(6)], instances: [worn] });
      const result = await runScriptRun(fake.landing, run, how);
      // A gift's Item Instance id is random, so the state compares by item.
      const { itemInstances, ...state } = fake.state();
      return {
        result, calls: fake.calls.map(({ name, args }) => ({ name, args: name === 'callouts' ? args.length : args })),
        state: { ...state, items: itemInstances.map((c) => c.item) }, lands: fake.lands(),
      };
    };
    const live = await landed({ mode: 'live' });
    const replay = await landed({ mode: 'replay' });
    expect(replay.calls).toEqual(live.calls);
    expect(replay.state).toEqual(live.state);
    expect(replay.lands).toBe(1);
    expect(live.lands).toBe(1);
    expect(replay.result?.written).toEqual(live.result?.written);
    // The one step the record says differs shows once a replay takes run inputs: triggers only runs no script.
    const differs = Object.entries(SCRIPT_MODE_STEPS.replay).filter(([step, on]) => SCRIPT_MODE_STEPS.live[step as keyof typeof SCRIPT_MODE_STEPS.live] !== on);
    expect(differs.map(([step]) => step)).toEqual(['assembledOnly']);
    const withInputs = await landed({ mode: 'replay', input: { triggersOnly: true } });
    const names = (calls: { name: string }[]) => calls.map((c) => c.name);
    expect(names(withInputs.calls).filter((name) => !names(live.calls).includes(name))).toEqual([]);
    expect(names(live.calls).filter((name) => !names(withInputs.calls).includes(name))).toEqual(['log']);
    // The script's bar deltas land on the store only where a script ran.
    expect(live.state.statDeltas).not.toEqual(withInputs.state.statDeltas);
  });

  it('runs a replay with its run inputs, which the live mode never takes', async () => {
    const run = assembleScriptRun(world(script('after', WRITES)), preTurnRead(), inputOf('after'));
    const fake = fakeScriptLanding({ stats: [strength(6)], instances: [worn] });
    const before = fake.state();
    // Triggers only, with no trigger saved: no script runs, so nothing changes.
    const landed = await runScriptRun(fake.landing, run, { mode: 'replay', input: { triggersOnly: true } });
    expect(landed?.written).toBeNull();
    expect(fake.state().globalStats).toBe(before.globalStats);
    expect(fake.state().codePins).toEqual({});
    expect(fake.state().itemInstances).toEqual([worn]);
  });

  it('lands nothing from a replay whose re-roll signal fires while it executes', async () => {
    const run = assembleScriptRun(world(script('after', WRITES)), preTurnRead(), inputOf('after'));
    const fake = fakeScriptLanding();
    const reroll = new AbortController();
    const landing = runScriptRun(fake.landing, run, { mode: 'replay', signal: reroll.signal });
    reroll.abort();
    expect(await landing).toBeNull();
    expect(fake.lands()).toBe(0);
  });

  it('stops a quiet replay at the yield its stop input fires in: no later script runs, and nothing is logged', async () => {
    const bumps = [0, 1, 2].map((i) => script('after', 'stats.Strength.value += 1;', i));
    const run = assembleScriptRun(world(...bumps), preTurnRead(), inputOf('after'));
    let stopped = false;
    const paced = { ...run, turn: { ...run.turn, pace: yieldAfterRun(1, () => { stopped = true; }) } };
    sliceRecorder.reset();
    const quiet = await replayQuietly(fakeScriptLanding().landing, paced, { over: preTurn, stop: () => stopped });
    expect(quiet).toBeNull();
    expect(sliceRecorder.chains().map((chain) => chain.runs.length)).toEqual([1]);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('reads the fields a replay caller sets in place of the live ones', async () => {
    const read = withReplayView(preTurnRead(), { turn: { action: 'wait', number: 7, narration: '', choices: [] } });
    const run = assembleScriptRun(world(script('before', 'stats.Strength.value = turn.number;')), read, inputOf('before'));
    const quiet = await replayQuietly(fakeScriptLanding().landing, run, { over: preTurn });
    expect(quiet?.left?.globalStats?.[0].value).toBe(7);
    const live = assembleScriptRun(world(script('before', 'stats.Strength.value = turn.number;')), preTurnRead(), inputOf('before'));
    expect((await replayQuietly(fakeScriptLanding().landing, live, { over: preTurn }))?.left?.globalStats?.[0].value).toBe(3);
  });

  it('reads the weather a replay caller sets in place of the live weather (Q14)', async () => {
    const weatherWorld = authoredData([script('before', 'stats.Strength.value = world.weather === "clear" ? 1 : 2;')], {
      stats: [strength(0)], weather: { allowed: ['clear', 'rain'], defaultWeather: 'clear' },
    });
    const strengthUnder = async (read: PlaythroughRead) => {
      const run = assembleScriptRun(weatherWorld, read, inputOf('before'));
      return (await replayQuietly(fakeScriptLanding().landing, run, { over: preTurn }))?.left?.globalStats?.[0].value;
    };
    // The live playthrough stands in the rain.
    expect(await strengthUnder(preTurnRead())).toBe(2);
    expect(await strengthUnder(withReplayView(preTurnRead(), { weather: 'clear' }))).toBe(1);
  });

  it('reads the discovered cast the turn started with, each as its live record (Q15, Q29)', async () => {
    // Tor was discovered before the turn and edited since; Mira the turn discovered; Ash the player deleted since.
    const liveCast: Entity[] = [{ id: 'tor', name: 'Tor', aiDescription: 'A retired smith.' }, { id: 'mira', name: 'Mira', aiDescription: 'An innkeeper.' }];
    const discovered = castAtStart(liveCast, ['tor', 'ash']);
    expect(discovered.map((entity) => entity.id)).toEqual(['tor']);
    const code = 'stats.Strength.value = Object.keys(entities).length * 10 + (entities.Tor?.description === "A retired smith." ? 1 : 0);';
    const read = async (cast: Entity[]) => {
      const run = assembleScriptRun(world(script('before', code)), withReplayView(preTurnRead(), { discovered: cast }), inputOf('before'));
      return (await replayQuietly(fakeScriptLanding().landing, run, { over: preTurn }))?.left?.globalStats?.[0].value ?? NaN;
    };
    // One entity more than the authored cast, and it reads Tor's edit.
    expect(await read(discovered) - await read([])).toBe(11);
  });
});

describe('the quiet replay', () => {
  it('makes no port commit and returns what the run left, its item writes settled over the held items', async () => {
    const run = assembleScriptRun(world(script('before', WRITES)), preTurnRead(), inputOf('before'));
    const fake = fakeScriptLanding({ stats: [strength(6)] });
    const settleWorld = vi.fn(livePlaythrough([strength(6)], []).inventoryAt()!.settleWorldOf);
    const quiet = await replayQuietly(fake.landing, run, {
      over: preTurn, held: { items: held([worn]), runtimeItems: [], now: 0, settleWorld: (items) => settleWorld(livePlaythrough([strength(6)], items.instances).gatedWorld()) },
    });
    expect(fake.lands()).toBe(0);
    expect(fake.calls).toEqual([]);
    expect(quiet?.left?.globalStats?.[0].value).toBe(9);
    expect(quiet?.left?.codePins).toEqual({ mood: 'angry' });
    // The next run chains from the settled items: the sword and the gem the run gave.
    expect(quiet?.items?.instances.map((i) => i.item.kind === 'item' && i.item.itemId)).toEqual(['sword', 'gem']);
    expect(settleWorld).toHaveBeenCalledTimes(1);
  });

  it('still hands back the run’s result when its settle fails, so the caller counts its Option writes and minutes', async () => {
    const run = assembleScriptRun(world(script('before', `${WRITES} options["Lanterns Lit"] = true;`)), preTurnRead(), inputOf('before'));
    const items = held([worn]);
    const quiet = await replayQuietly(fakeScriptLanding().landing, run, {
      over: preTurn, held: { items, runtimeItems: [], now: 0, settleWorld: () => { throw new Error('settle'); } },
    });
    expect(quiet?.result.optionWrites).toBeTruthy();
    expect(quiet?.left).toBeNull();
    expect(quiet?.items).toBe(items);
  });

  it('hands back what the run left with no settle when it holds no items', async () => {
    const run = assembleScriptRun(world(script('before', WRITES)), preTurnRead(), inputOf('before'));
    const fake = fakeScriptLanding();
    const quiet = await replayQuietly(fake.landing, run, { over: preTurn });
    expect(fake.calls).toEqual([]);
    expect(fake.lands()).toBe(0);
    expect(quiet?.items).toBeUndefined();
    expect(quiet?.result.worldWrites?.inventory?.length).toBe(1);
  });

  it('returns the scripts’ choices from a choices-only run and lands nothing', async () => {
    const read = withReplayView(preTurnRead([instance('c-gem', 'gem')]), { turn: { action: 'wait', number: 3, narration: '', choices: ['Drawn'] } });
    const run = assembleScriptRun(world(script('after', 'turn.choices = ["Kept " + turn.choices[0]]; stats.Strength.value = 9;')), read, inputOf('after'));
    const fake = fakeScriptLanding();
    const quiet = await replayQuietly(fake.landing, run, { over: preTurn, choicesOnly: true });
    expect(quiet?.result.choices).toEqual(['Kept Drawn']);
    expect(fake.lands()).toBe(0);
  });
});
