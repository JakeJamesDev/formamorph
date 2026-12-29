/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { partOf } from '@/lib/scope';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, codeStateOf, type ScriptRunInput, type TurnCodeState } from './scriptLanding';
import { turnScripts, type HeldOutputRun, type LiveOutputSource, type TurnRunInput } from './scriptLandingTurn';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import type { LandTarget } from './landTarget';
import { startRunningTurn, turnLandTarget, turnWrites } from './runningTurn';
import { authoredData, bold, items, lit, livePlaythrough, mira, rook, scripts, stat, strength, worn } from '@/test/scriptLandingFixture';
import { liveItemsOf } from '@/lib/playReads';
import { openOutputRun } from '@/lib/outputRun';
import { silentPrompts } from '@/lib/scriptPrompts';
import { phValues } from '@/test/placeholderValues';
import { runStatCodeTurn } from '@/lib/statCodeTurn';
import type { StatResponse } from '@/lib/statRequest';
import type { TurnStatGates } from '@/lib/statGates';
import type { Item, Script, Trait } from '@/types';

const OPEN: TurnStatGates = { player: new Set(), sent: { global: new Set(), owners: {} } };
const NO_SIDE = { global: [], played: [] };
const CLOCK = { deltaHours: 1, elapsedHours: 11 };
const nerve = (value: number) => stat({ id: 'nerve', name: 'Nerve', value });

/** Strength +2 for the player, Nerve +2 for Rook. */
const RESPONSE: StatResponse = {
  requestId: 'req-1',
  updates: [
    { ownerId: null, id: 'strength', name: 'Strength', value: 2, max: 0 },
    { ownerId: 'rook', id: 'nerve', name: 'Nerve', value: 2, max: 0 },
  ],
  diagnostics: [],
};

/** A live turn whose reply opened no output run. */
const NO_OUTPUT_RUN = (target: LandTarget): LiveOutputSource => ({
  takeOutputRun: () => null, readOnCallState: () => null, assembleOutput: () => null, target,
});

/** The Script Landing for the Turn Landing over `worldScripts`, with the real sandbox and a recording port. */
const landingOver = (worldScripts: Script[], live = NO_OUTPUT_RUN) => {
  // The player's chips as each land step that showed them left them.
  const chips: unknown[] = [];
  const fake = fakeScriptLanding({
    stats: [strength(6)], state: { entityStats: { rook: [nerve(1)] } },
    port: { chipsShown: () => { chips.push(partOf(fake.state().statDeltas.recent, null)); } },
  });
  const world = authoredData(worldScripts);
  const assembled: TurnRunInput[] = [];
  const landing = turnScripts({
    landing: fake.landing, mode: 'live', live: live(fake.landing.target), resolvePH: (text) => text,
    assemblerOver: () => (input) => {
      assembled.push(input);
      return assembleScriptRun(world, livePlaythrough(input.before, [worn]), input);
    },
  });
  return { fake, landing, assembled, chips };
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the stat changes', () => {
  it('lays the response on the stats, then runs the After the AI batch over it', async () => {
    const { fake, landing, assembled, chips } = landingOver(scripts('stats.Strength.value = stats.Strength.value + 1;'));
    const landed = await landing.applyStatChanges(RESPONSE, CLOCK, null, [], NO_SIDE, OPEN);
    expect(landed).not.toBeNull();
    // The response lands, then the batch lands, each through its own land step.
    expect(fake.lands()).toBe(2);
    expect(fake.steps()).toEqual(['statDiagnostics', 'log', 'log', 'chipsShown', 'log', 'callouts']);
    // The response's change shows on the chips, and the batch's own change joins it.
    expect(partOf(fake.state().statDeltas.recent, null)).toEqual({ strength: 3 });
    // The batch read the response's 8 and wrote 9 over it.
    expect(assembled[0]).toMatchObject({ before: [strength(6)], afterAsks: [{ id: 'strength', value: 8 }], timing: 'after', base: null });
    expect(fake.state().globalStats).toMatchObject([{ id: 'strength', value: 9 }]);
    expect(fake.state().entityStats.rook).toMatchObject([{ id: 'nerve', value: 3 }]);
    expect(fake.log).toEqual(['Narration: Strength +2', 'Narration: Nerve +2', 'Strength +1']);
    expect(chips).toEqual([{ strength: 2 }]);
  });

  it('starts from the base a re-roll passes, not the stats as they stand', async () => {
    const { landing, assembled, chips } = landingOver(scripts(''));
    const base: TurnCodeState = {
      globalStats: [strength(2)], entityStats: { rook: [nerve(0)] }, codePins: {}, loreToggles: {}, mediaOverrides: {}, globalTraits: [],
      disabledTraitIds: [], appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {},
    };
    await landing.applyStatChanges(RESPONSE, CLOCK, base, [], NO_SIDE, OPEN);
    expect(assembled[0]).toMatchObject({ before: [strength(2)], afterAsks: [{ id: 'strength', value: 4 }], base });
    expect(chips).toEqual([{ strength: 2 }]);
  });

  it('runs stat code over zero asks with no response', async () => {
    const { fake, landing, assembled } = landingOver(scripts('stats.Strength.value = 9;'));
    await landing.runStatCode(CLOCK, null, [], NO_SIDE, OPEN);
    expect(fake.steps()).not.toContain('statDiagnostics');
    expect(assembled[0]).toMatchObject({ before: [strength(6)], afterAsks: [strength(6)], asks: [], timing: 'after' });
    expect(fake.state().globalStats).toMatchObject([{ id: 'strength', value: 9 }]);
  });
});

