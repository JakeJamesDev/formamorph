import { describe, it, expect } from 'vitest';
import type { Dictionary, Entity, Condition } from '@/types';
import { SELF_ENTITY, portableOwnedTraits } from './portableTraits';
import {
  contentMatchesSource, libraryOwned, libraryRevision,
  linkToSource, markEdited, planWriteBack, stampLinks, unlink, withoutWorldFields,
} from './linkedContent';

const book = (over: Partial<Dictionary> = {}): Dictionary => ({
  id: 'book-1', name: 'Sedge Lore', entries: [{ id: 'e1', name: 'Sedge', key: ['sedge'], value: 'Reeds.' }], ...over,
});

const person = (over: Partial<Entity> = {}): Entity => ({
  id: 'ent-1', name: 'Wren', playerDescription: 'A ferryman.', ...over,
});

describe('libraryRevision', () => {
  it('reads the last save as the revision', () => {
    expect(libraryRevision({ editedAt: '2026-09-09T10:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' }))
      .toBe('2026-09-09T10:00:00.000Z');
  });

  it('falls back to the download stamp, then to creation, for an item never edited here', () => {
    expect(libraryRevision({ downloadedAt: '2026-05-05T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' }))
      .toBe('2026-05-05T00:00:00.000Z');
    expect(libraryRevision({ createdAt: '2026-01-01T00:00:00.000Z' })).toBe('2026-01-01T00:00:00.000Z');
  });

  it('reads an empty revision from a record with no stamp at all', () => {
    expect(libraryRevision({})).toBe('');
  });
});

describe('libraryOwned', () => {
  it('owns an item that was never downloaded', () => {
    expect(libraryOwned({}, 'user-1')).toBe(true);
  });

  it('owns a downloaded item the signed-in account published', () => {
    expect(libraryOwned({ sourceId: 'listing-1', sourceAuthorId: 'user-1' }, 'user-1')).toBe(true);
  });

  it('does not own the published item of another account', () => {
    expect(libraryOwned({ sourceId: 'listing-1', sourceAuthorId: 'user-2' }, 'user-1')).toBe(false);
  });

  it('does not own a downloaded item while nobody is signed in', () => {
    // Signed out, the account that published it cannot be matched, so its saves must not push anywhere.
    expect(libraryOwned({ sourceId: 'listing-1', sourceAuthorId: 'user-2' }, undefined)).toBe(false);
  });
});

describe('linkToSource', () => {
  it('records what the copy follows, the revision it holds, and the name as it read', () => {
    expect(linkToSource({ id: 'lib-1', name: 'Sedge Lore', revision: 'r1', owned: true }))
      .toEqual({ libraryId: 'lib-1', sourceName: 'Sedge Lore', sourceRevision: 'r1' });
  });

  it('carries the published listing when the library item has one', () => {
    expect(linkToSource({ id: 'lib-1', name: 'Sedge Lore', revision: 'r1', owned: false, sourceId: 'listing-1' }))
      .toEqual({ libraryId: 'lib-1', sourceId: 'listing-1', sourceName: 'Sedge Lore', sourceRevision: 'r1' });
  });

  it('marks a copy whose content already differs as a local replacement', () => {
    expect(linkToSource({ id: 'lib-1', name: 'Sedge Lore', revision: 'r1', owned: true }, true))
      .toMatchObject({ localReplacement: true });
  });
});

describe('markEdited', () => {
  it('turns an edited linked copy into a local replacement', () => {
    expect(markEdited(person({ link: { libraryId: 'lib-1' } })).link)
      .toEqual({ libraryId: 'lib-1', localReplacement: true });
  });

  it('leaves an independent copy independent', () => {
    expect(markEdited(person()).link).toBeUndefined();
  });

  it('returns the same object when the copy is already a local replacement', () => {
    const already = person({ link: { libraryId: 'lib-1', localReplacement: true } });
    expect(markEdited(already)).toBe(already);
  });

  it('leaves a copy of an owned item Linked, which the world save writes back', () => {
    const owned = person({ link: { libraryId: 'lib-1' } });
    expect(markEdited(owned, true)).toBe(owned);
  });

  it('marks a copy of the item of another author', () => {
    expect(markEdited(person({ link: { libraryId: 'lib-1' } }), false).link?.localReplacement).toBe(true);
  });

  it('keeps an owned copy already turned into a local replacement as one', () => {
    const already = person({ link: { libraryId: 'lib-1', localReplacement: true } });
    expect(markEdited(already, true)).toBe(already);
  });
});

