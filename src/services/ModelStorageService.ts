import { randomUUID } from '@/lib/uuid';
import { getAllReadable, promisifyRequest, readOrNull, transactionDone, writeAfterRead } from '@/lib/idb';
import { blobHash } from '@/lib/blobHash';
import { raiseLibraryWrite } from '@/lib/libraryWriteSignal';
import { readVrmMeta } from '@/lib/vrmMeta';
import { optimizeImageDataUrl, IMAGE_CAPS } from '@/lib/imageOptim';
import { renderVrmThumbnail } from '@/lib/vrmThumbnail';
import {
  BUNDLED_AVATARS, DEFAULT_AVATAR_ID, DEFAULT_MARKED_KEY, LEGACY_DEFAULT_AVATAR_ID, readUserDefaultAvatar,
  setUserDefaultAvatar, type BundledAvatar,
} from '@/lib/defaultAvatar';
import { libraryIsEmpty } from '@/lib/backupWrite';
import { LibraryStore, type StoredRecord } from './LibraryStore';
import type { AvatarThumbnailSource, LibrarySupporterCopyMarker, ModelMetadata, VrmData, VrmLicense } from '@/types';
import { i18n } from '@/i18n/instance';
import { PLAYER_STORES } from '../../electron/playerStores.cjs';

const MODELS_STORE = PLAYER_STORES.avatars.store;

/** A locally-stored VRM plus its library timestamps. Local-only, like `StoredEntityRecord`. */
export type StoredModelRecord = StoredRecord<VrmData>;

/**
 * The pre-library record shape: the VRM's descriptors sat at the top level rather than under `data`, and
 * the creation stamp was named `addedAt`. Read only by the one-time migration below.
 */
interface FlatModelRecord {
  id: string;
  name: string;
  type?: string;
  blob?: Blob;
  size?: number;
  addedAt?: string;
}

