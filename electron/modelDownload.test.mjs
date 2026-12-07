// @vitest-environment node
// Main-process code: it needs Node's fetch and AbortController, not jsdom's stand-ins (undici rejects a
// jsdom AbortSignal outright).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import modelDownload from './modelDownload.cjs';

const { createDownloader, download, cancel, listPartials, discardPartial } = modelDownload;

// A real HTTP server and a real temp directory. The whole point of this module is what lands on disk from
// a set of range requests, which a mocked fs and a mocked fetch would assert nothing about.

const CHUNK = 1024;
const FILE_NAME = 'test-model.gguf';
const URL_BASE = 'https://huggingface.co/org/repo/resolve/main';
const MODEL_URL = `${URL_BASE}/${FILE_NAME}`;

/** Deterministic, non-repeating content, so a chunk written at the wrong offset can't pass. */
const makeBody = (bytes) => Buffer.from(Array.from({ length: bytes }, (_, i) => (i * 31 + (i >> 8)) % 251));

let tmp;
const servers = [];

/**
 * Range-serving mock. Records every request and the peak concurrency, and can be told to misbehave:
 * `ignoreRanges` answers 200 with the whole file, `hangFromOffset` never answers requests at or past an
 * offset, `throttleStarts` answers 429 the first time each listed offset is asked for, and `shortStarts`
 * sends one byte less than asked for.
 */
function rangeServer(body, opts = {}) {
  const state = { requests: [], concurrent: 0, maxConcurrent: 0, throttled: new Set() };
  // The first `barrier` ranges wait until that many are open at once; after that, nothing waits.
  const barrier = opts.barrier || 0;
  let barrierMet = false;
  const waiting = [];

  const release = () => { while (waiting.length) waiting.pop()(); };

  const srv = http.createServer(async (req, res) => {
    const range = /bytes=(\d+)-(\d+)?/.exec(req.headers.range || '');
    const start = range ? Number(range[1]) : 0;
    const end = range && range[2] !== undefined ? Number(range[2]) : body.length - 1;
    const isProbe = range && end === start;
    if (!isProbe) state.requests.push({ start, end });

    if (opts.ignoreRanges) {
      res.writeHead(200, { 'content-length': String(body.length) });
      res.end(body);
      return;
    }
    if (!range) {
      res.writeHead(200, { 'content-length': String(body.length) });
      res.end(body);
      return;
    }
    if (opts.throttleStarts?.has(start) && !state.throttled.has(start)) {
      state.throttled.add(start);
      res.writeHead(429, { 'retry-after': '0' });
      res.end('slow down');
      return;
    }
    if (opts.hangFromOffset !== undefined && start >= opts.hangFromOffset) return; // never answers

    if (barrier && !isProbe) {
      state.concurrent++;
      state.maxConcurrent = Math.max(state.maxConcurrent, state.concurrent);
      if (state.concurrent >= barrier) {
        barrierMet = true;
        release();
      } else if (!barrierMet) {
        // A hang guard for a downloader that never opens `barrier` ranges at once.
        await new Promise((r) => {
          const guard = setTimeout(r, 10_000);
          waiting.push(() => { clearTimeout(guard); r(); });
        });
      }
      state.concurrent--;
    }

    const slice = body.subarray(start, end + 1);
    const out = opts.shortStarts?.has(start) ? slice.subarray(0, slice.length - 1) : slice;
    const servedStart = opts.wrongRangeStarts?.has(start) ? 0 : start;
    res.writeHead(206, {
      'content-range': `bytes ${servedStart}-${end}/${opts.unknownTotal ? '*' : body.length}`,
      'content-length': String(out.length),
      'accept-ranges': 'bytes',
    });
    res.end(out);
  });

  servers.push(srv);
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => {
      const base = `http://127.0.0.1:${srv.address().port}`;
      // The injected fetch keeps the huggingface.co host allowlist live while talking to the mock.
      const fetchImpl = (url, init) => fetch(String(url).replace('https://huggingface.co', base), init);
      resolve({ srv, fetchImpl, state });
    });
  });
}

const run = (opts, onProgress = () => {}) =>
  download({ url: MODEL_URL, fileName: FILE_NAME, destDir: tmp, chunkSize: CHUNK, ...opts }, onProgress);

const partPath = () => path.join(tmp, `${FILE_NAME}.part`);
const sidecarPath = () => `${partPath()}.json`;
const readSidecar = () => JSON.parse(fs.readFileSync(sidecarPath(), 'utf8'));