describe('the live During AI Output landing', () => {
  /** The held run of `code`, run to its result as the reply's end would. */
  const heldRun = (code: string): HeldOutputRun => {
    const input: ScriptRunInput = { before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 10 }, timing: 'output' };
    const assembly = assembleScriptRun(authoredData([{ id: 'out', timing: 'output', code }]), livePlaythrough([strength(6)], [worn]), input);
    return { landing: () => runStatCodeTurn(assembly.turn), assembly };
  };
  const source = (held: HeldOutputRun | null, calls: string[]) => (target: LandTarget): LiveOutputSource => ({
    takeOutputRun: () => { calls.push('takeOutputRun'); return held; },
    readOnCallState: () => null,
    assembleOutput: () => { calls.push('assembleOutput'); return null; },
    target,
  });

  it('settles the held run’s item write over the changes that landed while the reply streamed', async () => {
    const fake = fakeScriptLanding({ stats: [strength(6)], instances: [worn] });
    const landing = turnScripts({
      landing: fake.landing, mode: 'live', live: source(heldRun('items.Gem.give(persona);'), [])(fake.landing.target), resolvePH: (text) => text, assemblerOver: () => () => null,
    });
    // A change lands after the run read Strength 6; the settle reads it with no render between.
    fake.store.set('globalStats', [strength(3)]);
    await landing.landOutputRun();
    expect(fake.state().globalStats).toEqual([strength(3)]);
    // At Strength 3 the sword's need of 5 fails, so the settle takes it off.
    expect(fake.state().itemInstances.map((c) => [c.item.kind === 'item' && c.item.itemId, !!c.equipped])).toEqual([['sword', false], ['gem', false]]);
  });

  it('lands the held run once, through the turn’s target, so a discard puts its writes back', async () => {
    const calls: string[] = [];
    const turn = startRunningTurn('live');
    const { fake, landing } = landingOver([], (target) => source(heldRun('stats.Strength.value = 7;'), calls)(turnLandTarget(target, turn)));
    const output = await landing.landOutputRun();
    expect(calls).toEqual(['takeOutputRun']);
    expect(turnWrites(turn).globalStats).toEqual([strength(6)]);
    expect(output.written?.globalStats).toMatchObject([{ id: 'strength', value: 7 }]);
    expect(fake.state().globalStats).toMatchObject([{ id: 'strength', value: 7 }]);
  });

  it('lands nothing when no run was held', async () => {
    const calls: string[] = [];
    const { fake, landing } = landingOver([], source(null, calls));
    expect(await landing.landOutputRun()).toEqual({ written: null });
    expect(calls).toEqual(['takeOutputRun']);
    expect(fake.lands()).toBe(0);
  });
});

