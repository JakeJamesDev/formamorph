import { describe, it, expect } from 'vitest';
import type { Dictionary, Entity, Condition } from '@/types';
import { SELF_ENTITY, portableOwnedTraits } from './portableTraits';
import {
  applyLibraryUpdate, contentMatchesSource, libraryOwned, libraryRevision,
  linkToSource, markEdited, planWriteBack, routinePlacesOf, stampLinks, syncWorldContent, unlink, withoutWorldFields,
} from './linkedContent';

const NO_PLACES = routinePlacesOf([]);

const book = (over: Partial<Dictionary> = {}): Dictionary => ({
  id: 'book-1', name: 'Sedge Lore', entries: [{ id: 'e1', name: 'Sedge', key: ['sedge'], value: 'Reeds.' }], ...over,
});

const person = (over: Partial<Entity> = {}): Entity => ({
  id: 'ent-1', name: 'Wren', playerDescription: 'A ferryman.', ...over,
});

/** A chip placement in stored token form, so an update's re-aiming can be read straight off the text. */
const chip = (id: string, placement = 'pl-1') => `{{ph:${id}:world:${placement}}}`;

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

describe('applyLibraryUpdate', () => {
  const sedgeSource = { id: 'lib-1', name: 'Sedge Lore', revision: 'r2', owned: true };

  it('takes the authored content of the source and keeps what the world owns', () => {
    const copy = person({
      id: 'world-copy', groupId: 'group-1', order: 2, locations: ['loc-1'],
      link: { libraryId: 'lib-1', sourceRevision: 'r1' },
    });
    const next = applyLibraryUpdate(copy, person({ id: 'lib-1', name: 'Wren the Elder' }), {
      id: 'lib-1', name: 'Wren the Elder', revision: 'r2', owned: true,
    }, [], NO_PLACES).item;
    expect(next).toMatchObject({
      id: 'world-copy', groupId: 'group-1', order: 2, locations: ['loc-1'], name: 'Wren the Elder',
    });
    expect(next.link).toEqual({ libraryId: 'lib-1', sourceName: 'Wren the Elder', sourceRevision: 'r2' });
  });

  it('ignores the location references of the source and keeps the membership of the copy', () => {
    const copy = person({ locations: ['here'], link: { libraryId: 'lib-1' } });
    const source = person({ locationRefs: [{ id: 'there', name: 'Their Inn' }] });
    const next = applyLibraryUpdate(copy, source, { id: 'lib-1', name: 'Wren', revision: 'r2', owned: true }, [], NO_PLACES).item;
    expect(next.locations).toEqual(['here']);
    expect(next.locationRefs).toBeUndefined();
  });

  it('mints the placeholders of the source afresh and re-aims the chips of the copy at them', () => {
    const copy = book({
      placeholders: [{ id: 'p-old', name: 'River', values: [{ id: 'v1', text: 'Sedge' }] }],
      link: { libraryId: 'lib-1' },
    });
    const source = book({
      entries: [{ id: 'e1', name: 'Sedge', key: ['sedge'], value: `Beside the ${chip('p-lib')}.` }],
      placeholders: [{ id: 'p-lib', name: 'River', values: [{ id: 'v1', text: 'Sedge' }] }],
    });

    const next = applyLibraryUpdate(copy, source, sedgeSource, [], NO_PLACES).item;

    const minted = next.placeholders?.[0];
    expect(minted?.name).toBe('River');
    // Neither the id the source wrote nor the one the copy held: a fresh one this world owns.
    expect(minted?.id).not.toBe('p-lib');
    expect(minted?.id).not.toBe('p-old');
    // The chip follows the mint, so the updated text still resolves.
    expect(next.entries[0].value).toContain(minted?.id);
    expect(next.entries[0].value).not.toContain('p-lib');
  });

  it('routes a world reference through the stored connection even after the source renames it', () => {
    const worldShared = [{ id: 'w-cap', name: 'Royal Seat', values: [{ id: 'v1', text: 'Sedge' }] }];
    const copy = book({ link: { libraryId: 'lib-1', connections: { 's-cap': 'w-cap' } } });
    const source = book({
      entries: [{ id: 'e1', name: 'Seat', key: ['seat'], value: `Ruled from ${chip('s-cap')}.` }],
      // The source has since renamed the reference and changed its own value for it.
      sharedPlaceholders: [{ id: 's-cap', name: 'Crown City', values: [{ id: 'v9', text: 'Aldreth' }] }],
    });

    const result = applyLibraryUpdate(copy, source, sedgeSource, worldShared, NO_PLACES);

    expect(result.item.entries[0].value).toBe(`Ruled from ${chip('w-cap')}.`);
    expect(result.item.link?.connections).toEqual({ 's-cap': 'w-cap' });
    // The world's own value for the reference stands; nothing of the source's is copied over it.
    expect(result.toAdd).toEqual([]);
  });

  it('carries a location connection over, which no adopt pass settles', () => {
    const copy = person({
      locations: ['w-inn'],
      link: { libraryId: 'lib-1', connections: { 'src-inn': 'w-inn' } },
    });
    const source = person({ name: 'Wren the Elder', locationRefs: [{ id: 'src-inn', name: 'The Inn' }] });

    const next = applyLibraryUpdate(copy, source, { id: 'lib-1', name: 'Wren', revision: 'r2', owned: true }, [], NO_PLACES).item;

    expect(next.link?.connections).toEqual({ 'src-inn': 'w-inn' });
    expect(next.locations).toEqual(['w-inn']);
  });

  it('drops the connection for a reference the source no longer names', () => {
    const copy = book({ link: { libraryId: 'lib-1', connections: { 'src-gone': 'w-gone', 'src-cap': 'w-cap' } } });
    const worldShared = [{ id: 'w-cap', name: 'Capital', values: [{ id: 'v1', text: 'Sedge' }] }];
    const source = book({
      entries: [{ id: 'e1', name: 'Seat', key: ['seat'], value: `Ruled from ${chip('src-cap')}.` }],
      sharedPlaceholders: [{ id: 'src-cap', name: 'Capital', values: [{ id: 'v9', text: 'Aldreth' }] }],
    });

    const next = applyLibraryUpdate(copy, source, sedgeSource, worldShared, NO_PLACES).item;

    // The stale key would otherwise keep the World Doctor reporting a connection nothing can repair.
    expect(next.link?.connections).toEqual({ 'src-cap': 'w-cap' });
  });

  it('gives a reference the source newly introduced a placeholder of its own and records it', () => {
    const copy = book({ link: { libraryId: 'lib-1', connections: {} } });
    const source = book({
      entries: [{ id: 'e1', name: 'Weather', key: ['weather'], value: `It is ${chip('s-new')}.` }],
      sharedPlaceholders: [{ id: 's-new', name: 'Weather', values: [{ id: 'v1', text: 'Raining' }] }],
    });

    const result = applyLibraryUpdate(copy, source, sedgeSource, [], NO_PLACES);

    expect(result.toAdd).toHaveLength(1);
    expect(result.toAdd[0].name).toBe('Weather');
    expect(result.item.link?.connections).toEqual({ 's-new': result.toAdd[0].id });
  });

  it('reuses the entry ids of the copy in order, so a selected entry survives the update', () => {
    const copy = book({ entries: [{ id: 'own-1', name: 'Sedge', key: ['sedge'], value: 'Reeds.' }] });
    const next = applyLibraryUpdate(
      copy,
      book({
        entries: [
          { id: 'lib-1', name: 'Sedge', key: ['sedge'], value: 'Rushes.' },
          { id: 'lib-2', name: 'Ferry', key: ['ferry'], value: 'A punt.' },
        ],
      }),
      { id: 'lib-1', name: 'Sedge Lore', revision: 'r2', owned: true },
      [],
      NO_PLACES,
    ).item;
    expect(next.entries[0]).toMatchObject({ id: 'own-1', value: 'Rushes.' });
    expect(next.entries[1].id).not.toBe('lib-2');
    expect(next.entries[1]).toMatchObject({ value: 'A punt.' });
  });
});

