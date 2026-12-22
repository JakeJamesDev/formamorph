// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startBatchArrival, type BatchFile } from './batchArrival';
import { READABLE_FORMATS } from './contentFormat';
import type { ComponentFileSource } from './componentFileLinks';
import { buildDictionaryFile, parseDictionaryFile } from './dictionaryFile';
import { buildEntityCardData, exportEntityCard, importCharacterFile, parseEntityCardData } from './entityFile';
import { LIBRARIES, libraryItemData, type LibraryKind } from './librarySources';
import { libraryRevision, type LinkableContent } from './linkedContent';
import { STORE_TARGETS } from './backupRestore';
import type { IdRecord } from './backupIndex';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import { makeVrm1 } from '@/test/glbFixture';
import type { CommunityLink, Dictionary, Entity, LibraryDetails } from '@/types';

const user = vi.hoisted(() => ({ current: null as { id: string } | null }));
vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => user.current } }));

// Stubbed canvas: deterministic, as one browser's encoder is.
const webp = vi.hoisted(() => (payload: string): string => {
  const body = new TextEncoder().encode(payload);
  const pad = body.length & 1;
  const bytes = new Uint8Array(20 + body.length + pad);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('RIFF'), 0);
  view.setUint32(4, bytes.length - 8, true);
  bytes.set(new TextEncoder().encode('WEBPVP8 '), 8);
  view.setUint32(16, body.length, true);
  bytes.set(body, 20);
  return `data:image/webp;base64,${btoa(String.fromCharCode(...bytes))}`;
});
vi.mock('./imageOptim', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./imageOptim')>()),
  optimizeToWebpDataUrl: vi.fn(async (url: string) => webp(`encoded:${url}`)),
  measureDataUrl: vi.fn(async () => ({ w: 64, h: 64, bytes: 100 })),
}));
vi.mock('./morphArtCanvas', () => ({ morphCardImage: vi.fn(async (seed: string, name: string) => webp(`art:${seed}:${name}`)) }));

const KINDS = ['entity', 'dictionary'] as const;
const OLD = '2026-01-01T00:00:00.000Z';

const content = (kind: LibraryKind, text: string, over: object = {}): LinkableContent => ({
  id: 'from-the-publisher', name: 'Sedge',
  ...(kind === 'entity' ? { aiDescription: text } : { entries: [{ id: 'd1', name: 'Tide', key: ['tide'], value: text }] }),
  ...over,
} as unknown as Entity | Dictionary);

/** Content as a file of it reads back. */
const asFile = (kind: LibraryKind, text: string, over: object = {}): LinkableContent => {
  const source = content(kind, text, over);
  return 'entries' in source ? parseDictionaryFile(buildDictionaryFile(source)) : parseEntityCardData(buildEntityCardData(source));
};

type Held = CommunityLink & { libraryDetails?: LibraryDetails; data?: object };

/** A downloaded, unedited copy of `listing-1`, unless `over` says otherwise. Written as a backup restore does. */
async function hold(kind: LibraryKind, text: string, { data, ...fields }: Held = {}): Promise<void> {
  const target = STORE_TARGETS[kind === 'entity' ? 'entities' : 'dictionaries'];
  const db = await target.open();
  try {
    await target.write(db, [{
      id: 'held', name: 'Sedge', createdAt: OLD, sourceId: 'listing-1', downloadedAt: OLD, dirty: false,
      ...fields, data: { ...content(kind, text), id: 'held', ...data },
    } as IdRecord]);
  } finally {
    db.close();
  }
}

const EDITED: Held = { dirty: true, editedAt: '2026-02-02T00:00:00.000Z' };
/** A copy a file stored, not edited since. */
const FROM_FILE: Held = { dirty: true, editedAt: OLD };
const OWN: Held = { sourceId: undefined, downloadedAt: undefined };

const byListing: ComponentFileSource = { sourceId: 'listing-1', sourceName: 'Sedge' };

const rows = (kind: LibraryKind) => LIBRARIES[kind].list();
const remove = (kind: LibraryKind, id: string) => (
  kind === 'entity' ? EntityStorageService.deleteEntity(id) : DictionaryStorageService.deleteDictionary(id));
const textOf = async (kind: LibraryKind, id = 'held') => {
  const data = await libraryItemData(kind, id);
  if (!data) return undefined;
  return 'entries' in data ? data.entries[0].value : (data as Entity).aiDescription;
};

