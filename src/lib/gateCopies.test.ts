import { describe, expect, it } from 'vitest';
import { conditionsByGate, ENTITY_GATES, everyGateWorld, oneOfEach, statOf } from '@/test/everyGateWorld';
import { duplicateEntityNode } from './entityGroupTree';
import { mapAllGates, mapOverviewGates, worldGates } from './gates';
import { remintOwnedTraits } from './ownedTraits';
import { addStatLink, detachStatLink } from './statLinks';
import { detachLink, removeBlueprints } from './traitLinks';
import { SELF_ENTITY } from './portableTraits';
import type { Condition, Entity, Requirement, Trait } from '@/types';

const you = { kind: 'you' } as const;
const entityOwner = (id: string) => ({ kind: 'entity', id, name: id }) as const;
const traitCondition = (id: string, owner?: Extract<Condition, { kind: 'trait' }>['owner']): Condition =>
  ({ kind: 'trait', id, ...(owner && { owner }) });
const statCondition = (id: string, owner: Extract<Condition, { kind: 'trait' }>['owner']): Condition =>
  ({ kind: 'stat', id, owner, operator: '>', value: 1, unit: 'raw' });
const gate = (...all: Condition[]): Requirement[] => [{ all }];

const duplicate = (entity: Entity) => {
  const next = duplicateEntityNode([], [entity], entity.id);
  return next.entities.find((e) => e.id === next.newId)!;
};

describe('Duplicate', () => {
  const requires = gate(
    traitCondition('own-trait'), traitCondition('own-trait', entityOwner('all')), statCondition('own-stat', entityOwner('all')),
  );
  const source = oneOfEach(requires, requires);
  const copy = duplicate(source);
  const id = copy.traits![0].id;
  const owner = { kind: 'entity', id: copy.id, name: copy.name } as const;
  const expected = [traitCondition(id), traitCondition(id, owner), statCondition('own-stat', owner)];

  it.each(ENTITY_GATES)('reads the copy in %s', (path) => {
    expect(conditionsByGate(copy)[path]).toEqual(expected);
  });

  it('keeps no old trait id, a stored Blueprint value included', () => {
    expect(copy.traitLinks![0].overrides!['blueprint-trait'].requires!.blueprint[0].all).toEqual(expected);
    expect(JSON.stringify(copy)).not.toContain('"id":"own-trait"');
  });

  it('keeps every Condition on another entity of a copied folder, "playing as" it included', () => {
    const others = gate(
      { kind: 'playingAs', id: 'bea' }, traitCondition('bea-oath', entityOwner('bea')), statCondition('hp', entityOwner('bea')),
    );
    const folder = { id: 'f', name: 'Folder', parentId: null };
    const ash: Entity = { id: 'ash', name: 'Ash', groupId: 'f', enabledWhen: others };
    const bea: Entity = { id: 'bea', name: 'Bea', groupId: 'f', traits: [{ id: 'bea-oath', name: 'Oath', modifiers: [] }] };
    const next = duplicateEntityNode([folder], [ash, bea], 'f');
    const ashCopy = next.entities.find((e) => e.id !== 'ash' && e.enabledWhen)!;
    expect(ashCopy.enabledWhen).toEqual(others);
  });

  it('gives back the same entity when nothing needs a rewrite', () => {
    const plain: Entity = { id: 'npc', name: 'Npc', enabledWhen: gate(traitCondition('world-trait'), { kind: 'playingAs', id: 'other' }) };
    expect(remintOwnedTraits(plain, new Map([['source', 'npc']]))).toBe(plain);
  });
});

