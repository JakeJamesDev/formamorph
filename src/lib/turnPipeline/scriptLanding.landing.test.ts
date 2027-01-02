/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, landScriptRun, runScriptRun, type ScriptRunInput } from './scriptLanding';
import { authoredData, bold, instance, livePlaythrough, mira, rook, stat, strength, worn } from '@/test/scriptLandingFixture';
import { fakeScriptLanding, type FakeLandingOptions } from '@/test/scriptLandingFake';
import { openOutputRun } from '@/lib/outputRun';
import { runStatCodeTurn } from '@/lib/statCodeTurn';
import { phValues } from '@/test/placeholderValues';
import { partOf } from '@/lib/scope';
import type { Dictionary, Effect, Item, MediaList, Placeholder, Script, ScriptTiming, Trait } from '@/types';

const mood: Placeholder = { id: 'mood', name: 'Mood', values: phValues(['calm', 'angry']) };
const lore: Dictionary = { id: 'lore', name: 'Lore', entries: [{ id: 'sealed', name: 'Sealed', key: ['vault'], value: 'Hidden.', enabled: false }] };
const poisoned: Effect = { id: 'fx-poison', name: 'Poisoned', description: '', duration: { kind: 'permanent' }, modifiers: [] };
const mediaList: MediaList = { 'm-wounded': { id: 'm-wounded', name: 'Wounded', kind: 'image', data: '' } };
const health = (value: number) => stat({ id: 'health', name: 'Health', value });

