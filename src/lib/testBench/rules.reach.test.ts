// World Doctor's report of a trait or trait group that no reader of a Condition can have.
import { describe, expect, it } from 'vitest';
import { everyGateWorld, GATE_ROWS, statOf, type GateRow } from '@/test/everyGateWorld';
import { mediaItemId, MAP_PARENT } from '@/lib/mediaIndex';
import type { Condition, Entity, Item, Requirement, Skill, Trait, TraitLink } from '@/types';
import { runRules, type Finding, type RuleWorld } from './rules';

const MISSING = [
  'trait-requirement-unresolved', 'entity-gate-missing-target', 'stat-gate-missing-target', 'location-gate-missing-target',
  'skill-requirement-missing-target', 'equip-requirement-missing-target', 'image-rule-missing-target', 'layered-rule-missing-target',
];
/** The rules that also report a trait's Gate. */
const TRAIT_RULES = [...MISSING, 'trait-requirement-never-unlockable', 'trait-requirement-row-never-holds', 'trait-requirement-global-same-owner'];
const TRAIT_ROWS: readonly string[] = ['a world trait', 'an own trait', 'a trait Link override'];

const found = (world: RuleWorld, rules: readonly string[] = MISSING): Finding[] => runRules(world).filter((f) => rules.includes(f.ruleId));
const messages = (world: RuleWorld, rules?: readonly string[]) => found(world, rules).map((f) => f.message);
const one = (...conditions: Condition[]): Requirement[] => [{ all: conditions }];
const has = (id: string, extra: Partial<Condition> = {}) => ({ kind: 'trait', id, ...extra }) as Condition;
const trait = (id: string, extra: Partial<Trait> = {}): Trait => ({ id, name: id, modifiers: [], ...extra });

/** The shared world with a Blueprint trait nothing links and a trait any Gate can hold. */
function shared(requires: Requirement[]): RuleWorld {
  const world = everyGateWorld(requires);
  world.traits.push(trait('orphan', { groupId: 'bp' }), trait('open'));
  return world;
}

/** The finding rule each row takes, by the record its Gate sits on. */
const ruleOf = ({ gate, image }: GateRow): string => {
  if (gate.includes('Layer')) return 'layered-rule-missing-target';
  if (image) return 'image-rule-missing-target';
  if (gate === 'a world stat') return 'stat-gate-missing-target';
  if (gate === 'a Skill') return 'skill-requirement-missing-target';
  if (gate.startsWith('a location')) return 'location-gate-missing-target';
  if (gate.startsWith('an item')) return 'equip-requirement-missing-target';
  return 'entity-gate-missing-target';
};
const rowsOn = (item: string) => GATE_ROWS.filter((row) => row.item === item);
const onItem = (findings: Finding[], item: string) => findings.filter((f) => f.items[0].id === item);
const OTHER_ROWS = GATE_ROWS.filter((row) => !TRAIT_ROWS.includes(row.gate));
const HELD_ROWS = GATE_ROWS.filter((row) => TRAIT_ROWS.includes(row.gate));

describe('a trait out of reach, in every Gate', () => {
  const findings = found(shared(one(has('orphan'))), TRAIT_RULES);

  it.each(OTHER_ROWS)('reports $gate on its record', (row) => {
    const mine = onItem(findings, row.item);
    expect(mine.map((f) => f.ruleId).sort()).toEqual(rowsOn(row.item).map(ruleOf).sort());
    for (const finding of mine) expect(finding.message).toContain('doesn’t have');
    for (const finding of mine) expect(finding.section).toBe(row.section);
  });

  it.each(HELD_ROWS)('gives $gate one finding, from the rule that says its trait never unlocks', ({ item }) => {
    expect(onItem(findings, item).map((f) => f.ruleId)).toEqual(['trait-requirement-never-unlockable']);
  });

  it.each(HELD_ROWS)('reports $gate for a Not Condition, which always holds', ({ item }) => {
    const mine = onItem(found(shared(one(has('orphan', { not: true }))), TRAIT_RULES), item);
    expect(mine.map((f) => f.ruleId)).toEqual(['trait-requirement-unresolved']);
    expect(mine[0].message).toMatch(/doesn’t have, so it always holds$/);
  });

  it.each(HELD_ROWS)('gives $gate one finding for a dead Requirement beside a good one', ({ item }) => {
    const mine = onItem(found(shared([...one(has('orphan')), ...one(has('open'))]), TRAIT_RULES), item);
    expect(mine).toHaveLength(1);
    expect(mine[0].message).toContain('orphan');
  });
});