describe('Detach', () => {
  const owners = [undefined, entityOwner('all'), you, entityOwner('bob')];
  const naming = (ids: string[]) => gate(...owners.map((o, i) => traitCondition(ids[i], o)));
  const requires = naming(Array(4).fill('second'));
  const world = everyGateWorld(requires, requires);
  const second: Trait = { id: 'second', name: 'Second', modifiers: [], groupId: 'bp', requires };
  const traits = [...world.traits, second];
  const lists = { traits, traitGroups: world.traitGroups! };
  const base = oneOfEach(requires, requires);
  const entity: Entity = {
    ...base,
    traitLinks: [...base.traitLinks!, { id: 'l-second', originalId: 'second', kind: 'trait', originalName: 'Second', groupId: null }],
  };
  const out = detachLink(lists, entity, 'l-second')!;
  // No owner and the entity itself follow the copy; "You" and another entity keep the Blueprint.
  const expected = naming([out.newId, out.newId, 'second', 'second'])[0].all;

  it.each(ENTITY_GATES)('follows the copy in %s', (path) => {
    expect(conditionsByGate(out.entity)[path]).toEqual(expected);
  });

  it('follows the copy in the copied trait and leaves a stored Blueprint value', () => {
    expect(out.entity.traits!.find((t) => t.id === out.newId)!.requires![0].all).toEqual(expected);
    expect(out.entity.traitLinks![0].overrides!['blueprint-trait'].requires!.blueprint).toBe(requires);
  });

  it('elsewhere, follows only a Condition that names the entity as its owner, a Skill with no owner kept', () => {
    const after = {
      ...world,
      traits: mapAllGates('trait', traits, out.follow),
      stats: mapAllGates('stat', world.stats, out.follow),
      entities: mapAllGates('entity', world.entities, out.follow),
      locations: mapAllGates('location', world.locations, out.follow),
      items: mapAllGates('item', world.items!, out.follow),
      skills: mapAllGates('skill', world.skills!, out.follow),
      worldOverview: mapOverviewGates(world.worldOverview, out.follow),
    };
    const kept = naming(['second', out.newId, 'second', 'second'])[0].all;
    const ruled = worldGates(after).filter((g) => g.requirements.length);
    expect(ruled.length).toBe(worldGates({ ...world, traits }).filter((g) => g.requirements.length).length);
    for (const found of ruled) expect(found.requirements[0].all, found.at.kind).toEqual(kept);
  });

  it('keeps every list that no Condition changes', () => {
    const plain = everyGateWorld(gate(traitCondition('second')));
    expect(mapAllGates('entity', plain.entities, out.follow)).toBe(plain.entities);
    expect(mapOverviewGates(plain.worldOverview, out.follow)).toBe(plain.worldOverview);
  });

  it('needs no rewrite for a detached stat, which keeps its id', () => {
    const bram: Entity = { id: 'bram', name: 'Bram', enabledWhen: gate(statCondition('blueprint-stat', entityOwner('bram'))) };
    const linked = addStatLink({ stats: world.stats, statGroups: world.statGroups! }, bram, 'blueprint-stat', 'l1')!;
    const detached = detachStatLink({ stats: world.stats, statGroups: world.statGroups! }, linked, 'l1')!;
    expect(detached.newId).toBe('blueprint-stat');
    expect(detached.entity.enabledWhen).toBe(bram.enabledWhen);
  });
});

