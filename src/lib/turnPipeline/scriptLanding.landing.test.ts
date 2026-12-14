/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, landScriptRun, runScriptRun, type ScriptRunInput } from './scriptLanding';
import { authoredData, livePlaythrough, rook, stat, strength, worn } from '@/test/scriptLandingFixture';
import { fakeScriptLandingPort } from './scriptLandingFakePort';
import { openOutputRun } from '@/lib/outputRun';
import { runStatCodeTurn } from '@/lib/statCodeTurn';
import { phValues } from '@/test/placeholderValues';
import type { Dictionary, Effect, MediaList, Placeholder, Script, ScriptTiming } from '@/types';

const mood: Placeholder = { id: 'mood', name: 'Mood', values: phValues(['calm', 'angry']) };
const lore: Dictionary = { id: 'lore', name: 'Lore', entries: [{ id: 'sealed', name: 'Sealed', key: ['vault'], value: 'Hidden.', enabled: false }] };
const poisoned: Effect = { id: 'fx-poison', name: 'Poisoned', description: '', duration: { kind: 'permanent' }, modifiers: [] };
const mediaList: MediaList = { 'm-wounded': { id: 'm-wounded', name: 'Wounded', kind: 'image', data: '' } };
const health = (value: number) => stat({ id: 'health', name: 'Health', value });

const script = (timing: ScriptTiming, code: string, i = 0): Script => ({ id: `${timing}${i}`, timing, code });

/** One world whose scripts can write every kind a run lands. */
const world = (...worldScripts: Script[]) => authoredData(worldScripts, {
  stats: [strength(0), health(0)], placeholders: { placeholders: [mood], dictionaries: [lore], rolls: { world: { mood: 'calm' } } },
  mediaList, effects: [poisoned],
});

