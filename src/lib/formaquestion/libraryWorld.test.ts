// A library item's one-item world runs the World Editor's page builders: its pages are the draft's own, and a part
// the draft names but does not hold reads as not in this library item.
import { describe, expect, it } from 'vitest';
import type { Entity, Trait } from '@/types';
import type { WorldItemKind } from './helpWorldSource';
import { libraryWorldOf, type LibraryItem } from './libraryWorld';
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

  it('names a link and a Condition target outside the draft as not in this library item', () => {
    const page = pageOf('entity', 'mara');
    expect(page).toContain('- Brave: not in this library item');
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

const textOf = (item: LibraryItem, worldKind: WorldItemKind, id: string, library: boolean) =>
  buildWorldIndex(libraryWorldOf(item), { library })
    .sectionsOf({ kind: 'world', worldKind, id, name: '' }).map(({ markdown }) => markdown).join('\n\n');

describe('the tabs and fields a library editor hides', () => {
  const ivo: LibraryItem = {
    kind: 'entity',
    entity: {
      id: 'ivo', name: 'Ivo', playerDescription: 'A ferryman.', strangerName: 'The ferryman', strangerDescription: 'A hooded man.',
      relationships: [{ targetId: 'bram', label: 'brother' }],
      openings: [{ id: 'o1', kind: 'narration', text: 'The ferry waits.' }],
    },
  };
  const lore: LibraryItem = {
    kind: 'dictionary',
    book: { id: 'lore', name: 'Lore', enabled: false, entries: [{ id: 'pact', name: 'Pact', key: ['pact'], value: 'An oath.' }] },
  };

  const description = '**Player Description:** A ferryman.';
  const opening = '### Openings\n**Opening 1** ("The ferry waits.") · Narration · Time: World Default · Weight: 1\nThe ferry waits.';

  it('leaves the world-only tabs and fields off a library entity page', () => {
    expect(textOf(ivo, 'entity', 'ivo', true)).toBe(
      `# Ivo\n\nEntity\n\n### Profile\nPersona: Cast\n\n### Descriptions\n${description}\n\n### Placeholders\nNone\n\n${opening}`,
    );
  });

  it('prints them for the same entity in a world', () => {
    expect(textOf(ivo, 'entity', 'ivo', false)).toBe([
      '# Ivo\n\nEntity\n\n### Profile\nPersona: Cast · Stranger Name: The ferryman\n\n**Relationships:**\n- Unknown Entity’s Role: brother',
      `### Descriptions\n${description}\n\n**Stranger Description:** A hooded man.`,
      '### Items\n**Starting Items:** none',
      '### Presence\nOn Map: Always\n\n**Enabled:** none',
      '### Placeholders\nNone',
      opening,
    ].join('\n\n'));
  });

  it('leaves off a world Persona role and the Self openings that its editor cannot show', () => {
    const marked: LibraryItem = {
      kind: 'entity',
      entity: { id: 'vex', name: 'Vex', customPersona: true, openings: [{ id: 's1', kind: 'narration', text: 'I wake.', self: true }] },
    };
    expect(textOf(marked, 'entity', 'vex', true)).toBe('# Vex\n\nEntity\n\n### Placeholders\nNone');
    const world = textOf(marked, 'entity', 'vex', false);
    expect(world).toContain('Persona: Custom Persona');
    expect(world).toContain('I wake.');
  });

  it('says a book is off only in a world, on its page and on its entries', () => {
    expect(textOf(lore, 'book', 'lore', true)).toBe('# Lore\n\nDictionary\n\n### Details\n**Entries:**\n- Pact\n\n### Placeholders\nNone');
    expect(textOf(lore, 'dictionary', 'pact', true)).not.toContain('Book off');
    expect(textOf(lore, 'book', 'lore', false)).toContain('### Details\nOff\n');
    expect(textOf(lore, 'dictionary', 'pact', false)).toContain('Book off');
  });
});