describe('the replayed During AI Output landing', () => {
  /** Bold held only at Strength 5 or more. */
  const gatedBold: Trait = { ...bold, requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 5, unit: 'raw' }] }] };
  const code = 'placeholders.Mood.value = "angry"; stats.Strength.value = 2; items.Gem.give(persona);';
  const world = authoredData([{ id: 'out', timing: 'output', code }], {
    traits: [gatedBold], placeholders: { placeholders: [{ id: 'mood', name: 'Mood', values: phValues(['calm', 'angry']) }], rolls: { world: { mood: 'calm' } } },
  });
  const input: ScriptRunInput = { before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 10 }, timing: 'output' };
  const assemble = () => assembleScriptRun(world, livePlaythrough([strength(6)], [worn]), input);

  it("hands the After batch what the replayed writes' settle moved, with the run's own pin", async () => {
    // The writes the live reply saved.
    const live = openOutputRun(assemble().turn)!;
    await live.rewrite('The door opens.', { index: 0, full: 'The door opens.', earlier: [] });
    const writes = (await live.landing())!.outputWrites!;
    const fake = fakeScriptLanding({ stats: [strength(6)], instances: [worn], traits: [gatedBold], state: { globalTraits: [gatedBold] } });
    const lefts: TurnCodeState[] = [];
    const landing = turnScripts({
      landing: fake.landing, mode: 'replay', resolvePH: (text) => text, assemblerOver: () => () => null,
      replayed: { assembleOutput: assemble, prompts: silentPrompts, landed: (left) => lefts.push(left) },
    });
    const base = codeStateOf(fake.landing.reads(fake.state()).traitState(), { codePins: { mood: 'calm' }, loreToggles: {}, mediaOverrides: {} });
    const output = await landing.landOutputRun({ base, writes });
    // At Strength 2 the sword comes off and Bold switches off: the After batch starts from there.
    expect(fake.state().disabledTraitIds).toEqual(['bold']);
    expect(output.written).toMatchObject({ codePins: { mood: 'angry' }, disabledTraitIds: ['bold'] });
    expect(lefts).toEqual([output.written]);
  });
});

describe('the switch runs the During AI Output landing fires', () => {
  /** The gem grants Blessed, whose switch Script writes an Option, the weather and Strength. */
  const blessed: Trait = {
    id: 'blessed', name: 'Blessed', modifiers: [], requires: [],
    scripts: [{ id: 'blessed-switch', timing: 'switch', code: 'clock.advance(60); options["Lanterns Lit"] = true; world.weather = "storm"; stats.Strength.value = 9;' }],
  };
  const granting: Item[] = items.map((item) => (item.id === 'gem' ? { ...item, modifiers: [{ id: 'grant', kind: 'trait' as const, traitId: blessed.id, when: 'owned' as const }] } : item));

  it('lands them before the After the AI batch starts, over the state it starts from', async () => {
    const entities = [rook, { ...mira, traits: [blessed] }];
    const world = authoredData([], { items: granting, traits: [], entities: { world: entities, library: [] }, weather: { allowed: ['clear', 'storm'] } });
    const running = startRunningTurn('live');
    const fake = fakeScriptLanding({
      stats: [strength(6)], items: granting, traits: [], entities,
      context: {
        turnRunning: () => true,
        runningTurn: () => running,
        assemble: (stats, base, timing, clock, traitWorld) => {
          const state = fake.state();
          const read = livePlaythrough(stats, state.itemInstances);
          return assembleScriptRun(
            world, { ...read, source: 'liveBase', base, ...(traitWorld && { worldOverride: traitWorld }), liveItems: liveItemsOf(state) },
            { before: stats, afterAsks: stats, asks: [], clock, timing },
          );
        },
      },
    });
    const input: ScriptRunInput = { before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 10 }, timing: 'output' };
    const assembly = assembleScriptRun(
      { ...world, scripts: [{ id: 'out', timing: 'output', code: 'items.Gem.give(persona);' }], scriptTab: { ...world.scriptTab, scripts: [{ id: 'out', timing: 'output', code: 'items.Gem.give(persona);' }] } },
      livePlaythrough([strength(6)], []), input,
    );
    const landing = turnScripts({
      landing: fake.landing, mode: 'live', resolvePH: (text) => text, assemblerOver: () => () => null,
      live: { takeOutputRun: () => ({ landing: () => runStatCodeTurn(assembly.turn), assembly }), readOnCallState: () => null, assembleOutput: () => null, target: fake.landing.target },
    });
    const output = await landing.landOutputRun();
    expect(fake.state().worldOptionValues).toEqual({ [lit.id]: true });
    expect(running.reads.weather).toBe('storm');
    expect(output.written?.globalStats).toMatchObject([{ id: 'strength', value: 9 }]);
    expect(output.written?.ownedTraits?.mira?.granted).toEqual([blessed.id]);
    // Its `clock.advance` moves no time: After the AI's clock and the landed time stay as they were.
    expect(running.reads.clock).toBeNull();
    expect(output.world?.minutes).toBeUndefined();
  });
});

