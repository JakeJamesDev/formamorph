import { describe, it, expect } from 'vitest';
import {
  buildWorldUpdateReview, defaultWorldUpdateAction, keepInstalledCopies, protectedCopies,
  worldUpdateRowKey, type HeldSource, type WorldUpdateRow,
} from './worldUpdateReview';
import { linkInstalledSources, type DependencyRow, type InstalledSource } from './worldDependencies';
import { needsReview, type UpdateAction } from './componentUpdates';
import { blueprintWorld } from '@/test/worldArrivalKinds';
import type { Entity, World } from '@/types';

/** A required source the server still resolves, as a dependency row. */
const dependency = (id: string, name: string, updatedAt: string): DependencyRow => ({
  id, status: 'ok', listing: { _id: id, name, kind: 'entity', updated_at: updatedAt },
});

const held = (sourceId: string, revision: string, sourceUpdatedAt: string): HeldSource =>
  ({ sourceId, revision, sourceUpdatedAt });

/** Two listing versions, as real stamps: the comparison parses them as dates. */
const T1 = '2026-09-01T00:00:00.000Z';
const T2 = '2026-09-08T00:00:00.000Z';

const entity = (id: string, name: string, link?: Entity['link']): Entity =>
  ({ id, name, ...(link ? { link } : {}) }) as Entity;

const row = (rows: WorldUpdateRow[], sourceId: string) => rows.find((r) => r.sourceId === sourceId);