beforeEach(async () => {
  user.current = null;
  for (const kind of KINDS) for (const row of await rows(kind)) await remove(kind, row.id);
});

describe.each(KINDS)('a batch of %s files', (kind) => {
  const file = (text: string, source: ComponentFileSource = byListing, over: Partial<BatchFile> = {}, fields: object = {}): BatchFile => (
    { kind, content: asFile(kind, text, fields), links: { source }, ...over });
  const newer = { format: READABLE_FORMATS[kind] + 1 };

  it.each<[string, Held | null, ComponentFileSource, object, string, string?]>([
    ['nothing', null, byListing, { status: 'stored' }, 'A'],
    ['the same content', {}, byListing, { status: 'same' }, 'A', 'A'],
    ['an edited copy', EDITED, byListing, { status: 'kept', reason: 'changes' }, 'B'],
    ['the player\'s unpublished item', OWN, { libraryId: 'held' }, { status: 'kept', reason: 'changes' }, 'B'],
    ['an item the signed-in player published, from a file', { ...FROM_FILE, sourceAuthorId: 'me' }, byListing, { status: 'kept', reason: 'changes' }, 'B'],
    ['an unedited copy', {}, byListing, { status: 'stored' }, 'A'],
    ['a copy from a file', FROM_FILE, byListing, { status: 'stored' }, 'A'],
    ['a copy this app cannot read', { data: newer }, byListing, { status: 'kept', reason: 'locked' }, 'B'],
  ])('over %s', async (_case, held, source, outcome, text, holds = 'B') => {
    user.current = { id: 'me' };
    if (held) await hold(kind, holds, held);

    expect(await startBatchArrival()(file('A', source))).toEqual(outcome);
    const [row, ...others] = await rows(kind);
    expect(others).toEqual([]);
    expect(row.lockedFormat === undefined ? await textOf(kind, row.id) : 'B').toBe(text);
  });

  it('offers a replacement to linked worlds under a new revision', async () => {
    await hold(kind, 'B');

    await startBatchArrival()(file('A'));

    expect(libraryRevision((await rows(kind))[0])).not.toBe(OLD);
  });

  it('replaces a pack with its next version, and keeps the copy after an editor save', async () => {
    await startBatchArrival()(file('v1'));
    expect(await startBatchArrival()(file('v2'))).toEqual({ status: 'stored' });
    const [row] = await rows(kind);
    expect(await textOf(kind, row.id)).toBe('v2');

    const data = (await libraryItemData(kind, row.id))!;
    await LIBRARIES[kind].store({ id: row.id, name: data.name, createdAt: OLD, data, dirty: true, editedAt: '2027-01-01T00:00:00.000Z' });

    expect(await startBatchArrival()(file('v3'))).toEqual({ status: 'kept', reason: 'changes' });
  });

  it.each<[string, Held | null]>([['a new item', null], ['a replaced item', {}]])(
    'keeps back a second version for %s the run stored', async (_case, held) => {
      if (held) await hold(kind, 'B', held);
      const bring = startBatchArrival();
      await bring(file('A'));

      expect(await bring(file('A'))).toEqual({ status: 'same' });
      expect(await bring(file('C'))).toEqual({ status: 'kept', reason: 'repeat' });
      const [row, ...others] = await rows(kind);
      expect(others).toEqual([]);
      expect(await textOf(kind, row.id)).toBe('A');
    });

  it('knows a second file by the library id the first one named, when the item is new under another id', async () => {
    const bring = startBatchArrival();
    const source = { libraryId: 'from-another-machine' };
    await bring(file('A', source));

    expect(await bring(file('A', source))).toEqual({ status: 'same' });
    expect(await bring(file('C', source))).toEqual({ status: 'kept', reason: 'repeat' });
    expect(await rows(kind)).toHaveLength(1);
  });

  it('knows a second file that names only the library id of the item the run wrote', async () => {
    await hold(kind, 'B');
    const bring = startBatchArrival();
    await bring(file('A'));

    expect(await bring(file('C', { libraryId: 'held' }))).toEqual({ status: 'kept', reason: 'repeat' });
    expect(await textOf(kind)).toBe('A');
  });

  it('keeps the first credits a run wrote over content it already held', async () => {
    await hold(kind, 'A', { libraryDetails: { author: 'Old Hand' } });
    const bring = startBatchArrival();
    await bring(file('A', byListing, { libraryDetails: { author: 'River Quill' } }));

    await bring(file('A', byListing, { libraryDetails: { author: 'Fen Writer' } }));

    expect((await rows(kind))[0].libraryDetails?.author).toBe('River Quill');
  });

  it('names the own item\'s changes, not a repeat, when the run stored nothing for it', async () => {
    await hold(kind, 'B', OWN);
    const bring = startBatchArrival();

    expect(await bring(file('B', { libraryId: 'held' }))).toEqual({ status: 'same' });
    expect(await bring(file('C', { libraryId: 'held' }))).toEqual({ status: 'kept', reason: 'changes' });
  });

  it.each<[string, Held, string]>([
    ['an unedited copy', {}, 'River Quill'],
    ['a copy from a file', FROM_FILE, 'River Quill'],
    ['an edited copy', EDITED, 'Old Hand'],
    ['the player\'s own item', OWN, 'Old Hand'],
  ])('counts a credits change over %s as already held, crediting %s', async (_case, held, author) => {
    await hold(kind, 'A', { libraryDetails: { author: 'Old Hand' }, ...held });
    const was = libraryRevision((await rows(kind))[0]);

    const outcome = await startBatchArrival()(file('A', { ...byListing, libraryId: 'held' }, { libraryDetails: { author: 'River Quill' } }));

    expect(outcome).toEqual({ status: 'same' });
    const [row] = await rows(kind);
    expect(row.libraryDetails?.author).toBe(author);
    expect(libraryRevision(row)).toBe(was);
  });

  it('gives a second file of a run no say over the credits', async () => {
    const bring = startBatchArrival();
    await bring(file('A', byListing, { libraryDetails: { author: 'Old Hand' } }));

    expect(await bring(file('A', byListing, { libraryDetails: { author: 'River Quill' } }))).toEqual({ status: 'same' });
    expect((await rows(kind))[0].libraryDetails?.author).toBe('Old Hand');
  });
});

