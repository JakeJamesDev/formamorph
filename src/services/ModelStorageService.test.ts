// @vitest-environment jsdom
// Must load before importing the service: its singleton constructor opens IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ModelStorageService, { type StoredModelRecord } from './ModelStorageService';
import { LibraryRecordNotFoundError } from './LibraryStore';
import { promisifyRequest } from '@/lib/idb';
import { refuseReads } from '@/test/idbRefusal';
import { LEGACY_DEFAULT_AVATAR_ID } from '@/lib/defaultAvatar';
import { makeVrm1, THUMB_DATA_URL } from '@/test/glbFixture';
import { readVrmMeta } from '@/lib/vrmMeta';
import { renderVrmThumbnail } from '@/lib/vrmThumbnail';
import type { VrmLicense } from '@/types';
import { PASSING_LICENSE } from '@/test/avatarLicenseFixtures';

// Wraps the real reader so every existing test still exercises real GLB parsing; only the stale-license test
// below overrides it once, to avoid re-parsing a Blob that fake-indexeddb's structured clone has stripped
// `arrayBuffer()` from (see the "survives a legacy record" test's comment for the same limitation).
vi.mock('@/lib/vrmMeta', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/vrmMeta')>();
  return { ...actual, readVrmMeta: vi.fn(actual.readVrmMeta) };
});

// jsdom has no WebGL, so the real renderer yields nothing; tests that need a portrait override it once.
vi.mock('@/lib/vrmThumbnail', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/vrmThumbnail')>();
  return { ...actual, renderVrmThumbnail: vi.fn(actual.renderVrmThumbnail) };
});

const DB = 'FORMAMORPH_MODELS_DB';
const STORE = 'models';

const blob = (text = 'vrm-bytes') => new Blob([text], { type: 'model/vrm' });

/** Reach past the service to the raw store, so legacy shapes can be planted and results inspected. */
const rawStore = async (mode: IDBTransactionMode): Promise<IDBObjectStore> => {
  await ModelStorageService.initialize();
  const db = await new Promise<IDBDatabase>((resolve) => {
    const req = indexedDB.open(DB);
    req.onsuccess = () => resolve(req.result);
  });
  return db.transaction([STORE], mode).objectStore(STORE);
};

const putRaw = async (record: unknown) => promisifyRequest((await rawStore('readwrite')).put(record));
const getRaw = async (id: string) => promisifyRequest<Record<string, unknown>>((await rawStore('readonly')).get(id));

beforeEach(async () => {
  const store = await rawStore('readwrite');
  await promisifyRequest(store.clear());
  // The migration memoizes per instance; reset it so each test's planted records are actually scanned.
  (ModelStorageService as unknown as { migration: Promise<void> | null }).migration = null;
  localStorage.clear();
});

describe('addModel', () => {
  it('wraps an uploaded file into a library record and strips the extension from the name', async () => {
    const file = new File([blob()], 'Robot Girl.vrm', { type: 'model/vrm' });
    const record = await ModelStorageService.addModel(file);

    expect(record.name).toBe('Robot Girl');
    expect(record.data.type).toBe('model/vrm');
    expect(record.data.size).toBe(file.size);

    await expect(ModelStorageService.getModelData(record.id)).resolves.toMatchObject({ type: 'model/vrm' });
  });

  it('defaults the type when the browser reports none', async () => {
    const record = await ModelStorageService.addModel(new File([blob()], 'x.vrm', { type: '' }));
    expect(record.data.type).toBe('model/vrm');
  });
});

