import { describe, expect, it } from 'vitest';
import type { Dictionary, Entity } from '@/types';
import { NO_READS } from '@/test/arrivedUpdate';
import { applyLibrarySync, planLibrarySync, recordBaselines, type LookedUp, type SyncBaselines } from './librarySync';
import type { ArrivalWorld } from './worldArrival';
import { followedLibraryId } from './publishLinks';
import type { LibrarySource } from './linkedContent';

/** One pass that plans on `before` and applies to `now`. */
function pass<W extends ArrivalWorld>(before: W, now: W, lookedUp: LookedUp, baselines: SyncBaselines = new Map()) {
  const { updates } = planLibrarySync(before, lookedUp);
  recordBaselines(baselines, before, updates);
  return applyLibrarySync(now, lookedUp, updates, baselines, NO_READS);
}

/** The pass over a world nobody edits meanwhile, with every id its copies name looked up. */
function sync<W extends { entities: Entity[]; dictionaries: Dictionary[] }>(world: W, sources: LibrarySource[]) {
  const ids = [...world.entities, ...world.dictionaries].flatMap((copy) => followedLibraryId(copy) ?? []);
  const lookedUp = new Map(ids.map((id) => [id, sources.find((source) => source.id === id) ?? null]));
  return pass(world, world, lookedUp);
}

const book = (over: Partial<Dictionary> = {}): Dictionary => ({
  id: 'book-1', name: 'Sedge Lore', entries: [{ id: 'e1', name: 'Sedge', key: ['sedge'], value: 'Reeds.' }], ...over,
});

const person = (over: Partial<Entity> = {}): Entity => ({
  id: 'ent-1', name: 'Wren', playerDescription: 'A ferryman.', ...over,
});

describe('library sync over a world', () => {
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
    const result = sync(world, [{ id: 'lib-9', name: 'Wren', revision: 'r2', owned: true, data }]);
    expect(result.world.entities[0].traits![0].requires).toEqual([{ all: [{ kind: 'trait', id: 'n-paladin', name: 'Paladin' }] }]);
    expect(result.world.entities[0].traitPlacement).toEqual({ groupId: 'g-cast', order: 2 });
  });

  it.each([
    ['holds none', undefined],
    ['still holds the Skills of another world', ['other-world-skill']],
  ])('keeps the Skills a world gave its copy when the library item %s', (_case, skills) => {
    const data = person({ name: 'Wren the Elder', ...(skills && { skills }) });
    const elder = { id: 'lib-1', name: 'Wren the Elder', revision: 'r2', owned: true, data };
    const link = { libraryId: 'lib-1', sourceRevision: 'r1' };
    const world = { items: [], options: [], locations: [], placeholders: [], dictionaries: [], entities: [person({ id: 'healer', skills: ['sk-heal'], link }), person({ id: 'plain', link })] };
    const [healer, plain] = sync(world, [elder]).world.entities;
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
    const [wolf, ghost, plain] = sync(world, [elder]).world.entities;
    expect(wolf).toMatchObject({ name: 'Wren the Elder', body: { kind: 'body', id: 'b-wolf' } });
    expect(ghost).toMatchObject({ name: 'Wren the Elder', body: { kind: 'none' } });
    expect(plain.name).toBe('Wren the Elder');
    expect(plain).not.toHaveProperty('body');
  });

  it('updates a linked copy of an owned source whose revision moved on', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: 'lib-1', sourceRevision: 'r1' } })] };
    const result = sync(world, [source]);
    expect(result.updated).toBe(1);
    expect(result.world.dictionaries[0].name).toBe('Sedge Lore II');
  });

  it('leaves a local replacement alone', () => {
    const world = { items: [], options: [], locations: [],
      placeholders: [],
      entities: [],
      dictionaries: [book({ link: { libraryId: 'lib-1', sourceRevision: 'r1', localReplacement: true } })],
    };
    const result = sync(world, [source]);
    expect(result.updated).toBe(0);
    expect(result.world.dictionaries[0].name).toBe('Sedge Lore');
  });

  it('leaves a copy that already holds the current revision alone', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: 'lib-1', sourceRevision: 'r2' } })] };
    expect(sync(world, [source]).updated).toBe(0);
  });

  it('leaves a copy of the source of another author alone, which only Check for Updates touches', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: 'lib-1', sourceRevision: 'r1' } })] };
    expect(sync(world, [{ ...source, owned: false }]).updated).toBe(0);
  });

  it('leaves an independent copy alone', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book()] };
    const result = sync(world, [source]);
    expect(result.updated).toBe(0);
    expect(result.unlinked).toEqual([]);
  });

  it('makes a copy of a deleted library item independent, with its content kept', () => {
    const copy = book({ id: 'book-2', name: 'My Notes', link: { libraryId: 'gone', sourceRevision: 'r1' } });
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [copy] };
    const result = sync(world, [source]);
    expect(result.updated).toBe(0);
    // The copy's name in this world, not the deleted item's.
    expect(result.unlinked).toEqual([{ id: 'book-2', name: 'My Notes' }]);
    expect(result.world.dictionaries[0].link).toBeUndefined();
    expect(result.world.dictionaries[0]).toMatchObject({ id: 'book-2', name: 'My Notes', entries: copy.entries });
  });

  it('leaves a copy of a deleted library item following the listing it also came from', () => {
    const world = { items: [], options: [], locations: [],
      placeholders: [],
      entities: [],
      dictionaries: [book({
        link: { libraryId: 'gone', sourceId: 'listing-1', sourceName: 'Sedge Lore', sourceRevision: 'r1', reviewedRevision: 'r1' },
      })],
    };
    const result = sync(world, [source]);
    expect(result.unlinked).toHaveLength(1);
    expect(result.world.dictionaries[0].link).toEqual({ sourceId: 'listing-1', sourceName: 'Sedge Lore' });
  });

  it('makes a local replacement of a deleted library item independent too', () => {
    const world = { items: [], options: [], locations: [],
      placeholders: [],
      entities: [],
      dictionaries: [book({ link: { libraryId: 'gone', sourceRevision: 'r1', localReplacement: true } })],
    };
    const result = sync(world, [source]);
    expect(result.unlinked).toHaveLength(1);
    expect(result.world.dictionaries[0].link).toBeUndefined();
  });

  it('makes a linked entity of a deleted library item independent the same way', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [person({ link: { libraryId: 'gone' } })], dictionaries: [] };
    const result = sync(world, [source]);
    expect(result.unlinked).toHaveLength(1);
    expect(result.world.entities[0].link).toBeUndefined();
  });

  it('runs a second time as a no-op, so reopening the world changes nothing', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: 'gone' } })] };
    const once = sync(world, [source]);
    const twice = sync({ ...world, dictionaries: once.world.dictionaries }, [source]);
    expect(twice.unlinked).toEqual([]);
    expect(twice.world.dictionaries).toBe(once.world.dictionaries);
  });

  it('reads a padded library id the way publishing reads it, so the copy is matched not dropped', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [], dictionaries: [book({ link: { libraryId: ' lib-1 ', sourceRevision: 'r2' } })] };
    const result = sync(world, [source]);
    expect(result.unlinked).toEqual([]);
    expect(result.world.dictionaries[0].link?.libraryId).toBe(' lib-1 ');
  });

  it('leaves a copy that follows only a published listing alone', () => {
    const world = { items: [], options: [], locations: [],
      placeholders: [],
      entities: [],
      dictionaries: [book({ link: { sourceId: 'listing-1', sourceName: 'Sedge Lore' } })],
    };
    const result = sync(world, [source]);
    expect(result.unlinked).toEqual([]);
    expect(result.world.dictionaries).toBe(world.dictionaries);
  });

  it('returns the same arrays when nothing changed, so an open does not dirty the world', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [person()], dictionaries: [book()] };
    const result = sync(world, [source]);
    expect(result.world.entities).toBe(world.entities);
    expect(result.world.dictionaries).toBe(world.dictionaries);
  });

  it('updates linked entities the same way', () => {
    const world = { items: [], options: [], locations: [], placeholders: [], entities: [person({ link: { libraryId: 'lib-2', sourceRevision: 'r1' } })], dictionaries: [] };
    const result = sync(world, [
      { id: 'lib-2', name: 'Wren', revision: 'r5', owned: true, data: person({ name: 'Wren the Elder' }) },
    ]);
    expect(result.updated).toBe(1);
    expect(result.world.entities[0].name).toBe('Wren the Elder');
  });
});

