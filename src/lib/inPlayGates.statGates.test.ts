import { describe, expect, it } from 'vitest';
import { evaluateGates, lensStatsOff, offStatsOf, sameVerdicts, statGateHolders, statSelfLocked, type StatGateHolder } from './inPlayGates';
import { scoped } from './scope';
import { activeStatEnabled, statsOffFor, type StatGatesOff } from './traitEffects';
import type { GateInput } from './traitGates';
import type { RequirementOwner, Stat, Trait, TraitRequirement, TraitRequirementRow } from '@/types';

const T = (id: string): Trait => ({ id, name: id, modifiers: [] });
const watchful = T('watchful');
const brave = T('brave');
const rows = (...all: TraitRequirement[]): TraitRequirementRow[] => [{ all }];
const stat = (id: string, enabledWhen?: TraitRequirementRow[], over: Partial<Stat> = {}): Stat =>
  ({ id, name: id, type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [], ...(enabledWhen ? { enabledWhen } : {}), ...over });

/** The player holds Watchful globally; Mira owns Brave. Both hold `hp` and `focus`. */
const input = (over: Partial<GateInput> = {}): GateInput => ({
  global: { traits: [watchful], groups: [] },
  owners: [{ id: 'mira', name: 'Mira', traits: [brave], groups: [] }],
  active: scoped([], { mira: [] }),
  stats: scoped(
    { hp: { name: 'hp', value: 5, min: 0, max: 10 }, focus: { name: 'focus', value: 1, min: 0, max: 10 } },
    { mira: { hp: { name: 'hp', value: 2, min: 0, max: 10 }, focus: { name: 'focus', value: 8, min: 0, max: 10 } } },
  ),
  entities: [{ id: 'mira', name: 'Mira' }],
  persona: { source: 'none' },
  daypart: 'morning',
  ...over,
});

const offStats = (holders: StatGateHolder[], over: Partial<GateInput> = {}) =>
  evaluateGates({ entities: [], locations: [], connections: [], statHolders: holders }, { gate: input(over) }).offStats;

const isWatchful: TraitRequirement = { kind: 'trait', id: 'watchful' };
const isBrave: TraitRequirement = { kind: 'trait', id: 'brave' };

describe('a stat Enabled gate', () => {
  it('holds with no rows, and with no gate input', () => {
    expect(offStats([{ ownerId: null, stats: [stat('hp'), stat('focus', [])] }]).global.size).toBe(0);
    const verdicts = evaluateGates(
      { entities: [], locations: [], connections: [], statHolders: [{ ownerId: null, stats: [stat('hp', rows(isWatchful))] }] }, {},
    );
    expect(verdicts.offStats.global.size).toBe(0);
  });

  it('reads a blank owner on a world stat as the player: it flips as the player gains and loses the trait', () => {
    const holders = [{ ownerId: null, stats: [stat('hp', rows(isWatchful))] }];
    expect([...offStats(holders).global]).toEqual(['hp']);
    expect(offStats(holders, { active: scoped(['watchful'], { mira: [] }) }).global.size).toBe(0);
  });

  it('reads a blank owner on an entity stat as that entity', () => {
    const holders = [{ ownerId: 'mira', stats: [stat('hp', rows(isBrave))] }];
    expect([...offStats(holders).owners.mira ?? []]).toEqual(['hp']);
    expect(offStats(holders, { active: scoped([], { mira: ['brave'] }) }).owners.mira).toBeUndefined();
    // Mira's own HP is 2 while the player's is 5.
    const atLeastFour: TraitRequirement = { kind: 'stat', id: 'hp', operator: '>=', value: 4, unit: 'raw' };
    expect([...offStats([{ ownerId: 'mira', stats: [stat('focus', rows(atLeastFour))] }]).owners.mira ?? []]).toEqual(['focus']);
    expect(offStats([{ ownerId: null, stats: [stat('focus', rows(atLeastFour))] }]).global.size).toBe(0);
  });

  it('holds while any row holds', () => {
    const either = [...rows({ kind: 'time', dayparts: ['night'] }), ...rows(isWatchful)];
    expect(offStats([{ ownerId: null, stats: [stat('hp', either)] }], { daypart: 'night' }).global.size).toBe(0);
    expect([...offStats([{ ownerId: null, stats: [stat('hp', either)] }]).global]).toEqual(['hp']);
  });

  it('reads another stat by its value whatever that stat’s own gate says, in one pass', () => {
    // Focus is gated off, yet HP's row still reads focus at 1.
    const holders = [{ ownerId: null, stats: [
      stat('focus', rows(isWatchful)),
      stat('hp', rows({ kind: 'stat', id: 'focus', operator: '>=', value: 1, unit: 'raw' })),
    ] }];
    expect([...offStats(holders).global]).toEqual(['focus']);
  });

  it('counts the stat gates in the verdicts’ sameness', () => {
    const source = { entities: [], locations: [], connections: [], statHolders: [{ ownerId: null, stats: [stat('hp', rows(isWatchful))] }] };
    const off = evaluateGates(source, { gate: input() });
    const on = evaluateGates(source, { gate: input({ active: scoped(['watchful'], { mira: [] }) }) });
    expect(sameVerdicts(off, on)).toBe(false);
    expect(sameVerdicts(off, evaluateGates(source, { gate: input() }))).toBe(true);
  });
});