const person = (id: string, extra: Partial<Entity> = {}): Entity => ({
  id, name: id, locations: ['start'], playerDescription: 'A keeper.', aiDescription: 'Keeps the lamps.', ...extra,
});
const link = (id: string, originalId: string, kind: 'trait' | 'group' = 'trait'): TraitLink => ({ id, originalId, kind, originalName: originalId, groupId: null });
const skill = (requires: Requirement[]): Skill => ({ id: 'smite', name: 'Smite', description: '', target: 'one', rows: [], requires });
/** A grant of the Skill, on a trait, item or Effect. */
const grant = { kind: 'skill', skillId: 'smite' } as Item['modifiers'][number];

const bare = (extra: Partial<RuleWorld>): RuleWorld => ({
  ...everyGateWorld([]), worldOverview: { ...everyGateWorld([]).worldOverview, mapBackground: undefined, mediaList: {} },
  traits: [], traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }], stats: [], statGroups: [],
  entities: [], locations: [{ id: 'start', name: 'start', isStarting: true }], items: [], skills: [], ...extra,
});
const paladin = trait('paladin', { name: 'Paladin' });
const gated = (requires: Requirement[], name = 'mira') => person(name, { enabledWhen: requires });

describe('who reads a Condition', () => {
  const holder = person('albus', { traits: [paladin] });
  const reports = (world: RuleWorld) => found(world).map((f) => f.items[0].id);

  it('is quiet when a Link brings the trait', () => {
    const world = bare({ traits: [trait('paladin', { groupId: 'bp' })], entities: [person('mira', { traitLinks: [link('l', 'paladin')], enabledWhen: one(has('paladin')) })] });
    expect(reports(world)).toEqual([]);
  });

  it('is quiet for an entity that reads a world trait', () => {
    expect(reports(bare({ traits: [paladin], entities: [gated(one(has('paladin')))] }))).toEqual([]);
  });

  it('reports a Skill no user of which has the trait, and is quiet when one has it', () => {
    const users = (...entities: Entity[]) => bare({ skills: [skill(one(has('paladin')))], entities });
    const mira = person('mira', { skills: ['smite'] });
    expect(reports(users(mira, holder))).toEqual(['smite']);
    expect(reports(users(mira, { ...holder, skills: ['smite'] }))).toEqual([]);
  });

  it('counts an entity whose trait grants the Skill', () => {
    const world = bare({ skills: [skill(one(has('paladin')))], entities: [person('mira', { traits: [trait('g', { modifiers: [grant] })] }), holder] });
    expect(reports(world)).toEqual(['smite']);
  });

  it('counts the player when a world trait grants the Skill', () => {
    const world = bare({ traits: [trait('g', { modifiers: [grant] })], skills: [skill(one(has('paladin')))], entities: [holder] });
    expect(reports(world)).toEqual(['smite']);
  });

  it('counts everyone when an item grants the Skill', () => {
    const world = bare({
      skills: [skill(one(has('paladin')))], entities: [person('mira', { skills: ['smite'] }), holder],
      items: [{ id: 'i', name: 'i', modifiers: [grant], equipRequires: [] }],
    });
    expect(reports(world)).toEqual([]);
  });

  it('counts everyone when nobody can get the Skill', () => {
    expect(reports(bare({ skills: [skill(one(has('paladin')))], entities: [person('mira'), holder] }))).toEqual([]);
  });

  it('reads a stat on a Skill from its users too', () => {
    const world = bare({
      skills: [skill(one({ kind: 'stat', id: 'fury', operator: '>', value: 1, unit: 'raw' }))],
      entities: [person('mira', { skills: ['smite'] }), person('albus', { stats: [statOf('fury')] })],
    });
    expect(found(world).map((f) => f.ruleId)).toEqual(['skill-requirement-missing-target']);
  });

  it('is quiet for "You" when a playable character has the trait, and reports when none does', () => {
    const you = one(has('paladin', { owner: { kind: 'you' } }));
    const world = (playable: boolean) => bare({ entities: [gated(you), person('albus', { traits: [paladin], persona: playable }), person('cass', { persona: true })] });
    expect(reports(world(true))).toEqual([]);
    expect(reports(world(false))).toEqual(['mira']);
  });
});

