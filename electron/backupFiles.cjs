// Auto backup files in the Documents folder, for the renderer's auto backup module. The page names a file only
// by a backup's own name, so no path crosses the bridge. No electron dependency, so plain Node tests it.
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { TEMP_SUFFIX, parseBackupName } = require('./backupName.cjs');

const INSTALL_ID_FILE = 'backup-install-id';
const INSTALL_ID = /^[0-9a-f]{12}$/;
const MARKS_PREFIX = 'backup-marks-';
/** Bytes per read, so a large backup never crosses the bridge whole. */
const READ_CHUNK = 4 * 2 ** 20;

const ifMissing = (value) => (err) => {
  if (err?.code === 'ENOENT') return value;
  throw err;
};

/**
 * `documentsDir` and `userDataDir` are asked on each use: a missing Documents folder throws there, and the
 * caller reports it as a failed backup. `fsApi` is `fs.promises`.
 */
function createBackupFiles({ documentsDir, userDataDir, fsApi }) {
  const folder = () => path.join(documentsDir(), 'Formamorph', 'Backups');
  /** The writes under way, by id. */
  const writes = new Map();
  let lastId = 0;
  let idRead = null;

  async function readInstallId() {
    const file = path.join(userDataDir(), INSTALL_ID_FILE);
    // Any error but a missing file throws: the file may still hold the id, and a new one orphans the backups.
    // eslint-disable-next-line i18next/no-literal-string -- a text encoding
    const saved = (await fsApi.readFile(file, 'utf8').catch(ifMissing(''))).trim();
    if (INSTALL_ID.test(saved)) return saved;
    // eslint-disable-next-line i18next/no-literal-string -- a text encoding
    const id = randomBytes(6).toString('hex');
    await fsApi.writeFile(file, id);
    return id;
  }
  function installId() {
    idRead ??= readInstallId().catch((err) => { idRead = null; throw err; });
    return idRead;
  }

  function pathOf(name) {
    if (!parseBackupName(name)) throw new Error(`Not a backup name: ${name}`);
    return path.join(folder(), name);
  }
  async function ownPathOf(name) {
    const file = pathOf(name);
    if (parseBackupName(name).installId !== await installId()) throw new Error(`Another install's backup: ${name}`);
    return file;
  }
  /** This install's marks file. The id in its name keeps installs that share the folder from touching each other's. */
  const marksFile = async () => path.join(folder(), `${MARKS_PREFIX}${await installId()}.json`);
  const nameOrNull = (value) => (typeof value === 'string' && parseBackupName(value) ? value : null);
  const names = () => fsApi.readdir(folder()).catch(ifMissing([]));
  const drop = (file) => fsApi.unlink(file).catch(ifMissing(undefined));

  function writeOf(id) {
    const write = writes.get(id);
    if (!write) throw new Error('This backup is no longer being written');
    return write;
  }
  async function discard(id) {
    const write = writes.get(id);
    if (!write) return;
    writes.delete(id);
    await write.handle.close().catch(() => {});
    await drop(write.temp);
  }

  return {
    info: async () => ({ folder: folder(), installId: await installId() }),

    /** Every install's finished backups. */
    list: async () => {
      const files = await Promise.all((await names()).map(async (name) => {
        const parsed = parseBackupName(name);
        const stat = parsed && await fsApi.stat(path.join(folder(), name)).catch(ifMissing(null));
        return stat && { name, time: parsed.time, size: stat.size };
      }));
      return files.filter(Boolean);
    },

    /** Starts a backup under a temp name; resolves with the id its writes use. */
    begin: async (name) => {
      const file = await ownPathOf(name);
      await fsApi.mkdir(folder(), { recursive: true });
      const temp = file + TEMP_SUFFIX;
      // eslint-disable-next-line i18next/no-literal-string -- a file mode
      const handle = await fsApi.open(temp, 'w');
      lastId += 1;
      writes.set(lastId, { file, temp, handle });
      return lastId;
    },
    write: async (id, bytes) => { await writeOf(id).handle.writeFile(bytes); },
    /** Gives the backup its real name, once its bytes are on the disk. */
    commit: async (id) => {
      const { file, temp, handle } = writeOf(id);
      await handle.sync();
      await handle.close();
      await fsApi.rename(temp, file);
      writes.delete(id);
    },
    discard,

    /** Deletes this install's unfinished backups, including the ones a reloaded page left open. */
    clearTemps: async () => {
      for (const id of [...writes.keys()]) await discard(id);
      const own = await installId();
      const ownMarksTemp = `${MARKS_PREFIX}${own}.json${TEMP_SUFFIX}`;
      const isOwnTemp = (name) => name === ownMarksTemp
        || (name.endsWith(TEMP_SUFFIX) && parseBackupName(name.slice(0, -TEMP_SUFFIX.length))?.installId === own);
      for (const name of (await names()).filter(isOwnTemp)) await drop(path.join(folder(), name));
    },

    /** This install's marks; none when the file is missing or damaged. */
    marks: async () => {
      // eslint-disable-next-line i18next/no-literal-string -- a text encoding
      const text = await fsApi.readFile(await marksFile(), 'utf8').catch(ifMissing(''));
      let saved = null;
      try {
        saved = text ? JSON.parse(text) : null;
      } catch {
        // A damaged file is no marks.
      }
      return { held: nameOrNull(saved?.held), partial: nameOrNull(saved?.partial) };
    },
    /** Replaces the marks whole: a temp file is renamed over the old one, so a crash leaves one or the other. */
    setMarks: async (marks) => {
      const file = await marksFile();
      const temp = file + TEMP_SUFFIX;
      await fsApi.mkdir(folder(), { recursive: true });
      await fsApi.writeFile(temp, JSON.stringify({ held: nameOrNull(marks.held), partial: nameOrNull(marks.partial) }));
      await fsApi.rename(temp, file);
    },

    /** The bytes of a backup from `offset`, empty at its end. */
    read: async (name, offset) => {
      // eslint-disable-next-line i18next/no-literal-string -- a file mode
      const handle = await fsApi.open(pathOf(name), 'r');
      try {
        const buffer = new Uint8Array(READ_CHUNK);
        const { bytesRead } = await handle.read(buffer, 0, READ_CHUNK, offset);
        return buffer.slice(0, bytesRead);
      } finally {
        await handle.close();
      }
    },

    /** Deletes one of this install's backups. */
    remove: async (name) => drop(await ownPathOf(name)),
  };
}

/** Answers the preload's `backups` bridge. */
function registerBackupFiles(ipcMain, files) {
  ipcMain.handle('backup-info', () => files.info());
  ipcMain.handle('backup-list', () => files.list());
  ipcMain.handle('backup-begin', (_event, name) => files.begin(name));
  ipcMain.handle('backup-write', (_event, id, bytes) => files.write(id, bytes));
  ipcMain.handle('backup-commit', (_event, id) => files.commit(id));
  ipcMain.handle('backup-discard', (_event, id) => files.discard(id));
  ipcMain.handle('backup-clear-temps', () => files.clearTemps());
  ipcMain.handle('backup-marks', () => files.marks());
  ipcMain.handle('backup-set-marks', (_event, marks) => files.setMarks(marks));
  ipcMain.handle('backup-read', (_event, name, offset) => files.read(name, offset));
  ipcMain.handle('backup-remove', (_event, name) => files.remove(name));
}

module.exports = { INSTALL_ID_FILE, createBackupFiles, registerBackupFiles };