describe('statGateHolders', () => {
  it('lists the world and each entity by their gated stats only', () => {
    const gated = stat('hp', rows(isWatchful));
    expect(statGateHolders([gated, stat('focus')], [
      { id: 'mira', stats: [stat('focus', rows(isBrave))] }, { id: 'ash', stats: [stat('hp')] }, { id: 'kit' },
    ])).toEqual([{ ownerId: null, stats: [gated] }, { ownerId: 'mira', stats: [stat('focus', rows(isBrave))] }]);
  });
});

describe('the live-stat pass under failed gates', () => {
  const lamp = T('lamp');
  const hp = stat('hp', rows({ kind: 'trait', id: 'lamp' }));
  const stats = [hp, stat('focus')];
  const withLamp = (active: string[]) => input({ global: { traits: [watchful, lamp], groups: [] }, active: scoped(active, { mira: [] }) });
  const live = (gates?: StatGatesOff) => activeStatEnabled(stats, statsOffFor(gates, null));

  it('is live only while its gate holds', () => {
    expect(live(offStatsOf(statGateHolders(stats, []), withLamp(['lamp'])))).toEqual({ hp: true, focus: true });
    expect(live(offStatsOf(statGateHolders(stats, []), withLamp([])))).toEqual({ hp: false, focus: true });
    expect(live()).toEqual({ hp: true, focus: true });
  });

  it('switches off an entity’s stat only for that entity', () => {
    const gates = { global: new Set<string>(), owners: { mira: new Set(['focus']) } };
    const miraStats = [stat('focus')];
    expect(activeStatEnabled(miraStats, statsOffFor(gates, 'mira'))).toEqual({ focus: false });
    expect(activeStatEnabled(miraStats, statsOffFor(gates, 'ash'))).toEqual({ focus: true });
    expect(live(gates)).toEqual({ hp: true, focus: true });
  });
});

describe('lensStatsOff', () => {
  const holds = (enabledWhen: TraitRequirementRow[], over: Partial<GateInput> = {}) =>
    lensStatsOff([{ ownerId: null, stats: [stat('hp', enabledWhen)] }], input(over)).global.size === 0;
  const hasSword: TraitRequirement = { kind: 'item', id: 'sword', status: 'owned' };
  const inNorth: TraitRequirement = { kind: 'opening', openings: [{ ownerId: null, openingId: 'north' }] };

  it('holds a row whose only Condition the lens can’t answer', () => {
    // In play the same row fails: no Opening is drawn.
    expect(offStats([{ ownerId: null, stats: [stat('hp', rows(inNorth))] }]).global.has('hp')).toBe(true);
    expect(holds(rows(inNorth))).toBe(true);
  });

  it('reads an item Condition against the starting items (Q11)', () => {
    expect(holds(rows(hasSword))).toBe(false);
  });

  it('still reads a trait Condition, beside one it can’t answer', () => {
    expect(holds(rows(isWatchful))).toBe(false);
    expect(holds(rows(isWatchful, inNorth))).toBe(false);
    expect(holds(rows(isWatchful, inNorth), { active: scoped(['watchful'], { mira: [] }) })).toBe(true);
  });

  it('never holds an empty Opening Condition', () => {
    expect(holds(rows({ kind: 'opening', openings: [] }))).toBe(false);
  });
});

describe('statSelfLocked', () => {
  const PLAYER = { kind: 'player' } as const;
  const MIRA = { kind: 'entity', id: 'mira' } as const;
  const BLUEPRINT = { kind: 'blueprint' } as const;

  it('takes only a blank owner as a Blueprint stat’s own: "you" is not its holder', () => {
    expect(statSelfLocked('hp', BLUEPRINT, rows(own()))).toBe(true);
    expect(statSelfLocked('hp', BLUEPRINT, rows(own({ kind: 'you' })))).toBe(false);
  });

  const own = (owner?: RequirementOwner): TraitRequirement =>
    ({ kind: 'stat', id: 'hp', operator: '>', value: 0, unit: 'raw', ...(owner ? { owner } : {}) }) as TraitRequirement;

  it('warns when every Condition reads only the stat on its holder', () => {
    expect(statSelfLocked('hp', PLAYER, rows(own()))).toBe(true);
    expect(statSelfLocked('hp', PLAYER, [...rows(own()), ...rows(own({ kind: 'you' }))])).toBe(true);
    expect(statSelfLocked('hp', MIRA, rows(own({ kind: 'entity', id: 'mira' })))).toBe(true);
  });

  it('clears on any other target, owner, or no rows', () => {
    expect(statSelfLocked('hp', PLAYER, undefined)).toBe(false);
    expect(statSelfLocked('hp', PLAYER, rows(own(), isWatchful))).toBe(false);
    expect(statSelfLocked('hp', PLAYER, rows({ kind: 'stat', id: 'focus', operator: '>', value: 0, unit: 'raw' }))).toBe(false);
    expect(statSelfLocked('hp', PLAYER, rows(own({ kind: 'entity', id: 'mira' })))).toBe(false);
    expect(statSelfLocked('hp', MIRA, rows(own({ kind: 'you' })))).toBe(false);
  });
});
