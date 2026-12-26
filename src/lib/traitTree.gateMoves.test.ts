import { describe, expect, it } from 'vitest';
import { everyGateWorld, GATE_READERS, GATE_ROWS } from '@/test/everyGateWorld';
import { boxScripts } from '@/test/scriptFixtures';
import { applyOwnedTraitDrop, type OwnedTraitDrop } from './traitTree';
import type { Condition, Entity, ModifierRow, Requirement, Trait, TraitGroup, TraitLink, World } from '@/types';

type Rest = Partial<World>;
interface Fixture extends Rest { traits: Trait[]; traitGroups: TraitGroup[]; entities: Entity[] }

const trait = (id: string, groupId: string | null = null, extra: Partial<Trait> = {}): Trait =>
  ({ id, name: id, modifiers: [], groupId, ...extra });
const group = (id: string, parentId: string | null = null, extra: Partial<TraitGroup> = {}): TraitGroup =>
  ({ id, name: id, parentId, ...extra });
const blueprints = group('bp', null, { name: 'Blueprints', system: 'blueprints' });
const entity = (id: string, extra: Partial<Entity> = {}): Entity =>
  ({ id, name: id, ...extra }) as Entity;
const link = (id: string, originalId: string): TraitLink =>
  ({ id, originalId, kind: 'trait', originalName: originalId, groupId: null });

const reads = (...conditions: Condition[]): Requirement[] => [{ all: conditions }];
const has = (id: string, owner?: string): Condition =>
  ({ kind: 'trait', id, ...(owner && { owner: { kind: 'entity' as const, id: owner } }) });
const hasFrom = (id: string, owner?: string): Condition =>
  ({ kind: 'group', id, ...(owner && { owner: { kind: 'entity' as const, id: owner } }) });
const grant = (skillId: string): ModifierRow => ({ id: 'grant', kind: 'skill', skillId }) as ModifierRow;

const drop = ({ traits, traitGroups, entities, ...rest }: Fixture, activeId: string, overId: string, offset = 24) =>
  applyOwnedTraitDrop({ traits, traitGroups }, entities, [], activeId, overId, offset, 24, { readerWorld: rest });
const refusal = (out: OwnedTraitDrop | null) => (out?.kind === 'refused' ? out.refusal : null);
const readerOf = (out: OwnedTraitDrop | null) => {
  const r = refusal(out);
  return r && 'reader' in r && r.reader.kind === 'requires' ? r.reader.trait : r;
};

/**
 * The shared world with `condition` in one Gate, plus `relic` (first in the tree, so it can drop onto anything) and
 * two entities to move it between. The Skill has a user and the Media List rig an item, so both are read by name.
 */
function sharedWorld(gate: string, condition: Condition, extra: { holderOwns?: boolean } = {}): Fixture {
  // A `RuleWorld` types its lists more loosely than the drops take; the shared world fills them all.
  const world = everyGateWorld(reads(condition), [], gate) as unknown as Fixture;
  const relic = trait('relic');
  const holder = extra.holderOwns
    ? entity('holder', { traits: [trait('relic', 'vows'), trait('anchor')], traitGroups: [group('vows', null, { name: 'Vows' })] })
    : entity('holder', { traits: [trait('anchor')] });
  return {
    ...world,
    traits: [extra.holderOwns ? trait('root') : relic, ...world.traits],
    entities: [
      ...world.entities.map((e) => (e.id === 'linker' ? { ...e, skills: ['skill'] } : e)),
      holder, entity('other', { traits: [trait('anchor2')] }),
    ],
    items: [...world.items ?? [], { id: 'rig-item', name: 'rig-item', modifiers: [], equipRequires: [], images: [{ mediaId: 'rig' }] }],
  };
}

