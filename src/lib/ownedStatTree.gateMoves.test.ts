import { describe, expect, it } from 'vitest';
import { everyGateWorld, GATE_READERS, GATE_ROWS, statOf } from '@/test/everyGateWorld';
import { applyOwnedStatDrop, type OwnedStatDrop } from './ownedStatTree';
import type { Condition, Entity, Requirement, Stat, StatGroup, StatLink, Trait, TraitGroup, World } from '@/types';

type Rest = Partial<World>;
interface Fixture extends Rest { stats: Stat[]; statGroups: StatGroup[]; traits: Trait[]; traitGroups: TraitGroup[]; entities: Entity[] }

const blueprints: StatGroup = { id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' };
const group = (id: string): StatGroup => ({ id, name: id, parentId: null });
const entity = (id: string, extra: Partial<Entity> = {}): Entity => ({ id, name: id, ...extra }) as Entity;
const owner = (id: string, stats: Stat[], extra: Partial<Entity> = {}): Entity => entity(id, { stats, ...extra });
const link = (id: string, originalId: string, extra: Partial<StatLink> = {}): StatLink =>
  ({ id, originalId, kind: 'stat', originalName: originalId, groupId: null, ...extra });

const reads = (...conditions: Condition[]): Requirement[] => [{ all: conditions }];
const has = (id: string, ownerId?: string): Condition =>
  ({ kind: 'stat', id, operator: '>', value: 1, unit: 'raw', ...(ownerId && { owner: { kind: 'entity' as const, id: ownerId } }) });

const drop = ({ stats, statGroups, traits, traitGroups, entities, ...rest }: Fixture, activeId: string, overId: string, offset = 24) =>
  applyOwnedStatDrop({ stats, statGroups, traits, traitGroups, entities }, [], activeId, overId, offset, 24, { readerWorld: rest });
const refusal = (out: OwnedStatDrop | null) => (out?.kind === 'refused' ? out.refusal : null);
const readerOf = (out: OwnedStatDrop | null) => {
  const r = refusal(out);
  return r && 'reader' in r && r.reader.kind === 'requires' ? r.reader.trait : r;
};

/** The shared world with `condition` in one Gate, plus `relic` (first in the tree) and two entities to move it
 *  between. The Skill has a user and the Media List rig an item, so both are read by name. */
function sharedWorld(gate: string, condition: Condition, { holderOwns = false } = {}): Fixture {
  // A `RuleWorld` types its lists more loosely than the drops take; the shared world fills them all.
  const world = everyGateWorld(reads(condition), [], gate) as unknown as Fixture;
  return {
    ...world,
    stats: [...(holderOwns ? [] : [statOf('relic')]), ...world.stats],
    entities: [
      ...world.entities.map((e) => (e.id === 'linker' ? { ...e, skills: ['skill'] } : e)),
      owner('holder', [...(holderOwns ? [statOf('relic')] : []), statOf('anchor')]), owner('other', [statOf('anchor2')]),
    ],
    items: [...world.items ?? [], { id: 'rig-item', name: 'rig-item', modifiers: [], equipRequires: [], images: [{ mediaId: 'rig' }] }],
  };
}

describe('each Gate stops a stat that would leave its reader', () => {
  it.each(GATE_ROWS.map((r) => r.gate))('moving into Blueprints: %s', (gate) => {
    const out = drop(sharedWorld(gate, has('relic')), 'relic', 'blueprint-stat');
    expect(refusal(out)).toMatchObject({ reason: 'into-blueprints', name: 'relic' });
    expect(readerOf(out)).toBe(GATE_READERS[gate]);
  });

  it.each(GATE_ROWS.map((r) => r.gate))('moving from the world to an entity: %s', (gate) => {
    const out = drop(sharedWorld(gate, has('relic')), 'relic', 'holder/anchor');
    expect(refusal(out)).toMatchObject({ reason: 'read', name: 'relic', owner: null });
    expect(readerOf(out)).toBe(GATE_READERS[gate]);
  });

  it.each(GATE_ROWS.map((r) => r.gate))('moving between entities: %s', (gate) => {
    const out = drop(sharedWorld(gate, has('relic', 'holder'), { holderOwns: true }), 'holder/relic', 'other/anchor2', 0);
    expect(refusal(out)).toMatchObject({ reason: 'read', name: 'relic', owner: 'holder' });
    expect(readerOf(out)).toBe(GATE_READERS[gate]);
  });

  // A stat on the world's top level answers every reader, so only a move into Blueprints loses one.
  it.each(GATE_ROWS.map((r) => r.gate))('moving from an entity to the world Blueprints: %s', (gate) => {
    const out = drop(sharedWorld(gate, has('relic', 'holder'), { holderOwns: true }), 'holder/relic', 'blueprint-stat');
    expect(refusal(out)).toMatchObject({ reason: 'into-blueprints', name: 'relic' });
    expect(readerOf(out)).toBe(GATE_READERS[gate]);
  });
});

/** `relic` on the world, `holder` and `other` as targets, and whatever `extra` adds. */
const small = (extra: Partial<Fixture> = {}): Fixture => ({
  stats: [statOf('relic')], statGroups: [blueprints], traits: [], traitGroups: [],
  entities: [owner('holder', [statOf('anchor')]), owner('other', [statOf('anchor2')])],
  ...extra,
});
const moveToHolder = (world: Fixture) => drop(world, 'relic', 'holder/anchor');
const skill = { id: 's', name: 'Smite', description: '', target: 'one' as const, rows: [], requires: reads(has('relic')) };
const place = (requires: Requirement[]) => ({ id: 'l', name: 'Gate', enabledWhen: requires });

describe('who reads a Skill', () => {
  const withSkill = (users: string[]) => small({
    skills: [skill],
    entities: ['holder', 'other'].map((id, i) => owner(id, [statOf(i ? 'anchor2' : 'anchor')], { ...(users.includes(id) && { skills: ['s'] }) })),
  });

  it('stops when only one of its two users keeps the stat', () => {
    expect(readerOf(moveToHolder(withSkill(['holder', 'other'])))).toBe('Smite');
  });

  it('lets through a stat moving to the only user', () => {
    expect(moveToHolder(withSkill(['holder']))?.kind).toBe('moved');
  });
});

describe('who reads a Blueprint Gate', () => {
  const linkedBp = (linked: boolean): Fixture => small({
    stats: [statOf('relic'), statOf('keeper', { groupId: 'sbp', enabledWhen: reads(has('relic')) })],
    entities: [owner('holder', [statOf('anchor')]), entity('linker', { ...(linked && { statLinks: [link('l1', 'keeper')] }) })],
  });

  it('stops a move when an entity links the Blueprint', () => {
    expect(readerOf(moveToHolder(linkedBp(true)))).toBe('keeper');
  });

  it('lets through a move when no entity links it', () => {
    expect(moveToHolder(linkedBp(false))?.kind).toBe('moved');
  });

  it('lets through a move when no entity links it and its Condition names the owner', () => {
    const world = small({
      stats: [statOf('keeper', { groupId: 'sbp', enabledWhen: reads(has('relic', 'holder')) })],
      entities: [owner('holder', [statOf('relic'), statOf('anchor')]), owner('other', [statOf('anchor2')])],
    });
    expect(drop(world, 'holder/relic', 'other/anchor2', 0)?.kind).toBe('moved');
  });
});

describe('a move inside Blueprints', () => {
  it('goes through, although an entity links the group that the stat leaves', () => {
    const world = small({
      stats: [statOf('keeper', { groupId: 'vows' }), statOf('root', { groupId: 'sbp' })],
      statGroups: [blueprints, { ...group('vows'), parentId: 'sbp' }],
      entities: [owner('holder', [statOf('anchor')], { statLinks: [link('l1', 'vows', { kind: 'group' })] })],
      locations: [place(reads(has('keeper', 'holder')))],
    });
    const out = drop(world, 'keeper', 'root', 0);
    expect(out?.kind).toBe('moved');
    expect(out?.kind === 'moved' && out.world?.stats.find((s) => s.id === 'keeper')?.groupId).toBe('sbp');
  });
});

describe('a Link dragged to another entity', () => {
  const linked = (extra: Partial<StatLink>, enabledWhen?: Requirement[]): Fixture => small({
    stats: [statOf('keeper', { groupId: 'sbp' })],
    entities: [
      owner('holder', [statOf('anchor')], { statLinks: [link('l1', 'keeper', extra)], ...(enabledWhen && { enabledWhen }) }),
      owner('other', [statOf('anchor2')]),
    ],
  });
  const carry = (world: Fixture) => drop(world, 'holder/l1', 'other/anchor2', 0);

  it('takes its stat with it, so a Condition that loses it stops the drag', () => {
    expect(refusal(carry(linked({}, reads(has('keeper')))))).toMatchObject({ reason: 'read', name: 'keeper', owner: 'holder' });
  });

  it('takes its Override with it', () => {
    const override = { keeper: { enabledWhen: { value: reads(has('keeper', 'holder')), blueprint: [] } } };
    expect(carry(linked({ overrides: override }))?.kind).toBe('moved');
  });
});

describe('a stat group drag', () => {
  it('is refused when a stat inside is read, and names that stat', () => {
    const world = small({
      stats: [statOf('plain', { groupId: 'vows' }), statOf('relic', { groupId: 'vows' })],
      statGroups: [blueprints, group('vows')], locations: [place(reads(has('relic')))],
    });
    expect(refusal(drop(world, 'vows', 'holder/anchor'))).toMatchObject({ reason: 'read', name: 'relic' });
  });
});

describe('moves that go through', () => {
  it('lets a Condition that can still read the stat through', () => {
    const world = small({ entities: [owner('holder', [statOf('anchor')], { enabledWhen: reads(has('relic')) })] });
    expect(moveToHolder(world)?.kind).toBe('moved');
  });

  it('lets an entity stat through to the top level, where every reader finds it', () => {
    const world = small({
      stats: [statOf('root')], locations: [place(reads(has('relic', 'holder')))],
      entities: [owner('holder', [statOf('relic'), statOf('anchor')])],
    });
    expect(drop(world, 'holder/relic', 'root', -48)?.kind).toBe('moved');
  });

  it('lets a Condition that was already broken not stop the move', () => {
    // The Condition asks `other` for a stat that only `holder` has, before the move and after it.
    const world = small({
      stats: [], locations: [place(reads(has('relic', 'other')))],
      entities: [owner('holder', [statOf('relic'), statOf('anchor')]), owner('other', [statOf('anchor2')]), owner('far', [statOf('anchor3')])],
    });
    expect(drop(world, 'holder/relic', 'far/anchor3', 0)?.kind).toBe('moved');
  });

  it('lets a Condition that moves along with the stat not stop the move', () => {
    const world = small({
      stats: [statOf('relic', { groupId: 'vows' }), statOf('sworn', { groupId: 'vows', enabledWhen: reads(has('relic')) })],
      statGroups: [blueprints, group('vows')],
    });
    expect(drop(world, 'vows', 'holder/anchor')?.kind).toBe('moved');
  });

  it("lets the moved stat's own Gate not stop the move", () => {
    const world = small({ stats: [statOf('relic', { enabledWhen: reads(has('relic')) })] });
    expect(moveToHolder(world)?.kind).toBe('moved');
  });
});

describe('an Override for a stat that its Link no longer brings', () => {
  const dormant = { enabledWhen: { value: reads(has('relic')), blueprint: [] } };
  const world = small({
    stats: [statOf('relic'), statOf('kept', { groupId: 'vows' }), statOf('spare', { groupId: 'vows' }), statOf('root', { groupId: 'sbp' })],
    statGroups: [blueprints, { ...group('vows'), parentId: 'sbp' }],
    entities: [owner('holder', [statOf('anchor')]), entity('linker', { statLinks: [link('l1', 'vows', { kind: 'group', overrides: { kept: dormant } })] })],
  });

  it('stops no move once the stat leaves the linked group, and stays stored', () => {
    expect(readerOf(moveToHolder(world))).toBe("linker's kept");
    const left = drop(world, 'kept', 'root', 0);
    if (left?.kind !== 'moved' || !left.world) throw new Error('expected the first move');
    const after = { ...world, stats: left.world.stats, statGroups: left.world.groups };
    expect(after.stats.find((s) => s.id === 'kept')?.groupId).toBe('sbp');
    expect(moveToHolder(after)?.kind).toBe('moved');
    expect(after.entities[1].statLinks![0].overrides).toEqual({ kept: dormant });
  });
});