describe('planWriteBack', () => {
  const owned = { id: 'lib-1', name: 'Wren', revision: 'r1', owned: true, data: person() };
  const theirs = { id: 'lib-2', name: 'Reed', revision: 'r1', owned: false, sourceId: 'listing-2' };
  const shape = <T extends Entity | Dictionary>(copy: T) => withoutWorldFields(copy) as T;

  it('writes an owned copy whose content differs from its item', () => {
    const copy = person({ playerDescription: 'A smuggler.', link: { libraryId: 'lib-1', sourceRevision: 'r1' } });
    const plan = planWriteBack({ entities: [copy], dictionaries: [] }, [owned], shape);
    expect(plan).toHaveLength(1);
    expect(plan[0].copy).toBe(copy);
    expect(plan[0].source).toBe(owned);
    expect((plan[0].content as Entity).playerDescription).toBe('A smuggler.');
  });

  it('writes nothing for an owned copy that matches its item', () => {
    const copy = person({ link: { libraryId: 'lib-1', sourceRevision: 'r1' } });
    expect(planWriteBack({ entities: [copy], dictionaries: [] }, [owned], shape)).toEqual([]);
  });

  describe('an owned copy with owned traits', () => {
    const oath = (requires: Condition[]): Entity['traits'] => [{ id: 't-oath', name: 'Oath', modifiers: [], requires: requires.map((r) => ({ all: [r] })) }];
    const item = { ...owned, data: person({ traits: oath([
      { kind: 'trait', id: 'w-paladin', name: 'Paladin' }, { kind: 'playingAs', id: SELF_ENTITY, name: 'Wren' },
    ]) }) };
    const home = { items: [], options: [], traits: [{ id: 'w-paladin', name: 'Paladin', modifiers: [] }], traitGroups: [], entities: [] };
    // The library form, as Save to Library writes it: the world's fields gone, outward Conditions named.
    const libraryShape = <T extends Entity | Dictionary>(copy: T) =>
      ({ ...withoutWorldFields(copy), ...portableOwnedTraits(copy as Entity, home) }) as T;
    const copyWith = (requires: Condition[]) =>
      person({ link: { libraryId: 'lib-1', sourceRevision: 'r1' }, traits: oath(requires) });

    it('writes nothing from the world it was saved from, where its Conditions hold no names', () => {
      const copy = copyWith([{ kind: 'trait', id: 'w-paladin' }, { kind: 'playingAs', id: 'ent-1' }]);
      expect(planWriteBack({ entities: [copy], dictionaries: [] }, [item], libraryShape)).toEqual([]);
    });

    it('writes nothing from another world that bound the same names to its own ids', () => {
      const copy = copyWith([{ kind: 'trait', id: 'n-paladin', name: 'Paladin' }, { kind: 'playingAs', id: 'ent-1', name: 'Wren' }]);
      expect(planWriteBack({ entities: [copy], dictionaries: [] }, [item], libraryShape)).toEqual([]);
    });

    it('writes a copy whose Condition now names another target', () => {
      const copy = copyWith([{ kind: 'trait', id: 'n-knight', name: 'Knight' }, { kind: 'playingAs', id: 'ent-1' }]);
      expect(planWriteBack({ entities: [copy], dictionaries: [] }, [item], libraryShape)).toHaveLength(1);
    });
  });

  it('writes nothing for a local replacement', () => {
    const copy = person({ name: 'Wren the Elder', link: { libraryId: 'lib-1', sourceRevision: 'r1', localReplacement: true } });
    expect(planWriteBack({ entities: [copy], dictionaries: [] }, [owned], shape)).toEqual([]);
  });

  it('writes nothing for the item of another author', () => {
    const copy = person({ name: 'Reed the Elder', link: { libraryId: 'lib-2', sourceRevision: 'r1' } });
    expect(planWriteBack({ entities: [copy], dictionaries: [] }, [theirs], shape)).toEqual([]);
  });

  it('writes nothing for an item the lookup did not answer', () => {
    const copy = person({ name: 'Gone', link: { libraryId: 'lib-9', sourceRevision: 'r1' } });
    expect(planWriteBack({ entities: [copy], dictionaries: [] }, [owned], shape)).toEqual([]);
  });

  it('strips the world-owned fields from the content and keeps the connections on the copy', () => {
    const copy = person({
      playerDescription: 'A smuggler.', locations: ['harbor'], groupId: 'g1', order: 3,
      link: { libraryId: 'lib-1', sourceRevision: 'r1', connections: { 'src-pl': 'pl-1' } },
    });
    const [entry] = planWriteBack({ entities: [copy], dictionaries: [] }, [owned], shape);
    expect(entry.content).toEqual({ name: 'Wren', playerDescription: 'A smuggler.' });
    expect(entry.copy.link?.connections).toEqual({ 'src-pl': 'pl-1' });
  });

  it('writes nothing for an owned copy whose only change is the Skills its world gave it', () => {
    const copy = person({ skills: ['sk-heal'], link: { libraryId: 'lib-1', sourceRevision: 'r1' } });
    expect(planWriteBack({ entities: [copy], dictionaries: [] }, [owned], shape)).toEqual([]);
  });

  it('writes nothing for an owned copy whose only change is the Body its world gave it', () => {
    const copy = person({ body: { kind: 'body', id: 'b-wolf' }, link: { libraryId: 'lib-1', sourceRevision: 'r1' } });
    expect(planWriteBack({ entities: [copy], dictionaries: [] }, [owned], shape)).toEqual([]);
  });

  it('plans dictionaries the same way', () => {
    const source = { id: 'lib-3', name: 'Sedge Lore', revision: 'r1', owned: true, data: book() };
    const copy = book({ entries: [{ id: 'own', name: 'Sedge', key: ['sedge'], value: 'Rushes.' }], link: { libraryId: 'lib-3', sourceRevision: 'r1' } });
    const plan = planWriteBack({ entities: [], dictionaries: [copy] }, [source], shape);
    expect(plan).toHaveLength(1);
    expect((plan[0].content as Dictionary).entries[0].value).toBe('Rushes.');
  });
});

