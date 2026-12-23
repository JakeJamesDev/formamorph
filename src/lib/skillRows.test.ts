import { describe, expect, it } from 'vitest';
import { scoped } from '@/lib/scope';
import type { GateInput } from '@/lib/traitGates';
import { seedStatBases } from '@/lib/traitRuntime';
import type { SlotOwner } from '@/lib/bodies';
import type { EntityStatValues, PlayerStat, Skill, Trait, TraitRequirement } from '@/types';
import { skillRows, type SkillRowOptions } from './skillRows';
import type { SkillPlay } from './skillUse';

const YOU: SlotOwner = { kind: 'you' };
const stat = (id: string, name: string, value: number, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, value, min: 0, max: 10, ...over } as PlayerStat);
const hiddenStat = stat('rage', 'Rage', 0, { hidden: true });
const STATS: EntityStatValues = { hero: seedStatBases([stat('mana', 'Mana', 3), hiddenStat]) };
const worldStats = [...STATS.hero, stat('luck', 'Luck', 0), stat('doom', 'Doom', 0, { hidden: true })];

const trait = (id: string, name: string, hidden?: boolean): Trait => ({ id, name, modifiers: [], ...(hidden && { mode: 'hidden' }) });
const gates = (over: Partial<GateInput> = {}): GateInput => ({
  global: { traits: [trait('brave', 'Brave'), trait('cursed', 'Cursed', true)], groups: [] }, owners: [], active: scoped([]),
  stats: scoped({}, { hero: Object.fromEntries(STATS.hero.map((s) => [s.id, s])) }),
  entities: [{ id: 'hero', name: 'Hero' }], persona: { source: 'world', entityId: 'hero' }, reader: 'player', ...over,
} as GateInput);

const skill = (over: Partial<Skill> = {}): Skill => ({ id: 'mend', name: 'Mend', description: '', target: 'self', rows: [], ...over });
const play = (one: Skill, over: Partial<SkillPlay> = {}): SkillPlay => ({
  skills: [one], persona: { source: 'world', entityId: 'hero' }, entities: [{ id: 'hero', skills: [one.id] }], present: [],
  entityStats: STATS, cooldowns: {}, now: 10, gates: gates(),
  grants: { traits: scoped([]), instances: [], ledger: {}, items: [], effects: [] }, ...over,
});

const OPTIONS: SkillRowOptions = { text: (text) => text, worldStat: (id) => worldStats.find((one) => one.id === id) };
const rowOf = (one: Skill, over: Partial<SkillPlay> = {}, options: Partial<SkillRowOptions> = {}) =>
  skillRows(YOU, play(one, over), { ...OPTIONS, ...options })[0];

const costing = (statId: string, amount = 5) => skill({ cost: { statId, amount } });
const needs = (...all: TraitRequirement[]) => skill({ requires: [{ all }] });
const needsTrait = (id: string, name: string): TraitRequirement => ({ kind: 'trait', id, name });

describe('a Skill row never names a hidden stat', () => {
  it('names a visible stat in the cost and in the refusal', () => {
    expect(rowOf(costing('mana'))).toMatchObject({ cost: 'Costs 5 Mana', reason: 'Not enough Mana' });
    expect(rowOf(costing('mana', 2))).toMatchObject({ cost: 'Costs 2 Mana', reason: null });
  });

  it('shows no cost for a hidden stat, usable or not', () => {
    expect(rowOf(costing('rage', 5))).toMatchObject({ cost: null, reason: 'Can\'t pay' });
    expect(rowOf(costing('rage', 0))).toMatchObject({ cost: null, reason: null });
  });

  it('shows no cost for a switched-off stat', () => {
    const off = gates({ stats: scoped({}, { hero: { mana: { ...STATS.hero[0], inert: true } } }) as GateInput['stats'] });
    expect(rowOf(costing('mana', 1), { gates: off })).toMatchObject({ cost: null, reason: 'Can\'t pay' });
  });

  it('names a visible world stat the user lacks, and not a hidden one', () => {
    expect(rowOf(costing('luck'))).toMatchObject({ cost: 'Costs 5 Luck', reason: 'Not enough Luck' });
    expect(rowOf(costing('doom'))).toMatchObject({ cost: null, reason: 'Can\'t pay' });
  });
});

describe('a Condition reason', () => {
  it('lists the unmet Conditions and leaves out hidden ones', () => {
    const reason = rowOf(needs(needsTrait('brave', 'Brave'), needsTrait('cursed', 'Cursed'))).reason!;
    expect(reason).toMatch(/^Requires: .*Brave/);
    expect(reason).not.toContain('Cursed');
  });

  it('names no hidden stat the user lacks', () => {
    const doom: TraitRequirement = { kind: 'stat', id: 'doom', name: 'Doom', operator: '>=', value: 1, unit: 'raw' };
    expect(rowOf(needs(doom)).reason).toBe('Requirements not met');
  });

  it('reads as the generic line when nothing visible is left, and on a stranger’s card', () => {
    expect(rowOf(needs(needsTrait('cursed', 'Cursed'))).reason).toBe('Requirements not met');
    expect(rowOf(needs(needsTrait('brave', 'Brave')), {}, { stranger: true }).reason).toBe('Requirements not met');
  });
});

describe('the other reasons and the time left', () => {
  it('reads a Combat-only Skill as unusable', () => {
    expect(rowOf(skill({ where: 'combat' })).reason).toBe('Only in combat');
  });

  it('counts down with the clock, and shows the time left under another reason too', () => {
    const cooling = { cooldowns: { hero: { mend: 13 } } };
    expect(rowOf(skill(), cooling)).toMatchObject({ hoursLeft: 3, reason: 'On cooldown' });
    expect(rowOf(skill(), { ...cooling, now: 12 }).hoursLeft).toBe(1);
    expect(rowOf(skill(), { ...cooling, now: 13 })).toMatchObject({ hoursLeft: 0, reason: null });
    expect(rowOf(skill({ where: 'combat' }), cooling)).toMatchObject({ hoursLeft: 3, reason: 'Only in combat' });
  });
});

describe('a queued Skill', () => {
  const [first, second] = [{ ...costing('mana', 2), id: 'first' }, { ...costing('mana', 2), id: 'second' }];
  const both = { skills: [first, second], entities: [{ id: 'hero', skills: ['first', 'second'] }] };
  const rows = (waiting: readonly string[], over: Partial<SkillPlay> = {}) => skillRows(YOU, play(first, { ...both, ...over }), { ...OPTIONS, waiting });

  it('takes its cost from what the other Skills can pay, and stays free of a reason itself', () => {
    expect(rows([]).map(({ reason }) => reason)).toEqual([null, null]);
    expect(rows(['first'])).toMatchObject([{ waiting: true, reason: null }, { waiting: false, reason: 'Not enough Mana' }]);
  });

  it('counts no cost for a waiting Skill the player lost', () => {
    expect(rows(['gone']).map(({ reason }) => reason)).toEqual([null, null]);
  });

  it('asks for a target only for a Skill used on one', () => {
    expect((['self', 'one', 'enemies'] as const).map((target) => rowOf(skill({ target })).picksTarget)).toEqual([false, true, false]);
  });
});
