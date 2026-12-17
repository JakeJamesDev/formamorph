/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { partOf } from '@/lib/scope';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, type ScriptRunInput, type TurnCodeState } from './scriptLanding';
import { turnScripts, type HeldOutputRun, type LiveOutputSource, type TurnRunInput } from './scriptLandingTurn';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import type { LandTarget } from './landTarget';
import { startRunningTurn, turnLandTarget, turnWrites } from './runningTurn';
import { authoredData, livePlaythrough, scripts, stat, strength, worn } from '@/test/scriptLandingFixture';
import { runStatCodeTurn } from '@/lib/statCodeTurn';
import type { StatResponse } from '@/lib/statRequest';
import type { TurnStatGates } from '@/lib/statGates';
import type { Script } from '@/types';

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
  const fake = fakeScriptLanding({ stats: [strength(6)], state: { entityStats: { rook: [nerve(1)] } } });
  const world = authoredData(worldScripts);
  const assembled: TurnRunInput[] = [];
  const landing = turnScripts({
    landing: fake.landing, mode: 'live', live: live(fake.landing.target), resolvePH: (text) => text,
    assemblerOver: () => (input) => {
      assembled.push(input);
      return assembleScriptRun(world, livePlaythrough(input.before, [worn]), input);
    },
  });
  return { fake, landing, assembled };
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the stat changes', () => {
  it('lays the response on the stats, then runs the After the AI batch over it', async () => {
    const { fake, landing, assembled } = landingOver(scripts('stats.Strength.value = stats.Strength.value + 1;'));
    const landed = await landing.applyStatChanges(RESPONSE, CLOCK, null, [], NO_SIDE, OPEN);
    expect(landed).not.toBeNull();
    // The response lands, then the batch lands, each through its own land step.
    expect(fake.lands()).toBe(2);
    expect(fake.steps()).toEqual(['statDiagnostics', 'log', 'log', 'showStatDeltas', 'log', 'callouts']);
    // The batch's own change joins the bar deltas.
    expect(partOf(fake.state().statDeltas.recent, null)).toEqual({ strength: 1 });
    // The batch read the response's 8 and wrote 9 over it.
    expect(assembled[0]).toMatchObject({ before: [strength(6)], afterAsks: [{ id: 'strength', value: 8 }], timing: 'after', base: null });
    expect(fake.state().globalStats).toMatchObject([{ id: 'strength', value: 9 }]);
    expect(fake.state().entityStats.rook).toMatchObject([{ id: 'nerve', value: 3 }]);
    expect(fake.log).toEqual(['Narration: Strength +2', 'Narration: Nerve +2', 'Strength +1']);
    expect(fake.calls.find((call) => call.name === 'showStatDeltas')?.args).toEqual([{ strength: 2 }]);
  });

  it('starts from the base a re-roll passes, not the stats as they stand', async () => {
    const { fake, landing, assembled } = landingOver(scripts(''));
    const base: TurnCodeState = {
      globalStats: [strength(2)], entityStats: { rook: [nerve(0)] }, codePins: {}, loreToggles: {}, mediaOverrides: {}, globalTraits: [],
      disabledTraitIds: [], appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {},
    };
    await landing.applyStatChanges(RESPONSE, CLOCK, base, [], NO_SIDE, OPEN);
    expect(assembled[0]).toMatchObject({ before: [strength(2)], afterAsks: [{ id: 'strength', value: 4 }], base });
    expect(fake.calls.find((call) => call.name === 'showStatDeltas')?.args).toEqual([{ strength: 2 }]);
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
