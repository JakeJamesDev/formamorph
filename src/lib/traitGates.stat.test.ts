import { describe, it, expect } from 'vitest';
import type { PersonaRef, StatComparison, StatCondition, Trait, Condition } from '@/types';
import {
  deadRequirements, gateOf, gateStates, neverUnlockable, sameCondition, settle, settleDefaults, unstableCycles,
  type GateInput, type GateOwner, type GateStat, type GateStatSet,
} from './traitGates';
import { scoped, type OwnerId } from './scope';
import { gateLine } from './traitGateLine';
import { summarizeRequirements } from './requirementSummary';

const T = (id: string, extra: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], ...extra });
const trait = (id: string, extra: Partial<Condition> = {}): Condition => ({ kind: 'trait', id, ...extra } as Condition);
const stat = (id: string, operator: StatComparison, value: number, extra: Partial<StatCondition> = {}): StatCondition =>
  ({ kind: 'stat', id, operator, value, unit: 'raw', ...extra });
const S = (name: string, value: number, extra: Partial<GateStat> = {}): GateStat => ({ name, value, min: 0, max: 100, ...extra });
const gated = (...all: Condition[]) => T('Berserk', { requires: [{ all }] });

const input = (
  traits: Trait[], stats: GateInput['stats'], active: string[] = [], extra: Partial<GateInput> = {},
): GateInput => ({
  global: { traits, groups: [] },
  owners: [],
  active: scoped(active),
  entities: [],
  persona: { source: 'none' } as PersonaRef,
  stats,
  ...extra,
});

const rage = (value: number, extra: Partial<GateStat> = {}) => scoped<GateStatSet>({ rage: S('Rage', value, extra) });
const gate = (i: GateInput, id = 'Berserk', owner: OwnerId = null) => gateOf(gateStates(i), owner, id);
const unlocked = (condition: Condition, stats: GateInput['stats']) => gate(input([gated(condition)], stats))?.unlocked;

