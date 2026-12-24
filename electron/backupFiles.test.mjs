// @vitest-environment node
// The page's backup target over the real preload and the real file code, in a temp folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { desktopTarget } from '../src/lib/autoBackup/desktopTarget';
import backupFiles from './backupFiles.cjs';
import backupNames from './backupName.cjs';

const { INSTALL_ID_FILE, createBackupFiles, registerBackupFiles } = backupFiles;
const { TEMP_SUFFIX, backupName } = backupNames;

const OTHER = 'bbbbbbbbbbbb';
const TIME = Date.UTC(2026, 11, 20, 18, 56, 6);
const NO_MARKS = { held: null, partials: [], releaseDue: false };

/** Runs the real preload against a fake IPC that dispatches into the main process's handlers. */
function loadPreload(handlers) {
  let exposed = null;
  const electron = {
    contextBridge: { exposeInMainWorld: (_name, api) => { exposed = api; } },
    ipcRenderer: {
      // Electron clones what crosses, so neither side sees the other's later changes.
      invoke: async (channel, ...args) => structuredClone(await handlers.get(channel)({}, ...structuredClone(args))),
      on: () => {},
      removeListener: () => {},
      sendSync: () => undefined,
    },
  };
  const source = fs.readFileSync(path.resolve('electron/preload.cjs'), 'utf8');
  new Function('require', 'process', source)((id) => (id === 'electron' ? electron : undefined), { argv: [], platform: process.platform });
  return exposed;
}

let root;
let folder;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-backups-'));
  fs.mkdirSync(path.join(root, 'userdata'));
  folder = path.join(root, 'Documents', 'Formamorph', 'Backups');
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

/** One launch of the app over the temp folder. */
function launch({ documentsDir = () => path.join(root, 'Documents'), fsApi = fs.promises } = {}) {
  const handlers = new Map();
  registerBackupFiles(
    { handle: (channel, handler) => handlers.set(channel, handler) },
    createBackupFiles({ documentsDir, userDataDir: () => path.join(root, 'userdata'), fsApi }),
  );
  const { backups: bridge } = loadPreload(handlers);
  return { bridge, target: desktopTarget(bridge) };
}

const put = (name, text = 'x') => {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, name), text);
};
const inFolder = () => fs.readdirSync(folder).sort();

/** Sends `chunks` and closes the sink. */
const sending = (...chunks) => async (sink) => {
  const writer = sink.getWriter();
  for (const chunk of chunks) await writer.write(chunk);
  await writer.close();
  return true;
};
const bytesOf = (length, seed) => Uint8Array.from({ length }, (_, i) => (i * 31 + seed) % 256);

describe('the install id', () => {
  it('is made once and kept in the profile', async () => {
    const { installId, folder: shown } = await launch().target.info();
    expect(shown).toBe(folder);
    expect(installId).toMatch(/^[0-9a-f]{12}$/);
    expect((await launch().target.info()).installId).toBe(installId);
    expect(fs.readFileSync(path.join(root, 'userdata', INSTALL_ID_FILE), 'utf8')).toBe(installId);
  });

  it('is not replaced when its file can’t be read', async () => {
    const { installId } = await launch().target.info();
    const denied = Object.assign(new Error('EACCES: permission denied, open'), { code: 'EACCES' });
    const { target } = launch({ fsApi: { ...fs.promises, readFile: async () => { throw denied; } } });
    await expect(target.info()).rejects.toThrow('EACCES');
    expect((await launch().target.info()).installId).toBe(installId);
  });
});