/** A bundled file's bytes. A status that isn't ok throws, so a host's 404 page never reads as a model. */
const fetchBundledFile = async (url: string): Promise<Blob> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Bundled Avatar fetch failed: ${response.status}`);
  return response.blob();
};

const isFlat = (record: unknown): record is FlatModelRecord =>
  !!record && typeof record === 'object' && !('data' in record) && 'blob' in record;

/**
 * Bring an embedded thumbnail down to card size and re-encode it to WebP.
 *
 * A VRM's own thumbnail is authored for a storefront, not a tile: real files carry multi-megabyte PNGs (one
 * sample ships a 1.6MB 2048px image), and base64 adds a third on top. Every one of those rides in
 * `ModelMetadata`, so the whole grid would load them all. The rendered fallback is already WebP; this puts the
 * embedded path on the same footing. `optimizeImageDataUrl` hands back the original if it can't do better, so
 * this is safe to apply unconditionally.
 */
const shrinkThumbnail = (thumbnail: string | undefined): Promise<string | undefined> =>
  thumbnail ? optimizeImageDataUrl(thumbnail, IMAGE_CAPS.thumbnail) : Promise.resolve(undefined);

/** A freshly read file's thumbnail fields: its embedded image shown as the file variant, or `null` for none. */
const fileThumbnailFields = async (embedded: string | undefined): Promise<Pick<VrmData, 'thumbnail' | 'fileThumbnail'>> => {
  const fileThumbnail = (await shrinkThumbnail(embedded)) ?? null;
  return { thumbnail: fileThumbnail ?? undefined, fileThumbnail };
};

/** The chosen variant, else whichever one exists. */
const shownThumbnail = (data: VrmData): string | undefined =>
  data.thumbnailSource === 'generated'
    ? data.generatedThumbnail ?? data.fileThumbnail ?? undefined
    : data.fileThumbnail ?? data.generatedThumbnail;

/** A license predates the Permissive License gate's fields if it lacks the `allowExcessivelySexualUsage` key entirely — `readVrmMeta` always sets that key now, even to `undefined` for VRM 0.0. */
const isLicenseStale = (license: VrmLicense | undefined): boolean =>
  !license || !('allowExcessivelySexualUsage' in license);

/** Shared by the store's grid listing and the lookups that read raw records. */
const toMetadata = (record: StoredModelRecord): ModelMetadata => ({
  id: record.id,
  name: record.name,
  type: record.data?.type ?? '',
  size: record.data?.size ?? 0,
  thumbnail: record.data?.thumbnail,
  thumbnailSource: record.data?.thumbnailSource,
  hasFileThumbnail: record.data?.fileThumbnail === undefined ? undefined : !!record.data.fileThumbnail,
  license: record.data?.license,
  ...(record.supporterCopy ? { supporterCopy: record.supporterCopy } : {}),
  createdAt: record.createdAt,
  lastAccessed: record.lastAccessed,
  // The community link travels with the metadata: the library grid never shows it, but the download flow
  // reads these to tell a fresh listing from one already held (see lib/downloadState).
  sourceId: record.sourceId,
  dirty: record.dirty,
  editedAt: record.editedAt,
  downloadedAt: record.downloadedAt,
  sourceUpdatedAt: record.sourceUpdatedAt,
});

/**
 * Singleton owning the local model library (IndexedDB `FORMAMORPH_MODELS_DB`/`models`). Kept out of the
 * save-game DB (`dbUtils`) because that one opens versionlessly and can't gain a new object store cleanly.
 * VRMs are stored as Blobs — lighter than base64 for multi-MB files, and GLTFLoader accepts the resulting
 * `blob:` URLs. The CRUD lives in `LibraryStore`; this names the operations in model terms and folds the
 * legacy flat records forward.
 */
class ModelStorageService {
  private readonly store = new LibraryStore<VrmData, ModelMetadata>({
    dbName: PLAYER_STORES.avatars.db,
    storeName: MODELS_STORE,
    // eslint-disable-next-line i18next/no-literal-string -- the display noun of developer error messages
    noun: 'Model',
    // Presence, not `instanceof Blob`: structured-clone round-trips don't guarantee the constructor
    // identity of this realm, and a missing payload is the failure actually worth catching.
    isValid: (model) => !!model.blob,
    toMetadata,
  });

  /** Runs once per session; later calls await the same pass rather than rescanning. */
  private migration: Promise<void> | null = null;

  /** The launch's one check for an emptied library; later seeding waits for it and never repeats it. */
  private launchCheck: Promise<void> | null = null;

  /** Bundled Avatars to seed again past their flag. The flag stays, so a failed seed is left to the next launch's check. */
  private seedAgain = new Set<string>();

  /** Each bundled file's hash by url, read once per session; a failed read clears its entry. */
  private bundledHashes = new Map<string, Promise<string | null>>();

  /** The latest pending thumbnail switch per Avatar id. */
  private readonly thumbnailSwitches = new Map<string, Promise<ModelMetadata | null>>();

  /** Open the IndexedDB connection (idempotent). */
  initialize() {
    return this.store.initialize();
  }

  /** Every stored record, wrapper included — `LibraryStore` only exposes projected metadata or bare payloads. */
  private async allRecords(): Promise<StoredModelRecord[]> {
    return this.store.withDb((db) => getAllReadable<StoredModelRecord>(db, MODELS_STORE));
  }

  /**
   * Persist `data` onto an existing record, but only if the record is still there — a delete that lands while
   * a thumbnail is being computed must not be undone by the backfill writing the row back. The get and put
   * share one readwrite transaction, which IndexedDB serializes against a concurrent delete, so the check and
   * the write can't interleave. Resolves to whether the record was still there.
   */
  private async updateDataIfPresent(id: string, data: VrmData): Promise<boolean> {
    return this.store.withDb(async (db) => {
      const store = db.transaction([MODELS_STORE], 'readwrite').objectStore(MODELS_STORE);
      let present = false;
      await writeAfterRead(store.transaction, store.get(id), (existing: StoredModelRecord | undefined) => {
        if (!existing) return; // deleted meanwhile — leave it gone
        present = true;
        store.put({ ...existing, data });
      });
      return present;
    });
  }

  /** One stored record with its wrapper, or null when it is absent or can't be read. */
  private async getRecord(id: string): Promise<StoredModelRecord | null> {
    const record = await this.store.withDb((db) => readOrNull<StoredModelRecord | undefined>(
      db.transaction([MODELS_STORE], 'readonly').objectStore(MODELS_STORE).get(id),
    ));
    return record ?? null;
  }

  /**
   * Fold any pre-library flat records into the wrapped shape, in place, then move the seeded default onto its
   * current id. Runs before every operation because a flat record has no `data` and would otherwise read as
   * missing, and because a save migrated to the new default id must find a record waiting under it.
   */
  private async ensureMigrated(): Promise<void> {
    if (!this.migration) {
      const pass = (async () => {
        await this.store.withDb(async (db) => {
          const flat = (await getAllReadable<object>(db, MODELS_STORE)).filter(isFlat);
          if (!flat.length) return;
          const write = db.transaction([MODELS_STORE], 'readwrite').objectStore(MODELS_STORE);
          await Promise.all(
            flat.map((record) =>
              promisifyRequest(
                write.put({
                  id: record.id,
                  name: record.name,
                  createdAt: record.addedAt,
                  lastAccessed: record.addedAt,
                  data: { type: record.type ?? 'model/vrm', blob: record.blob!, size: record.size ?? 0 },
                } satisfies StoredModelRecord),
              ),
            ),
          );
        });
        await this.rekeyLegacyDefault();
      })();
      this.migration = pass;
      // A failed pass runs again on the next operation.
      pass.catch(() => { if (this.migration === pass) this.migration = null; });
    }
    return this.migration;
  }

  /**
   * Move the seeded default from its pre-rename id to the current one. An IndexedDB key can't be edited, so
   * this is a delete plus a re-put of the same record — done in one readwrite transaction so a reload
   * mid-migration can't lose the avatar. A record already sitting at the current id wins and the legacy copy
   * is simply dropped, which is what a library holding both would mean: the same file stored twice.
   */
  private async rekeyLegacyDefault(): Promise<void> {
    const legacy = await this.getRecord(LEGACY_DEFAULT_AVATAR_ID);
    if (!legacy) return;
    const occupied = !!(await this.getRecord(DEFAULT_AVATAR_ID));
    await this.store.withDb(async (db) => {
      const store = db.transaction([MODELS_STORE], 'readwrite').objectStore(MODELS_STORE);
      store.delete(LEGACY_DEFAULT_AVATAR_ID);
      if (!occupied) store.put({ ...legacy, id: DEFAULT_AVATAR_ID });
      await transactionDone(store.transaction);
    });
  }

  /**
   * Store an uploaded VRM file and return its library record. Reads the file's own metadata up front — that's
   * cheap and pure — but leaves the thumbnail render to `ensureThumbnail`, since only files with no embedded
   * thumbnail need it and rendering costs a GPU context.
   */
  async addModel(file: File, supporterCopy?: LibrarySupporterCopyMarker): Promise<StoredModelRecord> {
    await this.ensureMigrated();
    const [hash, { license, thumbnail }] = await Promise.all([blobHash(file), readVrmMeta(file)]);
    const record: StoredModelRecord = {
      id: randomUUID(),
      // Prefer the model's own title over the filename, which is often a export-tool default.
      name: license.title?.trim() || file.name.replace(/\.[^.]+$/, ''),
      data: {
        type: file.type || 'model/vrm',
        blob: file,
        size: file.size,
        hash,
        license,
        ...await fileThumbnailFields(thumbnail),
      },
      ...(supporterCopy ? { supporterCopy } : {}),
    };
    await this.store.store(record);
    return record;
  }

  /**
   * Put each of the build's bundled models in the library, once ever. Fetches one only when it hasn't been seeded
   * before, so a normal launch costs localStorage reads rather than an 18MB read. A model the build doesn't hold
   * has no entry, so its flag stays unset and a later build that holds it still seeds it.
   *
   * Seeding is one-shot rather than a per-launch reconcile: once seeded, the copy is the player's, and
   * deleting it means it's gone. That's the whole point of it being an ordinary record — unlike the bundled
   * worlds, which re-seed on content change and so need tombstones to respect a delete. The one exception is a
   * launch on an empty library, which seeds them again: a storage wipe can spare the flags.
   */
  async seedBundledAvatars(avatars: readonly BundledAvatar[] = BUNDLED_AVATARS): Promise<void> {
    await this.ensureMigrated();
    await (this.launchCheck ??= this.seedAgainIfEmpty(avatars));
    for (const avatar of avatars) await this.seedBundledAvatar(avatar);
    this.seedAgain.clear();
    await this.markBundledDefault(avatars);
  }

  /** Mark an empty library's missing bundled Avatars to be seeded again. A library that can't be read marks none. */
  private async seedAgainIfEmpty(avatars: readonly BundledAvatar[]): Promise<void> {
    try {
      const missing: BundledAvatar[] = [];
      for (const avatar of avatars) {
        if (localStorage.getItem(avatar.seededKey) && !await this.getRecord(avatar.id)) missing.push(avatar);
      }
      if (!missing.length || !await libraryIsEmpty()) return;
      for (const { id } of missing) this.seedAgain.add(id);
    } catch (error) {
      console.error('Failed to check for an empty library:', error);
    }
  }

  /**
   * Mark the bundled default as the Default Avatar, once per device, when none is marked (or the marked one is
   * gone from the library) and the library still holds it. Runs after its seed flag is set, so a failed first seed retries. The done flag keeps a later clear
   * or change of the Default Avatar from being undone.
   */
  private async markBundledDefault(avatars: readonly BundledAvatar[]): Promise<void> {
    const entry = avatars.find(({ id }) => id === DEFAULT_AVATAR_ID);
    try {
      if (!entry || localStorage.getItem(DEFAULT_MARKED_KEY) || !localStorage.getItem(entry.seededKey)) return;
      const stored = readUserDefaultAvatar();
      // A stored id the library no longer holds counts as unmarked.
      const marked = !!stored && !!await this.getRecord(stored);
      if (!marked && await this.getRecord(entry.id)) setUserDefaultAvatar(entry.id);
      localStorage.setItem(DEFAULT_MARKED_KEY, '1');
    } catch (error) {
      console.error('Failed to mark the bundled Default Avatar:', error);
    }
  }

  private async seedBundledAvatar({ id, url, seededKey, fallbackName }: BundledAvatar): Promise<void> {
    try {
      if (localStorage.getItem(seededKey) && !this.seedAgain.has(id)) return;
      // Already present (flag lost, or a prior run seeded then the flag was cleared): mark it and stop, no
      // needless re-fetch. The flag is only ever set once the record is known to exist — see below.
      if (await this.getRecord(id)) {
        localStorage.setItem(seededKey, '1');
        return;
      }

      const blob = await fetchBundledFile(url);
      const [hash, { license, thumbnail }] = await Promise.all([blobHash(blob), readVrmMeta(blob)]);
      await this.store.store({
        id,
        name: license.title?.trim() || fallbackName,
        data: {
          type: blob.type || 'model/vrm',
          blob,
          size: blob.size,
          hash,
          license,
          ...await fileThumbnailFields(thumbnail),
        },
      }, { seeding: true });
      // Only mark seeded once the store has actually landed. A transient fetch/store failure leaves the flag
      // unset so the next launch retries, rather than locking the model out forever. The fetch is a bundled
      // same-origin file (browser-cached), so re-attempting on failure is cheap.
      localStorage.setItem(seededKey, '1');
    } catch (error) {
      console.error(`Failed to seed the bundled model ${id}:`, error);
    }
  }

  /**
   * The stored model with the same bytes as `file`, if the library already holds one. Lets an import offer to
   * replace rather than silently keeping two copies of a multi-MB file.
   */
  async findDuplicate(file: Blob): Promise<ModelMetadata | null> {
    await this.ensureMigrated();
    const hash = await blobHash(file);
    const records = await this.allRecords();
    const match = records.find((record) => record.data?.hash === hash);
    return match ? toMetadata(match) : null;
  }

  /** Each model's name and content hash by id. A record stored before hashing gets its hash now, and keeps it. */
  async getModelHashes(): Promise<Map<string, { name: string; hash: string }>> {
    await this.ensureMigrated();
    const records = await this.allRecords();
    const hashed = await Promise.all(records.filter((record) => record.data?.blob).map(async (record) => {
      let hash = record.data.hash;
      if (!hash) {
        try {
          hash = await blobHash(record.data.blob);
        } catch (error) {
          console.warn(`Skipped a model whose file can't be read (id ${record.id})`, error);
          return null;
        }
        await this.updateDataIfPresent(record.id, { ...record.data, hash });
      }
      return [record.id, { name: record.name, hash }] as const;
    }));
    return new Map(hashed.filter((entry) => entry !== null));
  }

  /**
   * The id of the model holding `blob`'s bytes: an existing record with the same hash, else a new one. A new
   * record takes `supporterCopy`; an existing one keeps the marker state it has.
   */
  async importModelBlob(blob: Blob, fileName: string, supporterCopy?: LibrarySupporterCopyMarker): Promise<string> {
    const [hash, held] = await Promise.all([blobHash(blob), this.getModelHashes()]);
    const duplicate = [...held].find(([, model]) => model.hash === hash);
    if (duplicate) return duplicate[0];
    const file = new File([blob], fileName, { type: blob.type });
    return (await this.addModel(file, supporterCopy)).id;
  }

  /**
   * Hashes that mark a model as a bundled Avatar: each seeded library record's, and the running build's bundled
   * file's. They differ when an older build seeded the library, and either can be missing.
   */
  async bundledAvatarHashes(avatars: readonly BundledAvatar[] = BUNDLED_AVATARS): Promise<string[]> {
    await this.ensureMigrated();
    const hashes = await Promise.all(avatars.flatMap(({ id, url }) => [
      this.getRecord(id).then((seeded) => seeded?.data?.hash),
      this.bundledHash(url),
    ]));
    return hashes.filter((hash): hash is string => !!hash);
  }

  /** A bundled file's hash, read once per session. A failed read is tried again next time. */
  private bundledHash(url: string): Promise<string | null> {
    let hash = this.bundledHashes.get(url);
    if (!hash) {
      hash = fetchBundledFile(url)
        .then(blobHash)
        .catch(() => {
          this.bundledHashes.delete(url);
          return null;
        });
      this.bundledHashes.set(url, hash);
    }
    return hash;
  }

  /** List stored models as grid metadata, newest first. */
  async getModelMetadata(options?: { includeHidden?: boolean }): Promise<ModelMetadata[]> {
    await this.ensureMigrated();
    const models = await this.store.getMetadata(options);
    return models.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  }

  /**
   * Fill in whatever a record is missing — license, hash, and a thumbnail — and persist the result. Legacy
   * records predate all three, and a record stored before the Permissive License gate's fields carries a
   * license that predates *those*; either way, this is the library's backfill, called on first view rather
   * than the whole library paying for every model up front.
   *
   * Returns the shown thumbnail if there is one, honoring the record's thumbnail source. A render that produces
   * nothing is recorded, so a model that simply can't be drawn isn't re-attempted on every view — unless its
   * license is stale, which forces one more pass regardless. Never throws: a card renders this, and a bad model
   * must cost that card its picture, not the whole grid.
   */
  async ensureThumbnail(id: string): Promise<string | undefined> {
    await this.ensureMigrated();
    const record = await this.getRecord(id);
    if (!record?.data?.blob) return undefined;
    const data = record.data;
    const staleLicense = isLicenseStale(data.license);
    // A record stored before the file variant existed still has to learn whether its file carries an image.
    const fileRead = data.fileThumbnail !== undefined;
    if (fileRead && !staleLicense) {
      if (data.thumbnail) return data.thumbnail;
      if (data.thumbnailFailed) return undefined;
    }

    try {
      const resolved: VrmData = { ...data };
      if (!resolved.hash || staleLicense || !fileRead) {
        const [hash, meta] = await Promise.all([
          resolved.hash ? Promise.resolve(resolved.hash) : blobHash(data.blob),
          readVrmMeta(data.blob),
        ]);
        resolved.hash = hash;
        if (staleLicense) resolved.license = meta.license;
        if (!fileRead) {
          // A stored thumbnail may be a render even when the file has an image, so only a file without one keeps it.
          if (meta.thumbnail) {
            resolved.fileThumbnail = (await shrinkThumbnail(meta.thumbnail)) ?? null;
          } else {
            resolved.fileThumbnail = null;
            resolved.generatedThumbnail ??= data.thumbnail;
          }
        }
      }
      const needsRender = (resolved.thumbnailSource === 'generated' || !resolved.fileThumbnail)
        && !resolved.generatedThumbnail;
      if (needsRender && (!data.thumbnailFailed || staleLicense)) {
        resolved.generatedThumbnail = await renderVrmThumbnail(data.blob, resolved.license?.metaVersion ?? null);
      }
      resolved.thumbnail = shownThumbnail(resolved);
      // A stale-license retry can land a thumbnail a prior attempt marked unproducible; clear that flag rather
      // than carrying it forward once there is something to show.
      resolved.thumbnailFailed = resolved.thumbnail ? undefined : true;

      // Persist only if the record still exists — the render can take a second, and a delete in that window
      // must not be undone by writing the row back.
      await this.updateDataIfPresent(id, resolved);
      return resolved.thumbnail;
    } catch {
      return undefined;
    }
  }

  /** Backfill one Avatar's card through `ensureThumbnail` and return its metadata, or null when it is gone. */
  async ensureCard(id: string): Promise<ModelMetadata | null> {
    await this.ensureThumbnail(id);
    const record = await this.getRecord(id);
    return record ? toMetadata(record) : null;
  }

  /**
   * Show the `source` variant on one Avatar's card and return its fresh metadata, or null once it is deleted.
   * The first switch to `generated` renders the portrait and throws when that yields nothing, leaving the record
   * as it was; later switches reuse the cached variants. The `.vrm` blob is never touched.
   */
  setThumbnailSource(id: string, source: AvatarThumbnailSource): Promise<ModelMetadata | null> {
    // Queued per Avatar, so a pick made during a render lands after it.
    const next = (this.thumbnailSwitches.get(id) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => this.applyThumbnailSource(id, source));
    this.thumbnailSwitches.set(id, next);
    const settled = () => { if (this.thumbnailSwitches.get(id) === next) this.thumbnailSwitches.delete(id); };
    next.then(settled, settled);
    return next;
  }

  private async applyThumbnailSource(id: string, source: AvatarThumbnailSource): Promise<ModelMetadata | null> {
    // Resolves the file variant of a record stored before it existed.
    await this.ensureThumbnail(id);
    const record = await this.getRecord(id);
    if (!record?.data?.blob) return null;
    const data: VrmData = { ...record.data, thumbnailSource: source };
    if (source === 'generated' && !data.generatedThumbnail) {
      data.generatedThumbnail = await renderVrmThumbnail(data.blob, data.license?.metaVersion ?? null);
      if (!data.generatedThumbnail) throw new Error(i18n.t(($) => $.shared.services.models.portraitRenderedNoImage, { name: record.name }));
    }
    data.thumbnail = shownThumbnail(data);
    if (data.thumbnail) data.thumbnailFailed = undefined;
    return (await this.updateDataIfPresent(id, data)) ? toMetadata({ ...record, data }) : null;
  }

  /** Load one model's payload; rejects if missing or malformed. */
  async getModelData(id: string): Promise<VrmData> {
    await this.ensureMigrated();
    return this.store.getData(id);
  }

  /** Upsert a model by `id`; `createdAt` is sticky (stamped once), `lastAccessed` bumped each store. */
  async storeModel(model: StoredModelRecord): Promise<void> {
    await this.ensureMigrated();
    return this.store.store(model);
  }

  /** Remove a model from the library by `id`. Any model deletes, the last one included. */
  async deleteModel(id: string): Promise<void> {
    await this.ensureMigrated();
    await this.store.withDb(async (db) => {
      const transaction = db.transaction([MODELS_STORE], 'readwrite');
      transaction.objectStore(MODELS_STORE).delete(id);
      await transactionDone(transaction);
    });
    raiseLibraryWrite();
  }
}

export default new ModelStorageService();