describe('a batch of entity files', () => {
  it.each([false, true])('keeps the file credit beside the item (names a listing: %s)', async (linked) => {
    await startBatchArrival()({
      kind: 'entity', content: asFile('entity', 'A'), links: linked ? { source: byListing } : {}, libraryDetails: { author: 'River Quill' },
    });

    const [row] = await rows('entity');
    expect(row.libraryDetails).toEqual({ author: 'River Quill' });
    expect(await libraryItemData('entity', row.id)).not.toHaveProperty('author');
  });

  it('adds no Avatar for a copy it keeps', async () => {
    await hold('entity', 'B', EDITED);
    const file = new File([makeVrm1({ title: 'Ferry' })], 'ferry.vrm', { type: 'model/vrm' });
    const carried = { ...asFile('entity', 'A'), vrm: { name: 'Ferry', hash: '', file: { data: `data:model/vrm;base64,${Buffer.from(await file.arrayBuffer()).toString('base64')}`, type: 'model/vrm', name: file.name } } };

    const outcome = await startBatchArrival()({ kind: 'entity', content: carried as Entity, links: { source: byListing } });

    expect(outcome).toEqual({ status: 'kept', reason: 'changes' });
    expect(await ModelStorageService.getModelMetadata()).toEqual([]);
  });

  it('reads a card without a portrait as the same after a smaller picture size', async () => {
    const source = { libraryId: 'held' };
    const links = { source };
    const card = async () => {
      const file = new File([await exportEntityCard(content('entity', 'A') as Entity, [], links)], 'sedge.webp', { type: 'image/webp' });
      return (await importCharacterFile(file)).entity;
    };
    await hold('entity', 'A', OWN);
    const resized = vi.fn(async (entity: Entity) => ({ ...entity, images: [{ data: webp('smaller') }] }));

    expect(await startBatchArrival()({ kind: 'entity', content: await card(), links, resize: resized })).toEqual({ status: 'same' });
    expect(resized).toHaveBeenCalled();
  });

  it('keeps the fields a card cannot carry through a replacement', async () => {
    await hold('entity', 'B', { data: { strangerName: 'A woman' } });

    await startBatchArrival()({ kind: 'entity', content: asFile('entity', 'A'), links: { source: byListing } });

    expect(await libraryItemData('entity', 'held')).toMatchObject({ aiDescription: 'A', strangerName: 'A woman' });
  });
});
