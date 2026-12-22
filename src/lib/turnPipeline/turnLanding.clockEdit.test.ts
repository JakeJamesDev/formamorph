import { describe, expect, it } from 'vitest';
import { landClockEdit, type ClockEditInput } from './turnLanding';
import { fakeTurnLandingPort, type FakePort, type FakePortOptions } from '@/test/turnLandingFakePort';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { positionWorld } from '@/lib/positionPlay';
import { castCourses, ungatedPick } from '@/lib/entityKind';
import { storyMinute } from '@/lib/gameClock';
import { NO_STAT_DELTAS } from '@/lib/statDeltaState';
import { oneRoutine } from '@/test/routines';
import { bold, stat, strength } from '@/test/scriptLandingFixture';
import type { FollowerState } from '@/lib/entityFollowing';
import { currentBook } from '@/lib/followerBook';
import type { PlayedSideStats } from '@/lib/starvation';
import type { Connection, Effect, Entity, EntityStart, GameLocation, ModifierLedger, PlayerStat, Trait } from '@/types';

const PIER: GameLocation = { id: 'loc-pier', name: 'The Long Pier' };
const HALL: GameLocation = { id: 'loc-hall', name: 'Guild Hall' };
const ROAD: Connection = { id: 'road', a: PIER.id, b: HALL.id, aToB: {}, bToA: {} };

const poison: Effect = {
  id: 'poison', name: 'Poison', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [],
  scripts: [{ id: 's', timing: 'eachTurn', code: 'owner.stats.Health.value -= 1;' }],
};
const copy = (copyId: string, endsAt: number) =>
  ({ copyId, origin: { kind: 'effect' as const, effectId: 'poison' }, startedAt: endsAt - 2, endsAt, values: {} });

/** Vigor regains 1 an hour. */
const vigor = (value: number): PlayerStat => stat({ id: 'vigor', name: 'Vigor', value, regen: 1, baseRegen: 1 });
const hunger = (value: number): PlayerStat => stat({ id: 'hunger', name: 'Hunger', value });
const health = (value: number): PlayerStat => stat({ id: 'health', name: 'Health', value });
const valueOf = (fake: FakePort, id: string) => fake.state().globalStats.find((s) => s.id === id)?.value;

/** Bold, held only at Strength 5 or more. */
const gatedBold: Trait = { ...bold, requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 5, unit: 'raw' }] }] };
/** A settle has Bold to switch off: Strength 2 holds it on. */
const SETTLES: FakePortOptions = { stats: [strength(2)], traits: [gatedBold], state: { globalTraits: [gatedBold] } };

/** The clock reads 10 hours in (18:00 on day 1). */
const input = (to: number, over: Partial<ClockEditInput> = {}): ClockEditInput => ({
  from: 10, to, calendar: undefined, thresholdStats: { global: [], played: [] }, location: PIER, book: EMPTY_BOOK, ...over,
});

async function wait(to: number, options: FakePortOptions = {}, over: Partial<ClockEditInput> = {}): Promise<FakePort & { left: boolean }> {
  const fake = fakeTurnLandingPort({ effects: [poison], ...options });
  const landed = await landClockEdit(input(to, over), fake.landing, fake.scripts);
  return { ...fake, left: !landed };
}

/** Every effect and run a clock edit never calls (spec: Named skips), the turn snapshot included. */
const NAMED_SKIPS = [
  'landOutputRun', 'landInventoryPass', 'applyStatChanges', 'runStatCode', 'runEffectTicks', 'runItemEvents', 'patchTurnRead', 'setScriptBook',
  'offerEntityMoves', 'turnLanded', 'armSnapshot', 'releaseHeldChoices', 'set:currentLocation', 'set:earlyGo', 'clearMoveOffer', 'requestStats',
  'setClock', 'awaitRender', 'landScriptPins', 'landNamedWrites', 'landMemoryWrites',
] as const;

/** The slices a clock edit leaves as they were. */
const untouched = (fake: FakePort) => {
  const { fullMessageHistory, memoryNotes, metEntities, discoveredEntities, choices, startHour } = fake.state();
  return { fullMessageHistory, memoryNotes, metEntities, discoveredEntities, choices, startHour };
};

