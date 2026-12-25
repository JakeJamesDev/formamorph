/* eslint-disable i18next/no-literal-string, no-restricted-syntax -- folder and file names, not text */
/**
 * The Android backup target. Chunks go to a temp file in the cache, then one copy puts the file into its folder:
 * `Documents/Formamorph/Backups` on Android 11 and newer, app storage on older versions. One copy means one media
 * scan, not one per chunk.
 */
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { TEMP_SUFFIX, cleanMarks, parseBackupName, parseMarks } from '../../../electron/backupName.cjs';
import { blobSink } from '@/lib/gzip';
import { FileExport, writeChunk } from '@/lib/nativeFileChunks';
import { writeFile, type FileSender } from './desktopTarget';
import type { BackupTarget } from './target';

/** The first Android version (11) where `Documents/` takes writes with no permission. */
const SHARED_FROM_SDK = 30;
/** Bytes per read call over the native bridge, which carries each call's payload as one string. */
const READ_CHUNK = 2 ** 20;

/** App storage, which the device's own backup rules leave out (`android/app/src/main/res/xml`). */
const APP_ROOT = 'autoBackup';
const ID_FILE = `${APP_ROOT}/installId`;
const CACHE_FOLDER = 'autoBackup-temp';

interface Place {
  directory: Directory;
  /** The folder's path inside `directory`. */
  folder: string;
  kind: 'shared' | 'app';
}

const SHARED: Place = { directory: Directory.Documents, folder: 'Formamorph/Backups', kind: 'shared' };
const APP: Place = { directory: Directory.Data, folder: `${APP_ROOT}/backups`, kind: 'app' };

const exists = (path: string, directory: Directory) => Filesystem.stat({ path, directory }).then(() => true, () => false);
const quietly = (work: Promise<unknown>) => work.then(() => {}, () => {});