async function waitFor(predicate, ms = 10_000) {
  const deadline = Date.now() + ms;
  for (;;) {
    const value = predicate();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((r) => setTimeout(r, 10));
  }
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-download-'));
});
afterEach(async () => {
  while (servers.length) {
    const srv = servers.pop();
    srv.closeAllConnections?.();
    await new Promise((r) => srv.close(r));
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('download: the segmented happy path', () => {
  it('fetches the file over parallel ranges and assembles it byte-identically', async () => {
    const body = makeBody(CHUNK * 8);
    const { fetchImpl, state } = await rangeServer(body, { barrier: 3 });

    const finalPath = await run({ fetchImpl });

    expect(finalPath).toBe(path.join(tmp, FILE_NAME));
    expect(fs.readFileSync(finalPath)).toEqual(body);
    expect(state.requests.length).toBe(8);
    expect(state.maxConcurrent).toBeGreaterThanOrEqual(3);
  });

  it('covers the file with one request per chunk, including a short last chunk', async () => {
    const body = makeBody(CHUNK * 2 + 100);
    const { fetchImpl, state } = await rangeServer(body);

    await run({ fetchImpl });

    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(body);
    expect(state.requests.map((r) => `${r.start}-${r.end}`).sort()).toEqual(
      ['0-1023', '1024-2047', '2048-2147'].sort(),
    );
  });

  it('removes the part file and its sidecar once the download lands', async () => {
    const { fetchImpl } = await rangeServer(makeBody(CHUNK * 3));
    await run({ fetchImpl });
    expect(fs.existsSync(partPath())).toBe(false);
    expect(fs.existsSync(sidecarPath())).toBe(false);
  });

  it('reports progress ending at done with the full byte count', async () => {
    const body = makeBody(CHUNK * 4);
    const { fetchImpl } = await rangeServer(body);
    const events = [];

    await run({ fetchImpl }, (p) => events.push(p));

    const last = events.at(-1);
    expect(last).toEqual({ fileName: FILE_NAME, received: body.length, total: body.length, done: true });
    expect(events.filter((e) => e.done).length).toBe(1);
    expect(events.every((e) => e.received <= body.length)).toBe(true);
  });
});

describe('download: pause and resume', () => {
  it('keeps the part and sidecar on pause, then fetches only the missing chunks', async () => {
    const body = makeBody(CHUNK * 4);
    // Chunks 0 and 1 land; everything past byte 2048 hangs until the pause aborts it.
    const first = await rangeServer(body, { hangFromOffset: CHUNK * 2 });
    const paused = run({ fetchImpl: first.fetchImpl }).catch((e) => e);

    await waitFor(() => fs.existsSync(sidecarPath()) && readSidecar().done.length === 2);
    cancel();
    expect((await paused).message).toBe('DOWNLOAD_PAUSED');

    expect(fs.existsSync(partPath())).toBe(true);
    expect(fs.existsSync(path.join(tmp, FILE_NAME))).toBe(false);
    expect(readSidecar()).toEqual({ total: body.length, chunkSize: CHUNK, done: [0, 1] });

    const second = await rangeServer(body);
    await run({ fetchImpl: second.fetchImpl });

    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(body);
    expect(second.state.requests.map((r) => r.start).sort((a, b) => a - b)).toEqual([CHUNK * 2, CHUNK * 3]);
  });

  it('reports the resumable bytes from the bitmap, not the preallocated file size', async () => {
    const body = makeBody(CHUNK * 4);
    const first = await rangeServer(body, { hangFromOffset: CHUNK * 2 });
    const paused = run({ fetchImpl: first.fetchImpl }).catch((e) => e);
    await waitFor(() => fs.existsSync(sidecarPath()) && readSidecar().done.length === 2);
    cancel();
    await paused;

    // The part file is preallocated at full size; only the bitmap knows what really arrived.
    expect(fs.statSync(partPath()).size).toBe(body.length);
    expect(listPartials(tmp)).toEqual([{ fileName: FILE_NAME, received: CHUNK * 2 }]);
  });

  it('re-uses a legacy contiguous part file instead of discarding it', async () => {
    const body = makeBody(CHUNK * 4);
    // What the single-stream downloader used to leave behind: 2.5 chunks, no sidecar.
    fs.writeFileSync(partPath(), body.subarray(0, CHUNK * 2 + 500));
    const { fetchImpl, state } = await rangeServer(body);

    await run({ fetchImpl });

    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(body);
    expect(state.requests.map((r) => r.start).sort((a, b) => a - b)).toEqual([CHUNK * 2, CHUNK * 3]);
  });

  it('discards a sidecar written for a different file size', async () => {
    const body = makeBody(CHUNK * 3);
    fs.writeFileSync(partPath(), Buffer.alloc(CHUNK * 3));
    fs.writeFileSync(sidecarPath(), JSON.stringify({ total: CHUNK * 9, chunkSize: CHUNK, done: [0, 1] }));
    const { fetchImpl, state } = await rangeServer(body);

    await run({ fetchImpl });

    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(body);
    expect(state.requests.length).toBe(3); // nothing was trusted; every chunk was re-fetched
  });
});

describe('downloadModel: a vision entry and its projector', () => {
  const PROJECTOR = `mmproj-${FILE_NAME}`;
  const PROJECTOR_URL = `${URL_BASE}/mmproj-F16.gguf`;
  const modelBody = makeBody(CHUNK * 4);
  const projectorBody = makeBody(CHUNK * 2 + 7).reverse();

  /** One fetch over two servers: the projector URL reaches `proj`, everything else `model`. */
  const routed = (model, proj) => (url, init) => (String(url).includes('mmproj') ? proj : model).fetchImpl(url, init);
  const runVision = (fetchImpl, onProgress = () => {}) => modelDownload.downloadModel({
    url: MODEL_URL, fileName: FILE_NAME, projector: { url: PROJECTOR_URL, sizeBytes: projectorBody.length },
    destDir: tmp, chunkSize: CHUNK, fetchImpl,
  }, onProgress);
  const projectorPart = () => path.join(tmp, `${PROJECTOR}.part`);
  const partDone = (p) => fs.existsSync(`${p}.json`) && JSON.parse(fs.readFileSync(`${p}.json`, 'utf8')).done.length;

  it('fetches the model and its projector, with one progress over both', async () => {
    const model = await rangeServer(modelBody);
    const proj = await rangeServer(projectorBody);
    const events = [];

    const finalPath = await runVision(routed(model, proj), (p) => events.push(p));

    expect(finalPath).toBe(path.join(tmp, FILE_NAME));
    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(modelBody);
    expect(fs.readFileSync(path.join(tmp, PROJECTOR))).toEqual(projectorBody);
    const total = modelBody.length + projectorBody.length;
    expect(events.at(-1)).toEqual({ fileName: FILE_NAME, received: total, total, done: true });
    expect(events.filter((e) => e.done)).toHaveLength(1);
    expect(events.every((e) => e.fileName === FILE_NAME && e.total === total && e.received <= total)).toBe(true);
  });

  it('resumes a pause in the model, then a pause in the projector, fetching only what is missing', async () => {
    // Pause 1: two model chunks land, the rest hang.
    const m1 = await rangeServer(modelBody, { hangFromOffset: CHUNK * 2 });
    const p1 = await rangeServer(projectorBody);
    const first = runVision(routed(m1, p1)).catch((e) => e);
    await waitFor(() => partDone(partPath()) === 2);
    cancel();
    expect((await first).message).toBe('DOWNLOAD_PAUSED');
    expect(p1.state.requests).toEqual([]);

    // Pause 2: the model finishes, one projector chunk lands, the rest hang.
    const m2 = await rangeServer(modelBody);
    const p2 = await rangeServer(projectorBody, { hangFromOffset: CHUNK });
    const second = runVision(routed(m2, p2)).catch((e) => e);
    await waitFor(() => partDone(projectorPart()) === 1);
    cancel();
    expect((await second).message).toBe('DOWNLOAD_PAUSED');
    expect(m2.state.requests.map((r) => r.start).sort((a, b) => a - b)).toEqual([CHUNK * 2, CHUNK * 3]);
    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(modelBody);
    expect(listPartials(tmp)).toEqual([{ fileName: PROJECTOR, received: CHUNK }]);

    // The last resume asks for nothing of the model and only the projector's missing chunks.
    const m3 = await rangeServer(modelBody);
    const p3 = await rangeServer(projectorBody);
    const events = [];
    await runVision(routed(m3, p3), (p) => events.push(p));
    expect(m3.state.requests).toEqual([]);
    expect(p3.state.requests.map((r) => r.start).sort((a, b) => a - b)).toEqual([CHUNK, CHUNK * 2]);
    expect(fs.readFileSync(path.join(tmp, PROJECTOR))).toEqual(projectorBody);
    const total = modelBody.length + projectorBody.length;
    expect(events.at(-1)).toEqual({ fileName: FILE_NAME, received: total, total, done: true });
  });

  it('fetches only the projector for a model already on disk', async () => {
    fs.writeFileSync(path.join(tmp, FILE_NAME), modelBody);
    const model = await rangeServer(modelBody);
    const proj = await rangeServer(projectorBody);
    await runVision(routed(model, proj));
    expect(model.state.requests).toEqual([]);
    expect(fs.readFileSync(path.join(tmp, PROJECTOR))).toEqual(projectorBody);
  });
});

describe('download: what must never happen', () => {
  it('does not rename when a chunk keeps arriving short', async () => {
    const body = makeBody(CHUNK * 3);
    const { fetchImpl, state } = await rangeServer(body, { shortStarts: new Set([CHUNK * 2]) });

    // backoffBaseMs only shortens the pauses; every retry still runs.
    await expect(run({ fetchImpl, backoffBaseMs: 5 })).rejects.toThrow(/ended short/);

    expect(state.requests.filter((r) => r.start === CHUNK * 2).length).toBe(5); // retried, then gave up
    expect(fs.existsSync(path.join(tmp, FILE_NAME))).toBe(false);
    expect(fs.existsSync(partPath())).toBe(true);
    expect(readSidecar().done).not.toContain(2); // the bad chunk is still owed
  });

  it('refuses a segment that comes back for a different range', async () => {
    const body = makeBody(CHUNK * 3);
    // A proxy answers the second chunk's request with the first chunk's range. The byte count matches,
    // so only the content-range says the file would be assembled wrong.
    const { fetchImpl } = await rangeServer(body, { wrongRangeStarts: new Set([CHUNK]) });

    await expect(run({ fetchImpl, backoffBaseMs: 5 })).rejects.toThrow(/wrong range/);

    expect(fs.existsSync(path.join(tmp, FILE_NAME))).toBe(false);
    expect(readSidecar().done).not.toContain(1);
  });

  it('refuses a URL that is not on huggingface.co', async () => {
    const { fetchImpl } = await rangeServer(makeBody(CHUNK));
    await expect(
      download({ url: 'https://example.com/model.gguf', fileName: FILE_NAME, destDir: tmp, fetchImpl }, () => {}),
    ).rejects.toThrow(/only allowed from huggingface.co/);
  });

  it('runs one download at a time', async () => {
    const body = makeBody(CHUNK * 4);
    const first = await rangeServer(body, { hangFromOffset: CHUNK * 2 });
    const running = run({ fetchImpl: first.fetchImpl }).catch((e) => e);
    await waitFor(() => fs.existsSync(sidecarPath()));

    await expect(run({ fetchImpl: first.fetchImpl })).rejects.toThrow(/already in progress/);

    cancel();
    await running;
  });
});

describe('createDownloader: independent instances', () => {
  const make = (host) => createDownloader({
    allowedHosts: [host],
    busyMessage: () => `${host} busy`,
    hostMessage: () => `${host} only`,
  });
  const urlOn = (host, name) => `https://${host}/f/${name}`;
  // Rewrites either allowed host onto the mock server, so the host allow-list stays live.
  const viaMock = (base) => (url, init) => fetch(String(url).replace(/^https:\/\/[^/]+/, base), init);
  const baseOf = (srv) => `http://127.0.0.1:${srv.address().port}`;

  it('refuses a host outside its own list, with its own message', async () => {
    const a = make('a.example');
    const b = make('b.example');
    const { fetchImpl } = await rangeServer(makeBody(CHUNK));

    await expect(
      a.download({ url: urlOn('b.example', 'x.bin'), fileName: 'x.bin', destDir: tmp, fetchImpl }, () => {}),
    ).rejects.toThrow('a.example only');
    await expect(
      b.download({ url: urlOn('a.example', 'x.bin'), fileName: 'x.bin', destDir: tmp, fetchImpl }, () => {}),
    ).rejects.toThrow('b.example only');
  });

  it('runs two downloads at once, and Cancel on one leaves the other running to completion', async () => {
    const a = make('a.example');
    const b = make('b.example');
    const bodyA = makeBody(CHUNK * 4);
    const bodyB = makeBody(CHUNK * 6);
    // A hangs past its first two chunks until cancelled. B is held until A has started, then flows freely.
    const srvA = await rangeServer(bodyA, { hangFromOffset: CHUNK * 2 });
    const srvB = await rangeServer(bodyB, { barrier: 2 });

    const runA = a.download(
      { url: urlOn('a.example', 'a.bin'), fileName: 'a.bin', destDir: tmp, chunkSize: CHUNK, fetchImpl: viaMock(baseOf(srvA.srv)) },
      () => {},
    ).catch((e) => e);
    const runB = b.download(
      { url: urlOn('b.example', 'b.bin'), fileName: 'b.bin', destDir: tmp, chunkSize: CHUNK, fetchImpl: viaMock(baseOf(srvB.srv)) },
      () => {},
    );

    const sidecarA = `${path.join(tmp, 'a.bin.part')}.json`;
    await waitFor(() => fs.existsSync(sidecarA) && JSON.parse(fs.readFileSync(sidecarA, 'utf8')).done.length === 2);
    a.cancel();

    expect((await runA).message).toBe('DOWNLOAD_PAUSED');
    expect(await runB).toBe(path.join(tmp, 'b.bin'));
    expect(fs.readFileSync(path.join(tmp, 'b.bin'))).toEqual(bodyB);
    expect(fs.existsSync(path.join(tmp, 'a.bin'))).toBe(false);
  });

  it('lets each instance hold its own current download', async () => {
    const a = make('a.example');
    const b = make('b.example');
    const hung = await rangeServer(makeBody(CHUNK * 4), { hangFromOffset: CHUNK * 2 });
    const hungFetch = viaMock(baseOf(hung.srv));
    const runA = a.download(
      { url: urlOn('a.example', 'a.bin'), fileName: 'a.bin', destDir: tmp, chunkSize: CHUNK, fetchImpl: hungFetch }, () => {},
    ).catch((e) => e);
    await waitFor(() => fs.existsSync(path.join(tmp, 'a.bin.part')));

    // Same instance is busy; the other instance is free to start.
    await expect(
      a.download({ url: urlOn('a.example', 'c.bin'), fileName: 'c.bin', destDir: tmp, fetchImpl: hungFetch }, () => {}),
    ).rejects.toThrow('a.example busy');
    const free = await rangeServer(makeBody(CHUNK));
    await expect(
      b.download({ url: urlOn('b.example', 'b.bin'), fileName: 'b.bin', destDir: tmp, chunkSize: CHUNK, fetchImpl: viaMock(baseOf(free.srv)) }, () => {}),
    ).resolves.toBe(path.join(tmp, 'b.bin'));

    a.cancel();
    await runA;
  });
});

describe('download: unfriendly servers', () => {
  it('falls back to a single stream when the server ignores ranges', async () => {
    const body = makeBody(CHUNK * 5);
    const { fetchImpl, state } = await rangeServer(body, { ignoreRanges: true });

    await run({ fetchImpl });

    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(body);
    expect(fs.existsSync(sidecarPath())).toBe(false);
    expect(state.requests.length).toBe(1); // one whole-file stream, not a chunk queue
  });

  it('drops a segmented partial before falling back, instead of appending to its holes', async () => {
    const body = makeBody(CHUNK * 3);
    // A range server that will not say how big the file is: the segmented path can't plan against it.
    const { fetchImpl } = await rangeServer(body, { unknownTotal: true });
    // What a previous segmented attempt left: a full-length part with holes, plus its bitmap.
    fs.writeFileSync(partPath(), Buffer.alloc(body.length));
    fs.writeFileSync(sidecarPath(), JSON.stringify({ total: body.length, chunkSize: CHUNK, done: [0, 1] }));

    await run({ fetchImpl });

    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(body);
    expect(fs.existsSync(sidecarPath())).toBe(false);
  });

  it('backs off and retries a throttled segment', async () => {
    const body = makeBody(CHUNK * 3);
    const { fetchImpl, state } = await rangeServer(body, { throttleStarts: new Set([CHUNK]) });

    await run({ fetchImpl });

    expect(fs.readFileSync(path.join(tmp, FILE_NAME))).toEqual(body);
    expect(state.requests.filter((r) => r.start === CHUNK).length).toBe(2); // 429, then served
  });
});

describe('partial bookkeeping', () => {
  it('discards the sidecar along with the part file', async () => {
    fs.writeFileSync(partPath(), Buffer.alloc(10));
    fs.writeFileSync(sidecarPath(), JSON.stringify({ total: 10, chunkSize: CHUNK, done: [] }));

    expect(discardPartial(tmp, FILE_NAME)).toBe(true);

    expect(fs.existsSync(partPath())).toBe(false);
    expect(fs.existsSync(sidecarPath())).toBe(false);
  });

  it('falls back to the file size for a legacy partial with no sidecar', () => {
    fs.writeFileSync(partPath(), Buffer.alloc(4242));
    expect(listPartials(tmp)).toEqual([{ fileName: FILE_NAME, received: 4242 }]);
  });

  it('ignores a sidecar that does not say what size its chunks are', () => {
    // Without the chunk size the bitmap means nothing: chunk 1 could be any span of the file.
    fs.writeFileSync(partPath(), Buffer.alloc(CHUNK * 3));
    fs.writeFileSync(sidecarPath(), JSON.stringify({ total: CHUNK * 3, done: [1] }));
    expect(listPartials(tmp)).toEqual([{ fileName: FILE_NAME, received: CHUNK * 3 }]);
  });
});