describe('a backup', () => {
  it('makes the folder, keeps a temp name until it is complete, and reads back the same', async () => {
    const { target } = launch();
    const name = backupName((await target.info()).installId, TIME);
    // Past the read chunk of 4 MB and several write chunks.
    const chunks = [bytesOf(3_000_000, 1), bytesOf(10, 2), bytesOf(2_500_000, 3)];
    let during;
    await target.write(name, async (sink) => {
      const writer = sink.getWriter();
      await writer.write(chunks[0]);
      during = { files: inFolder(), listed: await target.list() };
      writer.releaseLock();
      return sending(chunks[1], chunks[2])(sink);
    });

    expect(during).toEqual({ files: [name + TEMP_SUFFIX], listed: [] });
    expect(inFolder()).toEqual([name]);
    expect(await target.list()).toEqual([{ name, time: TIME, size: 5_500_010 }]);
    const read = Buffer.from(await (await target.read(name)).arrayBuffer());
    expect(read.equals(Buffer.concat(chunks))).toBe(true);
  });

  it('waits for bytes that arrive after the builder is done, as a worker’s last ones do', async () => {
    const { target } = launch();
    const name = backupName((await target.info()).installId, TIME);
    await target.write(name, async (sink) => {
      setTimeout(() => { void sending(bytesOf(100, 1))(sink); }, 20);
      return true;
    });
    expect(await target.list()).toEqual([{ name, time: TIME, size: 100 }]);
  });

  it('leaves no file and no folder when there is nothing to keep', async () => {
    const { target } = launch();
    const name = backupName((await target.info()).installId, TIME);
    expect(await target.write(name, async (sink) => { await sink.abort(); return false; })).toBe(false);
    expect(fs.existsSync(folder)).toBe(false);
  });

  it('leaves nothing when the builder fails partway', async () => {
    const { target } = launch();
    const name = backupName((await target.info()).installId, TIME);
    const lost = new Error('Connection lost');
    await expect(target.write(name, async (sink) => {
      await sink.getWriter().write(bytesOf(2_000_000, 1));
      throw lost;
    })).rejects.toBe(lost);
    expect(inFolder()).toEqual([]);
  });

  it('leaves nothing of an attempt that was given up partway, and the next one under the same name is whole', async () => {
    const { target } = launch();
    const name = backupName((await target.info()).installId, TIME);
    let during;
    expect(await target.write(name, async (sink) => {
      const writer = sink.getWriter();
      await writer.write(bytesOf(2_000_000, 1));
      during = inFolder();
      await writer.abort(new Error('The file could not be read'));
      return false;
    })).toBe(false);
    expect(during).toEqual([name + TEMP_SUFFIX]);
    expect(inFolder()).toEqual([]);

    expect(await target.write(name, sending(bytesOf(100, 2)))).toBe(true);
    expect(inFolder()).toEqual([name]);
    expect(await target.list()).toEqual([{ name, time: TIME, size: 100 }]);
  });

  it.each([
    ['before', async (write) => { await write.catch(() => {}); }],
    ['after', async (write) => { write.catch(() => {}); }],
  ])('fails on a write that failed %s the builder gave up', async (_when, giveUp) => {
    const full = Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
    const open = async (...args) => {
      const handle = await fs.promises.open(...args);
      vi.spyOn(handle, 'writeFile').mockImplementation(() => new Promise((_, reject) => { setTimeout(reject, 20, full); }));
      return handle;
    };
    const { target } = launch({ fsApi: { ...fs.promises, open } });
    const name = backupName((await target.info()).installId, TIME);
    await expect(target.write(name, async (sink) => {
      await giveUp(sink.getWriter().write(bytesOf(2_000_000, 1)));
      return false;
    })).rejects.toThrow('ENOSPC');
    expect(inFolder()).toEqual([]);
  });

  it('reports a full disk, leaves the older backup, and deletes the part it wrote', async () => {
    const id = (await launch().target.info()).installId;
    const older = backupName(id, TIME - 1000);
    put(older);
    const full = Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
    const open = async (...args) => {
      const handle = await fs.promises.open(...args);
      vi.spyOn(handle, 'writeFile').mockRejectedValue(full);
      return handle;
    };
    const { target } = launch({ fsApi: { ...fs.promises, open } });
    await expect(target.write(backupName(id, TIME), sending(bytesOf(2_000_000, 1)))).rejects.toThrow('ENOSPC');
    expect(inFolder()).toEqual([older]);
  });

  it('fails like any other when the account has no Documents folder', async () => {
    const { target } = launch({ documentsDir: () => { throw new Error("Failed to get 'documents' path"); } });
    await expect(target.list()).rejects.toThrow('documents');
  });
});