describe('Detach with a related Link left', () => {
  const x = traitCondition('x');
  const notX: Condition = { kind: 'trait', id: 'x', not: true };
  const trait = (id: string, groupId: string, requires: Requirement[] = []): Trait => ({ id, name: id, modifiers: [], groupId, requires });
  const lists = {
    traits: [
      trait('x', 'bp'), trait('y', 'bp', gate(notX)), trait('z', 'pack', gate(x)),
      trait('w', 'bp', gate(traitCondition('x', you), traitCondition('x', entityOwner('bob')))),
    ],
    traitGroups: [
      { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const },
      { id: 'pack', name: 'Pack', parentId: 'bp' },
    ],
    stats: [statOf('s', { groupId: 'sbp', enabledWhen: gate(traitCondition('x', entityOwner('mira'))) })],
    statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' as const }],
  };
  const link = (originalId: string, kind: 'trait' | 'group' = 'trait') =>
    ({ id: `l-${originalId}`, originalId, kind, originalName: originalId, groupId: null });
  const mira = (order = ['x', 'y', 'w']): Entity => ({
    id: 'mira', name: 'Mira',
    traitLinks: [...order.map((id) => link(id)), link('pack', 'group')],
    statLinks: [{ id: 'l-s', originalId: 's', kind: 'stat', originalName: 's', groupId: null }],
  });
  const linkOn = (entity: Entity, originalId: string) => entity.traitLinks!.find((l) => l.originalId === originalId)!;
  const own = (entity: Entity, name: string) => entity.traits!.find((t) => t.name === name)!;
  const detach = (entity: Entity, originalId: string) => detachLink(lists, entity, `l-${originalId}`)!.entity;

  it('stores an Override of only the Gate on each Link that reads the copy, a Not Condition included', () => {
    const out = detach(mira(), 'x');
    const copy = own(out, 'x').id;
    expect(linkOn(out, 'y').overrides).toEqual({
      y: { requires: { value: gate({ ...notX, id: copy } as Condition), blueprint: gate(notX) } },
    });
  });

  it('stores it on each changed record of a linked group', () => {
    const out = detach(mira(), 'x');
    expect(linkOn(out, 'pack').overrides).toEqual({
      z: { requires: { value: gate(traitCondition(own(out, 'x').id)), blueprint: gate(x) } },
    });
  });

  it('stores it on a stat Link', () => {
    const stats = [statOf('s', { groupId: 'sbp', enabledWhen: gate(x) })];
    const out = detachLink({ ...lists, stats }, mira(), 'l-x')!.entity;
    expect(out.statLinks![0].overrides).toEqual({
      s: { enabledWhen: { value: gate(traitCondition(own(out, 'x').id)), blueprint: gate(x) } },
    });
  });

  it('stores none on a stat Link whose Blueprint names the entity, which follows instead', () => {
    const out = detachLink(lists, mira(), 'l-x')!;
    expect(out.entity.statLinks![0].overrides).toBeUndefined();
    expect(mapAllGates('stat', lists.stats, out.follow)[0].enabledWhen).toEqual(gate(traitCondition(out.newId, entityOwner('mira'))));
  });

  it('stores none where only "You" or another entity is named', () => {
    const before = mira();
    expect(linkOn(detach(before, 'x'), 'w')).toBe(linkOn(before, 'w'));
  });

  it('rewrites only the value of a stored Override', () => {
    const before = mira();
    linkOn(before, 'y').overrides = { y: { requires: { value: gate(x), blueprint: gate(traitCondition('x', you)) } } };
    const out = detach(before, 'x');
    expect(linkOn(out, 'y').overrides!.y.requires).toEqual(
      { value: gate(traitCondition(own(out, 'x').id)), blueprint: gate(traitCondition('x', you)) },
    );
  });

  const paladin = traitCondition('x', entityOwner('mira'));
  const asking = (requires: Requirement[]) => ({ ...lists, traits: lists.traits.map((t) => (t.id === 'y' ? { ...t, requires } : t)) });

  it('stores no Override when the rewritten Blueprint gives the same Gate', () => {
    const world = asking(gate(paladin));
    const out = detachLink(world, mira(), 'l-x')!;
    expect(linkOn(out.entity, 'y').overrides).toBeUndefined();
    expect(mapAllGates('trait', world.traits, out.follow).find((t) => t.id === 'y')!.requires)
      .toEqual(gate(traitCondition(out.newId, entityOwner('mira'))));
  });

  it('keeps an Override on a Blueprint Gate that also has a Condition with no owner, beside the rewritten Blueprint', () => {
    const out = detachLink(asking(gate(x, paladin)), mira(), 'l-x')!;
    const copy = traitCondition(out.newId, entityOwner('mira'));
    expect(linkOn(out.entity, 'y').overrides!.y.requires).toEqual(
      { value: gate(traitCondition(out.newId), copy), blueprint: gate(x, copy) },
    );
  });

  it('keeps an Override that the Link already held, although it now equals the Blueprint', () => {
    const before = mira();
    linkOn(before, 'y').overrides = { y: { requires: { value: gate(paladin), blueprint: gate(paladin) } } };
    const out = detachLink(asking(gate(paladin)), before, 'l-x')!;
    expect(linkOn(out.entity, 'y').overrides!.y.requires!.value).toEqual(gate(traitCondition(out.newId, entityOwner('mira'))));
  });

  it.each([['x', 'y'], ['y', 'x']])('keeps the copies related when %s is detached before %s', (first, second) => {
    const out = detach(detach(mira(), first), second);
    expect(own(out, 'y').requires).toEqual(gate({ ...notX, id: own(out, 'x').id } as Condition));
  });

  it.each([[['x', 'y', 'w']], [['y', 'w', 'x']]])('keeps the copies related when Blueprints goes, Links in order %j', (order) => {
    const removed = removeBlueprints(lists, [mira(order)])!;
    const out = removed.entities[0];
    const copy = own(out, 'x').id;
    expect(own(out, 'y').requires).toEqual(gate({ ...notX, id: copy } as Condition));
    expect(own(out, 'z').requires).toEqual(gate(traitCondition(copy)));
    expect(mapAllGates('stat', lists.stats, removed.follow)[0].enabledWhen).toEqual(gate(traitCondition(copy, entityOwner('mira'))));
  });

  it('follows a Condition that names a library entity as itself', () => {
    const entity: Entity = { ...mira(['x']), enabledWhen: gate(traitCondition('x', entityOwner(SELF_ENTITY))) };
    const out = detach(entity, 'x');
    expect(out.enabledWhen).toEqual(gate(traitCondition(own(out, 'x').id, entityOwner(SELF_ENTITY))));
  });
});
