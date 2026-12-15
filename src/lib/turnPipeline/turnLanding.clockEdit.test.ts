import { describe, expect, it } from 'vitest';
import { landClockEdit, type ClockEditInput } from './turnLanding';
import { fakeTurnLandingPort, type FakePort, type FakePortOptions } from './turnLandingFakePort';
import type { TurnEffectStep } from './turnEffects';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { positionWorld } from '@/lib/positionPlay';
import { castCourses, ungatedPick } from '@/lib/entityKind';
import { storyMinute } from '@/lib/gameClock';
import { oneRoutine } from '@/test/routines';
import type { FollowerState } from '@/lib/entityFollowing';
import type { Connection, Effect, Entity, EntityStart, GameLocation, ModifierLedger } from '@/types';

const PIER: GameLocation = { id: 'loc-pier', name: 'The Long Pier' };
const HALL: GameLocation = { id: 'loc-hall', name: 'Guild Hall' };
const ROAD: Connection = { id: 'road', a: PIER.id, b: HALL.id, aToB: {}, bToA: {} };

const poison: Effect = {
  id: 'poison', name: 'Poison', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [],
  scripts: [{ id: 's', timing: 'eachTurn', code: 'owner.stats.Health.value -= 1;' }],
};
const copy = (copyId: string, endsAt: number) =>
  ({ copyId, origin: { kind: 'effect' as const, effectId: 'poison' }, startedAt: endsAt - 2, endsAt, values: {} });

/** The clock reads 10 hours in (18:00 on day 1). */
const input = (to: number, over: Partial<ClockEditInput> = {}): ClockEditInput => ({
  from: 10, to, calendar: undefined, thresholdStats: { global: [], played: [] }, location: PIER, book: EMPTY_BOOK, ...over,
});

async function wait(to: number, options: FakePortOptions = {}, over: Partial<ClockEditInput> = {}): Promise<FakePort & { left: boolean }> {
  const fake = fakeTurnLandingPort({ effects: { authored: [poison], entityStats: {}, traitsOf: () => [] }, ...options });
  const landed = await landClockEdit(input(to, over), fake.port);
  return { ...fake, left: !landed };
}

/** Every port step a clock edit never calls (spec: Named skips), the turn snapshot included. */
const NAMED_SKIPS = [
  'landOutputRun', 'landInventoryPass', 'applyStatChanges', 'runStatCode', 'runEffectTicks', 'setEffectCopies', 'writeStoredTurn',
  'landScriptPins', 'landNamedWrites', 'landMemoryWrites', 'patchTurnRead', 'resetBarDeltas', 'runItemEvents', 'offerEntityMoves',
  'clearBeforeBoxUndo', 'armSnapshot', 'showChoices', 'releaseHeldChoices', 'seedOpeningHour', 'tickRegen', 'moveByCode', 'takeEarlyGo',
  'landDiscoveries', 'landMeets', 'clearMoveOffer', 'setScriptBook', 'requestStats', 'setClock', 'moveClock', 'awaitLandedWrites',
] as const;

