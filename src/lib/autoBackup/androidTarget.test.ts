// @vitest-environment jsdom
import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { backupName } from '../../../electron/backupName.cjs';

/** The native Filesystem plugin over a map of base64 files. A path's folders exist once a file is under them. */
const phone = vi.hoisted(() => {
  const files = new Map<string, string>();
  const state = {
    sdkInt: 34 as number | Error,
    files,
    appends: [] as { key: string; bytes: number }[],
    copies: [] as { from: string; to: string }[],
    failCopy: false,
    /** The app stops inside the next rename, after the plugin deleted the old file. */
    crashInRename: false,
  };
  const key = (directory: string | undefined, path: string) => `${directory}/${path}`;
  const missing = () => Promise.reject(new Error('File does not exist'));
  const under = (folder: string) => [...files.keys()].filter((k) => k.startsWith(`${folder}/`));
  const plugin = {
    stat: ({ path, directory }: { path: string; directory: string }) =>
      files.has(key(directory, path)) || under(key(directory, path)).length ? Promise.resolve({}) : missing(),
    readdir: ({ path, directory }: { path: string; directory: string }) => {
      const folder = key(directory, path);
      const names = new Set(under(folder).map((k) => k.slice(folder.length + 1).split('/')[0]));
      return Promise.resolve({
        files: [...names].map((name) => {
          const file = files.get(`${folder}/${name}`);
          return { name, type: file === undefined ? 'directory' : 'file', size: file === undefined ? 0 : Buffer.from(file, 'base64').length };
        }),
      });
    },
    readFile: ({ path, directory }: { path: string; directory: string }) => {
      const data = files.get(key(directory, path));
      return data === undefined ? missing() : Promise.resolve({ data: Buffer.from(data, 'base64').toString() });
    },
    writeFile: ({ path, directory, data, encoding }: { path: string; directory: string; data: string; encoding?: string }) => {
      files.set(key(directory, path), encoding ? Buffer.from(data).toString('base64') : data);
      return Promise.resolve({ uri: `file:///${key(directory, path)}` });
    },
    appendFile: ({ path, directory, data }: { path: string; directory: string; data: string }) => {
      const k = key(directory, path);
      if (!files.has(k)) return missing();
      state.appends.push({ key: k, bytes: Buffer.from(data, 'base64').length });
      files.set(k, Buffer.concat([Buffer.from(files.get(k)!, 'base64'), Buffer.from(data, 'base64')]).toString('base64'));
      return Promise.resolve();
    },
    mkdir: () => Promise.resolve(),
    copy: ({ from, to, directory, toDirectory }: { from: string; to: string; directory: string; toDirectory: string }) => {
      state.copies.push({ from: key(directory, from), to: key(toDirectory, to) });
      const data = files.get(key(directory, from));
      if (data === undefined) return missing();
      if (state.failCopy) return Promise.reject(new Error('Disk full'));
      files.set(key(toDirectory, to), data);
      return Promise.resolve();
    },
    rename: ({ from, to, directory }: { from: string; to: string; directory: string }) => {
      const data = files.get(key(directory, from));
      if (data === undefined) return missing();
      files.delete(key(directory, to));
      if (state.crashInRename) return Promise.reject(new Error('Stopped'));
      files.delete(key(directory, from));
      files.set(key(directory, to), data);
      return Promise.resolve();
    },
    deleteFile: ({ path, directory }: { path: string; directory: string }) =>
      files.delete(key(directory, path)) ? Promise.resolve() : missing(),
    getUri: ({ path, directory }: { path: string; directory: string }) => Promise.resolve({ uri: `file:///data/${directory}/${path}` }),
    readFileInChunks: async ({ path, directory, chunkSize }: { path: string; directory: string; chunkSize: number }, callback: (chunk: { data: string } | null) => void) => {
      const data = files.get(key(directory, path));
      if (data === undefined) throw new Error('File does not exist');
      const bytes = Buffer.from(data, 'base64');
      for (let at = 0; at < bytes.length; at += chunkSize) callback({ data: bytes.subarray(at, at + chunkSize).toString('base64') });
      callback({ data: '' });
      return 'callback-id';
    },
  };
  return { state, plugin };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  registerPlugin: () => ({
    sdkInt: () => (phone.state.sdkInt instanceof Error ? Promise.reject(phone.state.sdkInt) : Promise.resolve({ sdkInt: phone.state.sdkInt })),
  }),
}));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE', Data: 'DATA', Documents: 'DOCUMENTS' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: phone.plugin,
}));

import { androidTarget } from './androidTarget';
import type { BackupTarget } from './target';

const NAME = backupName('aaaaaaaaaaaa', Date.UTC(2026, 11, 20, 18, 0, 0));
const NEWER = backupName('aaaaaaaaaaaa', Date.UTC(2026, 11, 21, 18, 0, 0));
const NO_MARKS = { held: null, partials: [], releaseDue: false };