/** Bold held only at Strength 5 or more. */
const gatedBold: Trait = { ...bold, requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 5, unit: 'raw' }] }] };
/** A landing over the fixture world with the run's Effect, from Strength 6 and Health 10 with the sword worn. */
const landingOf = (over: FakeLandingOptions = {}) => fakeScriptLanding({
  stats: [strength(6), health(10)], instances: [worn], effects: [poisoned], ...over,
});
const statValues = (fake: ReturnType<typeof fakeScriptLanding>) => fake.state().globalStats.map((s) => [s.id, s.value]);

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
  it('lands an After the AI run’s writes through one land step', async () => {
    const run = assembleScriptRun(world(script('after', EVERY_WRITE)), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const fake = landingOf();
    const landed = await runScriptRun(fake.landing, run, { mode: 'live' });
    expect(landed).not.toBeNull();
    expect(fake.lands()).toBe(1);
    const state = fake.state();
    expect(state.codePins).toEqual({ mood: 'angry' });
    expect(state.loreToggles).toEqual({ lore: { entries: { sealed: { enabled: true } } } });
    expect(state.worldOptionValues).toEqual({ lit: true });
    expect(state.mediaOverrides).toEqual({ entities: { rook: { image: 'm-wounded' } } });
    expect(statValues(fake)).toEqual([['strength', 9], ['health', 10]]);
    expect(state.globalTraits.map((t) => t.id)).toEqual(['bold']);
    expect(state.itemInstances.map((c) => c.item.kind === 'item' && c.item.itemId)).toEqual(['sword', 'gem']);
    expect(Object.values(state.modifiers).flat().map((copy) => copy.origin)).toEqual([{ kind: 'effect', effectId: 'fx-poison' }]);
    expect(state.bodies.base?.[rook.id]).toEqual({ kind: 'body', id: 'humanoid' });
    expect(partOf(state.statDeltas.recent, null)).toEqual({ strength: 3 });
    // An After the AI run is no share of the runs before the AI.
    expect(fake.beforeBoxShare()).toEqual({});
    // The landed world writes leave out what the land step took.
    expect(landed?.world?.inventory).toBeUndefined();
    expect(landed?.world?.effects).toBeUndefined();
    expect(landed?.world?.bodies).toBeUndefined();
  });

  it('hands back the trait state a settle in the land step moved, over the run’s own pins', async () => {
    // The gift settles over the run's stats: at Strength 2 the sword comes off and Bold switches off.
    const code = 'stats.Strength.value = 2; items.Gem.give(persona);';
    const run = assembleScriptRun({ ...world(script('after', code)), traits: [gatedBold] }, livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const fake = landingOf({ traits: [gatedBold], state: { globalTraits: [gatedBold] } });
    const landed = await runScriptRun(fake.landing, run, { mode: 'live' });
    expect(fake.state().itemInstances[0].equipped).toBeUndefined();
    expect(landed?.settled).toMatchObject({ globalStats: [strength(2), health(10)], codePins: { mood: 'calm' }, disabledTraitIds: ['bold'] });
    expect(fake.state().disabledTraitIds).toEqual(['bold']);
    expect(fake.log).toContain('Trait switched off: Bold');
    // The settle carries the run's own pin write.
    const pinned = landingOf({ traits: [gatedBold], state: { globalTraits: [gatedBold] } });
    const both = assembleScriptRun({ ...world(script('after', `placeholders.Mood.value = "angry"; ${code}`)), traits: [gatedBold] }, livePlaythrough([strength(6)], [worn]), inputOf('after'));
    expect((await runScriptRun(pinned.landing, both, { mode: 'live' }))?.settled).toMatchObject({ codePins: { mood: 'angry' }, disabledTraitIds: ['bold'] });
    // No settle moved the trait state: nothing settled.
    const still = landingOf();
    const plain = assembleScriptRun(world(script('after', 'traits.Bold.enabled = true;')), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    expect((await runScriptRun(still.landing, plain, { mode: 'live' }))?.settled).toBeUndefined();
  });

  it('logs each Effect line of an item a script uses once', async () => {
    const tonic: Item = {
      id: 'tonic', name: 'Tonic', stackable: false, equipRequires: [],
      modifiers: [{ id: 'fx', kind: 'effect', when: 'used', effectId: 'fx-poison' }, { id: 'heal', kind: 'stat', when: 'used', statId: 'health', facet: 'value', amount: 2 }],
    };
    const bottle = instance('c-tonic', 'tonic');
    const owned = { entityStats: { mira: [health(10)] } };
    const fake = landingOf({ items: [tonic], instances: [bottle], state: owned });
    const read = { ...livePlaythrough([strength(6)], [bottle]), ...owned, inventoryAt: () => fake.landing.reads(fake.state()).inventoryReads(() => null) };
    const code = 'for (const copy of persona.items) if (copy.item === "Tonic") copy.use();';
    const authored = { ...world(script('after', code)), items: [tonic], inventoryWorld: { ...world().inventoryWorld, items: [tonic] } };
    await runScriptRun(fake.landing, assembleScriptRun(authored, read, inputOf('after')), { mode: 'live' });
    expect(fake.state().entityStats.mira[0].value).toBe(12);
    expect(fake.log).toEqual(['Poisoned started', 'Tonic: Health +2']);
  });

  it('lands nothing from a run whose stop signal fires while it executes', async () => {
    const run = assembleScriptRun(world(script('after', EVERY_WRITE)), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const stop = new AbortController();
    const fake = landingOf({ play: stop.signal });
    const before = fake.state();
    const landing = runScriptRun(fake.landing, run, { mode: 'live' });
    stop.abort();
    expect(await landing).toBeNull();
    expect(fake.lands()).toBe(0);
    expect(fake.state()).toBe(before);
  });

  it('lands nothing once the view unmounted, or the re-roll’s own signal fired', async () => {
    const run = assembleScriptRun(world(script('after', EVERY_WRITE)), livePlaythrough([strength(6)], [worn]), inputOf('after'));
    const unmounted = landingOf({ mounted: () => false });
    expect(await runScriptRun(unmounted.landing, run, { mode: 'live' })).toBeNull();
    expect(unmounted.lands()).toBe(0);
    const reroll = new AbortController();
    const fake = landingOf();
    const landing = runScriptRun(fake.landing, run, { mode: 'live', signal: reroll.signal });
    reroll.abort();
    expect(await landing).toBeNull();
    expect(fake.lands()).toBe(0);
  });

  it('settles an Effect write over a change that landed while the run executed', async () => {
    const run = assembleScriptRun(world(script('after', 'stats.Strength.value = 9; effects.Poisoned.apply(persona);')), livePlaythrough([strength(6)], []), inputOf('after'));
    const fake = landingOf({ instances: [] });
    const landing = runScriptRun(fake.landing, run, { mode: 'live' });
    // The regen tick lands while the run executes.
    fake.store.set('globalStats', [strength(6), health(4)]);
    await landing;
    expect(statValues(fake)).toEqual([['strength', 9], ['health', 4]]);
    expect(Object.values(fake.state().modifiers).flat()).toHaveLength(1);
    expect(fake.lands()).toBe(1);
  });

  it('lands the stats onto the latest values, so a change made while the run executes survives', async () => {
    const run = assembleScriptRun(world(script('after', 'stats.Strength.value = 9;')), livePlaythrough([strength(6)], []), inputOf('after'));
    const fake = landingOf({ instances: [] });
    const landing = runScriptRun(fake.landing, run, { mode: 'live' });
    fake.store.set('globalStats', [strength(6), health(4)]);
    await landing;
    expect(statValues(fake)).toEqual([['strength', 9], ['health', 4]]);
  });
});

describe('the media rules in a landing', () => {
  // Rook's rig shows Hurt below Strength 5 and Calm otherwise; his plain image shows Weak below Strength 5.
  const weak = { all: [{ kind: 'stat' as const, id: 'strength', operator: '<' as const, value: 5, unit: 'raw' as const }] };
  const rigged: MediaList = {
    ...mediaList,
    'm-hurt': { id: 'm-hurt', name: 'Hurt', kind: 'image', data: 'hurt' },
    'm-calm': { id: 'm-calm', name: 'Calm', kind: 'image', data: 'calm' },
    rig: {
      id: 'rig', name: 'Rook Rig', kind: 'layered',
      layers: [{ id: 'l-face', name: 'Face', variants: [{ mediaId: 'm-hurt', requires: [weak] }, { mediaId: 'm-calm' }] }],
    },
  };
  const readFace = script('after', 'stats.Health.value = entities.Rook.layers.Face.variant === "Hurt" ? 1 : 2;', 1);
  const rookWith = (list: MediaList, first: Script) => authoredData([first, readFace], {
    stats: [strength(0), health(0)], mediaList: list, entities: { world: [{ ...rook, images: [{ mediaId: 'rig' }] }, mira], library: [] },
  });
  const landed = async (data: ReturnType<typeof authoredData>) => {
    const fake = landingOf();
    expect(await runScriptRun(fake.landing, assembleScriptRun(data, livePlaythrough([strength(6), health(10)], [worn]), inputOf('after')), { mode: 'live' })).not.toBeNull();
    return statValues(fake);
  };

  it('reads an earlier script’s stat write in a later script’s Layer rules', async () => {
    expect(await landed(rookWith(rigged, script('after', 'stats.Strength.value = 2;', 0)))).toEqual([['strength', 2], ['health', 1]]);
  });

  it('reads an earlier script’s trait switch in a later script’s Layer rules', async () => {
    const boldHurt: MediaList = {
      ...rigged,
      rig: { id: 'rig', name: 'Rook Rig', kind: 'layered', layers: [{
        id: 'l-face', name: 'Face', variants: [{ mediaId: 'm-hurt', requires: [{ all: [{ kind: 'trait', id: 'bold' }] }] }, { mediaId: 'm-calm' }],
      }] },
    };
    expect(await landed(rookWith(boldHurt, script('after', 'traits.Bold.enabled = true;', 0)))).toEqual([['strength', 6], ['health', 1]]);
  });

  it('reads an earlier script’s World Option write in a later script’s Layer rules', async () => {
    const litHurt: MediaList = {
      ...rigged,
      rig: { id: 'rig', name: 'Rook Rig', kind: 'layered', layers: [{
        id: 'l-face', name: 'Face', variants: [{ mediaId: 'm-hurt', requires: [{ all: [{ kind: 'option', id: 'lit' }] }] }, { mediaId: 'm-calm' }],
      }] },
    };
    expect(await landed(rookWith(litHurt, script('after', 'options["Lanterns Lit"] = true;', 0)))).toEqual([['strength', 6], ['health', 1]]);
  });
});

describe('the pins in a landing', () => {
  it('reads an earlier script’s World Option write in a later script’s pins', async () => {
    const read = livePlaythrough([strength(6), health(10)], [worn]);
    const baseFor = read.pinsFor;
    // Mood pins to angry while the lanterns are lit.
    read.pinsFor = (codePins, over) => {
      const set = baseFor(codePins, over);
      return over?.optionValues?.lit ? { ...set, world: { ...set.world, mood: 'angry' } } : set;
    };
    const data = world(
      script('after', 'options["Lanterns Lit"] = true;', 0),
      script('after', 'stats.Health.value = placeholders.Mood.value === "angry" ? 1 : 2;', 1),
    );
    const fake = landingOf();
    expect(await runScriptRun(fake.landing, assembleScriptRun(data, read, inputOf('after')), { mode: 'live' })).not.toBeNull();
    expect(statValues(fake)).toEqual([['strength', 6], ['health', 1]]);
  });
});

describe('the before-box share of the bar deltas', () => {
  it('adds up across the start, before and output runs', async () => {
    const plus = (timing: ScriptTiming) => script(timing, 'stats.Strength.value += 1;');
    const fake = landingOf({ instances: [] });
    const start = assembleScriptRun(world(plus('start')), livePlaythrough([strength(6)], []), inputOf('start'));
    await runScriptRun(fake.landing, start, { mode: 'live' });
    const box = assembleScriptRun(world(plus('before')), livePlaythrough([strength(7)], []), { ...inputOf('before'), before: [strength(7)], afterAsks: [strength(7)] });
    await runScriptRun(fake.landing, box, { mode: 'live' });
    // During AI Output executes apart from its landing.
    const output = assembleScriptRun(world(plus('output')), livePlaythrough([strength(8)], []), { ...inputOf('output'), before: [strength(8)], afterAsks: [strength(8)] });
    const sentences = openOutputRun(output.turn);
    await sentences?.rewrite('The door opens.', { index: 0, full: 'The door opens.', earlier: [] });
    const ran = await sentences?.landing();
    expect(ran).toBeTruthy();
    landScriptRun(fake.landing, output, ran!, { mode: 'live' });
    expect(fake.beforeBoxShare()).toEqual({ strength: 3 });
    // The After the AI batch adds to the bars, not to the share.
    const after = assembleScriptRun(world(plus('after')), livePlaythrough([strength(9)], []), { ...inputOf('after'), before: [strength(9)], afterAsks: [strength(9)] });
    landScriptRun(fake.landing, after, await runStatCodeTurn(after.turn), { mode: 'live' });
    expect(fake.beforeBoxShare()).toEqual({ strength: 3 });
    // Each of the four runs adds its change to the chips and the bands.
    expect(partOf(fake.state().statDeltas.recent, null)).toEqual({ strength: 4 });
    expect(partOf(fake.state().statDeltas.held, null)).toEqual({ strength: 4 });
    expect(fake.lands()).toBe(4);
  });
});