describe('stat Conditions', () => {
  // Each operator just below, at and just above 80.
  const cases: [StatComparison, [boolean, boolean, boolean]][] = [
    ['>', [false, false, true]],
    ['<', [true, false, false]],
    ['>=', [false, true, true]],
    ['<=', [true, true, false]],
    ['=', [false, true, false]],
    ['≠', [true, false, true]],
  ];

  it.each(cases)('compares raw %s at the boundary', (op, expected) => {
    expect([79, 80, 81].map((v) => unlocked(stat('rage', op, 80), rage(v)))).toEqual(expected);
  });

  it.each(cases)('compares percent %s at the boundary of the min→max span', (op, expected) => {
    // Span 50→250: 20% sits at 90.
    const at = (v: number) => scoped<GateStatSet>({ rage: S('Rage', v, { min: 50, max: 250 }) });
    expect([88, 90, 92].map((v) => unlocked(stat('rage', op, 20, { unit: 'percent' }), at(v)))).toEqual(expected);
  });

  it('compares = and ≠ on the rounded number the stat bar shows', () => {
    expect(unlocked(stat('rage', '=', 20), rage(20.4))).toBe(true);
    expect(unlocked(stat('rage', '=', 20), rage(20.6))).toBe(false);
    expect(unlocked(stat('rage', '≠', 20), rage(19.6))).toBe(false);
    expect(unlocked(stat('rage', '=', 20, { unit: 'percent' }), rage(19.7))).toBe(true);
    // The ordered operators read the exact value.
    expect(unlocked(stat('rage', '>', 20), rage(20.4))).toBe(true);
  });

  it('flips under Not', () => {
    expect(unlocked(stat('rage', '>=', 80, { not: true }), rage(85))).toBe(false);
    expect(unlocked(stat('rage', '>=', 80, { not: true }), rage(60))).toBe(true);
  });

  it('reads a zero span as 0% (Q22)', () => {
    const flat = scoped<GateStatSet>({ rage: S('Rage', 50, { min: 50, max: 50 }) });
    expect(unlocked(stat('rage', '=', 0, { unit: 'percent' }), flat)).toBe(true);
    expect(unlocked(stat('rage', '>', 0, { unit: 'percent' }), flat)).toBe(false);
  });

  it('never holds a missing stat, an inert stat or a missing owner, even under Not', () => {
    for (const not of [undefined, true] as const) {
      const condition = stat('rage', '<', 1000, not ? { not } : {});
      expect(unlocked(condition, scoped<GateStatSet>({}))).toBe(false);
      expect(unlocked(condition, undefined)).toBe(false);
      expect(unlocked(condition, rage(10, { inert: true }))).toBe(false);
      expect(unlocked({ ...condition, owner: { kind: 'entity' as const, id: 'gone', name: 'Ash' } }, scoped<GateStatSet>({}, { gone: { rage: S('Rage', 10) } }))).toBe(false);
    }
  });

  it('reports an unresolved stat Condition by its stored name', () => {
    const state = gate(input([gated(stat('rage', '>=', 80, { name: 'Rage' }))], rage(90, { inert: true })));
    expect(state?.requirements[0].conditions[0]).toMatchObject({ clause: 'Rage is at least 80', unresolved: true });
    expect(gate(input([gated(stat('fury', '>', 5, { name: 'Fury' }))], scoped<GateStatSet>({})))?.requirements[0].conditions[0])
      .toMatchObject({ clause: 'Fury is above 5', unresolved: true });
  });

  describe('owners', () => {
    const ash: GateOwner = { id: 'ash', name: 'Ash', traits: [], groups: [] };
    const hero: GateOwner = { id: 'hero', name: 'Hero', traits: [], groups: [] };
    const entities = [{ id: 'ash', name: 'Ash' }, { id: 'hero', name: 'Hero', persona: true }];
    const stats = scoped<GateStatSet>({}, { ash: { hunger: S('Hunger', 75) }, hero: { grit: S('Grit', 30) } });
    const owners = (traits: Trait[]) => ({ global: { traits, groups: [] }, owners: [ash, hero] });

    it('reads a named entity owner’s stat', () => {
      const condition = stat('hunger', '>', 70, { owner: { kind: 'entity', id: 'ash' } });
      const i = input([gated(condition)], stats, [], { ...owners([gated(condition)]), entities });
      expect(gate(i)?.unlocked).toBe(true);
      expect(gate(i)?.requirements[0].conditions[0].clause).toBe("Ash's Hunger is above 70");
    });

    it('reads the played persona’s own stats through You', () => {
      const condition = stat('grit', '>=', 30, { owner: { kind: 'you' } });
      const withPersona = (persona: PersonaRef) => input([gated(condition)], stats, [], { ...owners([gated(condition)]), entities, persona });
      expect(gate(withPersona({ source: 'world', entityId: 'hero' }))?.unlocked).toBe(true);
      expect(gate(withPersona({ source: 'none' }))?.unlocked).toBe(false);
    });

    it('reads its own entity’s stats with no owner, never another owner’s', () => {
      const own = T('Fed', { requires: [{ all: [stat('hunger', '<', 80)] }] });
      const i = input([], stats, [], { global: { traits: [own], groups: [] }, owners: [{ ...ash, traits: [own] }], entities });
      expect(gate(i, 'Fed', 'ash')?.unlocked).toBe(true);
      expect(gate(i, 'Fed', null)?.unlocked).toBe(false);
    });
  });

  describe('the player’s line', () => {
    it('renders a stat Condition with % under percent', () => {
      const i = input([gated(stat('rage', '>=', 80), stat('rage', '<', 20, { unit: 'percent', not: true }))], rage(10));
      expect(gateLine(gate(i))).toBe('Requires: Rage is at least 80 and Rage is not below 20%.');
    });

    it('leaves out a hidden or inert stat and drops a Requirement left empty', () => {
      const traits = [T('Berserk', { requires: [{ all: [stat('rage', '>=', 80)] }, { all: [stat('calm', '<', 5), trait('Knight')] }] }), T('Knight')];
      const stats = scoped<GateStatSet>({ rage: S('Rage', 10, { hidden: true }), calm: S('Calm', 50, { inert: true }) });
      expect(gateLine(gate(input(traits, stats)))).toBe('Requires: Knight is active.');
      expect(gateLine(gate(input(traits, stats)), { revealHidden: true })).toBe('Requires: Rage is at least 80, or Calm is below 5 and Knight is active.');
    });
  });
});