describe('a clock edit forward', () => {
  it('passes the waited span with regen, on the stats as they stand', async () => {
    const fake = await wait(18, { stats: [vigor(50)] });
    expect(fake.state().gameTime).toBe(18);
    expect(valueOf(fake, 'vigor')).toBe(58);
    // The regen joins the bar deltas, as a turn's does.
    expect(fake.state().statDeltas.recent.global).toEqual({ vigor: 8 });
  });

  it('starves over the pre-edit stats, whatever the store holds now', async () => {
    const thresholdStats: PlayedSideStats = { global: [hunger(10), health(100)], played: [] };
    const fake = await wait(18, { stats: [hunger(60), health(100)] }, { thresholdStats });
    expect(valueOf(fake, 'health')).toBe(60);
    expect(fake.log).toContain("You're starving and lost 40 Health.");
    // At the store's own Hunger nothing starves.
    const fed = await wait(18, { stats: [hunger(60), health(100)] }, { thresholdStats: { global: [hunger(60), health(100)], played: [] } });
    expect(valueOf(fed, 'health')).toBe(100);
  });

  it('gives no regen to a stat the gates hold off as they stand', async () => {
    const gates = { player: new Set(['vigor']), sent: { global: new Set<string>(), owners: {} } };
    expect(valueOf(await wait(18, { stats: [vigor(50)], gates }), 'vigor')).toBe(50);
  });

  it('ends an Effect whose end time the wait passes, and runs no Each Turn script', async () => {
    const ledger: ModifierLedger = { hero: [copy('c1', 12), copy('c2', 30)] };
    const fake = await wait(18, { copies: ledger });
    expect(fake.state().modifiers).toEqual({ hero: [copy('c2', 30)] });
    expect(fake.log).toContain('Poison ended');
    expect(fake.steps()).not.toContain('runEffectTicks');
  });

  it('ends the Skill cooldowns the wait reaches, one at its exact time included, and keeps the rest', async () => {
    const fake = await wait(18, { state: { skillCooldowns: { hero: { mend: 18, strike: 18.5 }, wren: { mend: 12 } } } });
    expect(fake.state().skillCooldowns).toEqual({ hero: { strike: 18.5 } });
  });

  it('applies the nightfall rule at the new time, as a nightfall change', async () => {
    // 18:00 to 21:00: night.
    const fake = await wait(13, { weather: 'brightSun' });
    expect(fake.state().weather).toBe('clear');
    expect(fake.argsOf('weatherChange')).toEqual([expect.objectContaining({ to: 'clear' })]);
    // 18:00 to 19:00: still evening, so the sun stays.
    const evening = await wait(11, { weather: 'brightSun' });
    expect(evening.state().weather).toBe('brightSun');
    expect(evening.steps()).not.toContain('weatherChange');
  });

  it('places every character for the new minute', async () => {
    const night: EntityStart['schedule'][number] = { id: 'night', time: { start: 1200, end: 360 }, strict: true, action: { kind: 'stay', place: HALL.id } };
    const bram = { id: 'bram', name: 'Bram', kind: 'unique', routines: oneRoutine([{ id: 'pier', place: PIER.id, weight: 1, schedule: [night] }], 'anywhere') } as Entity;
    const courses = castCourses([bram], [], ungatedPick);
    const book: FollowerState = { positions: { bram: PIER.id }, uniques: { bram: { startId: 'pier', lastRun: 600 } }, generics: {}, hides: {} };
    const withCast = () => fakeTurnLandingPort({ positionWorld: (now, at) => positionWorld(courses, now, at, [PIER, HALL], [ROAD], () => 0) });
    // The player waits in the hall, where Bram spends the night.
    const late = withCast();
    await landClockEdit(input(13, { book, location: HALL }), late.landing, late.scripts);
    expect(currentBook(late.store).positions.bram).toBe(HALL.id);
    // 18:00 to 19:00: evening, so Bram stays on the pier.
    const early = withCast();
    await landClockEdit(input(11, { book, location: HALL }), early.landing, early.scripts);
    expect(currentBook(early.store).positions.bram).toBe(PIER.id);
  });

  it('reads the world at the new story minute', async () => {
    const fake = await wait(13);
    expect(fake.argsOf('positionWorld')).toEqual([storyMinute(13), PIER.id]);
  });

  it('settles in full over the edited clock, then lets applications start at the live clock again', async () => {
    const fake = await wait(18, { ...SETTLES, copies: { hero: [copy('c1', 12)] } });
    expect(fake.state().disabledTraitIds).toEqual(['bold']);
    expect(fake.log).toContain('Trait switched off: Bold');
    // The switch runs the settle fired land before the edit resolves.
    expect(fake.steps().at(-1)).toBe('runSettleRuns');
    expect(fake.effectTimes).toEqual([18, null]);
  });

  it('lets applications start at the live clock again when the settle throws', async () => {
    const fake = fakeTurnLandingPort({ ...SETTLES, effects: [poison] });
    fake.scripts.runSettleRuns = async () => { throw new Error('settle failed'); };
    await expect(landClockEdit(input(18), fake.landing, fake.scripts)).rejects.toThrow('settle failed');
    expect(fake.effectTimes).toEqual([18, null]);
    // The writes made before the throw stay.
    expect(fake.state().gameTime).toBe(18);
  });

  it('makes no call for any named skip, and leaves the turn\'s slices alone', async () => {
    const before = untouched(fakeTurnLandingPort());
    const fake = await wait(18, { ...SETTLES, copies: { hero: [copy('c1', 12)] }, weather: 'brightSun' });
    const called = new Set(fake.steps());
    expect(NAMED_SKIPS.filter((step) => called.has(step))).toEqual([]);
    expect(untouched(fake)).toEqual(before);
  });

  it('reports that the player left', async () => {
    expect((await wait(18, { hasLeft: () => true })).left).toBe(true);
    expect((await wait(18)).left).toBe(false);
  });
});