describe('each Gate stops a trait that would leave its reader', () => {
  it.each(GATE_ROWS.map((r) => r.gate))('moving into Blueprints: %s', (gate) => {
    const out = drop(sharedWorld(gate, has('relic')), 'relic', 'blueprint-trait');
    expect(readerOf(out)).toBe(GATE_READERS[gate]);
    expect(refusal(out)?.reason).toBe('into-blueprints');
  });

  it.each(GATE_ROWS.map((r) => r.gate))('moving from the world to an entity: %s', (gate) => {
    const out = drop(sharedWorld(gate, has('relic')), 'relic', 'anchor');
    expect(refusal(out)).toMatchObject({ reason: 'owner-move', name: 'relic', owner: null });
    expect(readerOf(out)).toBe(GATE_READERS[gate]);
  });

  it.each(GATE_ROWS.map((r) => r.gate))('moving between entities: %s', (gate) => {
    const out = drop(sharedWorld(gate, has('relic', 'holder'), { holderOwns: true }), 'relic', 'anchor2', 0);
    expect(refusal(out)).toMatchObject({ reason: 'owner-move', name: 'relic', owner: 'holder' });
    expect(readerOf(out)).toBe(GATE_READERS[gate]);
  });

  it.each(GATE_ROWS.map((r) => r.gate))('moving from an entity to the world, out of its group: %s', (gate) => {
    const out = drop(sharedWorld(gate, hasFrom('vows', 'holder'), { holderOwns: true }), 'relic', 'root', -48);
    expect(refusal(out)).toMatchObject({ reason: 'owner-move', name: 'relic', owner: 'holder', reader: { group: 'Vows' } });
    expect(readerOf(out)).toBe(GATE_READERS[gate]);
  });
});

/** `relic` on the world, `holder` and `other` as targets, and whatever `extra` adds. */
const small = (extra: Partial<Fixture> = {}): Fixture => ({
  traits: [trait('relic')], traitGroups: [blueprints],
  entities: [entity('holder', { traits: [trait('anchor')] }), entity('other', { traits: [trait('anchor2')] })],
  ...extra,
});
const skill = (requires: Requirement[]) => ({ id: 's', name: 'Smite', description: '', target: 'one' as const, rows: [], requires });
const place = (requires: Requirement[]) => ({ id: 'l', name: 'Gate', enabledWhen: requires });
const withSkill = (users: string[], extra: Partial<Fixture> = {}) => small({
  skills: [skill(reads(has('relic')))],
  entities: [
    entity('holder', { traits: [trait('anchor')], ...(users.includes('holder') && { skills: ['s'] }) }),
    entity('other', { traits: [trait('anchor2')], ...(users.includes('other') && { skills: ['s'] }) }),
  ],
  ...extra,
});
const moveToHolder = (world: Fixture) => drop(world, 'relic', 'anchor');

describe('who reads a Skill', () => {
  it('stops when only one of its two users keeps the trait', () => {
    expect(readerOf(moveToHolder(withSkill(['holder', 'other'])))).toBe('Smite');
  });

  it('lets through a trait moving to the only user', () => {
    expect(moveToHolder(withSkill(['holder']))?.kind).toBe('moved');
  });

  it('lets through a move when nobody can get the Skill and someone can still read the trait', () => {
    expect(moveToHolder(withSkill([]))?.kind).toBe('moved');
  });

  // `relic` and the trait that grants the Skill sit in `Pack` on the holder, and move together.
  const packed = (): Fixture => small({
    traits: [], skills: [skill(reads(has('relic', undefined)))],
    entities: [
      entity('holder', {
        traits: [trait('relic', 'pack'), trait('oath', 'pack', { modifiers: [grant('s')] }), trait('anchor')],
        traitGroups: [group('pack', null, { name: 'Pack' })],
      }),
      entity('other', { traits: [trait('anchor2')] }),
    ],
  });

  it('lets through a group that takes both the granting trait and the required trait to another entity', () => {
    expect(drop(packed(), 'pack', 'anchor2', 0)?.kind).toBe('moved');
  });

  it('stops a group that takes both into Blueprints with no Link', () => {
    const world = packed();
    const lists = { ...world, traits: [trait('root'), trait('keep', 'bp')] };
    expect(refusal(drop(lists, 'pack', 'keep'))).toMatchObject({ reason: 'into-blueprints', name: 'relic' });
  });
});