describe('a clock edit forward', () => {
  it('passes the waited span with regen and starvation, over the pre-edit stats and the gates as they stand', async () => {
    const thresholdStats = { global: [], played: [] };
    const fake = await wait(18, {}, { thresholdStats });
    expect(fake.argsOf('passTime')).toEqual([8, thresholdStats, expect.anything()]);
    expect(fake.argsOf('passTime')?.[1]).toBe(thresholdStats);
    expect(fake.steps().filter((step) => step === 'passTime')).toHaveLength(1);
  });

  it('ends an Effect whose end time the wait passes, and runs no Each Turn script', async () => {
    const ledger: ModifierLedger = { hero: [copy('c1', 12), copy('c2', 30)] };
    const fake = await wait(18, { copies: ledger });
    const expiry = fake.argsOf('landEffectExpiry')?.[0] as TurnEffectStep['expiry'];
    expect(expiry?.ended.map((ended) => ended.copyId)).toEqual(['c1']);
    expect(fake.argsOf('landEffectExpiry')?.[1]).toBe(18);
    expect(fake.steps()).not.toContain('runEffectTicks');
  });

  it('applies the nightfall rule at the new time, as a nightfall change', async () => {
    // 18:00 to 21:00: night.
    const fake = await wait(13, { weather: 'brightSun' });
    expect(fake.argsOf('landWeather')).toEqual([expect.objectContaining({ to: 'clear' }), 'clear']);
    // 18:00 to 19:00: still evening, so the sun stays.
    expect((await wait(11, { weather: 'brightSun' })).steps()).not.toContain('landWeather');
  });

  it('places every character for the new minute', async () => {
    const night: EntityStart['schedule'][number] = { id: 'night', time: { start: 1200, end: 360 }, strict: true, action: { kind: 'stay', place: HALL.id } };
    const bram = { id: 'bram', name: 'Bram', kind: 'unique', routines: oneRoutine([{ id: 'pier', place: PIER.id, weight: 1, schedule: [night] }], 'anywhere') } as Entity;
    const courses = castCourses([bram], [], ungatedPick);
    const book: FollowerState = { positions: { bram: PIER.id }, uniques: { bram: { startId: 'pier', lastRun: 600 } }, generics: {}, hides: {} };
    const fake = fakeTurnLandingPort();
    const port = { ...fake.port, positionWorldAt: (now: number, at: string | undefined) => positionWorld(courses, now, at, [PIER, HALL], [ROAD], () => 0) };
    // The player waits in the hall, where Bram spends the night.
    await landClockEdit(input(13, { book, location: HALL }), port);
    expect((fake.argsOf('placeFollowers')?.[0] as FollowerState).positions.bram).toBe(HALL.id);
    // 18:00 to 19:00: evening, so Bram stays on the pier.
    const early = fakeTurnLandingPort();
    await landClockEdit(input(11, { book, location: HALL }), { ...early.port, positionWorldAt: port.positionWorldAt });
    expect((early.argsOf('placeFollowers')?.[0] as FollowerState).positions.bram).toBe(PIER.id);
  });

  it('reads the world at the new story minute', async () => {
    const fake = await wait(13);
    expect(fake.argsOf('positionWorldAt')).toEqual([storyMinute(13), PIER.id]);
  });

  it('settles in full after the expiry, then lets applications start at the live clock again', async () => {
    const fake = await wait(18, { copies: { hero: [copy('c1', 12)] } });
    const steps = fake.steps();
    expect(steps.indexOf('landEffectExpiry')).toBeLessThan(steps.indexOf('settle'));
    expect(fake.argsOf('settle')?.[0]).toBeNull();
    expect(fake.calls.filter((call) => call.name === 'setEffectTime').map((call) => call.args[0])).toEqual([18, null]);
  });

  it('lets applications start at the live clock again when settle throws', async () => {
    const fake = fakeTurnLandingPort();
    const port = { ...fake.port, settle: async () => { throw new Error('settle failed'); } };
    await expect(landClockEdit(input(18), port)).rejects.toThrow('settle failed');
    expect(fake.calls.filter((call) => call.name === 'setEffectTime').map((call) => call.args[0])).toEqual([18, null]);
  });

  it('makes no call for any named skip', async () => {
    const fake = await wait(18, { copies: { hero: [copy('c1', 12)] }, weather: 'brightSun' });
    const called = new Set(fake.steps());
    expect(NAMED_SKIPS.filter((step) => called.has(step))).toEqual([]);
  });

  it('reports that the player left', async () => {
    expect((await wait(18, { hasLeft: () => true })).left).toBe(true);
    expect((await wait(18)).left).toBe(false);
  });
});

describe('a clock edit backward, a correction (Q6)', () => {
  // Day 2 08:00 back to day 1 22:00: night.
  const back = (options: FakePortOptions = {}, over: Partial<ClockEditInput> = {}) => wait(14, options, { from: 24, ...over });

  it('moves the clock alone: no regen and no expiry, so ended Effects stay ended and live ones keep their end', async () => {
    const fake = await back({ copies: { hero: [copy('c1', 30)] } });
    expect(fake.calls.filter((call) => call.name === 'moveClock').map((call) => call.args)).toEqual([[-10]]);
    expect(fake.steps()).not.toContain('passTime');
    expect(fake.steps()).not.toContain('landEffectExpiry');
    expect(fake.steps()).not.toContain('runEffectTicks');
  });

  it('applies the nightfall rule at the earlier time', async () => {
    const fake = await back({ weather: 'brightSun' });
    expect(fake.argsOf('landWeather')).toEqual([expect.objectContaining({ to: 'clear' }), 'clear']);
  });

  it('places characters and reads the world at the earlier minute, then settles', async () => {
    const fake = await back();
    expect(fake.argsOf('positionWorldAt')).toEqual([storyMinute(14), PIER.id]);
    expect(fake.steps()).toContain('placeFollowers');
    expect(fake.argsOf('settle')?.[0]).toBeNull();
    expect(fake.calls.filter((call) => call.name === 'setEffectTime').map((call) => call.args[0])).toEqual([14, null]);
  });

  it('makes no call for any named skip', async () => {
    const fake = await back({ copies: { hero: [copy('c1', 30)] }, weather: 'brightSun' });
    const called = new Set(fake.steps());
    // Moving the clock is the correction itself.
    expect(NAMED_SKIPS.filter((step) => step !== 'moveClock' && called.has(step))).toEqual([]);
  });
});