describe('a clock edit backward, a correction (Q6)', () => {
  // Day 2 08:00 back to day 1 22:00: night.
  const back = (options: FakePortOptions = {}, over: Partial<ClockEditInput> = {}) =>
    wait(14, { ...options, state: { gameTime: 24, ...options.state } }, { from: 24, ...over });

  it('moves the clock alone: no regen and no expiry, so ended Effects stay ended and live ones keep their end', async () => {
    const thresholdStats: PlayedSideStats = { global: [hunger(10), health(100)], played: [] };
    const fake = await back({ stats: [vigor(50), hunger(10), health(100)], copies: { hero: [copy('c1', 30)] } }, { thresholdStats });
    expect(fake.state().gameTime).toBe(14);
    expect(valueOf(fake, 'vigor')).toBe(50);
    expect(valueOf(fake, 'health')).toBe(100);
    expect(fake.state().statDeltas).toEqual(NO_STAT_DELTAS);
    expect(fake.state().modifiers).toEqual({ hero: [copy('c1', 30)] });
    expect(fake.steps()).not.toContain('runEffectTicks');
  });

  it('keeps every Skill cooldown at its time, one the clock had reached included', async () => {
    const skillCooldowns = { hero: { mend: 13, strike: 30 } };
    expect((await back({ state: { skillCooldowns } })).state().skillCooldowns).toEqual(skillCooldowns);
  });

  it('applies the nightfall rule at the earlier time', async () => {
    const fake = await back({ weather: 'brightSun' });
    expect(fake.state().weather).toBe('clear');
    expect(fake.argsOf('weatherChange')).toEqual([expect.objectContaining({ to: 'clear' })]);
  });

  it('places characters and reads the world at the earlier minute, then settles', async () => {
    const fake = await back(SETTLES);
    expect(fake.argsOf('positionWorld')).toEqual([storyMinute(14), PIER.id]);
    expect(fake.steps()).toContain('set:uniqueStates');
    expect(fake.state().disabledTraitIds).toEqual(['bold']);
    expect(fake.effectTimes).toEqual([14, null]);
  });

  it('makes no call for any named skip', async () => {
    const fake = await back({ ...SETTLES, copies: { hero: [copy('c1', 30)] }, weather: 'brightSun' });
    const called = new Set(fake.steps());
    expect(NAMED_SKIPS.filter((step) => called.has(step))).toEqual([]);
  });
});