describe('the folder', () => {
  it('lists every install’s backups and no other file', async () => {
    const { target } = launch();
    const own = backupName((await target.info()).installId, TIME);
    const other = backupName(OTHER, TIME - 1000);
    for (const name of [own, other, own + TEMP_SUFFIX, 'formamorph-backup-2026-12-20.json.gz', 'notes.txt']) put(name);
    expect((await target.list()).map((file) => file.name).sort()).toEqual([own, other].sort());
  });

  it('takes a backup’s time from its name, not from the file', async () => {
    const { target } = launch();
    const name = backupName(OTHER, TIME);
    put(name);
    fs.utimesSync(path.join(folder, name), new Date(0), new Date(0));
    expect((await target.list())[0].time).toBe(TIME);
  });

  it('clears this install’s temp files only, an open one included', async () => {
    const { bridge, target } = launch();
    const id = (await target.info()).installId;
    const done = backupName(id, TIME);
    const otherTemp = backupName(OTHER, TIME) + TEMP_SUFFIX;
    for (const name of [done, backupName(id, TIME - 1000) + TEMP_SUFFIX, otherTemp]) put(name);
    // A page that reloaded mid-write.
    const open = await bridge.begin(backupName(id, TIME + 1000));
    await target.clearTemps();
    expect(inFolder()).toEqual([done, otherTemp].sort());
    await expect(bridge.write(open, bytesOf(1, 1))).rejects.toThrow('no longer being written');
  });

  it('keeps the marks beside the backups, one file for each install, out of the listing and the temp sweep', async () => {
    const { target } = launch();
    const id = (await target.info()).installId;
    const name = backupName(id, TIME);
    const otherMarks = `backup-marks-${OTHER}.json`;
    put(name);
    put(otherMarks, JSON.stringify({ held: backupName(OTHER, TIME), partial: null }));

    expect(await target.marks()).toEqual(NO_MARKS);
    const marks = { held: name, partials: [name], releaseDue: true };
    await target.setMarks(marks);
    expect(await target.marks()).toEqual(marks);

    // A second launch reads what the first stored, and the other install's file is untouched.
    expect(await launch().target.marks()).toEqual(marks);
    await target.clearTemps();
    expect(JSON.parse(fs.readFileSync(path.join(folder, otherMarks), 'utf8'))).toEqual({ held: backupName(OTHER, TIME), partial: null });
    expect((await target.list()).map((file) => file.name)).toEqual([name]);
    expect(inFolder()).toEqual([name, `backup-marks-${id}.json`, otherMarks].sort());
  });

  it('reads damaged marks as none, and sweeps a marks temp a crash left', async () => {
    const { target } = launch();
    const id = (await target.info()).installId;
    put(`backup-marks-${id}.json`, '{"held":');
    put(`backup-marks-${id}.json${TEMP_SUFFIX}`, '{');
    expect(await target.marks()).toEqual(NO_MARKS);
    await target.clearTemps();
    expect(inFolder()).toEqual([`backup-marks-${id}.json`]);
  });

  it('reads marks from before the list of partial backups, and drops what is no backup name', async () => {
    const { target } = launch();
    const id = (await target.info()).installId;
    const [held, partial] = [backupName(id, TIME), backupName(id, TIME + 1000)];
    put(`backup-marks-${id}.json`, JSON.stringify({ held, partial }));
    expect(await target.marks()).toEqual({ held, partials: [partial], releaseDue: false });
    put(`backup-marks-${id}.json`, JSON.stringify({ held: '../x', partials: [partial, '../x', 3], releaseDue: 'yes' }));
    expect(await target.marks()).toEqual({ held: null, partials: [partial], releaseDue: false });
  });

  it('refuses to delete another install’s backup or any path', async () => {
    const { bridge, target } = launch();
    const own = backupName((await target.info()).installId, TIME);
    const other = backupName(OTHER, TIME);
    put(own);
    put(other);
    await expect(bridge.remove(other)).rejects.toThrow();
    await expect(bridge.remove(`../Backups/${own}`)).rejects.toThrow();
    await expect(bridge.read('../../../userdata/backup-install-id', 0)).rejects.toThrow();
    await target.remove(own);
    expect(inFolder()).toEqual([other]);
  });
});
