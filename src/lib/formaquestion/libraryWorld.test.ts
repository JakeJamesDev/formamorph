// A library item's one-item world runs the World Editor's page builders: its pages are the draft's own, and a part
// the draft names but does not hold reads as not in this library item.
import { describe, expect, it } from 'vitest';
import type { Entity, Trait } from '@/types';
import type { WorldItemKind } from './helpWorldSource';
import { libraryWorldOf } from './libraryWorld';
import { buildWorldIndex } from './worldIndex';

const calm = {
  id: 'calm', name: 'Calm', modifiers: [{ id: 'm1', kind: 'stat', statId: 'gold', facet: 'value', amount: 2 }],
  requires: [{ all: [{ kind: 'trait', id: 'brave', name: 'Brave' }] }],
} as unknown as Trait;
const mara: Entity = {
  id: 'mara', name: 'Mara', playerDescription: 'A widow with a lantern.',
  relationships: [{ targetId: 'bram', label: 'sister' }],
  traitLinks: [{ id: 'link', kind: 'trait', originalId: 'brave', originalName: 'Brave', groupId: null }],
  traits: [calm],
  placeholders: [{ id: 'ph-mood', name: 'Mood', values: [{ id: 'v1', text: 'Calm' }] }],
  sharedPlaceholders: [{ id: 'ph-order', name: 'Order', values: [{ id: 'v2', text: 'Ash' }] }],
};

const index = buildWorldIndex(libraryWorldOf({ kind: 'entity', entity: mara }), { library: true });
const pageOf = (worldKind: WorldItemKind, id: string) =>
  index.sectionsOf({ kind: 'world', worldKind, id, name: '' }).map(({ markdown }) => markdown).join('\n\n');

describe('a library entity as a one-item world', () => {
  it('holds the draft, its own traits and the placeholders it carries, and no world-wide page', () => {
    expect(index.pickList().lines).toEqual(['Entity › Mara', 'Trait › Mara › Calm', 'Placeholder › Order', 'Placeholder › Mara › Mood']);
  });

  it('names a link, a relationship and a Condition target outside the draft as not in this library item', () => {
    const page = pageOf('entity', 'mara');
    expect(page).toContain('- Brave: not in this library item');
    expect(page).toContain('- An entity not in this library item’s Role: sister');
    expect(pageOf('trait', 'calm')).toContain('Brave (not in this library item)');
  });

  it('names a stat the draft does not hold by what it is, never by its id', () => {
    const page = pageOf('trait', 'calm');
    expect(page).toContain('a stat not in this library item');
    expect(page).not.toContain('gold');
  });

  it('keeps the World Editor wording for the same draft read as a world', () => {
    const world = buildWorldIndex(libraryWorldOf({ kind: 'entity', entity: mara }));
    const page = world.sectionsOf({ kind: 'world', worldKind: 'entity', id: 'mara', name: '' }).map(({ markdown }) => markdown).join('\n\n');
    expect(page).toContain('- Brave: not in this world');
    expect(page).not.toContain('library item');
  });
});

describe('a library dictionary as a one-item world', () => {
  it('holds the book and its entries', () => {
    const book = { id: 'lore', name: 'Lore', entries: [{ id: 'pact', name: '', key: ['ashen pact'], value: 'An oath sworn in smoke.' }] };
    const lines = buildWorldIndex(libraryWorldOf({ kind: 'dictionary', book }), { library: true }).pickList().lines;
    expect(lines).toEqual(['Dictionary › Lore', 'Dictionary Entry › Lore › ashen pact']);
  });
});