describe('legacy flat-record migration', () => {
  it('folds a pre-library flat record into the wrapped shape', async () => {
    await putRaw({ id: 'old1', name: 'Legacy', type: 'model/vrm', blob: blob(), size: 9, addedAt: '2025-01-01T00:00:00.000Z' });

    const meta = await ModelStorageService.getModelMetadata();
    expect(meta).toEqual([
      { id: 'old1', name: 'Legacy', type: 'model/vrm', size: 9, createdAt: '2025-01-01T00:00:00.000Z', lastAccessed: '2025-01-01T00:00:00.000Z' },
    ]);

    const raw = await getRaw('old1');
    expect(raw.data).toMatchObject({ type: 'model/vrm', size: 9 });
    expect(raw.addedAt).toBeUndefined();
  });

  it('makes a legacy model loadable, which it would not be unmigrated', async () => {
    // Unmigrated this rejects with "Model not found": the payload sits at the top level, not under `data`.
    // fake-indexeddb's structured clone drops Blob's constructor identity, so assert reachability, not type.
    await putRaw({ id: 'old2', name: 'Legacy', type: 'model/vrm', blob: blob(), size: 9, addedAt: '2025-01-01T00:00:00.000Z' });
    const data = await ModelStorageService.getModelData('old2');
    expect(data.blob).toBeDefined();
    expect(data).toMatchObject({ type: 'model/vrm', size: 9 });
  });

  it('leaves already-wrapped records untouched', async () => {
    const record: StoredModelRecord = {
      id: 'new1',
      name: 'Modern',
      createdAt: '2026-01-01T00:00:00.000Z',
      lastAccessed: '2026-01-01T00:00:00.000Z',
      data: { type: 'model/vrm', blob: blob(), size: 4 },
    };
    await putRaw(record);
    await ModelStorageService.getModelMetadata();
    const raw = await getRaw('new1');
    expect(raw.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('defaults a flat record missing its type and size', async () => {
    await putRaw({ id: 'old3', name: 'Sparse', blob: blob(), addedAt: '2025-01-01T00:00:00.000Z' });
    const [meta] = await ModelStorageService.getModelMetadata();
    expect(meta).toMatchObject({ type: 'model/vrm', size: 0 });
  });
});

describe('default-avatar rekey', () => {
  const seeded = (id: string, name = 'Default Model'): StoredModelRecord => ({
    id,
    name,
    createdAt: '2026-07-18T00:00:00.000Z',
    lastAccessed: '2026-07-18T00:00:00.000Z',
    data: { type: 'model/vrm', blob: blob(), size: 7 },
  });

  it("moves a library seeded under the old 'default-model' id onto 'default-avatar'", async () => {
    await putRaw(seeded('default-model'));

    // A save migrated to the new id looks the avatar up by it — unrekeyed, this resolves to nothing.
    const data = await ModelStorageService.getModelData('default-avatar');
    expect(data).toMatchObject({ type: 'model/vrm', size: 7 });
    expect(await getRaw('default-model')).toBeUndefined();
  });

  it('carries the record across whole, rather than reseeding a fresh one', async () => {
    await putRaw(seeded('default-model', 'Renamed By Hand'));
    const [meta] = await ModelStorageService.getModelMetadata();
    expect(meta).toMatchObject({ id: 'default-avatar', name: 'Renamed By Hand', createdAt: '2026-07-18T00:00:00.000Z' });
  });

  it('drops the legacy copy when both ids are present, keeping the current one', async () => {
    await putRaw(seeded('default-model', 'Old Copy'));
    await putRaw(seeded('default-avatar', 'Current'));

    const meta = await ModelStorageService.getModelMetadata();
    expect(meta).toHaveLength(1);
    expect(meta[0]).toMatchObject({ id: 'default-avatar', name: 'Current' });
  });

  it('leaves a library that never held the legacy id alone', async () => {
    await putRaw(seeded('default-avatar', 'Current'));
    await putRaw({ id: 'mine', name: 'Mine', createdAt: '2026-08-01T00:00:00.000Z', data: { type: 'model/vrm', blob: blob(), size: 1 } });

    expect((await ModelStorageService.getModelMetadata()).map((m) => m.id)).toEqual(['mine', 'default-avatar']);
  });

  it('does not resurrect a default the player deleted', async () => {
    // Nothing under either id: the deletion already happened, and the rekey has nothing to move.
    await putRaw({ id: 'mine', name: 'Mine', createdAt: '2026-08-01T00:00:00.000Z', data: { type: 'model/vrm', blob: blob(), size: 1 } });
    expect((await ModelStorageService.getModelMetadata()).map((m) => m.id)).toEqual(['mine']);
  });
});

describe('getModelMetadata', () => {
  it('sorts newest first', async () => {
    await putRaw({ id: 'a', name: 'Older', createdAt: '2025-01-01T00:00:00.000Z', data: { type: 'model/vrm', blob: blob(), size: 1 } });
    await putRaw({ id: 'b', name: 'Newer', createdAt: '2026-01-01T00:00:00.000Z', data: { type: 'model/vrm', blob: blob(), size: 1 } });
    const meta = await ModelStorageService.getModelMetadata();
    expect(meta.map((m) => m.name)).toEqual(['Newer', 'Older']);
  });

  it('carries the community link along, driving the download-state badge', async () => {
    await putRaw({
      id: 'a', name: 'Robot Girl', data: { type: 'model/vrm', blob: blob(), size: 1 },
      sourceId: 'listing-1', dirty: false, downloadedAt: '2026-01-01T00:00:00.000Z', sourceUpdatedAt: '2026-01-01T00:00:00.000Z',
    });
    const [meta] = await ModelStorageService.getModelMetadata();
    expect(meta).toMatchObject({
      sourceId: 'listing-1', dirty: false,
      downloadedAt: '2026-01-01T00:00:00.000Z', sourceUpdatedAt: '2026-01-01T00:00:00.000Z',
    });
  });
});

describe('deleteModel', () => {
  it('removes a model when another remains', async () => {
    const gone = await ModelStorageService.addModel(new File([blob('a')], 'gone.vrm', { type: 'model/vrm' }));
    await ModelStorageService.addModel(new File([blob('b')], 'kept.vrm', { type: 'model/vrm' }));
    await ModelStorageService.deleteModel(gone.id);
    await expect(ModelStorageService.getModelData(gone.id)).rejects.toBeInstanceOf(LibraryRecordNotFoundError);
  });

  it('deletes the last model, even on a build with a bundled Avatar', async () => {
    const only = await ModelStorageService.addModel(new File([blob()], 'only.vrm', { type: 'model/vrm' }));
    await ModelStorageService.deleteModel(only.id);
    await expect(ModelStorageService.getModelMetadata()).resolves.toEqual([]);
  });

  it('does not block deleting an id the library does not hold', async () => {
    await ModelStorageService.addModel(new File([blob()], 'only.vrm', { type: 'model/vrm' }));
    // The single stored model isn't the target, so the invariant is not at risk.
    await expect(ModelStorageService.deleteModel('not-here')).resolves.toBeUndefined();
  });
});

describe('a connection the browser closed', () => {
  const store = (ModelStorageService as unknown as { store: { withDb: <R>(run: (db: IDBDatabase) => Promise<R>) => Promise<R> } }).store;

  it('reopens for a delete', async () => {
    const gone = await ModelStorageService.addModel(new File([blob('a')], 'gone.vrm', { type: 'model/vrm' }));
    const kept = await ModelStorageService.addModel(new File([blob('b')], 'kept.vrm', { type: 'model/vrm' }));
    (await store.withDb((db) => Promise.resolve(db))).close();

    await ModelStorageService.deleteModel(gone.id);

    expect((await ModelStorageService.getModelMetadata()).map((meta) => meta.id)).toEqual([kept.id]);
  });

  it('runs the migration again after a pass that failed', async () => {
    await putRaw({ id: 'legacy-1', name: 'Old Avatar', blob: blob(), type: 'model/vrm', size: 9, addedAt: '2024-01-01T00:00:00.000Z' });
    const lost = vi.spyOn(store, 'withDb').mockRejectedValueOnce(new Error('connection lost'));

    await expect(ModelStorageService.getModelMetadata()).rejects.toThrow('connection lost');
    lost.mockRestore();

    expect((await ModelStorageService.getModelMetadata()).map((meta) => meta.id)).toEqual(['legacy-1']);
  });
});

describe('seedBundledAvatars', () => {
  const serve = (blob: Blob) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => blob }));

  afterEach(() => vi.unstubAllGlobals());

  it('seeds the bundled model under a stable id, named from its own title', async () => {
    serve(await makeVrm1({ name: 'Default Avatar' }));
    await ModelStorageService.seedBundledAvatars();
    const [meta] = await ModelStorageService.getModelMetadata();
    expect(meta).toMatchObject({ id: 'default-avatar', name: 'Default Avatar' });
  });

  it('only seeds once, so a deleted default stays deleted', async () => {
    serve(await makeVrm1({ name: 'Default Avatar' }));
    await ModelStorageService.seedBundledAvatars();
    await ModelStorageService.addModel(new File([blob('other')], 'Other.vrm', { type: 'model/vrm' }));
    await ModelStorageService.deleteModel('default-avatar');

    await ModelStorageService.seedBundledAvatars();
    const names = (await ModelStorageService.getModelMetadata()).map((m) => m.id);
    expect(names).not.toContain('default-avatar');
  });

  it('does not re-fetch on a later launch', async () => {
    serve(await makeVrm1({ name: 'Default Avatar' }));
    await ModelStorageService.seedBundledAvatars();
    await ModelStorageService.seedBundledAvatars();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it('survives a fetch failure rather than breaking the library', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(ModelStorageService.seedBundledAvatars()).resolves.toBeUndefined();
    await expect(ModelStorageService.getModelMetadata()).resolves.toEqual([]);
  });

  it('retries on the next launch after a failure, rather than locking the default out forever', async () => {
    // A transient failure must not set the seeded flag, or the default could never appear.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')));
    await ModelStorageService.seedBundledAvatars();
    expect((await ModelStorageService.getModelMetadata()).map((m) => m.id)).not.toContain('default-avatar');

    // Next launch: fetch works, and because the flag was never set, it seeds now.
    serve(await makeVrm1({ name: 'Default Avatar' }));
    await ModelStorageService.seedBundledAvatars();
    expect((await ModelStorageService.getModelMetadata()).map((m) => m.id)).toContain('default-avatar');
  });
});

describe('findDuplicate', () => {
  it('finds a stored model with identical bytes', async () => {
    const added = await ModelStorageService.addModel(new File([blob('same')], 'orig.vrm', { type: 'model/vrm' }));
    const match = await ModelStorageService.findDuplicate(new Blob(['same']));
    expect(match?.id).toBe(added.id);
  });

  it('returns null for different bytes', async () => {
    await ModelStorageService.addModel(new File([blob('one')], 'orig.vrm', { type: 'model/vrm' }));
    await expect(ModelStorageService.findDuplicate(new Blob(['two']))).resolves.toBeNull();
  });

  it('ignores legacy records that carry no hash', async () => {
    await putRaw({ id: 'old', name: 'Legacy', type: 'model/vrm', blob: blob('same'), size: 4, addedAt: '2025-01-01T00:00:00.000Z' });
    // Migration wraps it but can't invent a hash; it must not match by accident.
    await expect(ModelStorageService.findDuplicate(new Blob(['same']))).resolves.toBeNull();
  });
});

describe('addModel metadata', () => {
  it('prefers the VRM title over the filename', async () => {
    const vrm = await makeVrm1({ name: 'Proper Name' }).arrayBuffer();
    const record = await ModelStorageService.addModel(new File([vrm], 'export_final_v2.vrm', { type: 'model/vrm' }));
    expect(record.name).toBe('Proper Name');
    expect(record.data.license?.metaVersion).toBe('1');
  });

  it('falls back to the filename when the model has no title', async () => {
    const record = await ModelStorageService.addModel(new File([blob()], 'Fallback.vrm', { type: 'model/vrm' }));
    expect(record.name).toBe('Fallback');
  });

  it('keeps the embedded thumbnail at import, with no render needed', async () => {
    const vrm = await makeVrm1({ name: 'Thumbed' }, true).arrayBuffer();
    const record = await ModelStorageService.addModel(new File([vrm], 'thumbed.vrm', { type: 'model/vrm' }));
    expect(record.data.thumbnail).toBe(THUMB_DATA_URL);
  });
});

describe('ensureThumbnail', () => {
  it('returns the embedded thumbnail without attempting a render', async () => {
    const vrm = await makeVrm1({ name: 'Thumbed' }, true).arrayBuffer();
    const record = await ModelStorageService.addModel(new File([vrm], 'thumbed.vrm', { type: 'model/vrm' }));
    await expect(ModelStorageService.ensureThumbnail(record.id)).resolves.toBe(THUMB_DATA_URL);
  });

  it('survives a legacy record it cannot read rather than breaking the caller', async () => {
    // fake-indexeddb's structured clone strips Blob's methods, so the backfill's `blob.arrayBuffer()` throws
    // here in a way it wouldn't against real IndexedDB. That makes this a test of the never-throw contract,
    // NOT of the backfill — the backfill itself is verified against real IndexedDB in the browser.
    const vrm = new Uint8Array(await makeVrm1({ name: 'Legacy VRM' }).arrayBuffer());
    await putRaw({ id: 'old', name: 'Legacy', type: 'model/vrm', blob: new Blob([vrm]), size: vrm.byteLength, addedAt: '2025-01-01T00:00:00.000Z' });
    await expect(ModelStorageService.ensureThumbnail('old')).resolves.toBeUndefined();
  });

  it('marks a model whose thumbnail cannot be produced, so it is not retried every view', async () => {
    // jsdom has no WebGL, so the render fallback yields nothing — the same path as an unrenderable model.
    const record = await ModelStorageService.addModel(new File([blob()], 'plain.vrm', { type: 'model/vrm' }));
    await expect(ModelStorageService.ensureThumbnail(record.id)).resolves.toBeUndefined();

    const raw = await getRaw(record.id);
    expect((raw.data as Record<string, unknown>).thumbnailFailed).toBe(true);
  });

  it('returns undefined for a model that is not in the library', async () => {
    await expect(ModelStorageService.ensureThumbnail('missing')).resolves.toBeUndefined();
  });

  it('re-reads a record whose license predates the Permissive License gate fields, and keeps its thumbnail', async () => {
    // The shape the first gate wrote: it has `avatarPermission` but none of the four expression flags.
    const staleLicense = { metaVersion: '1', avatarPermission: 'everyone' } as VrmLicense;
    const existingThumbnail = 'data:image/webp;base64,EXISTING';
    await putRaw({
      id: 'stale',
      name: 'Stale',
      createdAt: '2025-01-01T00:00:00.000Z',
      lastAccessed: '2025-01-01T00:00:00.000Z',
      data: { type: 'model/vrm', blob: blob(), size: 9, hash: 'already-hashed', license: staleLicense, thumbnail: existingThumbnail },
    } satisfies StoredModelRecord);

    const freshLicense: VrmLicense = { ...PASSING_LICENSE, allowExcessivelySexualUsage: false };
    vi.mocked(readVrmMeta).mockResolvedValueOnce({ license: freshLicense });

    await expect(ModelStorageService.ensureThumbnail('stale')).resolves.toBe(existingThumbnail);

    const raw = await getRaw('stale');
    expect((raw.data as { license: VrmLicense }).license).toEqual(freshLicense);
    expect((raw.data as { hash: string }).hash).toBe('already-hashed'); // an existing hash is not redone
  });

  it('does not re-read a record whose license already carries the expression flags', async () => {
    const existingThumbnail = 'data:image/webp;base64,EXISTING';
    await putRaw({
      id: 'current',
      name: 'Current',
      createdAt: '2025-01-01T00:00:00.000Z',
      lastAccessed: '2025-01-01T00:00:00.000Z',
      data: { type: 'model/vrm', blob: blob(), size: 9, hash: 'h', fileThumbnail: null, license: PASSING_LICENSE, thumbnail: existingThumbnail },
    } satisfies StoredModelRecord);
    vi.mocked(readVrmMeta).mockClear();

    await expect(ModelStorageService.ensureThumbnail('current')).resolves.toBe(existingThumbnail);
    expect(readVrmMeta).not.toHaveBeenCalled();
  });
});

describe('thumbnail source', () => {
  const GENERATED = 'data:image/webp;base64,GENERATED';
  const FRESH_LICENSE: VrmLicense = PASSING_LICENSE;
  const addThumbed = async (name = 'Thumbed') =>
    ModelStorageService.addModel(new File([await makeVrm1({ name }, true).arrayBuffer()], `${name}.vrm`, { type: 'model/vrm' }));
  const metaOf = async (id: string) => (await ModelStorageService.getModelMetadata()).find((m) => m.id === id);

  beforeEach(() => vi.mocked(renderVrmThumbnail).mockClear());

  it('shows the embedded image by default and offers the choice', async () => {
    const record = await addThumbed();
    await expect(ModelStorageService.ensureThumbnail(record.id)).resolves.toBe(THUMB_DATA_URL);
    expect(await metaOf(record.id)).toMatchObject({ thumbnail: THUMB_DATA_URL, hasFileThumbnail: true });
    expect(renderVrmThumbnail).not.toHaveBeenCalled();
  });

  it('reports no choice for a file with no embedded image', async () => {
    const record = await ModelStorageService.addModel(new File([blob()], 'plain.vrm', { type: 'model/vrm' }));
    expect(await metaOf(record.id)).toMatchObject({ hasFileThumbnail: false });
  });

  it('renders on the first switch to generated only, and keeps the choice across a reload', async () => {
    const record = await addThumbed();
    vi.mocked(renderVrmThumbnail).mockResolvedValueOnce(GENERATED);

    await expect(ModelStorageService.setThumbnailSource(record.id, 'generated'))
      .resolves.toMatchObject({ thumbnail: GENERATED, thumbnailSource: 'generated' });
    await expect(ModelStorageService.setThumbnailSource(record.id, 'file'))
      .resolves.toMatchObject({ thumbnail: THUMB_DATA_URL, thumbnailSource: 'file' });
    await expect(ModelStorageService.setThumbnailSource(record.id, 'generated'))
      .resolves.toMatchObject({ thumbnail: GENERATED });
    expect(renderVrmThumbnail).toHaveBeenCalledTimes(1);

    // The stored record, read fresh, still shows the choice, and the backfill honors it.
    expect(await metaOf(record.id)).toMatchObject({ thumbnail: GENERATED, thumbnailSource: 'generated' });
    await expect(ModelStorageService.ensureThumbnail(record.id)).resolves.toBe(GENERATED);
  });

  it('leaves the source on file and the image unchanged when the render fails', async () => {
    const record = await addThumbed();
    vi.mocked(renderVrmThumbnail).mockResolvedValueOnce(undefined);

    await expect(ModelStorageService.setThumbnailSource(record.id, 'generated')).rejects.toThrow();
    const meta = await metaOf(record.id);
    expect(meta?.thumbnail).toBe(THUMB_DATA_URL);
    expect(meta?.thumbnailSource ?? 'file').toBe('file');
  });

  it('ends on the last pick when the player switches back during the first render', async () => {
    const record = await addThumbed();
    let finishRender!: (image: string) => void;
    vi.mocked(renderVrmThumbnail).mockImplementationOnce(() => new Promise((resolve) => { finishRender = resolve; }));

    const toGenerated = ModelStorageService.setThumbnailSource(record.id, 'generated');
    const toFile = ModelStorageService.setThumbnailSource(record.id, 'file');
    await vi.waitFor(() => expect(renderVrmThumbnail).toHaveBeenCalled());
    finishRender(GENERATED);
    await Promise.all([toGenerated, toFile]);

    expect(await metaOf(record.id)).toMatchObject({ thumbnail: THUMB_DATA_URL, thumbnailSource: 'file' });
  });

  it('does not bring back an Avatar deleted during the render', async () => {
    const record = await addThumbed('Gone');
    await addThumbed('Kept');
    vi.mocked(renderVrmThumbnail).mockImplementationOnce(async () => {
      await ModelStorageService.deleteModel(record.id);
      return GENERATED;
    });

    await expect(ModelStorageService.setThumbnailSource(record.id, 'generated')).resolves.toBeNull();
    expect(await getRaw(record.id)).toBeUndefined();
  });

  it('rebuilds the file variant from an older record whose file has an embedded image, dropping its stored render', async () => {
    // An older download stored a render even when its file had an embedded image.
    const stored = 'data:image/webp;base64,STORED-RENDER';
    await putRaw({
      id: 'legacy', name: 'Legacy',
      data: { type: 'model/vrm', blob: blob(), size: 9, hash: 'h', license: FRESH_LICENSE, thumbnail: stored },
    } satisfies StoredModelRecord);
    // The stored blob can't be re-parsed under fake-indexeddb (see the "survives a legacy record" test).
    vi.mocked(readVrmMeta).mockResolvedValueOnce({ license: FRESH_LICENSE, thumbnail: THUMB_DATA_URL });

    await expect(ModelStorageService.ensureThumbnail('legacy')).resolves.toBe(THUMB_DATA_URL);
    expect(await metaOf('legacy')).toMatchObject({ thumbnail: THUMB_DATA_URL, hasFileThumbnail: true });

    vi.mocked(renderVrmThumbnail).mockResolvedValueOnce(GENERATED);
    await expect(ModelStorageService.setThumbnailSource('legacy', 'generated'))
      .resolves.toMatchObject({ thumbnail: GENERATED });
    expect(renderVrmThumbnail).toHaveBeenCalledTimes(1);
    await expect(ModelStorageService.setThumbnailSource('legacy', 'file'))
      .resolves.toMatchObject({ thumbnail: THUMB_DATA_URL });
  });

  it('treats an older stored thumbnail as the rendered portrait when the file has no embedded image', async () => {
    const stored = 'data:image/webp;base64,RENDERED';
    await putRaw({
      id: 'legacy', name: 'Legacy',
      data: { type: 'model/vrm', blob: blob(), size: 9, hash: 'h', license: FRESH_LICENSE, thumbnail: stored },
    } satisfies StoredModelRecord);
    vi.mocked(readVrmMeta).mockResolvedValueOnce({ license: FRESH_LICENSE });

    await expect(ModelStorageService.ensureThumbnail('legacy')).resolves.toBe(stored);
    expect(await metaOf('legacy')).toMatchObject({ thumbnail: stored, hasFileThumbnail: false });
    expect(renderVrmThumbnail).not.toHaveBeenCalled();
  });
});

// The atomic write the thumbnail backfill uses: if a delete lands while a thumbnail is being computed, the
// backfill must NOT write the row back (resurrecting a deleted model). Tested directly because the timing of
// the delete-vs-persist race isn't reproducible through the public API in a unit test.
describe('updateDataIfPresent (backfill persist)', () => {
  const persist = (id: string, data: unknown) =>
    (ModelStorageService as unknown as { updateDataIfPresent: (id: string, data: unknown) => Promise<void> })
      .updateDataIfPresent(id, data);

  it('does not recreate a record that was deleted before the write', async () => {
    const gone = await ModelStorageService.addModel(new File([blob('a')], 'gone.vrm', { type: 'model/vrm' }));
    await ModelStorageService.addModel(new File([blob('b')], 'keep.vrm', { type: 'model/vrm' }));
    await ModelStorageService.deleteModel(gone.id);

    await persist(gone.id, { type: 'model/vrm', blob: blob('a'), size: 1, thumbnail: 'data:image/webp;base64,ZZ' });

    expect(await getRaw(gone.id)).toBeUndefined();
    await expect(ModelStorageService.getModelData(gone.id)).rejects.toBeInstanceOf(LibraryRecordNotFoundError);
  });

  it('writes the data onto a record that still exists, preserving its identity fields', async () => {
    const kept = await ModelStorageService.addModel(new File([blob('a')], 'kept.vrm', { type: 'model/vrm' }));
    const before = await getRaw(kept.id);

    await persist(kept.id, { type: 'model/vrm', blob: blob('a'), size: 1, thumbnail: 'data:image/webp;base64,ZZ' });

    const after = await getRaw(kept.id);
    expect((after.data as Record<string, unknown>).thumbnail).toBe('data:image/webp;base64,ZZ');
    expect(after.createdAt).toBe(before.createdAt); // identity untouched
    expect(after.name).toBe('kept');
  });
});

describe('validation', () => {
  it('rejects a record whose payload carries no blob', async () => {
    await expect(
      ModelStorageService.storeModel({
        id: 'bad',
        name: 'No blob',
        data: { type: 'model/vrm', size: 0 } as unknown as StoredModelRecord['data'],
      }),
    ).rejects.toThrow('Invalid model: missing required fields');
  });
});

describe('bundledAvatarHashes', () => {
  const serve = (body: Blob) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => body }));

  beforeEach(() => {
    // The bundled file's hash memoizes per instance; reset it so each test's served file is actually read.
    (ModelStorageService as unknown as { bundledHashes: Map<string, unknown> }).bundledHashes.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('holds the seeded record’s hash', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await putRaw({ id: 'default-avatar', name: 'Default Avatar', data: { type: 'model/vrm', blob: blob(), size: 9, hash: 'seeded-hash' } });

    await expect(ModelStorageService.bundledAvatarHashes()).resolves.toEqual(['seeded-hash']);
  });

  it('holds the bundled file’s hash after the seeded copy is gone', async () => {
    serve(new Blob(['bundled-bytes']));
    const imported = await ModelStorageService.addModel(new File([blob('bundled-bytes')], 'Renamed.vrm', { type: 'model/vrm' }));

    await expect(ModelStorageService.bundledAvatarHashes()).resolves.toEqual([imported.data.hash]);
  });

  it('holds both when an older build seeded a different file', async () => {
    serve(new Blob(['bundled-bytes']));
    await putRaw({ id: 'default-avatar', name: 'Default Avatar', data: { type: 'model/vrm', blob: blob(), size: 9, hash: 'old-build-hash' } });

    const hashes = await ModelStorageService.bundledAvatarHashes();

    expect(hashes).toHaveLength(2);
    expect(hashes[0]).toBe('old-build-hash');
  });

  it('reads the bundled file once per session', async () => {
    serve(new Blob(['bundled-bytes']));
    await ModelStorageService.bundledAvatarHashes();
    await ModelStorageService.bundledAvatarHashes();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it('reads the bundled file again after a failed read', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')));
    await expect(ModelStorageService.bundledAvatarHashes()).resolves.toEqual([]);

    serve(new Blob(['bundled-bytes']));
    await expect(ModelStorageService.bundledAvatarHashes()).resolves.toHaveLength(1);
  });

  it('ignores a response that is not the file', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, blob: async () => new Blob(['<html>']) }));
    await expect(ModelStorageService.bundledAvatarHashes()).resolves.toEqual([]);
  });
});