describe("a Blueprint's Gate", () => {
  const gateTrait = (requires: Requirement[]) => trait('smite', { name: 'Smite', groupId: 'bp', requires: requires });
  const linker = (id: string, extra: Partial<Entity> = {}) => person(id, { traitLinks: [link(`l-${id}`, 'smite')], ...extra });
  const world = (requires: Requirement[], entities: Entity[]) => bare({ traits: [gateTrait(requires), trait('paladin', { name: 'Paladin', groupId: 'bp' })], entities });
  const unheld = (w: RuleWorld) => found(w).map((f) => f.items[0].id);
  const orNot = [{ all: [has('paladin', { not: true })] }];

  it('gives no report when no entity links it', () => {
    expect(found(world(orNot, []), TRAIT_RULES)).toEqual([]);
  });

  it('reports each linking entity that cannot read it, on its Link', () => {
    expect(unheld(world(orNot, [linker('mira'), linker('albus', { traits: [paladin] })]))).toEqual(['l-mira']);
  });

  it('reports a Condition that names its owner once, on the Blueprint', () => {
    const named = [{ all: [has('paladin', { not: true, owner: { kind: 'entity', id: 'cass' } })] }];
    expect(unheld(world(named, [linker('mira'), linker('albus'), person('cass')]))).toEqual(['smite']);
  });

  const cass = { kind: 'entity' as const, id: 'cass' };
  const namedNot = has('paladin', { not: true, owner: cass });

  it('reports a named Condition once when every Override keeps it', () => {
    const keeps = (id: string) => person(id, { traitLinks: [{ ...link(`l-${id}`, 'smite'), overrides: { smite: { requires: { value: one(namedNot), blueprint: one(namedNot) } } } }] });
    expect(unheld(world(one(namedNot), [keeps('mira'), keeps('albus'), person('cass')]))).toEqual(['smite']);
  });

  it('reports a named Condition once on a linked trait outside Blueprints', () => {
    const w = bare({
      traits: [trait('smite', { requires: one(namedNot) })], traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'open', name: 'open', parentId: null }],
      entities: [linker('mira'), person('cass')],
    });
    w.traits.push(trait('paladin', { name: 'Paladin', groupId: 'bp' }));
    expect(unheld(w)).toEqual(['smite']);
  });

  it('reports a named Condition on a Blueprint stat once when one Override keeps it', () => {
    const statLink = (id: string) => ({ id: `s-${id}`, originalId: 'fury', kind: 'stat' as const, originalName: 'fury', groupId: null });
    const w = bare({
      traits: [trait('paladin', { name: 'Paladin', groupId: 'bp' })],
      stats: [statOf('fury', { groupId: 'sbp', enabledWhen: one(has('paladin', { owner: cass })) })],
      statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      entities: [
        person('mira', { statLinks: [{ ...statLink('mira'), overrides: { fury: { enabledWhen: { value: one(has('paladin', { owner: cass })), blueprint: one(has('paladin', { owner: cass })) } } } }] }),
        person('albus', { statLinks: [statLink('albus')] }), person('cass'),
      ],
    });
    expect(unheld(w)).toEqual(['fury']);
  });

  it('judges a Blueprint stat for each linking entity', () => {
    const w = bare({
      traits: [trait('paladin', { name: 'Paladin', groupId: 'bp' })],
      stats: [statOf('fury', { groupId: 'sbp', enabledWhen: one(has('paladin')) })],
      statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      entities: [
        person('mira', { statLinks: [{ id: 's-mira', originalId: 'fury', kind: 'stat', originalName: 'fury', groupId: null }] }),
        person('albus', { traits: [paladin], statLinks: [{ id: 's-albus', originalId: 'fury', kind: 'stat', originalName: 'fury', groupId: null }] }),
      ],
    });
    expect(unheld(w)).toEqual(['mira']);
  });
});

