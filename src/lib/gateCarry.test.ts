// Export, import and Detach of a library entity keep the targets of every Gate.
import { describe, expect, it } from 'vitest';
import { conditionsByGate, ENTITY_GATES, everyGateWorld, oneOfEach, statOf } from '@/test/everyGateWorld';
import { buildEntityCardData, parseEntityCardData } from './entityFile';
import { toLibraryItem } from './librarySources';
import { adoptOwnedTraits, bindOwnedRules, linksBoundTo, type TraitWorld } from './portableTraits';
import { detachLink } from './traitLinks';
import type { Condition, Entity, Requirement, Trait } from '@/types';

/** The Gates a card holds: it carries no Routine. */
const CARD_GATES = ENTITY_GATES.filter((path) => path !== 'routines.requires');

const gate = (...all: Condition[]): Requirement[] => [{ all }];
const PIXELS = 'data:image/webp;base64,AA';

/** A world that holds the Blueprints both links read, and a trait and a stat with the ids of `tag`. */
function worldOf(tag: string): TraitWorld {
  const bp = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const };
  return {
    traits: [{ id: `${tag}-oath`, name: 'Oath', modifiers: [] }, { id: 'blueprint-trait', name: 'blueprint-trait', modifiers: [], groupId: 'bp' }],
    traitGroups: [bp],
    stats: [statOf(`${tag}-mana`, { name: 'Mana' }), statOf('blueprint-stat', { groupId: 'sbp' })],
    statGroups: [{ ...bp, id: 'sbp' }],
    entities: [], items: [], options: [],
  };
}

const naming = (tag: string, named: boolean): Condition[] => [
  { kind: 'trait', id: `${tag}-oath`, ...(named && { name: 'Oath' }) },
  { kind: 'stat', id: `${tag}-mana`, ...(named && { name: 'Mana' }), operator: '>', value: 1, unit: 'raw' },
];

describe('export and import', () => {
  const requires = gate(...naming('home', false));
  const entity = oneOfEach(requires, requires);
  const card = buildEntityCardData(entity, [], {}, undefined, worldOf('home'));
  const parsed = parseEntityCardData(card, PIXELS);
  const adopted = adoptOwnedTraits(parsed, worldOf('away'));

  it.each(CARD_GATES)('carries the current names in %s', (path) => {
    expect(conditionsByGate(parsed)[path]).toEqual(naming('home', true));
  });

  it.each(CARD_GATES)('finds the traits of the receiving world by name in %s', (path) => {
    expect(conditionsByGate(adopted)[path]).toEqual(naming('away', true));
  });

  const item = toLibraryItem(entity, [], [], worldOf('home'));
  it.each(ENTITY_GATES)('carries the current names into the library item in %s', (path) => {
    expect(conditionsByGate(item)[path]).toEqual(naming('home', true));
  });

  const joined = adoptOwnedTraits(item as Entity, worldOf('away'));
  it.each(ENTITY_GATES)('finds the traits of the receiving world for a library item in %s', (path) => {
    expect(conditionsByGate(joined)[path]).toEqual(naming('away', true));
  });

  it('names a stored Blueprint value too', () => {
    const blueprint = gate(...naming('home', true));
    expect(card.traitLinks![0].overrides!['blueprint-trait'].requires!.blueprint).toEqual(blueprint);
    expect(card.statLinks![0].overrides!['blueprint-stat'].enabledWhen!.blueprint).toEqual(blueprint);
  });

  it('gives back the same entity when no Condition needs a rewrite', () => {
    const plain: Entity = { id: 'npc', name: 'Npc', enabledWhen: gate({ kind: 'time', dayparts: ['night'] }) };
    expect(bindOwnedRules(plain, worldOf('home'))).toBe(plain);
  });
});

describe('Detach on a library entity whose stored ids differ from the world\'s', () => {
  const second: Trait = { id: 'second', name: 'Second', modifiers: [], groupId: 'pack' };
  const world = everyGateWorld([]);
  const lists = {
    traits: [...world.traits, second],
    traitGroups: [...world.traitGroups!, { id: 'pack', name: 'Pack', parentId: 'bp' }],
  };
  const stored = gate({ kind: 'trait', id: 'away-second', name: 'Second' }, { kind: 'group', id: 'away-pack', name: 'Pack' });
  const base = oneOfEach(stored);
  const entity: Entity = {
    ...base,
    traitLinks: [...base.traitLinks!, { id: 'l-pack', originalId: 'away-pack', kind: 'group', originalName: 'Pack', groupId: null }],
  };
  const bound = linksBoundTo(entity, { ...worldOf('home'), ...lists });
  const out = detachLink(lists, bound, 'l-pack')!;
  const trait = out.entity.traits!.find((t) => t.name === 'Second')!.id;

  it.each(ENTITY_GATES)('follows the copy in %s', (path) => {
    expect(conditionsByGate(out.entity)[path]).toEqual([
      { kind: 'trait', id: trait, name: 'Second' }, { kind: 'group', id: out.newId, name: 'Pack' },
    ]);
  });
});