describe('buildWorldUpdateReview', () => {
  it('lists a component whose listing republished after the library took its copy', () => {
    const world = {
      entities: [entity('e1', 'Marsh Warden', { libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1' })],
    };
    const rows = buildWorldUpdateReview(world, [dependency('src-a', 'Marsh Warden', T2)], [held('src-a', 'R1', T1)]);

    expect(row(rows, 'src-a')).toMatchObject({ rowKind: 'changed', state: 'linked', itemId: 'e1' });
  });

  it('omits an unmodified copy whose listing has not moved', () => {
    const world = {
      entities: [entity('e1', 'Marsh Warden', { libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1' })],
    };
    const rows = buildWorldUpdateReview(world, [dependency('src-a', 'Marsh Warden', T1)], [held('src-a', 'R1', T1)]);

    expect(rows).toEqual([]);
  });

  it('lists a local replacement whose listing has not moved, so the update cannot discard it', () => {
    const world = {
      entities: [entity('e1', 'Marsh Warden', {
        libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1', localReplacement: true,
      })],
    };
    const rows = buildWorldUpdateReview(world, [dependency('src-a', 'Marsh Warden', T1)], [held('src-a', 'R1', T1)]);

    expect(row(rows, 'src-a')).toMatchObject({ rowKind: 'changed', state: 'local-replacement' });
    expect(defaultWorldUpdateAction(row(rows, 'src-a')!)).toBe('keep');
  });

  it('lists a copy that is behind its own library item, even where the listing stood still', () => {
    // The player updated the library item from somewhere else and left this world behind.
    const world = {
      entities: [entity('e1', 'Marsh Warden', { libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1' })],
    };
    const rows = buildWorldUpdateReview(world, [dependency('src-a', 'Marsh Warden', T1)], [held('src-a', 'R2', T1)]);

    expect(row(rows, 'src-a')?.rowKind).toBe('changed');
  });

  const declined = {
    entities: [entity('e1', 'Marsh Warden', {
      libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1', reviewedRevision: 'R2',
    })],
  };

  it('lists a declined revision the write would still install, starting on Keep Mine', () => {
    const rows = buildWorldUpdateReview(declined, [dependency('src-a', 'Marsh Warden', T1)], [held('src-a', 'R2', T1)]);

    expect(row(rows, 'src-a')).toMatchObject({ rowKind: 'changed', state: 'linked', declined: true });
    expect(defaultWorldUpdateAction(row(rows, 'src-a')!)).toBe('keep');
  });

  it('says nothing about a declined revision once the library holds the copy’s own again', () => {
    const rows = buildWorldUpdateReview(declined, [dependency('src-a', 'Marsh Warden', T1)], [held('src-a', 'R1', T1)]);

    expect(rows).toEqual([]);
  });

  it('lists a source the world now requires and holds no copy of', () => {
    const rows = buildWorldUpdateReview({ entities: [] }, [dependency('src-b', 'Fen Lore', T2)], []);

    expect(row(rows, 'src-b')).toMatchObject({ rowKind: 'added', name: 'Fen Lore' });
    expect(defaultWorldUpdateAction(row(rows, 'src-b')!)).toBe('update');
  });

  it('lists a copy whose listing left the required set', () => {
    const world = {
      entities: [entity('e1', 'Marsh Warden', {
        libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1', sourceName: 'Marsh Warden',
      })],
    };
    const rows = buildWorldUpdateReview(world, [], [held('src-a', 'R1', T1)]);

    expect(row(rows, 'src-a')).toMatchObject({ rowKind: 'dropped', name: 'Marsh Warden' });
    expect(defaultWorldUpdateAction(row(rows, 'src-a')!)).toBe('unlink');
  });

  it('ignores a copy that follows a library item alone, which no listing can speak for', () => {
    const world = { entities: [entity('e1', 'My Own', { libraryId: 'lib-x', sourceRevision: 'R1' })] };

    expect(buildWorldUpdateReview(world, [], [])).toEqual([]);
  });

  it('lists a new required source the server could not resolve, rather than leaving it out', () => {
    // Omitting it would promise a review of the new required set and withhold the one row that fails.
    const gone: DependencyRow = { id: 'src-c', status: 'not_found' };
    const rows = buildWorldUpdateReview({ entities: [] }, [gone], []);

    expect(row(rows, 'src-c')).toMatchObject({ rowKind: 'added', unavailable: true });
  });
});

describe('protectedCopies', () => {
  const changed = (state: 'linked' | 'local-replacement'): WorldUpdateRow =>
    ({ sourceId: 'src-a', itemId: 'e1', name: 'Marsh Warden', rowKind: 'changed', library: 'entity', state });
  const dropped: WorldUpdateRow =
    { sourceId: 'src-d', itemId: 'd1', name: 'Fen Dialect', rowKind: 'dropped', library: 'dictionary', state: 'linked' };
  const landed = { sourceId: 'src-a', libraryId: 'lib-a', name: 'Marsh Warden', revision: 'R2' };

  it('protects nothing for a row the player updated and the run installed', () => {
    expect(protectedCopies([changed('linked')], { e1: 'update' }, [landed])).toEqual([]);
  });

  it('protects a row whose source would not install, whatever the player chose', () => {
    // The author's version is not there to take, so the copy keeps what it has and the failure is reported.
    expect(protectedCopies([changed('linked')], { e1: 'update' }, []))
      .toEqual([{ itemId: 'e1', sourceId: 'src-a', action: 'keep' }]);
  });

  it('carries the library item into a Keep Mine, so the copy still follows it', () => {
    expect(protectedCopies([changed('local-replacement')], {}, [landed]))
      .toEqual([{ itemId: 'e1', sourceId: 'src-a', action: 'keep', installed: landed }]);
  });

  it('marks a dropped requirement embedded, and no other row', () => {
    const held = protectedCopies([changed('linked'), dropped], { e1: 'keep' }, [landed]);

    expect(held).toEqual([
      { itemId: 'e1', sourceId: 'src-a', action: 'keep', installed: landed },
      { itemId: 'd1', sourceId: 'src-d', action: 'unlink', embedded: true },
    ]);
  });
});

/** A world as the update writes it: the author's new content, with room for what the review protects. */
const worldWith = (over: Partial<World>): World => ({
  id: 'w1',
  worldOverview: { name: 'Sedge Landing' },
  stats: [], locations: [], entities: [], traits: [], statUpdates: [], dictionaries: [],
  ...over,
}) as World;

describe('keepInstalledCopies', () => {
  const link = { libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1', sourceName: 'Marsh Warden' };
  const mine: Entity = { ...entity('e-mine', 'Marsh Warden', { ...link, localReplacement: true }), aiDescription: 'My own warden.' };
  const theirs: Entity = {
    ...entity('e-theirs', 'Marsh Warden', { ...link, sourceRevision: 'R2' }), aiDescription: 'The warden as the author wrote it.',
  };

  it('leaves an unprotected copy exactly as the author published it', () => {
    const next = keepInstalledCopies(worldWith({ entities: [theirs] }), { entities: [mine] }, []);

    expect(next.entities[0].aiDescription).toBe('The warden as the author wrote it.');
  });

  it('brings the linked Blueprint trait and stat, and the Blueprint a Copy reads', () => {
    const kept: Entity = {
      ...mine,
      traitLinks: [{ id: 'k1', originalId: 'w-brave', kind: 'trait', originalName: 'Brave', groupId: null }],
      statLinks: [{ id: 'k2', originalId: 'w-vigor', kind: 'stat', originalName: 'Vigor', groupId: null }],
      placeholders: [{ id: 'c-garb', name: 'Garb', blueprintId: 'w-garb', values: [] }],
    };
    const previous = { ...blueprintWorld(), entities: [kept] };

    const next = keepInstalledCopies(worldWith({ entities: [theirs] }), previous, [{ itemId: 'e-mine', sourceId: 'src-a', action: 'keep' }]);

    expect.soft(next.traits?.map((t) => t.id)).toEqual(['w-brave']);
    expect.soft(next.stats?.map((s) => s.id)).toEqual(['w-vigor']);
    expect.soft(next.placeholders?.map((p) => p.id)).toEqual(['w-garb']);
  });
});

describe('later world updates', () => {
  const stored = { libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1', sourceName: 'Marsh Warden' };
  const installed: InstalledSource = { sourceId: 'src-a', libraryId: 'lib-a', name: 'Marsh Warden', revision: 'R2' };
  const required = [dependency('src-a', 'Marsh Warden', T1)];
  /** The library holds the revision the last update installed, and the listing has not moved since. */
  const library = [held('src-a', 'R2', T1)];
  const copy = (id: string, text: string, link: Entity['link'] = stored): Entity =>
    ({ ...entity(id, 'Marsh Warden', link), aiDescription: text }) as Entity;
  const authors = (id = 'e-author') => copy(id, 'Author', { sourceId: 'src-a' });

  /** One update as the coordinator runs it: review, answer, then write. */
  const update = (
    previous: World, incoming: World, answers: Record<string, UpdateAction> = {},
    sources: InstalledSource[] = [installed],
  ) => {
    const rows = buildWorldUpdateReview(previous, required, library);
    return keepInstalledCopies(
      linkInstalledSources(incoming, sources), previous, protectedCopies(rows, answers, sources),
    );
  };
  const texts = (world: World) => world.entities.map((item) => [item.id, item.aiDescription]);

  it('keeps a copy nobody edited through a second update that changes only the world', () => {
    const first = update(
      worldWith({ entities: [copy('e-mine', 'Mine', { ...stored, localReplacement: false })] }),
      worldWith({ entities: [authors()] }), { 'e-mine': 'keep' },
    );

    expect(first.entities[0].link).toMatchObject({ reviewedRevision: 'R2', sourceRevision: 'R1' });
    const rows = buildWorldUpdateReview(first, required, library);
    expect(rows).toMatchObject([{ itemId: 'e-mine', rowKind: 'changed', state: 'linked' }]);
    expect(defaultWorldUpdateAction(rows[0])).toBe('keep');
    expect(texts(update(first, worldWith({ entities: [authors()] })))).toEqual([['e-mine', 'Mine']]);
  });

  it('takes the author version on Update, and stops listing the copy for that revision', () => {
    const declined = worldWith({ entities: [copy('e-mine', 'Mine', { ...stored, reviewedRevision: 'R2' })] });

    const next = update(declined, worldWith({ entities: [authors()] }), { 'e-mine': 'update' });

    expect(texts(next)).toEqual([['e-author', 'Author']]);
    expect(buildWorldUpdateReview(next, required, library)).toEqual([]);
  });

  it('gives two copies of one listing two rows and two answers', () => {
    const edited = { ...stored, localReplacement: true };
    const previous = worldWith({ entities: [copy('a', 'First', edited), copy('b', 'Second', edited)] });
    const rows = buildWorldUpdateReview(previous, required, library);

    expect(rows.map(worldUpdateRowKey)).toEqual(['a', 'b']);
    expect(texts(update(previous, worldWith({ entities: [authors()] }))))
      .toEqual([['a', 'First'], ['b', 'Second']]);
    expect(texts(update(previous, worldWith({ entities: [authors('a')] }), { a: 'update' })))
      .toEqual([['a', 'Author'], ['b', 'Second']]);
  });

  it('keeps holding a Keep Mine that left the library item as it was', () => {
    // The player's edits are in the library item and the copy is synced to it, so Keep Mine installs R1 again.
    const unchanged: InstalledSource = { ...installed, revision: 'R1' };
    const previous = worldWith({ entities: [copy('e-mine', 'Mine')] });
    const first = keepInstalledCopies(
      linkInstalledSources(worldWith({ entities: [authors()] }), [unchanged]), previous,
      protectedCopies(
        buildWorldUpdateReview(previous, [dependency('src-a', 'Marsh Warden', T2)], [held('src-a', 'R1', T1)]),
        { 'e-mine': 'keep' }, [unchanged],
      ),
    );

    const rows = buildWorldUpdateReview(first, required, [held('src-a', 'R1', T1)]);
    expect(rows).toMatchObject([{ itemId: 'e-mine', declined: true }]);
    expect(defaultWorldUpdateAction(rows[0])).toBe('keep');
    expect(needsReview(first.entities[0].link, 'R1')).toBe(false);
  });

  it.each([
    ['keep', 'R1'],
    ['update', undefined],
  ] as const)('records a decline on %s only when the source would not install', (answer, mark) => {
    const previous = worldWith({ entities: [copy('e-mine', 'Mine')] });

    const next = keepInstalledCopies(
      worldWith({ entities: [authors()] }), previous,
      protectedCopies(
        buildWorldUpdateReview(previous, [dependency('src-a', 'Marsh Warden', T2)], [held('src-a', 'R1', T1)]),
        { 'e-mine': answer }, [],
      ),
    );

    expect(texts(next)).toEqual([['e-mine', 'Mine']]);
    expect(next.entities[0].link?.reviewedRevision).toBe(mark);
  });

  it('titles the rows of one listing with each copy’s own name', () => {
    const edited = { ...stored, localReplacement: true };
    const named = (id: string, name: string): Entity => ({ ...copy(id, id, edited), name });

    const rows = buildWorldUpdateReview(
      worldWith({ entities: [named('a', 'Reed Warden'), named('b', ' ')] }), required, library,
    );

    expect(rows.map((item) => item.name)).toEqual(['Reed Warden', 'Marsh Warden']);
  });

  it('protects every listed copy of a source the update could not install', () => {
    const edited = { ...stored, localReplacement: true };
    const previous = worldWith({ entities: [copy('a', 'First', edited), copy('b', 'Second', edited)] });

    const next = update(previous, worldWith({ entities: [authors('a')] }), { a: 'update', b: 'update' }, []);

    expect(texts(next)).toEqual([['a', 'First'], ['b', 'Second']]);
  });
});
