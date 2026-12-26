import { describe, expect, it } from 'vitest';
import type { Entity, PersonaRef, StatCondition, Trait, TraitGroup, Condition } from '@/types';
import { editorGateInput, resolveOwners } from './owners';
import { conditionTargets } from './conditionTargets';
import { scoped } from './scope';
import {
  NO_ACTIVE, clauseText, conditionClauses, gateOf, gateStates, isBlueprintTrait, ruleStates, type ClauseHost, type GateInput, type GateStat, type GateStatSet,
} from './traitGates';

// Blueprints holds the trait Bold, the group Virtues and the stat Courage. Brave, the group Combat and the stat
// Gold are global. Mira and Wren link Bold; Mira holds Courage.
const stat = (name: string): GateStat => ({ name, value: 5, min: 0, max: 10 });
const T = (id: string, name: string, extra: Partial<Trait> = {}): Trait => ({ id, name, modifiers: [], ...extra });
const groups: TraitGroup[] = [
  { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' },
  { id: 'virtues', name: 'Virtues', parentId: 'bp' },
  { id: 'combat', name: 'Combat', parentId: null },
];
const courageCondition: StatCondition = { kind: 'stat', id: 'courage', operator: '>=', value: 5, unit: 'raw' };
const goldCondition: Condition = { kind: 'stat', id: 'gold', operator: '>=', value: 5, unit: 'raw' };
const conditions = {
  bold: { kind: 'trait', id: 'bold' } as Condition,
  virtues: { kind: 'group', id: 'virtues' } as Condition,
  brave: { kind: 'trait', id: 'brave' } as Condition,
  combat: { kind: 'group', id: 'combat' } as Condition,
};
const gate = T('gate', 'Gate', {
  groupId: 'bp',
  requires: [{ all: [conditions.bold, courageCondition, conditions.brave, goldCondition] }],
});
// Oath is a Global Trait whose rule names Blueprint targets with no owner.
const oath = T('oath', 'Oath', { requires: [{ all: [courageCondition, conditions.bold] }] });
const traits = [T('brave', 'Brave', { groupId: 'combat' }), T('bold', 'Bold', { groupId: 'virtues' }), gate, oath];
// No entity links Lonely.
const blueprintStats: GateStatSet = { courage: stat('Courage'), lonely: stat('Lonely') };
const stats = scoped<GateStatSet>({ gold: stat('Gold') }, { mira: { courage: stat('Courage') }, wren: {} });
const link = (id: string, originalId: string) => ({ id, originalId, kind: 'trait' as const, originalName: originalId, groupId: null, order: 9 });
// Only the fields the owner resolver reads.
const entities = [
  { id: 'mira', name: 'Mira', persona: true, traits: [], traitLinks: [link('l1', 'gate'), link('l2', 'bold')] },
  { id: 'wren', name: 'Wren', traits: [], traitLinks: [link('l3', 'gate'), link('l4', 'bold')] },
] as unknown as Entity[];

function input(persona: PersonaRef = { source: 'none' }, reader?: 'player'): GateInput {
  const { gate: resolved } = resolveOwners({ traits, traitGroups: groups, entities }, persona);
  return { ...resolved, active: NO_ACTIVE, stats, blueprintStats, ...(reader ? { reader } : {}) };
}

// The editor's input: its global tree holds the Blueprint traits too.
const editor = (): GateInput => editorGateInput({ traits, traitGroups: groups, entities }, stats, blueprintStats);

const BLUEPRINT: ClauseHost = { kind: 'blueprint' };
const WORLD: ClauseHost = { kind: 'world' };
const read = (condition: Condition, host: ClauseHost, view: Partial<{ sentenceStart: boolean }> = { sentenceStart: true }, gateInput = input()) =>
  clauseText(conditionClauses(gateInput)(condition, { host, ...view }));

describe('a Blueprint target on a Blueprint’s own field (Q37)', () => {
  it('reads "This entity" for a Blueprint trait, group and stat with no owner', () => {
    expect(read(conditions.bold, BLUEPRINT)).toBe('This entity has Bold');
    expect(read(conditions.virtues, BLUEPRINT)).toBe('This entity has a trait in Virtues');
    expect(read(courageCondition, BLUEPRINT)).toBe("This entity's Courage is at least 5");
    expect(read({ ...conditions.bold, not: true }, BLUEPRINT)).toBe("This entity doesn't have Bold");
  });

  it('keeps the world reading for a Global Trait, group and stat on the same field (Q25)', () => {
    expect(read(conditions.brave, BLUEPRINT)).toBe('Brave is active');
    expect(read(conditions.combat, BLUEPRINT)).toBe('A trait in Combat is active');
    expect(read(goldCondition, BLUEPRINT)).toBe('Gold is at least 5');
  });

  it('reads a Blueprint target as a Global one only where the host is not a Blueprint', () => {
    expect(read(conditions.bold, WORLD)).toBe('Bold is active');
  });

  it('keeps a named owner on a Blueprint target', () => {
    const named: StatCondition = { ...courageCondition, owner: { kind: 'entity', id: 'mira', name: 'Mira' } };
    expect(read(named, BLUEPRINT)).toBe("Mira's Courage is at least 5");
  });

  it('reads the same author view for the player view, which has no played entity here', () => {
    const player = input({ source: 'none' }, 'player');
    expect(read(conditions.bold, BLUEPRINT, undefined, player)).toBe('This entity has Bold');
  });

  it('keeps an item rule’s and a location rule’s subject for a Blueprint target', () => {
    expect(read(conditions.bold, { kind: 'item' })).toBe("The item's owner has Bold");
    expect(read(courageCondition, { kind: 'item' })).toBe("The item's owner's Courage is at least 5");
    expect(read(conditions.bold, { kind: 'persona' })).toBe('The player has Bold');
    expect(read(courageCondition, { kind: 'persona' })).toBe("The player's Courage is at least 5");
  });

  it('reads an item Condition with no owner as the entity that links the Blueprint, as its Link does', () => {
    const withItems = { ...input(), worldItems: [{ id: 'lantern', name: 'Lantern' }] };
    const lantern: Condition = { kind: 'item', id: 'lantern', status: 'owned' };
    expect(read(lantern, BLUEPRINT, undefined, withItems)).toBe('This entity owns Lantern');
    expect(read(lantern, { kind: 'entity', id: 'mira', name: 'Mira' }, undefined, withItems)).toBe('Mira owns Lantern');
    expect(read({ ...lantern, owner: { kind: 'you' as const } }, BLUEPRINT, undefined, withItems)).toBe('The player owns Lantern');
    expect(read(lantern, WORLD, undefined, withItems)).toBe('The player owns Lantern');
  });

  it('marks no part of a no-owner Blueprint stat broken, and resolves it on the Blueprint’s own gate', () => {
    expect(conditionClauses(input())(courageCondition, { host: BLUEPRINT }).filter((p) => p.broken)).toEqual([]);
    const requirement = gateOf(gateStates(editor()), null, 'gate')!.requirements[0];
    expect(requirement.conditions.map((c) => c.unresolved)).toEqual([false, false, false, false]);
  });

  it('leaves a no-owner Blueprint stat unresolved on a Global Trait’s gate and on a loose rule, as play does', () => {
    expect(gateOf(gateStates(editor()), null, 'oath')!.requirements[0].conditions.map((c) => c.unresolved)).toEqual([true, false]);
    expect(ruleStates(editor(), null, [{ all: [courageCondition] }])[0].conditions[0].unresolved).toBe(true);
  });

  it('marks a no-owner Blueprint target broken on a Global Trait’s field: it needs an owner', () => {
    const marks = (condition: Condition, host: ClauseHost) =>
      conditionClauses(input())(condition, { host }).filter((p) => p.broken).map((p) => [p.role, p.text, p.why]);
    expect(marks(conditions.bold, WORLD)).toEqual([['target', 'Bold', 'owner']]);
    expect(marks(conditions.virtues, WORLD)).toEqual([['target', 'Virtues', 'owner']]);
    expect(marks(courageCondition, WORLD)).toEqual([['target', 'Courage', 'owner']]);
    expect(marks({ kind: 'trait', id: 'bold', owner: { kind: 'you' } }, WORLD)).toEqual([]);
    expect(marks(conditions.brave, WORLD)).toEqual([]);
    expect(marks(goldCondition, WORLD)).toEqual([]);
    expect(marks(conditions.bold, BLUEPRINT)).toEqual([]);
  });

  it('marks a Blueprint stat no entity links broken wherever a Condition names an owner for it', () => {
    const lonely: StatCondition = { ...courageCondition, id: 'lonely' };
    const mira = { kind: 'entity', id: 'mira', name: 'Mira' } as const;
    const marks = (condition: Condition, host: ClauseHost) =>
      conditionClauses(input())(condition, { host }).filter((p) => p.broken).map((p) => [p.role, p.text, p.why]);
    expect(marks({ ...lonely, owner: mira }, BLUEPRINT)).toEqual([['target', 'Lonely', 'unlinked']]);
    expect(marks(lonely, { kind: 'entity', id: 'mira', name: 'Mira' })).toEqual([['target', 'Lonely', 'unlinked']]);
    expect(marks(lonely, BLUEPRINT)).toEqual([]);
    expect(marks({ ...courageCondition, owner: mira }, BLUEPRINT)).toEqual([]);
  });

  it('says whether a trait is a Blueprint trait', () => {
    expect(isBlueprintTrait(input(), 'bold')).toBe(true);
    expect(isBlueprintTrait(input(), 'brave')).toBe(false);
    expect(isBlueprintTrait(input(), 'nothing')).toBe(false);
  });
});

describe('a Blueprint target on a Link', () => {
  const mira: ClauseHost = { kind: 'entity', id: 'mira', name: 'Mira' };

  it('reads the entity’s name for the trait and the stat alike', () => {
    expect(read(conditions.bold, mira)).toBe('Mira has Bold');
    expect(read(courageCondition, mira)).toBe("Mira's Courage is at least 5");
  });

  it('reads "you" for the played entity and its name for another, in the lock line', () => {
    const played = gateOf(gateStates(input({ source: 'world', entityId: 'mira' }, 'player')), 'mira', 'gate')!.requirements[0].conditions;
    expect(played.slice(0, 2).map((c) => c.clause)).toEqual(['you have Bold', 'your Courage is at least 5']);
    const other = gateOf(gateStates(input({ source: 'world', entityId: 'mira' }, 'player')), 'wren', 'gate')!.requirements[0].conditions;
    expect(other.slice(0, 2).map((c) => c.clause)).toEqual(['Wren has Bold', "Wren's Courage is at least 5"]);
  });
});

describe('the stat pages on a Blueprint’s own field', () => {
  const pageRows = (host: ClauseHost) => conditionTargets(input(), host).pages.flatMap((p) => {
    const stats = p.options.filter((o) => o.condition.kind === 'stat');
    return stats.length ? [{ heading: p.heading, labels: stats.map((o) => o.label), owner: stats.map((o) => (o.condition.kind === 'stat' ? o.condition.owner : undefined)) }] : [];
  });

  it('offers the Blueprint stats first, each adding a Condition with no owner', () => {
    const [first, ...rest] = pageRows(BLUEPRINT);
    expect(first).toEqual({ heading: 'Blueprints', labels: ['Courage', 'Lonely'], owner: [undefined, undefined] });
    expect(rest.map((p) => p.heading)).toEqual(['Global', 'Persona', 'Mira']);
    expect(rest[2].owner[0]).toMatchObject({ kind: 'entity', id: 'mira' });
  });

  it('offers the Blueprint stats on every other host too, after the global stats, with no owner', () => {
    const requirements = pageRows(WORLD);
    expect(requirements.map((p) => p.heading)).toEqual(['Global', 'Blueprints', 'Persona', 'Mira']);
    expect(requirements[1]).toEqual({ heading: 'Blueprints', labels: ['Courage', 'Lonely'], owner: [undefined, undefined] });
    expect(pageRows({ kind: 'entity', id: 'wren', name: 'Wren' }).map((p) => p.heading)).toEqual(['Global', 'Blueprints', 'Persona', 'Mira']);
  });

  it('counts the Blueprints page as the host’s own only on a Blueprint’s own field', () => {
    const own = (host: ClauseHost) => conditionTargets(input(), host).pages.filter((p) => p.own).map((p) => p.heading);
    expect(own(BLUEPRINT)).toEqual(['Blueprints']);
    expect(own(WORLD)).toEqual(['Global']);
  });
});

describe('the trait and group targets of a Blueprint', () => {
  const targets = (host: ClauseHost = WORLD) => conditionTargets(editor(), host, 'oath');
  const page = (heading: string, kind: 'trait' | 'group') => targets().pages.find((p) => p.heading === heading)?.options
    .filter((o) => o.condition.kind === kind).map((o) => [o.label, o.condition, o.breadcrumb]);

  it('lists a linked trait again on each entity’s page that links it, naming that entity', () => {
    expect(page('Mira', 'trait')).toEqual([
      ['Gate', { kind: 'trait', id: 'gate', owner: { kind: 'entity', id: 'mira', name: 'Mira' } }, ['Mira']],
      ['Bold', { kind: 'trait', id: 'bold', owner: { kind: 'entity', id: 'mira', name: 'Mira' } }, ['Mira']],
    ]);
    expect(page('Wren', 'trait')).toEqual([
      ['Gate', { kind: 'trait', id: 'gate', owner: { kind: 'entity', id: 'wren', name: 'Wren' } }, ['Wren']],
      ['Bold', { kind: 'trait', id: 'bold', owner: { kind: 'entity', id: 'wren', name: 'Wren' } }, ['Wren']],
    ]);
    // The swap list still holds each trait once.
    expect(targets().swapList.filter((o) => o.condition.kind === 'trait').map((o) => o.label).sort()).toEqual(['Bold', 'Brave', 'Gate']);
  });

  it('lists a Blueprint trait and group on Blueprints, and a global one on Global', () => {
    const labels = (heading: string, kind: 'trait' | 'group') => page(heading, kind)?.map(([label, , breadcrumb]) => [label, breadcrumb]);
    expect(labels('Global', 'trait')).toEqual([['Brave', ['Combat']]]);
    expect(new Set(labels('Blueprints', 'trait'))).toEqual(new Set([['Gate', ['Blueprints']], ['Bold', ['Blueprints', 'Virtues']]]));
    expect(labels('Global', 'group')).toEqual([['Combat', ['Global']]]);
    expect(new Set(labels('Blueprints', 'group'))).toEqual(new Set([['Blueprints', ['Global']], ['Virtues', ['Blueprints']]]));
  });
});