const inputOf = (timing: ScriptTiming & ScriptRunInput['timing']): ScriptRunInput => ({
  before: [strength(6), health(10)], afterAsks: [strength(6), health(10)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing,
});

const EVERY_WRITE = [
  'stats.Strength.value = 9;',
  'traits.Bold.enabled = true;',
  'placeholders.Mood.value = "angry";',
  'dictionaries.Lore.entries.Sealed.enabled = true;',
  'entities.Rook.image = "Wounded";',
  'options["Lanterns Lit"] = true;',
  'items.Gem.give(persona);',
  'effects.Poisoned.apply(persona);',
  'entities.Rook.body = "Humanoid";',
].join('\n');

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the live landing', () => {
  it('lands an After the AI run’s writes in one order', async () => {
    const run = assembleScriptRun(world(script('after', EVERY_WRITE)), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const fake = fakeScriptLandingPort({ stats: [strength(6), health(10)] });
    const landed = await runScriptRun(fake.port, run, { mode: 'live' });
    expect(landed).not.toBeNull();
    expect(fake.steps()).toEqual([
      'log', 'callouts', 'landInventory', 'landEffects', 'settleBodies',
      'loreToggles', 'mediaOverrides', 'optionValues', 'entityStats', 'codePins', 'traits', 'log', 'stats', 'barDeltas',
    ]);
    expect(fake.state.codePins).toEqual({ mood: 'angry' });
    expect(fake.state.loreToggles).toEqual({ lore: { entries: { sealed: { enabled: true } } } });
    expect(fake.state.optionValues).toEqual({ lit: true });
    expect(fake.state.mediaOverrides).toEqual({ entities: { rook: { image: 'm-wounded' } } });
    expect(fake.state.stats.find((s) => s.id === 'strength')?.value).toBe(9);
    expect(fake.calls.find((c) => c.name === 'barDeltas')?.args).toEqual([{ strength: 3 }]);
    // An After the AI run is no share of the runs before the AI.
    expect(fake.state.beforeBoxShare).toEqual({});
    // The landed world writes leave out what the land helpers took.
    expect(landed?.world?.inventory).toBeUndefined();
    expect(landed?.world?.effects).toBeUndefined();
    expect(fake.calls.find((c) => c.name === 'settleBodies')?.args[1]).toEqual({ [rook.id]: { kind: 'body', id: 'humanoid' } });
    expect(landed?.world?.bodies).toBeUndefined();
  });

  it('settles the Body write after the inventory writes the chain checked under it', async () => {
    const run = assembleScriptRun(world(script('after', 'entities.Rook.body = "Humanoid"; items.Gem.give(persona);')), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const fake = fakeScriptLandingPort();
    await runScriptRun(fake.port, run, { mode: 'live' });
    const steps = fake.steps();
    expect(steps).toContain('landInventory');
    expect(steps.indexOf('settleBodies')).toBeGreaterThan(steps.indexOf('landInventory'));
  });

  it('hands back what a land helper’s settle moved, over the run’s own pins', async () => {
    const run = assembleScriptRun(world(script('after', 'entities.Rook.body = "Humanoid"; traits.Bold.enabled = true;')), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const unequipped = { stats: [strength(5)], traits: [], disabledTraitIds: [], appliedValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {} };
    const fake = fakeScriptLandingPort({ settles: { settleBodies: unequipped } });
    const landed = await runScriptRun(fake.port, run, { mode: 'live' });
    expect(landed?.settled).toMatchObject({ globalStats: [strength(5)], codePins: { mood: 'calm' }, globalTraits: [] });
    expect(landed?.written?.globalTraits?.map((t) => t.id)).toEqual(['bold']);
    expect((fake.calls.find((c) => c.name === 'traits')?.args[0] as { acquired: { id: string }[] }).acquired.map((t) => t.id)).toEqual(['bold']);
    // No settle moved the trait state: nothing settled.
    const still = fakeScriptLandingPort();
    expect((await runScriptRun(still.port, run, { mode: 'live' }))?.settled).toBeUndefined();
  });

  it('lands nothing from a run whose stop signal fires while it executes', async () => {
    const run = assembleScriptRun(world(script('after', EVERY_WRITE)), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const stop = new AbortController();
    const fake = fakeScriptLandingPort({ play: stop.signal });
    const landing = runScriptRun(fake.port, run, { mode: 'live' });
    stop.abort();
    expect(await landing).toBeNull();
    expect(fake.steps()).toEqual([]);
  });

  it('lands nothing once the view unmounted, or the re-roll’s own signal fired', async () => {
    const run = assembleScriptRun(world(script('after', EVERY_WRITE)), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const unmounted = fakeScriptLandingPort({ mounted: () => false });
    expect(await runScriptRun(unmounted.port, run, { mode: 'live' })).toBeNull();
    expect(unmounted.steps()).toEqual([]);
    const reroll = new AbortController();
    const fake = fakeScriptLandingPort();
    const landing = runScriptRun(fake.port, run, { mode: 'live', signal: reroll.signal });
    reroll.abort();
    expect(await landing).toBeNull();
    expect(fake.steps()).toEqual([]);
  });

  it('settles an Effect over a change that landed while it waited for the render, and commits each stat once', async () => {
    const run = assembleScriptRun(world(script('after', 'stats.Strength.value = 9; traits.Bold.enabled = true; effects.Poisoned.apply(persona);')), livePlaythrough([strength(6)], []), inputOf('after'));
    const settled = { stats: [strength(11), health(4)], traits: [], disabledTraitIds: [], appliedValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {} };
    const fake = fakeScriptLandingPort({ stats: [strength(6), health(10)], settles: { landEffects: settled } });
    let waits = 0;
    await runScriptRun({
      ...fake.port,
      awaitLandedWrites: async () => { waits += 1; if (waits === 1) fake.state.traitState = { ...fake.state.traitState, stats: [strength(6), health(4)] }; },
    }, run, { mode: 'live' });
    const base = JSON.stringify(fake.calls.find((c) => c.name === 'landEffects')?.args);
    expect(base).toContain(JSON.stringify(health(4)));
    expect(base).toContain(JSON.stringify(strength(9)));
    expect(base).toContain('"id":"bold"');
    // The settle committed the script's 9 with the Effect's 2 on top, so a second write of 9 would undo the Effect.
    expect(fake.steps().filter((step) => ['stats', 'entityStats', 'traits'].includes(step))).toEqual([]);
    expect(waits).toBe(2);
  });

  it.each(['the play signal fires', 'the re-roll’s signal fires', 'the view unmounts'])('lands nothing when %s while it waits for the render', async (how) => {
    const run = assembleScriptRun(world(script('after', EVERY_WRITE)), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const play = new AbortController();
    const reroll = new AbortController();
    let mounted = true;
    const fake = fakeScriptLandingPort({ play: play.signal, mounted: () => mounted });
    const awaitLandedWrites = async () => {
      if (how.includes('play')) play.abort(); else if (how.includes('re-roll')) reroll.abort(); else mounted = false;
    };
    expect(await runScriptRun({ ...fake.port, awaitLandedWrites }, run, { mode: 'live', signal: reroll.signal })).toBeNull();
    expect(fake.steps()).toEqual([]);
  });

  it('lands the stats onto the latest values, so a change made while the run executes survives', async () => {
    const run = assembleScriptRun(world(script('after', 'stats.Strength.value = 9;')), livePlaythrough([strength(6)], []), inputOf('after'));
    const fake = fakeScriptLandingPort({ stats: [strength(6), health(10)] });
    const landing = runScriptRun(fake.port, run, { mode: 'live' });
    fake.state.stats = [strength(6), health(4)];
    await landing;
    expect(fake.state.stats.map((s) => [s.id, s.value])).toEqual([['strength', 9], ['health', 4]]);
  });
});

describe('the before-box share of the bar deltas', () => {
  it('adds up across the start, before and output runs', async () => {
    const plus = (timing: ScriptTiming) => script(timing, 'stats.Strength.value += 1;');
    const fake = fakeScriptLandingPort();
    const start = assembleScriptRun(world(plus('start')), livePlaythrough([strength(6)], []), inputOf('start'));
    await runScriptRun(fake.port, start, { mode: 'live' });
    const box = assembleScriptRun(world(plus('before')), livePlaythrough([strength(7)], []), { ...inputOf('before'), before: [strength(7)], afterAsks: [strength(7)] });
    await runScriptRun(fake.port, box, { mode: 'live' });
    // During AI Output executes apart from its landing.
    const output = assembleScriptRun(world(plus('output')), livePlaythrough([strength(8)], []), { ...inputOf('output'), before: [strength(8)], afterAsks: [strength(8)] });
    const sentences = openOutputRun(output.turn);
    await sentences?.rewrite('The door opens.', { index: 0, full: 'The door opens.', earlier: [] });
    const ran = await sentences?.landing();
    expect(ran).toBeTruthy();
    landScriptRun(fake.port, output, ran!, { mode: 'live' });
    expect(fake.state.beforeBoxShare).toEqual({ strength: 3 });
    // The After the AI batch adds to the bars, not to the share.
    const after = assembleScriptRun(world(plus('after')), livePlaythrough([strength(9)], []), { ...inputOf('after'), before: [strength(9)], afterAsks: [strength(9)] });
    landScriptRun(fake.port, after, await runStatCodeTurn(after.turn), { mode: 'live' });
    expect(fake.state.beforeBoxShare).toEqual({ strength: 3 });
    expect(fake.calls.filter((c) => c.name === 'barDeltas').map((c) => c.args[0])).toEqual([{ strength: 1 }, { strength: 1 }, { strength: 1 }, { strength: 1 }]);
  });
});