describe('a model that can not be read', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  const stored = (id: string, hash?: string) => ({ id, name: id, data: { type: 'model/vrm', blob: blob(id), size: 1, ...(hash ? { hash } : {}) } });

  it('leaves every operation working past a record whose file is lost', async () => {
    await putRaw(stored('lost', 'h-lost'));
    await putRaw(stored('good', 'h-good'));
    const restore = refuseReads({ [STORE]: ['lost'] });

    const listed = await ModelStorageService.getModelMetadata();
    const hashes = await ModelStorageService.getModelHashes();
    const duplicate = await ModelStorageService.findDuplicate(blob('no match'));
    const thumbnail = await ModelStorageService.ensureThumbnail('lost');

    restore();
    expect(listed.map((model) => model.id)).toEqual(['good']);
    expect([...hashes.keys()]).toEqual(['good']);
    expect(duplicate).toBeNull();
    expect(thumbnail).toBeUndefined();
  });

  it('deletes the last usable model while a lost one remains', async () => {
    await putRaw(stored('lost', 'h-lost'));
    await putRaw(stored('kept', 'h-kept'));
    const restore = refuseReads({ [STORE]: ['lost'] });

    await ModelStorageService.deleteModel('kept');

    restore();
    expect(await getRaw('kept')).toBeUndefined();
  });

  it('removes a record whose file is lost', async () => {
    await putRaw(stored('lost', 'h-lost'));
    await putRaw(stored('good', 'h-good'));
    const restore = refuseReads({ [STORE]: ['lost'] });

    await ModelStorageService.deleteModel('lost');

    restore();
    expect((await ModelStorageService.getModelMetadata()).map((model) => model.id)).toEqual(['good']);
  });

  it('still folds a flat record forward past a lost one', async () => {
    await putRaw(stored('lost', 'h-lost'));
    await putRaw({ id: 'flat', name: 'Flat', type: 'model/vrm', blob: blob('flat'), size: 4, addedAt: '2026-01-01' });
    const restore = refuseReads({ [STORE]: ['lost'] });

    await ModelStorageService.getModelMetadata();

    restore();
    expect((await getRaw('flat')).data).toBeTruthy();
  });

  it('runs the migration when the legacy default record is lost', async () => {
    await putRaw(stored('good', 'h-good'));
    await putRaw(stored(LEGACY_DEFAULT_AVATAR_ID, 'h-lost'));
    const restore = refuseReads({ [STORE]: [LEGACY_DEFAULT_AVATAR_ID] });

    const listed = await ModelStorageService.getModelMetadata();

    restore();
    expect(listed.map((model) => model.id)).toContain('good');
  });

  it('leaves out a model whose blob fails to read, and imports the rest', async () => {
    await putRaw(stored('good', 'h-good'));
    // The structured clone strips `arrayBuffer()`, so hashing this blob fails as a lost file does.
    await putRaw({ id: 'gone', name: 'gone', data: { type: 'model/vrm', blob: blob('gone'), size: 1 } });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const hashes = await ModelStorageService.getModelHashes();

    expect([...hashes.keys()]).toEqual(['good']);
    expect(warn.mock.calls[0][0]).toContain('gone');
    warn.mockRestore();
  });
});