function newInstallId(): string {
  return [...crypto.getRandomValues(new Uint8Array(6))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The id this install's backup names carry, kept in app storage so a browser storage wipe cannot change it. */
async function readInstallId(): Promise<string> {
  try {
    const { data } = await Filesystem.readFile({ path: ID_FILE, directory: Directory.Data, encoding: Encoding.UTF8 });
    if (typeof data === 'string' && /^[0-9a-f]{12}$/.test(data.trim())) return data.trim();
  } catch (error) {
    // A file that is there and will not read is a failure; a new id would hide this install's backups.
    if (await exists(ID_FILE, Directory.Data)) throw error;
  }
  const id = newInstallId();
  await Filesystem.writeFile({ path: ID_FILE, directory: Directory.Data, data: id, encoding: Encoding.UTF8, recursive: true });
  return id;
}

export function androidTarget(): BackupTarget {
  let placed: Promise<Place> | null = null;
  let installId: Promise<string> | null = null;
  /** A failed call asks again next time; the target never picks a folder it cannot justify. */
  const place = (): Promise<Place> => {
    placed ??= FileExport.sdkInt().then(({ sdkInt }) => (sdkInt >= SHARED_FROM_SDK ? SHARED : APP));
    placed.catch(() => { placed = null; });
    return placed;
  };

  const open = new Map<number, { name: string; started: boolean }>();
  let lastId = 0;
  const cachePath = (name: string) => `${CACHE_FOLDER}/${name}`;
  const cleanUp = async (name: string, withFinalTemp: boolean) => {
    await quietly(Filesystem.deleteFile({ path: cachePath(name), directory: Directory.Cache }));
    if (!withFinalTemp) return;
    // With no folder known there is no final temp to find.
    await quietly(place().then(({ directory, folder }) => Filesystem.deleteFile({ path: `${folder}/${name}${TEMP_SUFFIX}`, directory })));
  };

  const sender: FileSender = {
    begin: async (name) => {
      open.set(++lastId, { name, started: false });
      return lastId;
    },
    write: async (id, bytes) => {
      const file = open.get(id)!;
      await writeChunk(cachePath(file.name), Directory.Cache, new Blob([bytes as BlobPart]), !file.started);
      file.started = true;
    },
    commit: async (id) => {
      const file = open.get(id)!;
      open.delete(id);
      if (!file.started) return;
      try {
        const { directory, folder } = await place();
        const temp = `${folder}/${file.name}${TEMP_SUFFIX}`;
        await Filesystem.mkdir({ path: folder, directory, recursive: true }).catch(() => {});
        await Filesystem.copy({ from: cachePath(file.name), directory: Directory.Cache, to: temp, toDirectory: directory });
        await Filesystem.rename({ from: temp, to: `${folder}/${file.name}`, directory });
      } catch (error) {
        await cleanUp(file.name, true);
        throw error;
      }
      await cleanUp(file.name, false);
    },
    discard: async (id) => {
      const file = open.get(id);
      open.delete(id);
      if (file) await cleanUp(file.name, true);
    },
  };

  const ownId = (): Promise<string> => {
    installId ??= readInstallId();
    installId.catch(() => { installId = null; });
    return installId;
  };
  /** This install's marks file, named by its id so installs sharing the folder never touch each other's. */
  const marksPath = async () => {
    const { directory, folder } = await place();
    return { directory, path: `${folder}/backup-marks-${await ownId()}.json` };
  };

  return {
    info: async () => {
      const { directory, folder, kind } = await place();
      const shown = kind === 'shared' ? `Documents/${folder}` : (await Filesystem.getUri({ path: folder, directory })).uri.replace(/^file:\/\//, '');
      return { folder: shown, installId: await ownId(), kind };
    },
    marks: async () => {
      const { directory, path } = await marksPath();
      // The plugin's rename deletes the old file first, so a crash there leaves the whole marks in the temp file only.
      const at = await exists(path, directory) ? path : `${path}${TEMP_SUFFIX}`;
      if (at !== path && !await exists(at, directory)) return parseMarks('');
      const { data } = await Filesystem.readFile({ path: at, directory, encoding: Encoding.UTF8 });
      return parseMarks(typeof data === 'string' ? data : '');
    },
    setMarks: async (marks) => {
      const { directory, path } = await marksPath();
      const data = JSON.stringify(cleanMarks(marks));
      const temp = `${path}${TEMP_SUFFIX}`;
      // With no marks file, the temp file may be the only copy. It gets its name before a new write goes over it.
      if (!await exists(path, directory) && await exists(temp, directory)) await Filesystem.rename({ from: temp, to: path, directory });
      await Filesystem.writeFile({ path: temp, directory, data, encoding: Encoding.UTF8, recursive: true });
      await Filesystem.rename({ from: temp, to: path, directory });
    },
    list: async () => {
      const { directory, folder } = await place();
      if (!await exists(folder, directory)) return [];
      const { files } = await Filesystem.readdir({ path: folder, directory });
      return files.flatMap((file) => {
        const parsed = file.type === 'file' ? parseBackupName(file.name) : null;
        return parsed ? [{ name: file.name, time: parsed.time, size: file.size }] : [];
      });
    },
    write: (name, fill) => writeFile(sender, name, fill),
    read: async (name) => {
      const { directory, folder } = await place();
      const { sink, blob } = blobSink('application/gzip');
      const writer = sink.getWriter();
      try {
        await new Promise<void>((resolve, reject) => {
          let stored = Promise.resolve();
          Filesystem.readFileInChunks({ path: `${folder}/${name}`, directory, chunkSize: READ_CHUNK }, (chunk, error) => {
            if (error) return reject(error);
            // An empty chunk is the end of the file.
            if (typeof chunk?.data !== 'string' || !chunk.data) return void stored.then(resolve, reject);
            const bytes = Uint8Array.from(atob(chunk.data), (char) => char.charCodeAt(0));
            stored = stored.then(() => writer.write(bytes));
            stored.catch(reject);
          }).catch(reject);
        });
        await writer.close();
      } catch (error) {
        await writer.abort(error).catch(() => {});
        throw error;
      }
      return blob();
    },
    remove: async (name) => {
      const { directory, folder } = await place();
      await Filesystem.deleteFile({ path: `${folder}/${name}`, directory });
    },
    clearTemps: async () => {
      const { directory, folder } = await place();
      const leftovers = async (path: string, dir: Directory, only: (name: string) => boolean) => {
        if (!await exists(path, dir)) return;
        for (const file of (await Filesystem.readdir({ path, directory: dir })).files) {
          if (file.type === 'file' && only(file.name)) await quietly(Filesystem.deleteFile({ path: `${path}/${file.name}`, directory: dir }));
        }
      };
      await leftovers(CACHE_FOLDER, Directory.Cache, () => true);
      const own = await ownId();
      await leftovers(folder, directory, (name) => name.endsWith(TEMP_SUFFIX)
        && parseBackupName(name.slice(0, -TEMP_SUFFIX.length))?.installId === own);
    },
  };
}
