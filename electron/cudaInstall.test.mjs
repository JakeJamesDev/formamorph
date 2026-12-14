// @vitest-environment node
// A real range server and a real temp data folder: the install is about what lands on disk.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { zipSync, unzipSync } from 'fflate';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createCudaInstall, tarExtract } = require('./cudaInstall.cjs');
const modelDownload = require('./modelDownload.cjs');

const CHUNK = 1024;
const TAG = 'b9';
const HOST = 'https://github.com/ggml-org/llama.cpp/releases/download';

/** Deterministic bytes, so a chunk at the wrong offset changes the digest. */
const noise = (n, seed) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed + (i >> 8)) % 251);
/** Fixed entry time: zipSync stamps the clock otherwise, and one tag's zips would differ between builds. */
const makeZip = (entries) => Buffer.from(zipSync(entries, { level: 0, mtime: Date.UTC(2026, 0, 1) }));
const ZIPS = {
  [`llama-${TAG}-bin-win-cuda-13.5-x64.zip`]: makeZip({ 'llama-server.exe': noise(3000, 1), 'ggml-cuda.dll': noise(2000, 2) }),
  'cudart-llama-bin-win-cuda-13.5-x64.zip': makeZip({ 'cublas64_13.dll': noise(4000, 3) }),
};
const NAMES = Object.keys(ZIPS);
const digestOf = (buf) => `sha256:${crypto.createHash('sha256').update(buf).digest('hex')}`;

const pinWith = (over = {}) => ({
  tag: TAG,
  cuda: {
    assets: NAMES.map((name) => ({
      name, url: `${HOST}/${TAG}/${name}`, size: ZIPS[name].length, unpackedSize: 9000,
      digest: digestOf(ZIPS[name]), ...(over[name] ?? {}),
    })),
  },
});

let tmp;
let servers = [];

/** Serves each zip by name with range support. `holdFrom` holds ranges of `holdName` at or past an offset until `release()`. */
async function zipServer({ files = ZIPS, holdName = null, holdFrom = Infinity } = {}) {
  const state = { requests: [], held: [] };
  const srv = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('/').pop());
    const body = files[name];
    if (!body) { res.writeHead(404); res.end(); return; }
    const m = /bytes=(\d+)-(\d+)?/.exec(req.headers.range || '');
    const start = m ? Number(m[1]) : 0;
    const end = m && m[2] !== undefined ? Number(m[2]) : body.length - 1;
    if (!(m && start === end)) state.requests.push({ name, start, end });
    const answer = () => {
      if (!m) { res.writeHead(200, { 'content-length': String(body.length) }); res.end(body); return; }
      res.writeHead(206, { 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': String(end - start + 1) });
      res.end(body.subarray(start, end + 1));
    };
    if (name === holdName && start >= holdFrom && start !== end) state.held.push(answer);
    else answer();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  servers.push(srv);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const fetchImpl = (url, init) => fetch(String(url).replace(/^https:\/\/[^/]+/, base), init);
  const release = () => { for (const a of state.held.splice(0)) a(); };
  return { state, fetchImpl, release };
}

const unzipInto = async (zip, dir) => {
  for (const [name, bytes] of Object.entries(unzipSync(fs.readFileSync(zip)))) fs.writeFileSync(path.join(dir, name), bytes);
};

/**
 * Windows with Explorer open in each folder: a delete stays pending, so the folder keeps its name and
 * creating that path fails. A rename still succeeds, since Explorer allows delete sharing.
 */
function explorerHolds(folders) {
  const held = new Set(folders.map((f) => path.resolve(f)));
  const pending = new Set();
  const eperm = (op, p) => Object.assign(new Error(`EPERM: operation not permitted, ${op} '${p}'`), { code: 'EPERM' });
  const { rmSync, mkdirSync, renameSync } = fs;
  const promisesRm = fs.promises.rm;
  const promisesRename = fs.promises.rename;
  vi.spyOn(fs, 'rmSync').mockImplementation((p, o) => {
    if (held.has(path.resolve(p))) { pending.add(path.resolve(p)); return undefined; }
    return rmSync(p, o);
  });
  vi.spyOn(fs.promises, 'rm').mockImplementation(async (p, o) => {
    if (held.has(path.resolve(p))) { pending.add(path.resolve(p)); return undefined; }
    return promisesRm(p, o);
  });
  vi.spyOn(fs, 'mkdirSync').mockImplementation((p, o) => {
    if (pending.has(path.resolve(p))) throw eperm('mkdir', p);
    return mkdirSync(p, o);
  });
  vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
    if (pending.has(path.resolve(to))) throw eperm('rename', to);
    return renameSync(from, to);
  });
  // A moved folder leaves its old name free; the hold follows it to the new name.
  vi.spyOn(fs.promises, 'rename').mockImplementation(async (from, to) => {
    await promisesRename(from, to);
    if (held.delete(path.resolve(from))) held.add(path.resolve(to));
  });
}