/** Long enough that the chain's pace yields inside the script's landing. */
const SLOW = 'for (let i = 0; i < 300000; i++) {}';

describe.each([['fast', ''], ['slow', SLOW]] as const)('what a During AI Output landing’s nested run wrote (%s)', (_speed, work) => {
  const code = `${work} options["Lanterns Lit"] = true; world.weather = "storm";`;
  const blessed: Trait = { id: 'blessed', name: 'Blessed', modifiers: [], requires: [], scripts: [{ id: 'blessed-switch', timing: 'switch', code }] };
  const world = (out: string, over: Item[]) => authoredData([{ id: 'out', timing: 'output', code: out }], {
    items: over, traits: [], entities: { world: [rook, { ...mira, traits: [blessed] }], library: [] }, weather: { allowed: ['clear', 'storm'] },
  });
  const granting = items.map((item): Item => (item.id === 'gem' ? { ...item, modifiers: [{ id: 'grant', kind: 'trait', traitId: blessed.id, when: 'owned' }] } : item));
  const shedding = items.map((item): Item => (item.id === 'sword' ? { ...item, scripts: [{ id: 'off', timing: 'unequipped', code }] } : item));
  const input: ScriptRunInput = { before: [strength(6)], afterAsks: [strength(6)], asks: [], clock: { deltaHours: 0, elapsedHours: 10 }, timing: 'output' };

  it.each([
    ['live', 'a switch Script', 'items.Gem.give(persona);', granting], ['replay', 'a switch Script', 'items.Gem.give(persona);', granting],
    ['live', 'a When Unequipped Script', 'stats.Strength.value = 1;', shedding], ['replay', 'a When Unequipped Script', 'stats.Strength.value = 1;', shedding],
  ] as const)('is in place for the After the AI batch (%s, %s)', async (mode, _from, out, worldItems) => {
    const entities = [rook, { ...mira, traits: [blessed] }];
    const made = world(out, worldItems);
    const assemble = () => assembleScriptRun(made, livePlaythrough([strength(6)], [worn]), input);
    const running = startRunningTurn('live');
    // The granted trait's switch run lands with the item, and assembles its own run.
    const fake: ReturnType<typeof fakeScriptLanding> = fakeScriptLanding({
      stats: [strength(6)], instances: [worn], items: worldItems, traits: [], entities,
      context: {
        turnRunning: () => true,
        runningTurn: () => running,
        assemble: (stats, base, timing, clock, traitWorld) => {
          const state = fake.state();
          const read = livePlaythrough(stats, state.itemInstances);
          return assembleScriptRun(
            made, { ...read, source: 'liveBase', base, ...(traitWorld && { worldOverride: traitWorld }), liveItems: liveItemsOf(state) },
            { before: stats, afterAsks: stats, asks: [], clock, timing },
          );
        },
      },
    });
    const assembly = assemble();
    const reply = openOutputRun(assembly.turn)!;
    await reply.rewrite('The door opens.', { index: 0, full: 'The door opens.', earlier: [] });
    const writes = (await reply.landing())!.outputWrites!;
    const landing = turnScripts(mode === 'live' ? {
      landing: fake.landing, mode, resolvePH: (text) => text, assemblerOver: () => () => null,
      live: { takeOutputRun: () => ({ landing: reply.landing, assembly }), readOnCallState: () => null, assembleOutput: () => null, target: fake.landing.target },
    } : {
      landing: fake.landing, mode, resolvePH: (text) => text, assemblerOver: () => () => null,
      replayed: { assembleOutput: assemble, prompts: silentPrompts, landed: () => {} },
    });
    const base = codeStateOf(fake.landing.reads(fake.state()).traitState(), { codePins: {}, loreToggles: {}, mediaOverrides: {} });
    await landing.landOutputRun(mode === 'live' ? undefined : { base, writes });
    // The After the AI batch starts from the landed state.
    expect(fake.state().worldOptionValues).toEqual({ [lit.id]: true });
    expect(running.reads.weather).toBe('storm');
  });
});
