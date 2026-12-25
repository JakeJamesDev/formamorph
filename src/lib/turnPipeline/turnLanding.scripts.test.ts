/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { landTurn, type TurnLanding } from './turnLanding';
import { fakeTurnLandingPort, landingCommit, landingInput, type FakePortOptions } from '@/test/turnLandingFakePort';
import { assembleScriptRun, type TurnCodeState } from './scriptLanding';
import { turnScripts } from './scriptLandingTurn';
import { fakeScriptLanding, type FakeLanding } from '@/test/scriptLandingFake';
import { authoredData, bold, livePlaythrough, scripts, stat, strength, worn } from '@/test/scriptLandingFixture';
import type { ScriptPromptHost } from '@/lib/scriptPrompts';
import type { StatResponse } from '@/lib/statRequest';
import type { Effect, ModifierLedger, PlayerStat, Script, Trait } from '@/types';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Vigor regains 1 an hour. */
const vigor = (value: number): PlayerStat => stat({ id: 'vigor', name: 'Vigor', value, regen: 1, baseRegen: 1 });
const valueOf = (stats: readonly PlayerStat[], id: string) => stats.find((s) => s.id === id)?.value;

/** The stat response asks Strength to 8 (+2). */
const ASKS: StatResponse = { requestId: 'req-1', updates: [{ ownerId: null, id: 'strength', name: 'Strength', value: 2, max: 0 }], diagnostics: [] };

/**
 * A live turn over the real Script Landing, both landings on one store: `worldScripts` run After the AI, and
 * `turnHours` pass with regen.
 */
async function landLive(
  { worldScripts = [], stats = [strength(6), vigor(50)], turnHours = 1, prompts, response = ASKS, effects, traits, copies }: {
    worldScripts?: Script[]; stats?: PlayerStat[]; turnHours?: number; prompts?: ScriptPromptHost; response?: StatResponse | null;
    effects?: Effect[]; traits?: Trait[]; copies?: ModifierLedger;
  } = {},
): Promise<{ script: FakeLanding; turn: ReturnType<typeof fakeTurnLandingPort>; landed: Promise<unknown> }> {
  const world = authoredData(worldScripts, { ...(effects && { effects }) });
  const script: FakeLanding = fakeScriptLanding({
    stats, effects, traits, state: { gameTime: 10, ...(copies && { modifiers: copies }), ...(traits && { globalTraits: traits }) },
    context: {
      // An Each Turn run assembles over the stats it is handed, as the view's does.
      assemble: (live, base, timing, clock, traitWorld) => assembleScriptRun(
        world, { ...livePlaythrough(live, [worn]), source: 'liveBase', base, ...(traitWorld && { worldOverride: traitWorld }) },
        { before: live, afterAsks: live, asks: [], clock, timing },
      ),
    },
  });
  const options: FakePortOptions = { store: script.store, effects, traits };
  const turn = fakeTurnLandingPort(options);
  const commit = landingCommit({ statResponse: response, turnHours, clock: { deltaHours: turnHours, elapsedHours: 10 + turnHours } });
  // The fake's code state is a label; the real Script Landing hands its own state through, which the fake never reads.
  const landing = turn.landing as unknown as TurnLanding<TurnCodeState>;
  const landed = landTurn(landingInput(commit), landing, turnScripts({
    landing: script.landing,
    assemblerOver: () => (input) => assembleScriptRun(world, { ...livePlaythrough(input.before, [worn]), ...(prompts && { prompts: () => prompts }) }, input),
    mode: 'live',
    // The reply opened no output run.
    live: { takeOutputRun: () => null, readOnCallState: () => null, assembleOutput: () => null, target: script.landing.target },
    resolvePH: (text) => text,
  }));
  return { script, turn, landed };
}

describe('landTurn with the real Script Landing', () => {
  it('lands an After the AI script\'s stat write over the stat response', async () => {
    const { script, landed } = await landLive({ worldScripts: scripts('stats.Strength.value = stats.Strength.value + 1;') });
    expect(await landed).not.toBeNull();
    // The response took Strength 6 to 8, and the script added 1.
    expect(valueOf(script.state().globalStats, 'strength')).toBe(9);
  });

  it('applies regen once with the After the AI batch, which reads the stats before the tick (Q12)', async () => {
    // The batch assembles from Vigor 50 and folds the three hours' tick in, so the script reads 53.
    const { script, landed } = await landLive({ worldScripts: scripts('stats.Strength.value = stats.Vigor.value;'), turnHours: 3 });
    await landed;
    const stats = script.state().globalStats;
    expect(valueOf(stats, 'strength')).toBe(53);
    expect(valueOf(stats, 'vigor')).toBe(53);
    expect(script.state().gameTime).toBe(13);
    // With no asks the batch still folds the tick in, once.
    const plain = await landLive({ response: null, turnHours: 3 });
    await plain.landed;
    expect(valueOf(plain.script.state().globalStats, 'vigor')).toBe(53);
  });

  it('leaves the stat changes, regen and the clock in the store while an After the AI script waits on the player', async () => {
    let answer: (pick: number) => void = () => {};
    let asking: () => void = () => {};
    const asked = new Promise<void>((resolve) => { asking = resolve; });
    // The player answers only when the test says so.
    const prompts = {
      prompt: () => { asking(); return new Promise((done) => { answer = done as (pick: number) => void; }); },
    } as unknown as ScriptPromptHost;
    const { script, landed } = await landLive({
      prompts,
      worldScripts: scripts(`const pick = player.ask('Door?', ['Left', 'Right']); stats.Strength.value = pick === 'Right' ? 20 : 0;`),
    });
    await asked;
    const waiting = script.state();
    expect(valueOf(waiting.globalStats, 'strength')).toBe(8);
    expect(valueOf(waiting.globalStats, 'vigor')).toBe(51);
    expect(waiting.gameTime).toBe(11);
    // The player picks Right, the second option.
    answer(1);
    await landed;
    expect(valueOf(script.state().globalStats, 'strength')).toBe(20);
    expect(valueOf(script.state().globalStats, 'vigor')).toBe(51);
  });

  it('settles over the After the AI batch\'s writes in the same landing', async () => {
    /** Bold holds only at Strength 9 or more. */
    const gated: Trait = { ...bold, requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 9, unit: 'raw' }] }] };
    const { script, turn, landed } = await landLive({ worldScripts: scripts('stats.Strength.value = stats.Strength.value + 1;'), traits: [gated] });
    await landed;
    // Strength 9 holds Bold on; the response's 8 alone would switch it off.
    expect(script.state().disabledTraitIds).toEqual([]);
    const short = await landLive({ traits: [gated] });
    await short.landed;
    expect(short.script.state().disabledTraitIds).toEqual(['bold']);
    expect(turn.steps()).not.toContain('runSettleRuns');
  });

  it('runs the Each Turn scripts over the After the AI batch\'s writes in the same landing', async () => {
    const drill: Effect = {
      id: 'drill', name: 'Drill', description: '', duration: { kind: 'permanent' }, modifiers: [],
      scripts: [{ id: 'tick', timing: 'eachTurn', code: 'stats.Vigor.value = stats.Strength.value * 2;' }],
    };
    const copies: ModifierLedger = { player: [{ copyId: 'c1', origin: { kind: 'effect', effectId: 'drill' }, startedAt: 8, values: {} }] };
    const { script, landed } = await landLive({ worldScripts: scripts('stats.Strength.value = stats.Strength.value + 1;'), effects: [drill], copies });
    await landed;
    // The tick reads the batch's Strength 9.
    expect(valueOf(script.state().globalStats, 'vigor')).toBe(18);
  });
});