describe('a Layered Image', () => {
  const rig = (requires: Requirement[]) => ({ id: 'rig', name: 'Portrait', kind: 'layered' as const, layers: [{ id: 'face', name: 'Face', variants: [{ mediaId: 'pic', requires }] }] });
  const mediaList = (requires: Requirement[]) => ({ pic: { id: 'pic', name: 'Calm', kind: 'image' as const, data: 'data:image/webp;base64,AA' }, rig: rig(requires) });
  const world = (requires: Requirement[], extra: Partial<RuleWorld>) => {
    const base = bare(extra);
    return { ...base, worldOverview: { ...base.worldOverview, mediaList: mediaList(requires) } };
  };
  const uses = (id: string, extra: Partial<Entity> = {}) => person(id, { images: [{ mediaId: 'rig' }], ...extra });
  const holder = person('albus', { traits: [paladin] });

  it('is judged for each entity that uses it, and names the one that cannot read it', () => {
    const w = world(one(has('paladin')), { entities: [uses('mira'), uses('cass', { traits: [paladin] }), holder] });
    expect(messages(w)).toEqual(['“Portrait · Face”, “Calm” requires “mira has Paladin”, something that “mira” doesn’t have']);
  });

  const atStart = { locations: [{ id: 'start', name: 'start', isStarting: true, images: [{ mediaId: 'rig' }] }] };
  const APPROVED = /^“Portrait · Face”, “Calm” requires .+, which names a trait its owner doesn’t have$/;

  it('says its readers lack the trait for a named Condition with no one entity', () => {
    const w = world(one(has('paladin', { owner: { kind: 'entity', id: 'mira' } })), { entities: [person('mira'), holder], ...atStart });
    expect(messages(w)).toEqual([expect.stringMatching(APPROVED)]);
  });

  it('reports "You" once, and blames no entity that uses it', () => {
    const w = world(one(has('paladin', { owner: { kind: 'you' } })), { entities: [uses('mira'), uses('cass'), holder, person('pc', { persona: true })] });
    expect(messages(w)).toEqual([expect.stringMatching(APPROVED)]);
  });

  it('says its readers lack the trait when no one entity uses it', () => {
    const w = world(one(has('paladin')), { entities: [holder], locations: [{ id: 'start', name: 'start', isStarting: true, images: [{ mediaId: 'rig' }] }] });
    expect(messages(w)).toEqual([expect.stringMatching(/^“Portrait · Face”, “Calm” requires .+, which names a trait its owner doesn’t have$/)]);
  });
});

describe('the report text', () => {
  const world = (requires: Requirement[]) => bare({
    traits: [trait('paladin', { name: 'Paladin', groupId: 'bp' }), trait('open', { name: 'Open' })],
    traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'class', name: 'Class', parentId: 'bp' }],
    entities: [gated(requires)],
  });
  const paladinIn = has('paladin');
  const classIn: Condition = { kind: 'group', id: 'class' };

  it.each([
    ['a trait', one(paladinIn), '“mira”, Enabled requires “mira has Paladin”, which names a trait its owner doesn’t have'],
    ['a group with no trait', one(classIn), '“mira”, Enabled requires “mira has a trait in Class”, which names a group its owner has no trait from'],
    ['a Not Condition', one(has('paladin', { not: true })), expect.stringMatching(/which names a trait its owner doesn’t have, so it always holds$/)],
    ['beside other Conditions', one(paladinIn, has('open')), expect.stringMatching(/which names a trait its owner doesn’t have, so “.+” never holds$/)],
  ])('words %s', (_, requires, message) => {
    expect(messages(world(requires))).toEqual([message]);
  });

  it('reports a world group with no trait in it', () => {
    const empty = { ...world(one({ kind: 'group', id: 'empty' })), traitGroups: [{ id: 'empty', name: 'Class', parentId: null }] };
    expect(found(empty).map((f) => f.items[0].id)).toEqual(['mira']);
  });

  it('gives one finding per broken Condition', () => {
    expect(messages(world([...one(paladinIn), ...one(classIn)]))).toHaveLength(2);
  });

  it('opens the Map Background image', () => {
    const base = world([]);
    base.entities = [person('albus', { traits: [paladin] })];
    base.worldOverview = { ...base.worldOverview, mapBackground: { images: [{ data: 'data:image/webp;base64,AA', requires: one(paladinIn) }], frame: { x: 0, y: 0, width: 1, height: 1 }, opacity: 1 } };
    expect(found(base).map((f) => f.items[0].id)).toEqual([mediaItemId(MAP_PARENT, 'image:0')]);
  });
});