/** Feeds `bytes` to the sink in pieces the size the compressor makes. */
const feed = (bytes: Uint8Array, piece = 64 * 1024) => async (sink: WritableStream<Uint8Array>) => {
  const writer = sink.getWriter();
  for (let at = 0; at < bytes.length; at += piece) await writer.write(bytes.subarray(at, at + piece));
  await writer.close();
  return true;
};

const stored = (key: string) => Buffer.from(phone.state.files.get(key) ?? '', 'base64');
const keys = () => [...phone.state.files.keys()].sort();

let target: BackupTarget;
beforeEach(() => {
  phone.state.files.clear();
  phone.state.crashInRename = false;
  phone.state.appends.length = 0;
  phone.state.copies.length = 0;
  phone.state.sdkInt = 34;
  phone.state.failCopy = false;
  target = androidTarget();
});

describe('the Android backup target', () => {
  it('stores the bytes in 1 MB chunks in the cache, then copies once into Documents under the final name', async () => {
    const bytes = randomBytes(2.5 * 2 ** 20 + 17);
    expect(await target.write(NAME, feed(bytes))).toBe(true);
    expect(stored(`DOCUMENTS/Formamorph/Backups/${NAME}`).equals(bytes)).toBe(true);
    // The first chunk creates the file; the rest append, none past the joined size.
    expect(phone.state.appends.length).toBeGreaterThanOrEqual(2);
    for (const { key, bytes: size } of phone.state.appends) {
      expect(key.startsWith('CACHE/')).toBe(true);
      expect(size).toBeLessThanOrEqual(2 ** 20 + 64 * 1024);
    }
    expect(phone.state.copies).toHaveLength(1);
    expect(phone.state.copies[0].to).toBe(`DOCUMENTS/Formamorph/Backups/${NAME}.tmp`);
    expect(keys()).toEqual([`DOCUMENTS/Formamorph/Backups/${NAME}`]);
  });

  it('keeps no file when the copy fails, and the next write still works', async () => {
    phone.state.failCopy = true;
    await expect(target.write(NAME, feed(randomBytes(1000)))).rejects.toThrow('Disk full');
    expect(keys()).toEqual([]);
    phone.state.failCopy = false;
    await target.write(NAME, feed(randomBytes(1000)));
    expect(keys()).toEqual([`DOCUMENTS/Formamorph/Backups/${NAME}`]);
  });

  it('keeps no file when the fill refuses', async () => {
    expect(await target.write(NAME, async (sink) => {
      await sink.getWriter().write(new Uint8Array(10));
      return false;
    })).toBe(false);
    expect(keys()).toEqual([]);
  });

  it('keeps nothing of an attempt that was given up partway, and the next one under the same name is whole', async () => {
    let during: string[] = [];
    expect(await target.write(NAME, async (sink) => {
      const writer = sink.getWriter();
      await writer.write(randomBytes(2 ** 21));
      during = keys();
      await writer.abort(new Error('The file could not be read'));
      return false;
    })).toBe(false);
    expect(during).toEqual([`CACHE/autoBackup-temp/${NAME}`]);
    expect(keys()).toEqual([]);

    const bytes = randomBytes(5000);
    expect(await target.write(NAME, feed(bytes))).toBe(true);
    expect(keys()).toEqual([`DOCUMENTS/Formamorph/Backups/${NAME}`]);
    expect(stored(`DOCUMENTS/Formamorph/Backups/${NAME}`).equals(bytes)).toBe(true);
  });

  it('writes nothing for an empty backup', async () => {
    await target.write(NAME, async (sink) => { await sink.getWriter().close(); return true; });
    expect(keys()).toEqual([]);
  });

  it('uses Documents and reports a shared folder on Android 11 and newer', async () => {
    phone.state.sdkInt = 30;
    const { folder, kind } = await target.info();
    expect({ folder, kind }).toEqual({ folder: 'Documents/Formamorph/Backups', kind: 'shared' });
  });

  it('uses app storage and reports an app folder on Android 10 and older', async () => {
    phone.state.sdkInt = 29;
    const bytes = randomBytes(5000);
    await target.write(NAME, feed(bytes));
    expect(stored(`DATA/autoBackup/backups/${NAME}`).equals(bytes)).toBe(true);
    expect(keys().some((key) => key.startsWith('DOCUMENTS/'))).toBe(false);
    const info = await target.info();
    expect(info.kind).toBe('app');
    expect(info.folder).toMatch(/^\/data\/.*autoBackup\/backups$/);
  });

  it('picks no folder and writes nothing when the device version cannot be read', async () => {
    phone.state.sdkInt = new Error('No such method');
    await expect(target.info()).rejects.toThrow('No such method');
    await expect(target.write(NAME, feed(randomBytes(100)))).rejects.toThrow('No such method');
    expect(keys()).toEqual([]);
  });

  it('keeps one install id across launches, in app storage', async () => {
    const first = (await target.info()).installId;
    expect(first).toMatch(/^[0-9a-f]{12}$/);
    expect((await androidTarget().info()).installId).toBe(first);
    expect(keys()).toEqual(['DATA/autoBackup/installId']);
  });

  it('lists only finished backups, with the time their name carries', async () => {
    await target.write(NEWER, feed(randomBytes(40)));
    await target.write(NAME, feed(randomBytes(10)));
    const folder = 'DOCUMENTS/Formamorph/Backups';
    phone.state.files.set(`${folder}/${NAME}.tmp`, '');
    phone.state.files.set(`${folder}/backup-marks-aaaaaaaaaaaa.json`, '');
    const listed = (await target.list()).sort((a, b) => a.time - b.time);
    expect(listed).toEqual([
      { name: NAME, time: Date.UTC(2026, 11, 20, 18, 0, 0), size: 10 },
      { name: NEWER, time: Date.UTC(2026, 11, 21, 18, 0, 0), size: 40 },
    ]);
  });

  it('keeps the marks in a file named for this install beside the backups, out of the listing and the temp sweep', async () => {
    expect(await target.marks()).toEqual(NO_MARKS);
    await target.write(NAME, feed(randomBytes(10)));
    const marks = { held: NAME, partials: [NEWER], releaseDue: true };
    await target.setMarks(marks);
    const { installId } = await target.info();
    expect(keys()).toContain(`DOCUMENTS/Formamorph/Backups/backup-marks-${installId}.json`);

    expect(await androidTarget().marks()).toEqual(marks);
    await target.clearTemps();
    expect(await target.marks()).toEqual(marks);
    expect((await target.list()).map((file) => file.name)).toEqual([NAME]);
  });

  it('keeps whole marks when the app stops at any step of a write, and stores the next ones', async () => {
    const before = { held: NAME, partials: [], releaseDue: false };
    const after = { held: NAME, partials: [NEWER], releaseDue: true };
    await target.setMarks(before);
    const { writeFile } = phone.plugin;
    const halfWrite = vi.spyOn(phone.plugin, 'writeFile').mockImplementation(async (args) => {
      await writeFile({ ...args, data: args.data.slice(0, 9) });
      throw new Error('Stopped');
    });
    await expect(target.setMarks(after)).rejects.toThrow('Stopped');
    expect(await androidTarget().marks()).toEqual(before);
    halfWrite.mockRestore();

    phone.state.crashInRename = true;
    await expect(target.setMarks(after)).rejects.toThrow('Stopped');
    expect(await androidTarget().marks()).toEqual(after);
    phone.state.crashInRename = false;

    // The temp file is the only copy now, so a write that stops halfway must not go over it.
    const again = vi.spyOn(phone.plugin, 'writeFile').mockImplementation(async (args) => {
      await writeFile({ ...args, data: args.data.slice(0, 9) });
      throw new Error('Stopped');
    });
    await expect(target.setMarks(before)).rejects.toThrow('Stopped');
    expect(await androidTarget().marks()).toEqual(after);
    again.mockRestore();
    await target.setMarks(before);
    expect(await androidTarget().marks()).toEqual(before);
    expect(keys().filter((key) => key.includes('backup-marks'))).toHaveLength(1);
  });

  it('reads damaged marks as none', async () => {
    const { installId } = await target.info();
    phone.state.files.set(`DOCUMENTS/Formamorph/Backups/backup-marks-${installId}.json`, Buffer.from('{"held":').toString('base64'));
    expect(await target.marks()).toEqual(NO_MARKS);
  });

  it('reads marks from before the list of partial backups', async () => {
    const { installId } = await target.info();
    const old = JSON.stringify({ held: NAME, partial: NEWER });
    phone.state.files.set(`DOCUMENTS/Formamorph/Backups/backup-marks-${installId}.json`, Buffer.from(old).toString('base64'));
    expect(await target.marks()).toEqual({ held: NAME, partials: [NEWER], releaseDue: false });
  });

  it('lists nothing before the folder exists', async () => {
    expect(await target.list()).toEqual([]);
  });

  it('reads a backup back byte for byte through chunked reads', async () => {
    const bytes = randomBytes(2.5 * 2 ** 20);
    await target.write(NAME, feed(bytes));
    const blob = await target.read(NAME);
    expect(Buffer.from(await blob.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it('removes a backup', async () => {
    await target.write(NAME, feed(randomBytes(10)));
    await target.remove(NAME);
    expect(keys()).toEqual([]);
  });

  it('clears the temp files its own interrupted write left, and keeps backups and another install\'s temp file', async () => {
    const folder = 'DOCUMENTS/Formamorph/Backups';
    const { installId } = await target.info();
    await target.write(NAME, feed(randomBytes(10)));
    phone.state.files.set('CACHE/autoBackup-temp/old', '');
    phone.state.files.set(`${folder}/${backupName(installId, Date.UTC(2026, 11, 21, 18, 0, 0))}.tmp`, '');
    phone.state.files.set(`${folder}/${NEWER}.tmp`, '');
    await target.clearTemps();
    expect(keys().sort()).toEqual(['DATA/autoBackup/installId', `${folder}/${NAME}`, `${folder}/${NEWER}.tmp`]);
  });
});