describe('library sync over a world edited while files load', () => {
  const lib: LibrarySource = { id: 'lib-1', name: 'Wren', revision: 'r2', owned: true, data: person({ name: 'Wren the Elder' }) };
  const linked = person({ link: { libraryId: 'lib-1', sourceRevision: 'r1' } });
  const lookedUp = new Map([['lib-1', lib]]);

  it('leaves a copy it did not look up, since nothing says its library item is gone', () => {
    const now = { entities: [linked, person({ id: 'late', link: { libraryId: 'lib-9', sourceRevision: 'r1' } })] };
    const result = pass({ entities: [linked] }, now, lookedUp);
    expect(result.unlinked).toEqual([]);
    expect(result.world.entities[0].name).toBe('Wren the Elder');
    expect(result.world.entities[1]).toBe(now.entities[1]);
  });

  it('leaves a copy that started to follow the item meanwhile, whose files it did not read', () => {
    const late = person({ id: 'late', link: { libraryId: 'lib-1', sourceRevision: 'r1' } });
    const result = pass({ entities: [linked] }, { entities: [linked, late] }, lookedUp);
    expect(result.updated).toBe(1);
    expect(result.world.entities[1]).toBe(late);
  });

  it('leaves a copy whose content changed, and returns the world itself when that was the only one', () => {
    const now = { entities: [{ ...linked, playerDescription: 'My edit.' }] };
    const result = pass({ entities: [linked] }, now, lookedUp);
    expect(result.updated).toBe(0);
    expect(result.world).toBe(now);
  });

  it('still leaves an edited copy in a later pass, until a save moves its revision', () => {
    const baselines: SyncBaselines = new Map();
    const edited = { entities: [{ ...linked, playerDescription: 'My edit.' }] };
    pass({ entities: [linked] }, edited, lookedUp, baselines);
    expect(pass(edited, edited, lookedUp, baselines).updated).toBe(0);

    const saved = { entities: [{ ...edited.entities[0], link: { ...linked.link, sourceRevision: 'saved' } }] };
    expect(pass(saved, saved, lookedUp, baselines).world.entities[0].name).toBe('Wren the Elder');
  });

  it('updates a copy that holds the same content in new objects', () => {
    const traits = () => [{ id: 't', name: 'Oath', modifiers: [] }];
    const result = pass({ entities: [{ ...linked, traits: traits() }] }, { entities: [{ ...linked, traits: traits() }] }, lookedUp);
    expect(result.updated).toBe(1);
  });
});