describe('who reads a Blueprint Gate', () => {
  const linkedBp = (linkers: boolean): Fixture => small({
    traits: [trait('relic'), trait('keeper', 'bp', { requires: reads(has('relic')) })],
    entities: [
      entity('holder', { traits: [trait('anchor')] }),
      entity('linker', { ...(linkers && { traitLinks: [link('l1', 'keeper')] }) }),
    ],
  });

  it('stops a move when an entity links the Blueprint', () => {
    expect(readerOf(moveToHolder(linkedBp(true)))).toBe('keeper');
  });

  it('lets through a move when no entity links it', () => {
    expect(moveToHolder(linkedBp(false))?.kind).toBe('moved');
  });

  it('says a Blueprint trait in a linked group stays in Blueprints, when it may not move to an entity', () => {
    const world = small({
      traits: [trait('relic', 'kit')], traitGroups: [blueprints, group('kit', 'bp', { name: 'Kit' })],
      entities: [
        entity('holder', { traits: [trait('anchor')] }),
        entity('cara', { traitLinks: [{ ...link('l1', 'kit'), kind: 'group' }], enabledWhen: reads(has('relic')) }),
      ],
    });
    const out = applyOwnedTraitDrop(world, world.entities, [], 'relic', 'anchor', 24, 24, { createLinks: false });
    expect(refusal(out)).toMatchObject({ reason: 'owner-move', name: 'relic', fromBlueprints: true });
  });

  it('judges a Link dragged to another entity as a move of its traits', () => {
    const world = small({
      traits: [trait('keeper', 'bp')],
      entities: [
        entity('holder', { traits: [trait('anchor')], enabledWhen: reads(has('keeper')), traitLinks: [link('l1', 'keeper')] }),
        entity('other', { traits: [trait('anchor2')] }),
      ],
    });
    expect(refusal(drop(world, 'l1', 'anchor2', 0))).toMatchObject({ reason: 'owner-move', name: 'keeper', owner: 'holder' });
  });
});

describe('a Link dragged to another entity', () => {
  /** `holder` links the Blueprint group Kit (`a`, `b`), and so does `cara`. */
  const kit = (from: TraitLink, cara: TraitLink, a: Partial<Trait> = {}): Fixture => small({
    traits: [trait('a', 'kit', a), trait('b', 'kit')], traitGroups: [blueprints, group('kit', 'bp', { name: 'Kit' })],
    entities: [
      entity('holder', { traits: [trait('anchor')], traitLinks: [from] }),
      entity('other', { traits: [trait('anchor2')] }),
      entity('cara', { traitLinks: [cara] }),
    ],
  });
  const kitLink = (id: string, requires?: Requirement[]): TraitLink => ({
    ...link(id, 'kit'), kind: 'group', ...(requires && { overrides: { a: { requires: { value: requires, blueprint: [] } } } }),
  });
  const carry = (world: Fixture) => drop(world, 'mine', 'anchor2', 0);

  it("stops when another entity's Override still asks for a trait the old owner loses", () => {
    const world = kit(kitLink('mine'), kitLink('hers', reads(has('b', 'holder'))));
    expect(readerOf(carry(world))).toBe("cara's a");
  });

  it("stops when the Blueprint's own Gate still asks for it", () => {
    const world = kit(kitLink('mine'), kitLink('hers'), { requires: reads(has('b', 'holder')) });
    expect(readerOf(carry(world))).toBe('a');
  });

  it('lets the Override on the dragged Link go with it', () => {
    expect(carry(kit(kitLink('mine', reads(has('b', 'holder'))), kitLink('hers')))?.kind).toBe('moved');
  });

  it("stops when the Link takes the last trait out of the entity's own group", () => {
    const world = small({
      traits: [trait('keeper', 'bp')],
      entities: [
        entity('holder', {
          traits: [trait('anchor')], traitGroups: [group('vows', null, { name: 'Vows' })],
          traitLinks: [{ ...link('l1', 'keeper'), groupId: 'vows' }], enabledWhen: reads(hasFrom('vows')),
        }),
        entity('other', { traits: [trait('anchor2')] }),
      ],
    });
    expect(refusal(drop(world, 'l1', 'anchor2', 0))).toMatchObject({ reason: 'owner-move', reader: { group: 'Vows' } });
  });
});

describe('a group and the last trait in it', () => {
  const vows = (readerCondition: Condition): Fixture => small({
    traits: [trait('relic', 'vows')], traitGroups: [blueprints, group('vows', null, { name: 'Vows' })],
    locations: [place(reads(readerCondition))],
  });

  it('refuses the last trait leaving a group a Condition reads, naming the group', () => {
    expect(refusal(drop(vows(hasFrom('vows')), 'relic', 'anchor'))).toEqual({
      reason: 'owner-move', name: 'relic', item: 'trait', owner: null, reader: { kind: 'requires', trait: 'Gate', group: 'Vows' },
    });
  });

  it('refuses a group drag when something inside it is read, naming that trait', () => {
    const out = drop(vows(has('relic')), 'vows', 'anchor');
    expect(refusal(out)).toMatchObject({ reason: 'owner-move', name: 'relic', item: 'trait' });
  });

  it('names a moved group that a Condition reads', () => {
    expect(refusal(drop(vows(hasFrom('vows')), 'vows', 'anchor'))).toMatchObject({ name: 'Vows', item: 'group' });
  });
});

