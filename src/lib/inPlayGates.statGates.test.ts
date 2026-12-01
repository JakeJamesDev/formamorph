import { describe, expect, it } from 'vitest';
import { evaluateGates, sameVerdicts, statGateHolders, statSelfLocked, type StatGateHolder } from './inPlayGates';
import { scoped } from './scope';
import { activeStatEnabled, type StatGatesOff } from './traitEffects';
import { entityStatTraitsInForce, statTraitsInForce, type TraitWorld } from './traitRuntime';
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
  const world = (statGatesOff?: StatGatesOff): TraitWorld => ({ traits: [], groups: [], ...(statGatesOff ? { statGatesOff } : {}) });
  const switchesOn: Trait = { id: 'lamp', name: 'Lamp', modifiers: [], statToggles: [{ statId: 'hp', enabled: true }] };
  const stats = [stat('hp', undefined, { enabled: false }), stat('focus')];
  const live = (traits: Trait[], gates?: TraitWorld['statGatesOff']) =>
    activeStatEnabled(stats, statTraitsInForce({ traits, disabledTraitIds: [] }, world(gates)));

  it('is live only while the old result and the gate both say on', () => {
    expect(live([switchesOn])).toEqual({ hp: true, focus: true });
    // A trait's "on" toggle cannot win over a failed gate.
    expect(live([switchesOn], { global: new Set(['hp']), owners: {} })).toEqual({ hp: false, focus: true });
    // A gate that holds cannot switch on a stat that starts off.
    expect(live([], { global: new Set(), owners: {} })).toEqual({ hp: false, focus: true });
    expect(live([], { global: new Set(['focus']), owners: {} })).toEqual({ hp: false, focus: false });
  });

  it('switches off an entity’s stat only for that entity', () => {
    const gates = { global: new Set<string>(), owners: { mira: new Set(['focus']) } };
    const miraStats = [stat('focus')];
    expect(activeStatEnabled(miraStats, entityStatTraitsInForce(undefined, world(gates), 'mira'))).toEqual({ focus: false });
    expect(activeStatEnabled(miraStats, entityStatTraitsInForce(undefined, world(gates), 'ash'))).toEqual({ focus: true });
    expect(live([], gates)).toEqual({ hp: false, focus: true });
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