describe('stampLinks', () => {
  it('writes the stamped record onto the named copy and leaves the rest', () => {
    const items = [person({ link: { libraryId: 'lib-1', sourceRevision: 'r1' } }), person({ id: 'ent-2' })];
    const next = stampLinks(items, [{ id: 'ent-1', link: { libraryId: 'lib-1', sourceRevision: 'r2' } }]);
    expect(next[0].link?.sourceRevision).toBe('r2');
    expect(next[1]).toBe(items[1]);
  });

  it('returns the same array when no stamp names a copy in it', () => {
    const items = [person()];
    expect(stampLinks(items, [{ id: 'other', link: { libraryId: 'lib-1' } }])).toBe(items);
  });
});

describe('unlink', () => {
  it('keeps the content and clears the record', () => {
    const copy = person({ name: 'Wren the Elder', link: { libraryId: 'lib-1' } });
    const result = unlink(copy);
    expect(result.link).toBeUndefined();
    expect(result.name).toBe('Wren the Elder');
  });
});

describe('contentMatchesSource', () => {
  it('matches a copy that differs only in the fields the world owns', () => {
    const copy = person({
      id: 'other-id', groupId: 'group-1', order: 4, locations: ['loc-1'], link: { libraryId: 'lib-1' },
    });
    expect(contentMatchesSource(copy, person())).toBe(true);
  });

  it('does not match a copy whose authored content differs', () => {
    expect(contentMatchesSource(person({ playerDescription: 'A smuggler.' }), person())).toBe(false);
  });

  it('ignores dictionary entry ids, which every copy mints for itself', () => {
    const copy = book({ id: 'other', entries: [{ id: 'fresh', name: 'Sedge', key: ['sedge'], value: 'Reeds.' }] });
    expect(contentMatchesSource(copy, book())).toBe(true);
  });

  it('does not match a book whose entry text differs', () => {
    const copy = book({ entries: [{ id: 'e1', name: 'Sedge', key: ['sedge'], value: 'Rushes.' }] });
    expect(contentMatchesSource(copy, book())).toBe(false);
  });
});

