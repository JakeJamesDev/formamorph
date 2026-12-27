import { describe, it, expect } from 'vitest';
import {
  buildWorldUpdateReview, defaultWorldUpdateAction, keepInstalledCopies, protectedCopies,
  worldUpdateRowKey, type HeldSource, type ProtectedCopy, type WorldUpdateRow,
} from './worldUpdateReview';
import { linkInstalledSources, type DependencyRow, type InstalledSource } from './worldDependencies';
import { needsReview, type UpdateAction } from './componentUpdates';
import type { Dictionary, Entity, MediaFileEntry, Placeholder, World, WorldOverview, WorldVrm } from '@/types';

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

const placeholder = (id: string, name: string): Placeholder =>
  ({ id, name, values: [{ id: `${id}-v`, text: name }] });

describe('keepInstalledCopies', () => {
  const link = { libraryId: 'lib-a', sourceId: 'src-a', sourceRevision: 'R1', sourceName: 'Marsh Warden' };
  const mine = {
    ...entity('e-mine', 'Marsh Warden', { ...link, localReplacement: true }),
    aiDescription: 'My own warden.',
  } as Entity;
  const theirs = {
    ...entity('e-theirs', 'Marsh Warden', { ...link, sourceRevision: 'R2' }),
    aiDescription: 'The warden as the author wrote it.',
  } as Entity;

  const protect = (action: ProtectedCopy['action'], installed?: ProtectedCopy['installed']): ProtectedCopy[] =>
    [{ itemId: 'e-mine', sourceId: 'src-a', action, ...(installed ? { installed } : {}) }];

  /** What a dropped requirement protects: the author may have embedded their copy with no record. */
  const protectDropped = (): ProtectedCopy[] => [{ itemId: 'e-mine', sourceId: 'src-a', action: 'unlink', embedded: true }];

  it('keeps the player content over the author version and records the revision they declined', () => {
    const next = keepInstalledCopies(
      worldWith({ entities: [theirs] }), { entities: [mine] },
      protect('keep', { sourceId: 'src-a', libraryId: 'lib-a', name: 'Marsh Warden', revision: 'R2' }),
    );

    expect(next.entities).toHaveLength(1);
    expect(next.entities[0].aiDescription).toBe('My own warden.');
    expect(next.entities[0].link).toMatchObject({
      libraryId: 'lib-a', reviewedRevision: 'R2', localReplacement: true,
    });
  });

  it('carries across the placeholders a kept copy’s own traits and Pins use', () => {
    const pinned: Entity = {
      ...mine,
      traits: [{
        id: 't', name: '{{ph:ph-trait:world:x1}}', modifiers: [],
        placeholderPins: [{ placeholderId: 'ph-pinned', value: '{{ph:ph-text:world:x2}}' }],
      }],
    };
    const held = ['ph-trait', 'ph-pinned', 'ph-text', 'ph-unused'].map((id) => placeholder(id, id));

    const next = keepInstalledCopies(
      worldWith({ entities: [theirs] }), { entities: [pinned], placeholders: held }, protect('unlink'),
    );

    expect(next.placeholders?.map((p) => p.id)).toEqual(['ph-trait', 'ph-pinned', 'ph-text']);
  });

  it('leaves an unprotected copy exactly as the author published it', () => {
    const next = keepInstalledCopies(worldWith({ entities: [theirs] }), { entities: [mine] }, []);

    expect(next.entities[0].aiDescription).toBe('The warden as the author wrote it.');
  });

  it('unlinks a protected copy and keeps its content', () => {
    const next = keepInstalledCopies(worldWith({ entities: [theirs] }), { entities: [mine] }, protect('unlink'));

    expect(next.entities[0].aiDescription).toBe('My own warden.');
    expect(next.entities[0].link).toBeUndefined();
  });

  it('keeps a dropped requirement the author removed from the world outright', () => {
    const next = keepInstalledCopies(worldWith({ entities: [] }), { entities: [mine] }, protect('unlink'));

    expect(next.entities).toHaveLength(1);
    expect(next.entities[0].aiDescription).toBe('My own warden.');
    expect(next.entities[0].link).toBeUndefined();
  });

  it('stands in for the copy a dropped requirement leaves embedded, rather than adding a second one', () => {
    // Publishing an unchecked source embeds its content with the link record stripped, so the incoming
    // copy names no listing at all. Matching it by name is what keeps the world from holding two wardens.
    const { link: _embedded, ...embedded } = theirs;
    const next = keepInstalledCopies(
      worldWith({ entities: [embedded as Entity] }), { entities: [mine] }, protectDropped(),
    );

    expect(next.entities).toHaveLength(1);
    expect(next.entities[0].aiDescription).toBe('My own warden.');
  });

  it('never takes the slot of an unrelated namesake when the source is still required', () => {
    // A still-required source always publishes a copy naming it, so a copy naming nothing is somebody
    // else's. Matching this one by name would silently replace content the update was never about.
    const namesake = {
      ...entity('e-namesake', 'Marsh Warden'), aiDescription: 'An unrelated warden the author wrote.',
    } as Entity;
    // `keep` with no `embedded`: the row is a changed requirement, not a dropped one.
    const next = keepInstalledCopies(
      worldWith({ entities: [namesake] }), { entities: [mine] }, [{ itemId: 'e-mine', sourceId: 'src-a', action: 'keep' }],
    );

    expect(next.entities).toHaveLength(2);
    expect(next.entities[0].aiDescription).toBe('An unrelated warden the author wrote.');
  });

  it('never takes the slot of a copy that follows a different listing', () => {
    const other = {
      ...entity('e-other', 'Marsh Warden', { libraryId: 'lib-z', sourceId: 'src-z', sourceRevision: 'R1' }),
      aiDescription: 'A different warden, from a different source.',
    } as Entity;
    const next = keepInstalledCopies(worldWith({ entities: [other] }), { entities: [mine] }, protectDropped());

    expect(next.entities).toHaveLength(2);
    expect(next.entities[0].aiDescription).toBe('A different warden, from a different source.');
  });

  it('carries over a shared placeholder the kept copy reaches and the new world lacks', () => {
    const shared = placeholder('ph-1', 'Fen Dialect');
    const chipped = { ...mine, aiDescription: 'Speaks {{ph:ph-1:world:pl-1}}.' } as Entity;
    const next = keepInstalledCopies(
      worldWith({ entities: [theirs], placeholders: [placeholder('ph-2', 'Weather')] }),
      { entities: [chipped], placeholders: [shared, placeholder('ph-9', 'Unused')] },
      protect('keep'),
    );

    expect(next.placeholders?.map((p) => p.id)).toEqual(['ph-2', 'ph-1']);
  });

  it('leaves a shared placeholder the new world already has alone', () => {
    const shared = placeholder('ph-1', 'Fen Dialect');
    const chipped = { ...mine, aiDescription: 'Speaks {{ph:ph-1:world:pl-1}}.' } as Entity;
    const next = keepInstalledCopies(
      worldWith({ entities: [theirs], placeholders: [shared] }),
      { entities: [chipped], placeholders: [shared] },
      protect('keep'),
    );

    expect(next.placeholders).toHaveLength(1);
  });

  it('drops a folder and a location the new world no longer has', () => {
    const placed = { ...mine, groupId: 'g-old', locations: ['loc-old', 'loc-kept'] } as Entity;
    const next = keepInstalledCopies(
      worldWith({
        entities: [theirs],
        entityGroups: [{ id: 'g-new', name: 'Wardens', parentId: null }],
        locations: [{ id: 'loc-kept', name: 'The Landing' }] as World['locations'],
      }),
      { entities: [placed] },
      protect('keep'),
    );

    expect(next.entities[0].groupId).toBeUndefined();
    expect(next.entities[0].locations).toEqual(['loc-kept']);
  });

  describe('the media a kept copy shows', () => {
    const image = (id: string, name: string, data = `data:image/png;base64,${id}`): MediaFileEntry => ({ id, name, kind: 'image', data });
    const avatar = (name: string, data: string): WorldVrm => ({ name, file: { data, type: 'model/vrm', name: `${name}.vrm`, size: 1 } });
    const holding = (over: Partial<WorldOverview>) => ({ worldOverview: { name: 'Sedge Landing', ...over } as WorldOverview });

    it.each(['keep', 'unlink'] as const)('brings its images, sound and Avatar into a new world that lacks them, on %s', (action) => {
      const kept: Entity = {
        ...mine, images: [{ mediaId: 'm-face' }], sound: { mediaId: 'm-hum' }, vrmPick: { kind: 'world', id: 'v-mine' },
      };
      const hum: MediaFileEntry = { id: 'm-hum', name: 'hum', kind: 'sound', data: 'data:audio/ogg;base64,hum' };
      const previous = {
        entities: [kept],
        ...holding({ mediaList: { 'm-face': image('m-face', 'face'), 'm-hum': hum, 'm-other': image('m-other', 'other') }, vrmStore: { 'v-mine': avatar('Mine', 'mine') } }),
      };
      const author = image('m-author', 'portrait');

      const next = keepInstalledCopies(worldWith({ entities: [theirs], ...holding({ mediaList: { 'm-author': author } }) }), previous, protect(action));

      expect(next.entities[0]).toMatchObject({ images: kept.images, sound: kept.sound, vrmPick: kept.vrmPick });
      expect(next.worldOverview.mediaList).toEqual({ 'm-author': author, 'm-face': image('m-face', 'face'), 'm-hum': hum });
      expect(next.worldOverview.vrmStore).toEqual({ 'v-mine': avatar('Mine', 'mine') });
    });

    it('brings a Layered Image with every Variant it draws', () => {
      const rig = { id: 'm-rig', name: 'rig', kind: 'layered' as const, layers: [{ id: 'l1', name: 'Coat', variants: [{ mediaId: 'm-red' }, { mediaId: 'm-blue' }] }] };
      const mediaList = { 'm-rig': rig, 'm-red': image('m-red', 'red'), 'm-blue': image('m-blue', 'blue') };

      const next = keepInstalledCopies(
        worldWith({ entities: [theirs] }), { entities: [{ ...mine, images: [{ mediaId: 'm-rig' }] }], ...holding({ mediaList }) }, protect('keep'),
      );

      expect(next.worldOverview.mediaList).toEqual(mediaList);
    });

    it('renames a carried image whose name the new world gives to another, and leaves an entry both hold alone', () => {
      const next = keepInstalledCopies(
        worldWith({ entities: [theirs], ...holding({ mediaList: { 'm-author': image('m-author', 'Face'), 'm-both': image('m-both', 'coat', 'data:image/png;base64,full') } }) }),
        {
          entities: [{ ...mine, images: [{ mediaId: 'm-face' }, { mediaId: 'm-both' }] }],
          ...holding({ mediaList: { 'm-face': image('m-face', 'face'), 'm-both': image('m-both', 'coat', 'data:image/webp;base64,small') } }),
        },
        protect('keep'),
      );

      expect(next.worldOverview.mediaList).toEqual({
        'm-author': image('m-author', 'Face'), 'm-both': image('m-both', 'coat', 'data:image/png;base64,full'),
        'm-face': { ...image('m-face', 'face'), name: 'face (2)' },
      });
    });

    it('keeps the player’s Avatar beside the author’s when both sit under one id', () => {
      const previous = { entities: [{ ...mine, vrmPick: { kind: 'world' as const, id: 'v' } }], ...holding({ vrmStore: { v: avatar('Warden', 'mine') } }) };

      const next = keepInstalledCopies(
        worldWith({ entities: [theirs], ...holding({ vrmStore: { v: avatar('Warden', 'theirs') } }) }), previous, protect('keep'),
      );

      const pick = next.entities[0].vrmPick as { kind: 'world'; id: string };
      expect(pick.id).not.toBe('v');
      expect(next.worldOverview.vrmStore?.[pick.id].file.data).toBe('mine');
      expect(next.worldOverview.vrmStore?.v.file.data).toBe('theirs');
    });

    it('changes no store when the new world already holds what the kept copy shows', () => {
      const both = holding({ mediaList: { 'm-face': image('m-face', 'face') }, vrmStore: { v: avatar('Warden', 'same') } });
      const incoming = worldWith({ entities: [theirs], ...both });

      const next = keepInstalledCopies(
        incoming, { entities: [{ ...mine, images: [{ mediaId: 'm-face' }], vrmPick: { kind: 'world', id: 'v' } }], ...both }, protect('keep'),
      );

      expect(next.worldOverview).toBe(incoming.worldOverview);
    });
  });

  it('protects a book the same way, in the dictionary list', () => {
    const book = {
      id: 'd-mine', name: 'Marsh Lore', description: 'My notes.',
      entries: [{ id: 'x', name: 'Reeds', key: ['reeds'], value: 'Mine.' }],
      link: { libraryId: 'lib-b', sourceId: 'src-b', sourceRevision: 'R1' },
    } as Dictionary;
    const authored = { ...book, id: 'd-theirs', description: 'Their notes.' } as Dictionary;

    const next = keepInstalledCopies(
      worldWith({ dictionaries: [authored] }), { dictionaries: [book] },
      [{ itemId: 'd-mine', sourceId: 'src-b', action: 'keep' }],
    );

    expect(next.dictionaries[0].description).toBe('My notes.');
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

  it.each([['a', 'b'], ['b', 'a']])('places by id before listing, with %s listed first', (one, two) => {
    const previous = { entities: [copy(one, `text-${one}`), copy(two, `text-${two}`)] };
    const protect: ProtectedCopy[] = [one, two].map((itemId) => ({ itemId, sourceId: 'src-a', action: 'keep' }));

    const next = keepInstalledCopies(worldWith({ entities: [authors('b')] }), previous, protect);

    expect(texts(next).sort()).toEqual([['a', 'text-a'], ['b', 'text-b']]);
  });

  it('leaves the author version with the copy the player updated, and adds the kept one', () => {
    const previous = { entities: [copy('a', 'First'), copy('b', 'Second')] };

    const next = keepInstalledCopies(
      worldWith({ entities: [authors('b')] }), previous, [{ itemId: 'a', sourceId: 'src-a', action: 'keep' }],
    );

    expect(texts(next)).toEqual([['b', 'Author'], ['a', 'First']]);
  });

  it('never takes by name an item that is another item in the previous world', () => {
    const namesake = { ...entity('e-own', 'Marsh Warden'), aiDescription: 'Independent' } as Entity;

    const next = keepInstalledCopies(
      worldWith({ entities: [namesake] }), { entities: [copy('e-mine', 'Mine'), namesake] },
      [{ itemId: 'e-mine', sourceId: 'src-a', action: 'unlink', embedded: true }],
    );

    expect(texts(next)).toEqual([['e-own', 'Independent'], ['e-mine', 'Mine']]);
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