describe('syncWorldContent', () => {
  const source = { id: 'lib-1', name: 'Sedge Lore', revision: 'r2', owned: true, data: book({ name: 'Sedge Lore II' }) };

  it("binds an updated entity's owned trait Conditions to the world, and keeps its tree placement", () => {
    const data = person({
      traits: [{ id: 't-oath', name: 'Oath', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'w-paladin', name: 'Paladin' }] }] }],
    });
    const copy = person({ link: { libraryId: 'lib-9', sourceRevision: 'r1' }, traitPlacement: { groupId: 'g-cast', order: 2 } });
    const world = { items: [], options: [], locations: [],
      placeholders: [], dictionaries: [], entities: [copy],
      traits: [{ id: 'n-paladin', name: 'Paladin', modifiers: [] }], traitGroups: [{ id: 'g-cast', name: 'Cast', parentId: null }],
    };
    const result = syncWorldContent(world, [{ id: 'lib-9', name: 'Wren', revision: 'r2', owned: true, data }]);
    expect(result.entities[0].traits![0].requires).toEqual([{ all: [{ kind: 'trait', id: 'n-paladin', name: 'Paladin' }] }]);
    expect(result.entities[0].traitPlacement).toEqual({ groupId: 'g-cast', order: 2 });
  });

  it.each([
    ['holds none', undefined],
    ['still holds the Skills of another world', ['other-world-skill']],
  ])('keeps the Skills a world gave its copy when the library item %s', (_case, skills) => {
    const data = person({ name: 'Wren the Elder', ...(skills && { skills }) });
    const elder = { id: 'lib-1', name: 'Wren the Elder', revision: 'r2', owned: true, data };
    const link = { libraryId: 'lib-1', sourceRevision: 'r1' };
    const world = { items: [], options: [], locations: [], placeholders: [], dictionaries: [], entities: [person({ id: 'healer', skills: ['sk-heal'], link }), person({ id: 'plain', link })] };
    const [healer, plain] = syncWorldContent(world, [elder]).entities;
    expect(healer).toMatchObject({ name: 'Wren the Elder', skills: ['sk-heal'] });
    expect(plain.name).toBe('Wren the Elder');
    expect(plain).not.toHaveProperty('skills');
  });

  it.each<[string, Entity['body']]>([
    ['holds none', undefined],
    ['still holds the Body of another world', { kind: 'body', id: 'other-world-body' }],
    ['still holds None', { kind: 'none' }],
  ])('keeps the Body a world gave its copy when the library item %s', (_case, body) => {
    const data = person({ name: 'Wren the Elder', ...(body && { body }) });
    const elder = { id: 'lib-1', name: 'Wren the Elder', revision: 'r2', owned: true, data };
    const link = { libraryId: 'lib-1', sourceRevision: 'r1' };
    const world = {
      items: [], options: [], locations: [], placeholders: [], dictionaries: [],
      entities: [
        person({ id: 'wolf', body: { kind: 'body', id: 'b-wolf' }, link }),
        person({ id: 'ghost', body: { kind: 'none' }, link }),
        person({ id: 'plain', link }),
      ],
    };
    const [wolf, ghost, plain] = syncWorldContent(world, [elder]).entities;
    expect(wolf).toMatchObject({ name: 'Wren the Elder', body: { kind: 'body', id: 'b-wolf' } });
    expect(ghost).toMatchObject({ name: 'Wren the Elder', body: { kind: 'none' } });
    expect(plain.name).toBe('Wren the Elder');
    expect(plain).not.toHaveProperty('body');
  });

  it('updates a linked copy of an owned source whose revision moved on', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: 'lib-1', sourceRevision: 'r1' } })] };
    const result = syncWorldContent(world, [source]);
    expect(result.updated).toBe(1);
    expect(result.dictionaries[0].name).toBe('Sedge Lore II');
  });

  it('leaves a local replacement alone', () => {
    const world = { items: [], options: [], locations: [],
      placeholders: [],
      entities: [],
      dictionaries: [book({ link: { libraryId: 'lib-1', sourceRevision: 'r1', localReplacement: true } })],
    };
    const result = syncWorldContent(world, [source]);
    expect(result.updated).toBe(0);
    expect(result.dictionaries[0].name).toBe('Sedge Lore');
  });

  it('leaves a copy that already holds the current revision alone', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: 'lib-1', sourceRevision: 'r2' } })] };
    expect(syncWorldContent(world, [source]).updated).toBe(0);
  });

  it('leaves a copy of the source of another author alone, which only Check for Updates touches', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: 'lib-1', sourceRevision: 'r1' } })] };
    expect(syncWorldContent(world, [{ ...source, owned: false }]).updated).toBe(0);
  });

  it('leaves an independent copy alone', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book()] };
    const result = syncWorldContent(world, [source]);
    expect(result.updated).toBe(0);
    expect(result.unlinked).toBe(0);
  });

  it('makes a copy of a deleted library item independent, with its content kept', () => {
    const copy = book({ id: 'book-2', name: 'My Notes', link: { libraryId: 'gone', sourceRevision: 'r1' } });
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [copy] };
    const result = syncWorldContent(world, [source]);
    expect(result.updated).toBe(0);
    expect(result.unlinked).toBe(1);
    // The copy's name in this world, not the deleted item's.
    expect(result.unlinkedCopies).toEqual([{ id: 'book-2', name: 'My Notes' }]);
    expect(result.dictionaries[0].link).toBeUndefined();
    expect(result.dictionaries[0]).toMatchObject({ id: 'book-2', name: 'My Notes', entries: copy.entries });
  });

  it('leaves a copy of a deleted library item following the listing it also came from', () => {
    const world = { items: [], options: [], locations: [],
      placeholders: [],
      entities: [],
      dictionaries: [book({
        link: { libraryId: 'gone', sourceId: 'listing-1', sourceName: 'Sedge Lore', sourceRevision: 'r1', reviewedRevision: 'r1' },
      })],
    };
    const result = syncWorldContent(world, [source]);
    expect(result.unlinked).toBe(1);
    expect(result.dictionaries[0].link).toEqual({ sourceId: 'listing-1', sourceName: 'Sedge Lore' });
  });

  it('makes a local replacement of a deleted library item independent too', () => {
    const world = { items: [], options: [], locations: [],
      placeholders: [],
      entities: [],
      dictionaries: [book({ link: { libraryId: 'gone', sourceRevision: 'r1', localReplacement: true } })],
    };
    const result = syncWorldContent(world, [source]);
    expect(result.unlinked).toBe(1);
    expect(result.dictionaries[0].link).toBeUndefined();
  });

  it('makes a linked entity of a deleted library item independent the same way', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [person({ link: { libraryId: 'gone' } })], dictionaries: [] };
    const result = syncWorldContent(world, [source]);
    expect(result.unlinked).toBe(1);
    expect(result.entities[0].link).toBeUndefined();
  });

  it('runs a second time as a no-op, so reopening the world changes nothing', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: 'gone' } })] };
    const once = syncWorldContent(world, [source]);
    const twice = syncWorldContent({ ...world, dictionaries: once.dictionaries }, [source]);
    expect(twice.unlinked).toBe(0);
    expect(twice.dictionaries).toBe(once.dictionaries);
  });

  it('reads a padded library id the way publishing reads it, so the copy is matched not dropped', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: ' lib-1 ', sourceRevision: 'r2' } })] };
    const result = syncWorldContent(world, [source]);
    expect(result.unlinked).toBe(0);
    expect(result.dictionaries[0].link?.libraryId).toBe(' lib-1 ');
  });

  it('leaves a copy that follows only a published listing alone', () => {
    const world = { items: [], options: [], locations: [],
      placeholders: [],
      entities: [],
      dictionaries: [book({ link: { sourceId: 'listing-1', sourceName: 'Sedge Lore' } })],
    };
    const result = syncWorldContent(world, [source]);
    expect(result.unlinked).toBe(0);
    expect(result.dictionaries).toBe(world.dictionaries);
  });

  it('returns the same arrays when nothing changed, so an open does not dirty the world', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [person()], dictionaries: [book()] };
    const result = syncWorldContent(world, [source]);
    expect(result.entities).toBe(world.entities);
    expect(result.dictionaries).toBe(world.dictionaries);
  });

  it('updates linked entities the same way', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [person({ link: { libraryId: 'lib-2', sourceRevision: 'r1' } })], dictionaries: [] };
    const result = syncWorldContent(world, [
      { id: 'lib-2', name: 'Wren', revision: 'r5', owned: true, data: person({ name: 'Wren the Elder' }) },
    ]);
    expect(result.updated).toBe(1);
    expect(result.entities[0].name).toBe('Wren the Elder');
  });
});