const SUPPORTED = { nvidia: true, support: { supported: true } };

function makeInstall({
  fetchImpl, pin = pinWith(), probe = () => SUPPORTED, free = () => 10 ** 12, stopEngine = async () => {},
  engineRunning = () => false, statuses = [],
} = {}) {
  return createCudaInstall({
    enginesDir: path.join(tmp, 'engines'),
    pin,
    downloader: modelDownload.createDownloader({ allowedHosts: ['github.com'], busyMessage: () => 'busy', hostMessage: () => 'github only' }),
    probe,
    stopEngine,
    engineRunning,
    freeSpace: free,
    extract: unzipInto,
    downloadOptions: { fetchImpl, chunkSize: CHUNK },
    onStatus: (s) => statuses.push(s),
  });
}

const installDir = () => path.join(tmp, 'engines', `llama-server-cuda-${TAG}`);
const until = async (check) => {
  for (let i = 0; i < 400 && !check(); i++) await new Promise((r) => setTimeout(r, 5));
  expect(check()).toBe(true);
};

beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cuda-install-')); });
afterEach(async () => {
  vi.restoreAllMocks();
  for (const s of servers.splice(0)) { s.closeAllConnections(); await new Promise((r) => s.close(r)); }
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('CUDA install', () => {
  it('downloads both assets, unpacks them with a marker, and reads installed', async () => {
    const { fetchImpl } = await zipServer();
    const statuses = [];
    const cuda = makeInstall({ fetchImpl, statuses });
    expect((await cuda.status()).state).toBe('not-installed');

    const done = await cuda.install();
    expect(done).toMatchObject({ state: 'installed', tag: TAG, nvidia: true });
    expect(fs.readdirSync(installDir()).sort()).toEqual(['cublas64_13.dll', 'cuda-install.json', 'ggml-cuda.dll', 'llama-server.exe']);
    expect(fs.readFileSync(path.join(installDir(), 'ggml-cuda.dll'))).toEqual(Buffer.from(noise(2000, 2)));
    expect(fs.existsSync(path.join(tmp, 'engines', 'staging', TAG))).toBe(false);

    const total = NAMES.reduce((n, k) => n + ZIPS[k].length, 0);
    const downloading = statuses.filter((s) => s.state === 'downloading');
    expect(downloading.length).toBeGreaterThan(2);
    expect(downloading.every((s) => s.total === total && s.received <= total)).toBe(true);
    expect(downloading.map((s) => s.phase)).toEqual(expect.arrayContaining(['download', 'verify', 'unpack']));
    expect(statuses.at(-1).state).toBe('installed');
  });

  it('installs past an earlier unpack folder still open in Explorer', async () => {
    const stagingDir = path.join(tmp, 'engines', 'staging', TAG);
    const held = path.join(stagingDir, 'unpack-earlier');
    fs.mkdirSync(held, { recursive: true });
    fs.writeFileSync(path.join(held, 'llama-server.exe'), 'half');
    explorerHolds([held]);
    const { fetchImpl } = await zipServer();
    const done = await makeInstall({ fetchImpl }).install();
    expect(done).toMatchObject({ state: 'installed', tag: TAG });
    expect(fs.readFileSync(path.join(installDir(), 'llama-server.exe'))).toEqual(Buffer.from(noise(3000, 1)));
  });

  it('replaces an invalid install folder still open in Explorer', async () => {
    fs.mkdirSync(installDir(), { recursive: true });
    fs.writeFileSync(path.join(installDir(), 'llama-server.exe'), 'hand-made');
    explorerHolds([installDir()]);
    const { fetchImpl } = await zipServer();
    const done = await makeInstall({ fetchImpl }).install();
    expect(done).toMatchObject({ state: 'installed', tag: TAG });
    expect(fs.readFileSync(path.join(installDir(), 'llama-server.exe'))).toEqual(Buffer.from(noise(3000, 1)));
  });

  it.runIf(process.platform === 'win32')('Windows tar unpacks without restoring the zip times', async () => {
    const dir = path.join(tmp, 'tar');
    const out = path.join(dir, 'out');
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.zip'), ZIPS[NAMES[0]]);
    await tarExtract(path.join(dir, 'a.zip'), out);
    const mtime = fs.statSync(path.join(out, 'ggml-cuda.dll')).mtimeMs;
    expect(Math.abs(mtime - Date.now())).toBeLessThan(60_000);
  });

  it('Cancel keeps the partials, and the next install fetches only the missing ranges', async () => {
    const cudart = NAMES[1];
    const held = await zipServer({ holdName: cudart, holdFrom: CHUNK * 2 });
    const cuda = makeInstall({ fetchImpl: held.fetchImpl });
    const first = cuda.install();
    // Hold point: the first zip is whole and chunks 0-1 of the second are recorded; later chunks sit held.
    const part = path.join(tmp, 'engines', 'staging', TAG, `${cudart}.part`);
    await until(() => held.state.held.length > 0 && modelDownload.receivedBytes(part) === CHUNK * 2);
    cuda.cancel();
    const after = await first;
    expect(after.state).toBe('not-installed');
    expect(after.error).toBeUndefined();
    expect(after.partialBytes).toBe(ZIPS[NAMES[0]].length + CHUNK * 2);
    held.release();

    const fresh = await zipServer();
    const resumed = makeInstall({ fetchImpl: fresh.fetchImpl });
    expect((await resumed.install()).state).toBe('installed');
    expect(fresh.state.requests.some((r) => r.name === NAMES[0])).toBe(false);
    expect(fresh.state.requests.filter((r) => r.name === cudart).every((r) => r.start >= CHUNK * 2)).toBe(true);
  });

  it('a digest mismatch installs nothing and deletes the partial', async () => {
    const tampered = { ...ZIPS, [NAMES[1]]: Buffer.from(ZIPS[NAMES[1]]).fill(7, 100, 110) };
    const { fetchImpl } = await zipServer({ files: tampered });
    const cuda = makeInstall({ fetchImpl });
    const result = await cuda.install();
    expect(result.state).toBe('not-installed');
    expect(result.error).toEqual({ kind: 'digest', asset: NAMES[1] });
    expect(fs.existsSync(installDir())).toBe(false);
    const staged = fs.readdirSync(path.join(tmp, 'engines', 'staging', TAG));
    expect(staged).toEqual([NAMES[0]]);
  });

  it('refuses to start without room for both zips plus the unpacked folder, and says how much', async () => {
    const { fetchImpl, state } = await zipServer();
    const pin = pinWith();
    const needed = pin.cuda.assets.reduce((n, a) => n + a.size + a.unpackedSize, 0);
    const cuda = makeInstall({ fetchImpl, pin, free: () => needed - 1 });
    const result = await cuda.install();
    expect(result.error).toEqual({ kind: 'no-space', neededBytes: needed, freeBytes: needed - 1 });
    expect(state.requests).toEqual([]);

    const roomy = makeInstall({ fetchImpl, pin, free: () => needed });
    expect((await roomy.install()).state).toBe('installed');
  });

  it('reads unsupported with the support reason, and installs nothing', async () => {
    const { fetchImpl, state } = await zipServer();
    const verdict = { supported: false, reason: 'driver-too-old', driverFloor: 580, cardName: 'NVIDIA GeForce RTX 3060' };
    const cuda = makeInstall({ fetchImpl, probe: () => ({ nvidia: true, support: verdict }) });
    expect(await cuda.install()).toMatchObject({ state: 'unsupported', support: verdict });
    expect(state.requests).toEqual([]);
  });

  const UNSUPPORTED = { nvidia: true, support: { supported: false, reason: 'driver-too-old', driverFloor: 580 } };
  /** Bytes of every file under the engines folder, or a folder in it, read from disk. */
  const bytesOnDisk = (folder = '') => fs.readdirSync(path.join(tmp, 'engines', folder), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile()).reduce((n, e) => n + fs.statSync(path.join(e.parentPath, e.name)).size, 0);

  it('an unsupported machine counts a stale folder, and Remove clears it', async () => {
    const old = path.join(tmp, 'engines', 'llama-server-cuda-b7');
    fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(path.join(old, 'cuda-install.json'), JSON.stringify({ tag: 'b7', digests: [] }));
    const { fetchImpl } = await zipServer();
    const cuda = makeInstall({ fetchImpl, probe: () => UNSUPPORTED });
    expect(await cuda.status()).toMatchObject({ state: 'unsupported', storedBytes: bytesOnDisk() });
    expect(await cuda.remove()).toMatchObject({ state: 'unsupported', storedBytes: 0 });
    expect(fs.existsSync(old)).toBe(false);
  });

  it('an unsupported machine counts the partials of a canceled download, and nothing without files', async () => {
    const held = await zipServer({ holdName: NAMES[1], holdFrom: CHUNK * 2 });
    const cuda = makeInstall({ fetchImpl: held.fetchImpl });
    expect((await cuda.status()).storedBytes).toBe(0);
    const first = cuda.install();
    const part = path.join(tmp, 'engines', 'staging', TAG, `${NAMES[1]}.part`);
    await until(() => held.state.held.length > 0 && modelDownload.receivedBytes(part) === CHUNK * 2);
    expect(await cuda.status()).toMatchObject({ state: 'downloading', storedBytes: bytesOnDisk('staging') });
    cuda.cancel();
    const { partialBytes, storedBytes } = await first;
    held.release();
    // A partial takes its full size on disk before its bytes arrive.
    expect(storedBytes).toBe(bytesOnDisk('staging'));
    expect(storedBytes).toBeGreaterThan(partialBytes);

    const rolledBack = makeInstall({ fetchImpl: held.fetchImpl, probe: () => UNSUPPORTED });
    expect(await rolledBack.status()).toMatchObject({ state: 'unsupported', storedBytes });
    expect((await rolledBack.remove()).storedBytes).toBe(0);
  });

  it('a download canceled before any part arrived leaves bytes to remove', async () => {
    const held = await zipServer({ holdName: NAMES[0], holdFrom: 0 });
    const cuda = makeInstall({ fetchImpl: held.fetchImpl });
    const first = cuda.install();
    await until(() => held.state.held.length > 0);
    cuda.cancel();
    const status = await first;
    held.release();
    expect(status).toMatchObject({ state: 'not-installed', partialBytes: 0, storedBytes: bytesOnDisk('staging') });
    expect(status.storedBytes).toBeGreaterThan(0);
  });

  it('a removal that fails reports what is left', async () => {
    const { fetchImpl } = await zipServer();
    const statuses = [];
    const cuda = makeInstall({ fetchImpl, statuses });
    await cuda.install();
    const reported = statuses.length;
    const remove = vi.spyOn(fs, 'rmSync').mockImplementation(() => { throw new Error('EBUSY'); });
    await expect(cuda.remove()).rejects.toThrow('EBUSY');
    remove.mockRestore();
    expect(statuses).toHaveLength(reported + 1);
    expect(statuses.at(-1)).toMatchObject({ state: 'installed', storedBytes: bytesOnDisk() });
  });

  it('a status read while old folders are deleted is corrected after', async () => {
    for (const tag of ['b5', 'b6', 'b7']) {
      const old = path.join(tmp, 'engines', `llama-server-cuda-${tag}`);
      fs.mkdirSync(old, { recursive: true });
      fs.writeFileSync(path.join(old, 'cuda-install.json'), JSON.stringify({ tag, digests: [] }));
    }
    const { fetchImpl } = await zipServer();
    const statuses = [];
    const cuda = makeInstall({ fetchImpl, statuses, probe: () => UNSUPPORTED });
    const pruned = cuda.prune();
    const early = await cuda.status();
    await pruned;
    expect(early.storedBytes).toBeGreaterThan(bytesOnDisk());
    expect(statuses.at(-1)).toMatchObject({ storedBytes: bytesOnDisk() });
  });

  it('counts the installed folder, and an installed machine keeps its support verdict', async () => {
    const { fetchImpl } = await zipServer();
    const statuses = [];
    await makeInstall({ fetchImpl, statuses }).install();
    expect(statuses.at(-1)).toMatchObject({ state: 'installed', storedBytes: bytesOnDisk() });
    const rolledBack = await makeInstall({ fetchImpl, probe: () => UNSUPPORTED }).status();
    expect(rolledBack).toMatchObject({ state: 'installed', support: UNSUPPORTED.support, storedBytes: bytesOnDisk() });
  });

  it('reads stale for an older tag\'s folder', async () => {
    const old = path.join(tmp, 'engines', 'llama-server-cuda-b7');
    fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(path.join(old, 'cuda-install.json'), JSON.stringify({ tag: 'b7', digests: [] }));
    const { fetchImpl } = await zipServer();
    expect(await makeInstall({ fetchImpl }).status()).toMatchObject({ state: 'stale', tag: 'b7' });
  });

  it('a folder whose marker digests differ from the pin is not installed', async () => {
    const { fetchImpl } = await zipServer();
    await makeInstall({ fetchImpl }).install();
    const other = pinWith({ [NAMES[0]]: { digest: `sha256:${'0'.repeat(64)}` } });
    expect((await makeInstall({ fetchImpl, pin: other }).status()).state).toBe('not-installed');
  });

  it('Remove stops the engine before it deletes the folder', async () => {
    const { fetchImpl } = await zipServer();
    const order = [];
    const cuda = makeInstall({
      fetchImpl,
      stopEngine: async () => { order.push(fs.existsSync(installDir()) ? 'stop with folder' : 'stop without folder'); },
    });
    await cuda.install();
    const result = await cuda.remove();
    expect(order).toEqual(['stop with folder']);
    expect(result.state).toBe('not-installed');
    expect(fs.existsSync(installDir())).toBe(false);
  });

  it('a Cancel that lands between the two assets stops before the second one starts', async () => {
    // A downloader that finishes the first asset and then sees Cancel, when no download is left to abort.
    const started = [];
    let cuda;
    const downloader = {
      download: async ({ fileName, destDir }) => {
        started.push(fileName);
        fs.writeFileSync(path.join(destDir, fileName), ZIPS[fileName]);
        cuda.cancel();
        return path.join(destDir, fileName);
      },
      cancel: () => {},
    };
    cuda = createCudaInstall({
      enginesDir: path.join(tmp, 'engines'), pin: pinWith(), downloader, probe: () => SUPPORTED,
      stopEngine: async () => {}, freeSpace: () => 10 ** 12, extract: unzipInto,
    });
    const after = await cuda.install();
    expect(after.state).toBe('not-installed');
    expect(after.error).toBeUndefined();
    expect(started).toEqual([NAMES[0]]);
  });

  it('an install asked for during a removal joins it rather than racing the delete', async () => {
    const { fetchImpl, state } = await zipServer();
    let release;
    const cuda = makeInstall({ fetchImpl, stopEngine: () => new Promise((r) => { release = r; }) });
    await cuda.install();
    const before = state.requests.length;
    const removal = cuda.remove();
    await until(() => typeof release === 'function');
    const joined = cuda.install();
    await new Promise((r) => setTimeout(r, 20)); // the joined call settles while the engine is still stopping
    release();
    expect((await joined).state).toBe('not-installed');
    expect((await removal).state).toBe('not-installed');
    expect(state.requests.length).toBe(before);
    expect(fs.existsSync(installDir())).toBe(false);
  });

  it('re-reads the machine facts on a refresh, so a driver update shows', async () => {
    const { fetchImpl } = await zipServer();
    let verdict = { supported: false, reason: 'driver-too-old', driverFloor: 580 };
    const cuda = makeInstall({ fetchImpl, probe: () => ({ nvidia: true, support: verdict }) });
    expect((await cuda.status()).state).toBe('unsupported');
    verdict = { supported: true };
    expect((await cuda.status()).state).toBe('unsupported');
    expect((await cuda.status({ refresh: true })).state).toBe('not-installed');
  });

  it('a model download running at the same time is untouched by the CUDA download and its Cancel', async () => {
    const model = noise(CHUNK * 4, 9);
    const modelSrv = await zipServer({ files: { 'm.gguf': Buffer.from(model) }, holdName: 'm.gguf', holdFrom: CHUNK });
    const modelDir = path.join(tmp, 'models');
    const modelJob = modelDownload.download({
      url: 'https://huggingface.co/o/r/resolve/main/m.gguf', fileName: 'm.gguf', destDir: modelDir,
      fetchImpl: modelSrv.fetchImpl, chunkSize: CHUNK,
    }, () => {});
    await until(() => modelSrv.state.held.length > 0);

    const held = await zipServer({ holdName: NAMES[1], holdFrom: CHUNK });
    const cuda = makeInstall({ fetchImpl: held.fetchImpl });
    const job = cuda.install();
    await until(() => held.state.held.length > 0);
    cuda.cancel();
    expect((await job).state).toBe('not-installed');
    held.release();

    modelSrv.release();
    await expect(modelJob).resolves.toBe(path.join(modelDir, 'm.gguf'));
    expect(fs.readFileSync(path.join(modelDir, 'm.gguf'))).toEqual(Buffer.from(model));
  });
});

describe('CUDA replace after a pin bump', () => {
  /** One tag's two zips, with bytes of its own, and the pin that names them. */
  function release(tag) {
    const seed = Number(tag.slice(1));
    const files = {
      [`llama-${tag}-bin-win-cuda-13.5-x64.zip`]: makeZip({ 'llama-server.exe': noise(3000, seed), 'ggml-cuda.dll': noise(2000, seed + 1) }),
      'cudart-llama-bin-win-cuda-13.5-x64.zip': makeZip({ 'cublas64_13.dll': noise(4000, seed + 2) }),
    };
    const pin = {
      tag,
      cuda: {
        assets: Object.entries(files).map(([name, buf]) => ({
          name, url: `${HOST}/${tag}/${name}`, size: buf.length, unpackedSize: 9000, digest: digestOf(buf),
        })),
      },
    };
    return { pin, files };
  }

  const folders = () => fs.readdirSync(path.join(tmp, 'engines')).filter((n) => n.startsWith('llama-server-cuda-')).sort();

  it('one tag builds the same digests at any clock time', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-06-01T10:00:00Z'));
      const first = release('b8').pin.cuda.assets.map((a) => a.digest);
      vi.setSystemTime(new Date('2026-06-01T10:00:05Z'));
      expect(release('b8').pin.cuda.assets.map((a) => a.digest)).toEqual(first);
    } finally { vi.useRealTimers(); }
  });

  /** Install `tag` the way the player would. */
  async function installTag(tag) {
    const { pin, files } = release(tag);
    const { fetchImpl } = await zipServer({ files });
    expect((await makeInstall({ fetchImpl, pin }).install()).state).toBe('installed');
  }

  /** Start the automatic replace to `tag` and Cancel it partway through the second asset. */
  async function cancelReplace(tag) {
    const { pin, files } = release(tag);
    const held = await zipServer({ files, holdName: pin.cuda.assets[1].name, holdFrom: CHUNK });
    const cuda = makeInstall({ fetchImpl: held.fetchImpl, pin });
    const first = cuda.startup();
    await until(() => held.state.held.length > 0);
    cuda.cancel();
    held.release();
    return first;
  }

  it('with an older tag installed, app start reads stale and downloads the new tag without a click', async () => {
    await installTag('b8');
    const { pin, files } = release('b9');
    const srv = await zipServer({ files });
    const statuses = [];
    const cuda = makeInstall({ fetchImpl: srv.fetchImpl, pin, statuses });
    expect(await cuda.status()).toMatchObject({ state: 'stale', tag: 'b8' });

    expect(await cuda.startup()).toMatchObject({ state: 'installed', tag: 'b9' });
    const downloading = statuses.filter((s) => s.state === 'downloading');
    expect(downloading.length).toBeGreaterThan(0);
    expect(downloading.every((s) => s.replacing === true)).toBe(true);
    expect(srv.state.requests.length).toBeGreaterThan(0);
    expect(folders()).toEqual(['llama-server-cuda-b8', 'llama-server-cuda-b9']);
  });

  it('a first install is not a replace', async () => {
    const statuses = [];
    const { fetchImpl } = await zipServer();
    await makeInstall({ fetchImpl, statuses }).install();
    expect(statuses.filter((s) => s.state === 'downloading').some((s) => 'replacing' in s)).toBe(false);
  });

  it('app start downloads nothing when no CUDA build is installed', async () => {
    const { fetchImpl, state } = await zipServer();
    const cuda = makeInstall({ fetchImpl });
    await cuda.startup();
    expect((await cuda.status()).state).toBe('not-installed');
    expect(state.requests).toEqual([]);
  });

  it('after the replace lands, keeps the newest older tag and deletes anything older', async () => {
    await installTag('b7');
    await installTag('b8');
    fs.mkdirSync(path.join(tmp, 'engines', 'staging', 'b6'), { recursive: true });
    const { pin, files } = release('b9');
    const { fetchImpl } = await zipServer({ files });
    await makeInstall({ fetchImpl, pin }).startup();
    expect(folders()).toEqual(['llama-server-cuda-b8', 'llama-server-cuda-b9']);
    expect(fs.existsSync(path.join(tmp, 'engines', 'staging', 'b6'))).toBe(false);
  });

  it('defers deletes while the engine runs, and deletes at the next stop or app start', async () => {
    await installTag('b7');
    await installTag('b8');
    const { pin, files } = release('b9');
    const { fetchImpl } = await zipServer({ files });
    let runs = true;
    const statuses = [];
    const cuda = makeInstall({ fetchImpl, pin, engineRunning: () => runs, statuses });
    const reads = vi.spyOn(fs, 'readdirSync');
    expect((await cuda.startup()).state).toBe('installed');
    // Each progress report carries the size, and only the start and the end of the install count the folders.
    const counts = reads.mock.calls.filter(([dir]) => dir === path.join(tmp, 'engines', 'llama-server-cuda-b7')).length;
    expect(statuses.length).toBeGreaterThan(counts);
    expect(counts).toBeLessThanOrEqual(3);
    expect(folders()).toEqual(['llama-server-cuda-b7', 'llama-server-cuda-b8', 'llama-server-cuda-b9']);

    const { storedBytes } = statuses.at(-1);
    runs = false;
    await cuda.prune(); // main calls this when the engine reports a stop
    expect(folders()).toEqual(['llama-server-cuda-b8', 'llama-server-cuda-b9']);
    expect(statuses.at(-1).storedBytes).toBeLessThan(storedBytes);
    const reported = statuses.length;
    await cuda.prune();
    expect(statuses).toHaveLength(reported);

    // An old folder left from an earlier run, found at the next app start.
    const leftover = path.join(tmp, 'engines', 'llama-server-cuda-b6');
    fs.mkdirSync(leftover);
    fs.writeFileSync(path.join(leftover, 'cuda-install.json'), JSON.stringify({ tag: 'b6', digests: [] }));
    await makeInstall({ fetchImpl, pin }).startup();
    expect(folders()).toEqual(['llama-server-cuda-b8', 'llama-server-cuda-b9']);
  });

  it('a rollback to the previous tag finds its folder valid, downloads nothing, and keeps the newer one', async () => {
    await installTag('b8');
    const next = release('b9');
    await makeInstall({ fetchImpl: (await zipServer({ files: next.files })).fetchImpl, pin: next.pin }).startup();

    const prev = release('b8');
    const srv = await zipServer({ files: prev.files });
    const rolledBack = makeInstall({ fetchImpl: srv.fetchImpl, pin: prev.pin });
    await rolledBack.startup();
    expect(await rolledBack.status()).toMatchObject({ state: 'installed', tag: 'b8' });
    expect(srv.state.requests).toEqual([]);
    expect(folders()).toEqual(['llama-server-cuda-b8', 'llama-server-cuda-b9']);
  });

  it('too little free space leaves the old build in place and states how much is needed', async () => {
    await installTag('b8');
    const { pin, files } = release('b9');
    const srv = await zipServer({ files });
    const needed = pin.cuda.assets.reduce((n, a) => n + a.size + a.unpackedSize, 0);
    const result = await makeInstall({ fetchImpl: srv.fetchImpl, pin, free: () => 10 }).startup();
    expect(result).toMatchObject({ state: 'stale', tag: 'b8', error: { kind: 'no-space', neededBytes: needed, freeBytes: 10 } });
    expect(srv.state.requests).toEqual([]);
    expect(folders()).toEqual(['llama-server-cuda-b8']);
  });

  it('a canceled replace stays canceled at the next app start, and a newer pin clears it', async () => {
    await installTag('b8');
    expect((await cancelReplace('b9')).state).toBe('stale');

    const { pin, files } = release('b9');
    const srv = await zipServer({ files });
    const restarted = makeInstall({ fetchImpl: srv.fetchImpl, pin });
    await restarted.startup();
    expect((await restarted.status()).state).toBe('stale');
    expect(srv.state.requests).toEqual([]);

    // A rollback to the older pin keeps the cancel, so the roll-forward still skips that tag.
    const rollback = release('b8');
    await makeInstall({ fetchImpl: (await zipServer({ files: rollback.files })).fetchImpl, pin: rollback.pin }).startup();
    await makeInstall({ fetchImpl: srv.fetchImpl, pin }).startup();
    expect(srv.state.requests).toEqual([]);

    const newer = release('b10');
    const bumped = await zipServer({ files: newer.files });
    expect(await makeInstall({ fetchImpl: bumped.fetchImpl, pin: newer.pin }).startup()).toMatchObject({ state: 'installed', tag: 'b10' });
  });

  it('the player\'s Resume after a canceled replace finishes it from the partials', async () => {
    await installTag('b8');
    await cancelReplace('b9');

    const { pin, files } = release('b9');
    const srv = await zipServer({ files });
    expect(await makeInstall({ fetchImpl: srv.fetchImpl, pin }).install()).toMatchObject({ state: 'installed', tag: 'b9' });
    expect(srv.state.requests.some((r) => r.name === pin.cuda.assets[0].name)).toBe(false);
    expect(fs.existsSync(path.join(tmp, 'engines', 'cuda-replace-canceled.json'))).toBe(false);
  });

  it('app start downloads nothing on a machine that no longer supports CUDA', async () => {
    await installTag('b8');
    const { pin, files } = release('b9');
    const srv = await zipServer({ files });
    const verdict = { supported: false, reason: 'driver-too-old', driverFloor: 620 };
    await makeInstall({ fetchImpl: srv.fetchImpl, pin, probe: () => ({ nvidia: true, support: verdict }) }).startup();
    expect(srv.state.requests).toEqual([]);
  });

  it('a folder set aside for deletion is finished at the next prune and never reads as a tag', async () => {
    await installTag('b8');
    const aside = path.join(tmp, 'engines', 'deleting-llama-server-cuda-b7');
    fs.mkdirSync(aside);
    fs.writeFileSync(path.join(aside, 'cuda-install.json'), JSON.stringify({ tag: 'b7', digests: [] }));
    const { pin, files } = release('b9');
    const cuda = makeInstall({ fetchImpl: (await zipServer({ files })).fetchImpl, pin });
    expect(await cuda.status()).toMatchObject({ state: 'stale', tag: 'b8' });
    await cuda.prune();
    expect(fs.existsSync(aside)).toBe(false);
  });

  it('Remove clears a canceled replace', async () => {
    await installTag('b8');
    await cancelReplace('b9');
    const { fetchImpl } = await zipServer({ files: release('b9').files });
    await makeInstall({ fetchImpl, pin: release('b9').pin }).remove();
    expect(fs.existsSync(path.join(tmp, 'engines', 'cuda-replace-canceled.json'))).toBe(false);
  });
});