describe('moves that go through', () => {
  it('lets a Condition that can still read the trait through', () => {
    const world = small({ entities: [entity('holder', { traits: [trait('anchor')], enabledWhen: reads(has('relic')) })] });
    expect(moveToHolder(world)?.kind).toBe('moved');
  });

  it('lets a Condition that was already broken not stop the move', () => {
    // The Condition asks `other` for a trait that only `holder` has, before the move and after it.
    const world = small({
      traits: [],
      locations: [place(reads(has('relic', 'other')))],
      entities: [
        entity('holder', { traits: [trait('relic'), trait('anchor')] }),
        entity('other', { traits: [trait('anchor2')] }),
        entity('far', { traits: [trait('anchor3')] }),
      ],
    });
    expect(drop(world, 'relic', 'anchor3', 0)?.kind).toBe('moved');
  });

  it('lets a Condition that moves along with the trait not stop the move', () => {
    const world = small({
      traits: [trait('relic', 'vows'), trait('sworn', 'vows', { requires: reads(has('relic')) })],
      traitGroups: [blueprints, group('vows')],
    });
    expect(drop(world, 'vows', 'anchor')?.kind).toBe('moved');
  });

  it("lets the moved trait's own Gate not stop the move", () => {
    const world = small({ traits: [trait('relic', null, { requires: reads(has('relic')) })] });
    expect(moveToHolder(world)?.kind).toBe('moved');
  });

  it('lets a trait into a Blueprint group the reader links', () => {
    const world = small({
      traits: [trait('relic'), trait('kept', 'kit')], traitGroups: [blueprints, group('kit', 'bp')],
      entities: [entity('holder', { traits: [trait('anchor')], enabledWhen: reads(has('relic')), traitLinks: [{ ...link('l1', 'kit'), kind: 'group' }] })],
    });
    expect(drop(world, 'relic', 'kept')?.kind).toBe('moved');
  });
});

describe('a Layered Image', () => {
  const rig = (used: 'nothing' | 'item'): Fixture => small({
    // The drop reads only the Media List of the overview.
    worldOverview: {
      mediaList: { rig: { id: 'rig', name: 'Armor', kind: 'layered', layers: [{ id: 'a', name: 'A', variants: [{ data: 'x', requires: reads(has('relic')) }] }] } },
    } as unknown as World['worldOverview'],
    items: used === 'item' ? [{ id: 'i', name: 'i', modifiers: [], equipRequires: [], images: [{ mediaId: 'rig' }] }] : [],
  });

  it('counts a loss only when nobody can read the trait, when nothing uses it', () => {
    expect(moveToHolder(rig('nothing'))?.kind).toBe('moved');
  });

  it('judges each owner when an item uses it', () => {
    expect(readerOf(moveToHolder(rig('item')))).toBe('Armor');
  });
});

describe('stat code', () => {
  const stats = [{
    id: 'm', name: 'mood', type: 'number' as const, description: '', min: 0, max: 100, regen: 0, descriptors: [],
    scripts: boxScripts({ after: 'return traits.relic ? 1 : 0;' }),
  }];

  it('does not stop a move between owners', () => {
    expect(moveToHolder(small({ stats }))?.kind).toBe('moved');
  });
});

describe('an Override for a trait that its Link no longer brings', () => {
  const dormant = { requires: { value: reads(has('relic')), blueprint: [] } };
  const linker = entity('linker', { traitLinks: [{ ...link('l1', 'kit'), kind: 'group', overrides: { kept: dormant } }] });
  const world = small({
    traits: [trait('relic'), trait('kept', 'kit'), trait('spare', 'kit'), trait('loose', 'bp')],
    traitGroups: [blueprints, group('kit', 'bp')],
    entities: [entity('holder', { traits: [trait('anchor')] }), linker],
  });

  it('stops no move once the trait leaves the linked group, and stays stored', () => {
    expect(readerOf(moveToHolder(world))).toBe("linker's kept");
    const left = drop(world, 'kept', 'loose', 0);
    if (left?.kind !== 'moved' || !left.world) throw new Error('expected the first move');
    const after = { ...world, traits: left.world.traits, traitGroups: left.world.groups };
    expect(after.traits.find((t) => t.id === 'kept')?.groupId).toBe('bp');
    expect(moveToHolder(after)?.kind).toBe('moved');
    expect(after.entities[1].traitLinks![0].overrides).toEqual({ kept: dormant });
  });
});