describe('stat Conditions as settle reads them', () => {
  it('starts a stat-gated default only when the stat holds at the start', () => {
    const traits = [T('Berserk', { isDefault: true, requires: [{ all: [stat('rage', '>=', 80)] }] }), T('Knight', { isDefault: true })];
    expect(settleDefaults(input(traits, rage(85))).active.global).toEqual(['Berserk', 'Knight']);
    expect(settleDefaults(input(traits, rage(70))).active.global).toEqual(['Knight']);
  });

  it('settles a stat Condition beside trait Conditions in one Requirement, growth and drop', () => {
    const traits = [T('Knight'), T('Cursed'), gated(trait('Knight'), stat('rage', '>=', 80), trait('Cursed', { not: true }))];
    const active = (stats: GateInput['stats'], picks: string[]) => settle(input(traits, stats, picks)).active.global;
    expect(active(rage(90), ['Knight', 'Berserk'])).toEqual(['Knight', 'Berserk']);
    expect(active(rage(70), ['Knight', 'Berserk'])).toEqual(['Knight']);
    expect(active(rage(90), ['Berserk'])).toEqual([]);
    expect(active(rage(90), ['Knight', 'Cursed', 'Berserk'])).toEqual(['Knight', 'Cursed']);
  });

  it('turns off a pick a Not stat Condition fails without blaming an unrelated returner', () => {
    // Berserk holds while Rage is not above 50; Rage is 60. Watch waits on the cascade-off list with an open gate.
    const traits = [gated(stat('rage', '>', 50, { not: true })), T('Watch')];
    const result = settle(input(traits, rage(60), ['Berserk']), scoped(['Watch']));
    expect(result.active.global).toEqual(['Watch']);
    expect(result.returned).toEqual([{ ownerId: null, traitId: 'Watch' }]);
    expect(result.turnedOff).toEqual([{ ownerId: null, traitId: 'Berserk' }]);
  });

  it('returns a stat-gated trait from the cascade-off list once the stat holds again', () => {
    const traits = [gated(stat('rage', '>=', 80))];
    const off = settle(input(traits, rage(70), ['Berserk']));
    expect(off.cascadeOff.global).toEqual(['Berserk']);
    expect(settle(input(traits, rage(85), []), off.cascadeOff).active.global).toEqual(['Berserk']);
  });
});

describe('stat Conditions in the static analyses (Q20)', () => {
  const analyzed = (traits: Trait[]): Omit<GateInput, 'active'> =>
    ({ global: { traits, groups: [] }, owners: [], entities: [], persona: { source: 'none' } });

  it('never reports a stat-gated trait never-unlockable, plain or Not, with or without stat values', () => {
    const traits = [gated(stat('rage', '>=', 80)), T('Calm', { requires: [{ all: [stat('rage', '>=', 80, { not: true })] }] })];
    expect(neverUnlockable(analyzed(traits))).toEqual([]);
  });

  it('still reports a Requirement whose trait Conditions conflict, beside a stat Condition', () => {
    const traits = [T('Knight'), gated(stat('rage', '>=', 80), trait('Knight'), trait('Knight', { not: true }))];
    expect(deadRequirements(analyzed(traits))).toEqual([{ ownerId: null, traitId: 'Berserk', requirement: 0 }]);
    const loop = [T('A', { requires: [{ all: [stat('rage', '>', 1), trait('B')] }] }), T('B', { requires: [{ all: [trait('A')] }] })];
    expect(neverUnlockable(analyzed(loop))).toEqual([[{ ownerId: null, traitId: 'A' }, { ownerId: null, traitId: 'B' }]]);
  });

  it('never reads two stat Conditions on one stat as a dead Requirement or a loop', () => {
    const traits = [gated(stat('rage', '>', 20), stat('rage', '>', 20, { not: true }), stat('rage', '<', 80))];
    expect(deadRequirements(analyzed(traits))).toEqual([]);
    expect(unstableCycles(analyzed(traits))).toEqual([]);
  });
});

describe('stat Condition equality', () => {
  const between = [stat('rage', '>', 20), stat('rage', '<', 80)];

  it('keeps "Rage > 20 and Rage < 80" as two Conditions', () => {
    expect(sameCondition(between[0], between[1])).toBe(false);
    expect(sameCondition(between[0], stat('rage', '>', 30))).toBe(false);
    expect(sameCondition(between[0], stat('rage', '>', 20, { unit: 'percent' }))).toBe(false);
    expect(sameCondition(between[0], stat('rage', '>', 20, { name: 'Rage' }))).toBe(true);
  });

  it('factors only the exact same comparison into the summary', () => {
    const summary = summarizeRequirements([{ all: [...between] }, { all: [stat('rage', '>', 20), stat('rage', '<', 50)] }]);
    expect(summary?.needs).toEqual([between[0]]);
    expect(summary?.options.map((o) => o.needs)).toEqual([[between[1]], [stat('rage', '<', 50)]]);
  });
});
