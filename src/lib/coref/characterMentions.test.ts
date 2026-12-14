import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COREF_ORIGIN as ORIGIN, corefRig as rig, urlsOf, type CorefRig as Rig } from '@/test/corefRig';
import { createCharacterMentions, PROBE_LIMIT_MS } from './characterMentions';
import { CorefModelLostError } from './corefClient';
import { sha256Hex } from './corefModelStore';
import { PROBE_PASSAGE } from './probePassage';

/** A run that only checks the manifest ends without a state change, so wait for its quiet. */
const quiet = () => new Promise((resolve) => { setTimeout(resolve, 20); });

describe('Character Mentions on the device', () => {
  it('downloads, verifies and caches the chosen model, with progress in bytes', async () => {
    const r = rig({ gpu: false });
    r.server.publish('small', 1);
    const seen: number[] = [];
    r.controller.subscribe(() => {
      const p = r.controller.getState().progress;
      if (p) seen.push(p.loaded);
    });
    const state = await r.enable('small');
    expect(state).toMatchObject({ status: 'ready', model: 'small', version: 1, error: null });
    expect(r.caches.urls()).toEqual(urlsOf('small', 1));
    const total = [...r.server.files.entries()].filter(([u]) => u.includes('/small/1/')).reduce((s, [, b]) => s + b.length, 0);
    expect(seen.at(-1)).toBe(total);
    expect(seen.some((n) => n > 0 && n < total)).toBe(true);
    expect(r.caches.parts(`${ORIGIN}small/1/graph_a.onnx`)).toBeGreaterThan(1);
    const [files, device] = r.host.load.mock.calls[0];
    expect(device).toBe('wasm');
    expect(files.config).toMatchObject({ architecture: 'fcoref', topLambda: 0.4 });
    // The parts read back as the file that was served.
    expect(new Uint8Array(files.graphA)).toEqual(r.server.files.get(`${ORIGIN}small/1/graph_a.onnx`));
  });

  it('shows an error and caches nothing for a file whose hash does not match', async () => {
    const r = rig({ gpu: false });
    r.server.publish('small', 1);
    r.server.corrupt.add(`${ORIGIN}small/1/graph_b.onnx`);
    const state = await r.enable('small');
    expect(state.status).toBe('error');
    expect(state.error).toMatch(/checksum/);
    expect(r.caches.urls()).not.toContain(`${ORIGIN}small/1/graph_b.onnx`);
    expect(r.host.load).not.toHaveBeenCalled();

    // Retry once the server holds the right file.
    r.server.corrupt.clear();
    r.controller.retry();
    await r.settled();
    expect(r.controller.getState().status).toBe('ready');
  });

  it('deletes the cached files when the feature is turned off', async () => {
    const r = rig({ gpu: false });
    r.server.publish('small', 1);
    await r.enable('small');
    expect(r.caches.urls().length).toBe(4);
    r.controller.sync({ enabled: false, choice: 'small', blocked: false });
    await vi.waitFor(() => expect(r.caches.urls()).toEqual([]));
    expect(r.controller.getState().status).toBe('off');
    expect(r.host.dispose).toHaveBeenCalled();
  });

  it('downloads nothing while AI Language is not English', async () => {
    const r = rig();
    r.server.publish('small', 1);
    r.controller.sync({ enabled: true, choice: 'auto', blocked: true });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(r.server.requests).toEqual([]);
    expect(r.controller.getState().status).toBe('off');
  });

  describe('model choice', () => {
    it('picks Big on WebGPU when the probe runs under the limit', async () => {
      const r = rig({ gpu: true, probeMs: PROBE_LIMIT_MS - 1 });
      r.server.publish('big', 1);
      r.server.publish('small', 1);
      const state = await r.enable('auto');
      expect(state).toMatchObject({ status: 'ready', model: 'big' });
      expect(r.host.load).toHaveBeenLastCalledWith(expect.anything(), 'webgpu');
      expect(r.caches.urls()).toEqual(urlsOf('big', 1));
    });

    it('picks Small when the probe runs over the limit, and deletes the big files', async () => {
      const r = rig({ gpu: true, probeMs: PROBE_LIMIT_MS });
      r.server.publish('big', 1);
      r.server.publish('small', 1);
      const state = await r.enable('auto');
      expect(state).toMatchObject({ status: 'ready', model: 'small' });
      expect(r.caches.urls()).toEqual(urlsOf('small', 1));
    });

    it('picks Small without a WebGPU adapter, and never downloads Big', async () => {
      const r = rig({ gpu: false });
      r.server.publish('big', 1);
      r.server.publish('small', 1);
      const state = await r.enable('auto');
      expect(state.model).toBe('small');
      expect(r.server.requests.some((u) => u.includes('/big/'))).toBe(false);
    });

    it('lets the override beat the probe either way', async () => {
      const slow = rig({ gpu: true, probeMs: 10_000 });
      slow.server.publish('big', 1);
      slow.server.publish('small', 1);
      expect((await slow.enable('big')).model).toBe('big');

      const fast = rig({ gpu: true, probeMs: 1 });
      fast.server.publish('big', 1);
      fast.server.publish('small', 1);
      expect((await fast.enable('small')).model).toBe('small');
      expect(fast.host.resolve).not.toHaveBeenCalled();
    });

    it('keeps the verdict per device, and probes again for a new big version or a fresh Auto pick', async () => {
      const first = rig({ gpu: true, probeMs: 10 });
      first.server.publish('big', 1);
      first.server.publish('small', 1);
      await first.enable('auto');
      const probes = () => first.host.resolve.mock.calls.length;
      expect(probes()).toBe(2);

      // A new session on the same device: no probe, the cached model opens.
      const again = rig({ gpu: true, probeMs: 10 }, first);
      expect((await again.enable('auto')).model).toBe('big');
      expect(again.host.resolve).not.toHaveBeenCalled();

      // A new big version probes again.
      first.server.publish('big', 2);
      const updated = rig({ gpu: true, probeMs: 10 }, first);
      await updated.enable('auto');
      await vi.waitFor(() => expect(updated.controller.getState().version).toBe(2));
      expect(updated.host.resolve).toHaveBeenCalledWith(PROBE_PASSAGE);

      // Picking Auto again probes again.
      const repick = rig({ gpu: true, probeMs: 10 }, first);
      repick.controller.forgetProbe();
      await repick.enable('auto');
      await vi.waitFor(() => expect(repick.host.resolve).toHaveBeenCalledWith(PROBE_PASSAGE));
    });
  });

  describe('updates', () => {
    it('opens the cached version first, then switches only after the new one verifies', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      await r.enable('small');
      r.server.publish('small', 2);

      const next = rig({ gpu: false }, r);
      const states: string[] = [];
      next.controller.subscribe(() => {
        const { status, version } = next.controller.getState();
        // The update reports its progress while version 1 reads on.
        if (status === 'ready' && states.at(-1) !== `ready ${version}`) states.push(`ready ${version}`);
      });
      next.controller.sync({ enabled: true, choice: 'small', blocked: false });
      await vi.waitFor(() => expect(next.controller.getState().version).toBe(2));
      expect(states).toEqual(['ready 1', 'ready 2']);
      expect(next.caches.urls()).toEqual(urlsOf('small', 2));
    });

    it('keeps reading with the old version when the new one fails its check', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      await r.enable('small');
      r.server.publish('small', 2);
      r.server.corrupt.add(`${ORIGIN}small/2/graph_a.onnx`);

      const next = rig({ gpu: false }, r);
      next.controller.sync({ enabled: true, choice: 'small', blocked: false });
      await vi.waitFor(() => expect(warn).toHaveBeenCalled());
      expect(next.controller.getState()).toMatchObject({ status: 'ready', version: 1, error: null });
      expect(next.caches.urls()).toEqual(expect.arrayContaining(urlsOf('small', 1)));
      expect(await next.controller.readPassage('Mira left.', [], {})).toMatchObject({ version: 1 });
      warn.mockRestore();
    });

    it('opens Auto’s cached model offline on a device without WebGPU', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const r = rig({ gpu: false });
      r.server.publish('big', 1);
      r.server.publish('small', 1);
      await r.enable('auto');
      const offline = rig({ gpu: false }, r);
      offline.server.fetch = async () => { throw new TypeError('Failed to fetch'); };
      const store = createCharacterMentions({
        manifestUrl: `${ORIGIN}manifest.json`,
        store: { fetch: offline.server.fetch, caches: offline.caches as unknown as CacheStorage, sha256: sha256Hex, partBytes: 512 },
        host: offline.host, hasWebGpu: async () => false, now: () => 0, storage: offline.storage,
      });
      store.sync({ enabled: true, choice: 'auto', blocked: false });
      await vi.waitFor(() => expect(store.getState()).toMatchObject({ status: 'ready', model: 'small' }));
      warn.mockRestore();
    });

    it('opens the cached model offline', async () => {
      vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      await r.enable('small');
      const offline = rig({ gpu: false }, r);
      offline.server.fetch = async () => { throw new TypeError('Failed to fetch'); };
      const store = createCharacterMentions({
        manifestUrl: `${ORIGIN}manifest.json`,
        store: { fetch: offline.server.fetch, caches: offline.caches as unknown as CacheStorage, sha256: sha256Hex, partBytes: 512 },
        host: offline.host, hasWebGpu: async () => false, now: () => 0, storage: offline.storage,
      });
      store.sync({ enabled: true, choice: 'small', blocked: false });
      await vi.waitFor(() => expect(store.getState()).toMatchObject({ status: 'ready', model: 'small', version: 1 }));
    });
  });

  describe('what runs beside the status', () => {
    const graph = (model: string, version: number) => `${ORIGIN}${model}/${version}/graph_a.onnx`;
    const onDevice = async (model: 'big' | 'small', partial: Partial<Pick<Rig, 'gpu' | 'probeMs'>> = { gpu: false }) => {
      const r = rig(partial);
      r.server.publish('big', 1);
      r.server.publish('small', 1);
      await r.enable(model);
      return r;
    };
    const runs = (r: ReturnType<typeof rig>, work: string) => vi.waitFor(() => {
      const state = r.controller.getState();
      expect(state.work).toBe(work);
      expect(state.progress?.loaded).toBeGreaterThan(0);
    });
    const idle = (r: ReturnType<typeof rig>) => vi.waitFor(() =>
      expect(r.controller.getState()).toMatchObject({ status: 'ready', work: null, progress: null }));
    it('tells a first download from opening the model on the device', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      r.controller.sync({ enabled: true, choice: 'small', blocked: false });
      expect(r.controller.getState()).toMatchObject({ status: 'downloading', work: 'first' });
      await r.settled();
      expect(r.controller.getState().size).toBe(await r.controller.storedBytes());

      const next = rig({ gpu: false }, r);
      next.controller.sync({ enabled: true, choice: 'small', blocked: false });
      expect(next.controller.getState()).toMatchObject({ status: 'downloading', work: 'open' });
      await idle(next);
    });

    it('keeps the present model after a canceled update, and skips that version until a newer one', async () => {
      const first = await onDevice('small');
      first.server.publish('small', 2);
      first.server.hold.add(graph('small', 2));
      const r = rig({ gpu: false }, first);
      r.controller.sync({ enabled: true, choice: 'small', blocked: false });
      await runs(r, 'update');
      expect(r.controller.getState()).toMatchObject({ status: 'ready', version: 1 });
      r.controller.skipUpdate();
      await idle(r);
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
      expect(await r.controller.readPassage('Mira left.', [], {})).toMatchObject({ version: 1 });

      first.server.hold.clear();
      await quiet();
      first.server.requests.length = 0;
      const later = rig({ gpu: false }, first);
      later.controller.sync({ enabled: true, choice: 'small', blocked: false });
      await idle(later);
      await quiet();
      expect(first.server.requests).toEqual([`${ORIGIN}manifest.json`]);

      first.server.publish('small', 3);
      const newest = rig({ gpu: false }, first);
      newest.controller.sync({ enabled: true, choice: 'small', blocked: false });
      await vi.waitFor(() => expect(newest.controller.getState().version).toBe(3));
    });

    it('deletes the files of a canceled update without a connection', async () => {
      const first = await onDevice('small');
      first.server.publish('small', 2);
      // The first file arrives whole; the second one hangs.
      first.server.hold.add(`${ORIGIN}small/2/graph_b.onnx`);
      const r = rig({ gpu: false }, first);
      r.controller.sync({ enabled: true, choice: 'small', blocked: false });
      await vi.waitFor(() => expect(r.caches.urls()).toContain(graph('small', 2)));
      first.server.files.clear();
      first.server.versions = {};
      r.controller.skipUpdate();
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
    });

    it('keeps Auto on the present model when its update is canceled after a slow probe', async () => {
      const first = await onDevice('small');
      first.controller.sync({ enabled: false, choice: 'auto', blocked: false });
      const fast = rig({ gpu: true, probeMs: 1 }, first);
      expect((await fast.enable('auto')).model).toBe('big');
      first.server.publish('big', 2);
      first.server.hold.add(graph('small', 1));
      const r = rig({ gpu: true, probeMs: 10_000 }, first);
      r.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await vi.waitFor(() => expect(first.server.requests.filter((u) => u === graph('small', 1)).length).toBeGreaterThan(1));
      r.controller.skipUpdate();
      await idle(r);
      first.server.hold.clear();

      await quiet();
      first.server.requests.length = 0;
      const later = rig({ gpu: true, probeMs: 10_000 }, first);
      later.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await idle(later);
      await quiet();
      expect(later.controller.getState()).toMatchObject({ model: 'big', version: 1 });
      expect(first.server.requests).toEqual([`${ORIGIN}manifest.json`]);
    });

    it.each([
      ['while the big model downloads', 50, graph('big', 2)],
      ['after a slow probe', 10_000, graph('small', 2)],
    ])('cancels an Auto update of both models at once, %s', async (_when, probeMs, held) => {
      const first = await onDevice('small');
      first.controller.sync({ enabled: false, choice: 'auto', blocked: false });
      const slow = rig({ gpu: true, probeMs: 10_000 }, first);
      expect((await slow.enable('auto')).model).toBe('small');
      first.server.publish('big', 2);
      first.server.publish('small', 2);
      first.server.hold.add(held);
      const r = rig({ gpu: true, probeMs }, first);
      r.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await vi.waitFor(() => expect(first.server.requests).toContain(held));
      await runs(r, 'update');
      first.server.requests.length = 0;
      r.controller.skipUpdate();
      await idle(r);
      await quiet();
      expect(first.server.requests).toEqual([`${ORIGIN}manifest.json`]);
      expect(r.controller.getState()).toMatchObject({ status: 'ready', work: null, model: 'small', version: 1 });
    });

    it('keeps a canceled version away when the player picks Auto again', async () => {
      const first = await onDevice('big', { gpu: true });
      first.server.publish('big', 2);
      first.server.hold.add(graph('big', 2));
      const r = rig({ gpu: true }, first);
      r.controller.sync({ enabled: true, choice: 'big', blocked: false });
      await runs(r, 'update');
      r.controller.skipUpdate();
      await idle(r);
      await quiet();
      first.server.requests.length = 0;
      r.controller.forgetProbe();
      r.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await quiet();
      await idle(r);
      expect(r.controller.getState()).toMatchObject({ model: 'big', version: 1 });
      expect(first.server.requests).toEqual([`${ORIGIN}manifest.json`]);
    });

    it('keeps reading on Auto without a connection after the player canceled the big model', async () => {
      const r = await onDevice('big', { gpu: true });
      r.server.publish('big', 2);
      r.server.hold.add(graph('big', 2));
      r.controller.retry();
      await runs(r, 'update');
      r.controller.skipUpdate();
      await idle(r);
      await quiet();
      r.server.manifest = async () => { throw new Error('offline'); };
      r.controller.forgetProbe();
      r.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await quiet();
      expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'big', version: 1, work: null });
    });

    it('still tries the big model on Auto after a canceled update of the small one', async () => {
      const r = await onDevice('small', { gpu: true });
      r.server.publish('small', 2);
      r.server.hold.add(graph('small', 2));
      r.controller.retry();
      await runs(r, 'update');
      r.controller.skipUpdate();
      await idle(r);
      r.controller.forgetProbe();
      r.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await vi.waitFor(() => expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'big', work: null }));
    });

    it('cannot cancel a switch once the new model is in', async () => {
      const r = await onDevice('small');
      const seen: unknown[] = [];
      const works = r.storage.setItem;
      r.storage.setItem = (key, value) => {
        works(key, value);
        if (key === 'FORMAMORPH_corefActive') seen.push(r.controller.getState().returnTo);
      };
      r.controller.sync({ enabled: true, choice: 'big', blocked: false });
      await vi.waitFor(() => expect(r.controller.getState()).toMatchObject({ model: 'big', work: null }));
      expect(seen).toEqual([null]);
    });

    it('reads on with the present model during a switch, and returns to the earlier choice', async () => {
      const r = await onDevice('small');
      // Auto settles on Small without WebGPU, with no download.
      r.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await quiet();
      r.server.hold.add(graph('big', 1));
      r.controller.sync({ enabled: true, choice: 'big', blocked: false });
      await runs(r, 'switch');
      expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small', returnTo: 'auto' });
      expect(await r.controller.readPassage('Mira left.', [], {})).toMatchObject({ model: 'small' });

      r.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await idle(r);
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
      expect(r.controller.getState()).toMatchObject({ model: 'small', returnTo: null });
    });

    it('returns to the model in use when a new session does not know the earlier choice', async () => {
      const first = await onDevice('small');
      first.server.hold.add(graph('big', 1));
      const r = rig({ gpu: false }, first);
      r.controller.sync({ enabled: true, choice: 'big', blocked: false });
      await runs(r, 'switch');
      expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small', returnTo: 'small' });
    });

    it('never returns to an Auto that would download again', async () => {
      const r = await onDevice('small', { gpu: true, probeMs: 10_000 });
      r.server.hold.add(graph('big', 1));
      r.controller.forgetProbe();
      r.controller.sync({ enabled: true, choice: 'auto', blocked: false });
      await runs(r, 'switch');
      r.controller.sync({ enabled: true, choice: 'big', blocked: false });
      await runs(r, 'switch');
      expect(r.controller.getState().returnTo).toBe('small');
    });

    it('downloads again after the browser cleared the cache', async () => {
      const r = await onDevice('small');
      r.caches.entries.clear();
      r.controller.retry();
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
      await idle(r);
    });
  });

  describe('a failed change of model', () => {
    beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });
    afterEach(() => { vi.restoreAllMocks(); });

    const on = (choice: 'auto' | 'big' | 'small') => ({ enabled: true, choice, blocked: false });
    const until = (r: ReturnType<typeof rig>, state: object) => vi.waitFor(() => expect(r.controller.getState()).toMatchObject(state));
    const reads = (r: ReturnType<typeof rig>) => r.controller.readPassage('Mira left.', [], {});
    const isFile = (model: string) => (url: string) => url.includes(`/${model}/`);

    /** Small on the device, whose earlier choice is `choice`. */
    async function onSmall(choice: 'auto' | 'small' = 'small', partial: Parameters<typeof rig>[0] = { gpu: false }) {
      const r = rig(partial);
      r.server.publish('big', 1);
      r.server.publish('small', 1);
      await r.enable(choice);
      expect(r.controller.getState().model).toBe('small');
      r.server.requests.length = 0;
      return r;
    }
    /** The same, after a change to Big that failed while it downloaded. */
    async function failedDownload(choice?: 'auto' | 'small', partial?: Parameters<typeof rig>[0]) {
      const r = await onSmall(choice, partial);
      // The first file arrives; the second one does not match.
      r.server.corrupt.add(`${ORIGIN}big/1/graph_b.onnx`);
      r.controller.sync(on('big'));
      await until(r, { status: 'ready', failed: 'download' });
      return r;
    }
    /** Holds the host's next load that is not planned yet until the returned call. */
    function holdLoad(r: ReturnType<typeof rig>) {
      const load = r.host.load.getMockImplementation()!;
      let release!: () => void;
      const held = new Promise<void>((resolve) => { release = resolve; });
      let reached = false;
      r.host.load.mockImplementationOnce(async (...args) => { reached = true; await held; return load(...args); });
      return { release, reached: () => vi.waitFor(() => expect(reached).toBe(true)) };
    }

    it('keeps the earlier model reading after a failed download, with the error', async () => {
      const r = await failedDownload();
      expect(r.controller.getState()).toMatchObject({ model: 'small', work: null, progress: null, error: expect.stringMatching(/checksum/) });
      expect(await reads(r)).toMatchObject({ model: 'small' });
      expect(r.held()).toBe('small');
    });

    it('gets the rest of the new model on Retry, while the earlier one reads', async () => {
      const r = await failedDownload();
      r.server.corrupt.clear();
      r.server.requests.length = 0;
      r.server.hold.add(`${ORIGIN}big/1/graph_b.onnx`);
      r.controller.retry();
      expect(r.controller.getState()).toMatchObject({ status: 'ready', work: 'switch', error: null, failed: null });
      await vi.waitFor(() => expect(r.server.requests).toContain(`${ORIGIN}big/1/graph_b.onnx`));
      expect(await reads(r)).toMatchObject({ model: 'small' });
      r.server.hold.clear();
      await until(r, { status: 'ready', model: 'big', work: null, error: null });
      expect(r.server.requests).not.toContain(`${ORIGIN}big/1/graph_a.onnx`);
      expect(r.caches.urls()).toEqual(urlsOf('big', 1));
    });

    it.each([
      ['after the failure', () => {}],
      ['right after Retry', (r: ReturnType<typeof rig>) => r.controller.retry()],
    ])('clears the error for the earlier choice, with no download, and deletes the part that arrived: %s, offline', async (_when, act) => {
      const r = await failedDownload();
      expect(r.caches.urls().some(isFile('big'))).toBe(true);
      r.server.manifest = async () => { throw new Error('offline'); };
      r.server.requests.length = 0;
      act(r);
      r.controller.sync(on('small'));
      expect(r.controller.getState()).toMatchObject({ status: 'ready', error: null, failed: null });
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
      await quiet();
      expect(r.server.requests.some(isFile('big'))).toBe(false);
      expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small', error: null, work: null });
    });

    it('goes back to an earlier Auto without a new speed test', async () => {
      const r = await failedDownload('auto', { gpu: true, probeMs: PROBE_LIMIT_MS });
      r.server.corrupt.clear();
      r.server.requests.length = 0;
      r.controller.forgetProbe();
      r.controller.sync(on('auto'));
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
      await quiet();
      expect(r.server.requests).toEqual([`${ORIGIN}manifest.json`]);
      expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small', error: null });
    });

    it('tests the speed again for Auto when the earlier choice was Small, and keeps the part that Auto needs', async () => {
      const r = await failedDownload('small', { gpu: true, probeMs: 1 });
      r.server.corrupt.clear();
      r.server.requests.length = 0;
      r.controller.forgetProbe();
      r.controller.sync(on('auto'));
      await until(r, { status: 'ready', model: 'big', work: null });
      expect(r.host.resolve).toHaveBeenCalledWith(PROBE_PASSAGE);
      expect(r.server.requests).not.toContain(`${ORIGIN}big/1/graph_a.onnx`);
    });

    it('shows the error again in the next session, with the earlier model reading', async () => {
      const first = await failedDownload();
      const r = rig({ gpu: false }, first);
      r.controller.sync(on('big'));
      await until(r, { status: 'ready', model: 'small', failed: 'download' });
      expect(await reads(r)).toMatchObject({ model: 'small' });
    });

    it('loads the earlier model again when the new one arrives but does not start', async () => {
      const r = await onSmall();
      r.refuses.add('big');
      r.controller.sync(on('big'));
      await until(r, { failed: 'start' });
      expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small', work: null, error: 'Out of memory' });
      expect(r.held()).toBe('small');
      expect(await reads(r)).toMatchObject({ model: 'small' });
    });

    it('answers a passage that asked while the new model failed to start, and loads the earlier one once more', async () => {
      const r = rig({ gpu: false }, await onSmall());
      r.refuses.add('big');
      let waiting: ReturnType<typeof reads> | undefined;
      const load = r.host.load.getMockImplementation()!;
      r.host.load.mockImplementation(async (...args): Promise<void> => {
        await load(...args).catch((error: unknown): never => {
          waiting = reads(r);
          throw error;
        });
      });
      r.controller.sync(on('big'));
      await until(r, { failed: 'start' });
      expect(await waiting).toMatchObject({ model: 'small' });
      // Small opens the session, Big fails, and Small comes back.
      expect(r.host.load).toHaveBeenCalledTimes(3);
    });

    it('starts the new model on Retry from its files, and never calls that a download', async () => {
      const first = await onSmall();
      first.refuses.add('big');
      first.controller.sync(on('big'));
      await until(first, { failed: 'start' });
      // The same in this session and the next one.
      for (const r of [first, rig({ gpu: false }, first)]) {
        const works = new Set<string | null>();
        r.refuses.add('big');
        r.server.requests.length = 0;
        r.controller.subscribe(() => works.add(r.controller.getState().work));
        if (r === first) r.controller.retry();
        else r.controller.sync(on('big'));
        await until(r, { status: 'ready', model: 'small', failed: 'start' });
        expect(works).toEqual(new Set(['open', null]));
        expect(r.server.requests).toEqual([`${ORIGIN}manifest.json`]);
      }
      first.refuses.clear();
      first.controller.retry();
      await until(first, { status: 'ready', model: 'big', error: null });
    });

    it('downloads a newer version of a model that did not start', async () => {
      const r = await onSmall();
      r.refuses.add('big');
      r.controller.sync(on('big'));
      await until(r, { failed: 'start' });
      r.refuses.clear();
      r.server.publish('big', 2);
      r.server.hold.add(`${ORIGIN}big/2/graph_a.onnx`);
      r.controller.retry();
      await until(r, { work: 'switch' });
      r.server.hold.clear();
      await until(r, { model: 'big', version: 2, error: null });
    });

    it.each([
      ['a new choice', (r: ReturnType<typeof rig>): void => r.controller.sync(on('small')), { status: 'ready', model: 'small', error: null, failed: null, work: null }, 'small'],
      ['turning it off', (r: ReturnType<typeof rig>): void => r.controller.sync({ ...on('big'), enabled: false }), { status: 'off', error: null }, null],
      ['Delete', (r: ReturnType<typeof rig>): void => void r.controller.deleteFiles(), { status: 'off', error: null }, null],
    ] as const)('lets %s win while the earlier model loads again', async (_name, act, state, held) => {
      const r = await onSmall();
      // The new model fails to start, and the load after it is the earlier model's.
      r.host.load.mockRejectedValueOnce(new Error('Out of memory'));
      const reload = holdLoad(r);
      r.controller.sync(on('big'));
      await reload.reached();
      const errors: (string | null)[] = [];
      r.controller.subscribe(() => errors.push(r.controller.getState().error));
      act(r);
      reload.release();
      await quiet();
      await until(r, state);
      await vi.waitFor(() => expect(r.held()).toBe(held));
      expect(errors.every((error) => error === null)).toBe(true);
      if (held === null) await vi.waitFor(() => expect(r.caches.urls()).toEqual([]));
    });

    it('stops with the error when the earlier model does not load again, and Retry works', async () => {
      const r = await onSmall();
      r.refuses.add('big').add('small');
      r.controller.sync(on('big'));
      await until(r, { status: 'error', model: null, error: 'Out of memory', failed: 'start' });
      expect(await reads(r)).toBeNull();
      r.refuses.clear();
      r.controller.retry();
      await until(r, { status: 'ready', model: 'big', error: null });
      expect(r.held()).toBe('big');
    });

    it('goes back to the earlier choice after neither model loaded', async () => {
      const r = await onSmall();
      r.refuses.add('big').add('small');
      r.controller.sync(on('big'));
      await until(r, { status: 'error' });
      r.refuses.clear();
      r.controller.sync(on('small'));
      await until(r, { status: 'ready', model: 'small', error: null });
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
    });

    it('goes back to an earlier Auto without a new speed test after neither model loaded twice', async () => {
      const r = await onSmall('auto', { gpu: true, probeMs: PROBE_LIMIT_MS });
      r.refuses.add('big').add('small');
      r.controller.sync(on('big'));
      await until(r, { status: 'error', returnTo: 'auto' });
      r.host.load.mockRejectedValueOnce(new Error('Out of memory'));
      const second = holdLoad(r);
      r.controller.retry();
      await second.reached();
      expect(r.controller.getState()).toMatchObject({ status: 'downloading', returnTo: 'auto' });
      second.release();
      await until(r, { status: 'error', returnTo: 'auto' });
      r.refuses.clear();
      r.host.resolve.mockClear();
      r.controller.forgetProbe();
      r.controller.sync(on('auto'));
      await until(r, { status: 'ready', model: 'small', error: null });
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
      expect(r.host.resolve).not.toHaveBeenCalled();
    });

    it.each(['small', 'big'] as const)('loads %s again when the speed test hangs, and says why', async (model) => {
      const r = await onSmall('small', { gpu: true });
      r.controller.sync(on(model));
      await until(r, { status: 'ready', model, work: null });
      // The client stops a worker that hangs, so the host holds nothing after it.
      r.host.resolve.mockImplementationOnce(async () => { await r.host.dispose(); throw new CorefModelLostError(); });
      r.controller.forgetProbe();
      r.controller.sync(on('auto'));
      await until(r, { status: 'ready', model, failed: 'start', error: 'The model stopped responding' });
      expect(r.held()).toBe(model);
      expect(await reads(r)).toMatchObject({ model });
    });

    it('calls a later failure a download again, once the model has started', async () => {
      const r = await onSmall('small', { gpu: true });
      r.refuses.add('big');
      r.controller.sync(on('big'));
      await until(r, { failed: 'start' });
      r.refuses.clear();
      r.controller.retry();
      await until(r, { status: 'ready', model: 'big', work: null });
      r.server.manifest = async () => { throw new Error('offline'); };
      r.controller.forgetProbe();
      r.controller.sync(on('auto'));
      await until(r, { status: 'ready', model: 'big', failed: 'download', error: 'offline' });
    });

    it('starts the new model on Retry without a connection', async () => {
      const r = await onSmall();
      r.refuses.add('big');
      r.controller.sync(on('big'));
      await until(r, { failed: 'start' });
      r.server.manifest = async () => { throw new Error('offline'); };
      r.controller.retry();
      await until(r, { status: 'ready', work: 'open' });
      await until(r, { failed: 'start', error: 'Out of memory' });
      r.refuses.clear();
      r.controller.retry();
      await until(r, { status: 'ready', model: 'big', error: null });
    });

    it.each([
      ['keeps the earlier model after a slow speed test', PROBE_LIMIT_MS, 'small'],
      ['takes the new model after a fast one', 1, 'big'],
    ] as const)('tests the speed for Auto without a connection: %s', async (_name, probeMs, model) => {
      const r = await onSmall('small', { gpu: true, probeMs });
      r.refuses.add('big');
      r.controller.forgetProbe();
      r.controller.sync(on('auto'));
      await until(r, { failed: 'start' });
      r.refuses.clear();
      r.server.manifest = async () => { throw new Error('offline'); };
      r.controller.retry();
      await until(r, { status: 'ready', model, error: null, work: null });
      await vi.waitFor(() => expect(r.caches.urls()).toEqual(urlsOf(model, 1)));
    });

    it('keeps the new model when the old files cannot be deleted', async () => {
      const r = await onSmall();
      const open = r.caches.open.bind(r.caches);
      r.caches.open = async (name) => ({ ...(await open(name)), delete: async () => { throw new Error('The cache is locked'); } }) as unknown as Cache;
      r.controller.sync(on('big'));
      await until(r, { status: 'ready', model: 'big', error: null, work: null });
      expect(r.held()).toBe('big');
    });

    it('forgets a model that did not start once its files are deleted', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      r.refuses.add('small');
      r.controller.sync(on('small'));
      await until(r, { status: 'error', failed: 'start' });
      await r.controller.deleteFiles();
      r.controller.sync(on('small'));
      expect(r.controller.getState().work).toBe('first');
    });
  });

  describe('deleting the files', () => {
    it('deletes with the setting on, off, or never read, and forgets the skipped version', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      await r.enable('small');
      r.storage.setItem('FORMAMORPH_corefSkipped', JSON.stringify({ small: 2 }));
      await r.controller.deleteFiles();
      expect(r.controller.getState().status).toBe('off');
      expect(await r.controller.storedBytes()).toBe(0);
      expect(r.storage.getItem('FORMAMORPH_corefSkipped')).toBeNull();

      r.caches.entries.set('https://left.over/file?fm-part=0', { bytes: new ArrayBuffer(8), headers: new Headers({ 'content-length': '8' }) });
      expect(await r.controller.storedBytes()).toBe(8);
      await r.controller.deleteFiles();
      expect(await r.controller.storedBytes()).toBe(0);
    });

    it('reports a failed delete, and the next session finishes it', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      await r.enable('small');
      const works = r.caches.delete;
      r.caches.delete = async () => { throw new Error('The cache is locked'); };
      await expect(r.controller.deleteFiles()).rejects.toThrow('The cache is locked');
      expect(await r.controller.storedBytes()).toBeGreaterThan(0);
      r.caches.delete = works;
      const next = rig({ gpu: false }, r);
      next.controller.sync({ enabled: false, choice: 'small', blocked: false });
      await vi.waitFor(() => expect(next.caches.urls()).toEqual([]));
    });
  });

  it('finishes a delete an earlier session left undone', async () => {
    const r = rig({ gpu: false });
    r.server.publish('small', 1);
    await r.enable('small');
    // The setting went off, but that session closed before the files were gone.
    const next = rig({ gpu: false }, r);
    next.controller.sync({ enabled: false, choice: 'small', blocked: false });
    await vi.waitFor(() => expect(next.caches.urls()).toEqual([]));
    expect(next.storage.getItem('FORMAMORPH_corefActive')).toBeNull();
  });

  it('finishes an undone delete of a model that never started', async () => {
    const r = rig({ gpu: false });
    r.server.publish('small', 1);
    r.refuses.add('small');
    expect(await r.enable('small')).toMatchObject({ status: 'error', failed: 'start' });
    const next = rig({ gpu: false }, r);
    next.controller.sync({ enabled: false, choice: 'small', blocked: false });
    await vi.waitFor(() => expect(next.caches.urls()).toEqual([]));
  });

  it('lets a switch mid-download win: the old run records nothing and deletes nothing', async () => {
    const r = rig({ gpu: true, probeMs: 1 });
    r.server.publish('big', 1);
    r.server.publish('small', 1);
    // Hold the first load open, so the switch lands while the big model loads.
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let loading = 0;
    let overlap = false;
    r.host.load.mockImplementation(async () => {
      loading++;
      if (loading > 1) overlap = true;
      if (r.host.load.mock.calls.length === 1) await held;
      loading--;
    });
    r.controller.sync({ enabled: true, choice: 'big', blocked: false });
    await vi.waitFor(() => expect(r.host.load).toHaveBeenCalledTimes(1));
    r.controller.sync({ enabled: true, choice: 'small', blocked: false });
    // Long enough for an unqueued second run to download and reach its own load.
    await new Promise((resolve) => setTimeout(resolve, 300));
    release();
    await vi.waitFor(() => expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small' }));
    expect(overlap).toBe(false);
    expect(JSON.parse(r.storage.getItem('FORMAMORPH_corefActive')!).model).toBe('small');
    expect(r.caches.urls()).toEqual(urlsOf('small', 1));
  });

  it('reads a passage only once ready', async () => {
    const r = rig({ gpu: false });
    r.server.publish('small', 1);
    expect(await r.controller.readPassage('Mira left.', [], {})).toBeNull();
    await r.enable('small');
    r.host.resolve.mockResolvedValueOnce([[[0, 4], [13, 16]]]);
    const result = await r.controller.readPassage('Mira nodded. She left.', [{ id: 'mira', name: 'Mira', aliases: [], kind: 'unique' } as never], {});
    expect(result).toMatchObject({ model: 'small', version: 1 });
    expect(result?.reading.mentions).toEqual(expect.arrayContaining([{ start: 13, end: 16, entityId: 'mira' }]));
  });

  it('reads and keeps no model span that crosses a sentence end', async () => {
    const r = rig({ gpu: false });
    r.server.publish('small', 1);
    await r.enable('small');
    // "Mira nodded. She" is one runaway span; "She" alone is the mention.
    r.host.resolve.mockResolvedValueOnce([[[0, 4], [0, 16], [13, 16]]]);
    const result = await r.controller.readPassage('Mira nodded. She left.', [], {});
    expect(result?.clusters).toEqual([[[0, 4], [13, 16]]]);
    expect(result?.reading.mentions.some((m) => m.end - m.start > 4)).toBe(false);
  });

  describe('a lost model', () => {
    it('loads once for every read that lost it, and each read then lands', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      await r.enable('small');
      r.host.load.mockClear();
      r.host.resolve.mockRejectedValueOnce(new CorefModelLostError()).mockRejectedValueOnce(new CorefModelLostError());
      const read = await Promise.all([r.controller.readPassage('Mira left.', [], {}), r.controller.readPassage('She came back.', [], {})]);
      expect(read.map((result) => result?.model)).toEqual(['small', 'small']);
      expect(r.host.load).toHaveBeenCalledTimes(1);
      expect(r.controller.getState().status).toBe('ready');
    });

    it('shows an error when the model cannot load again, and Retry brings it back', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      await r.enable('small');
      r.host.resolve.mockRejectedValueOnce(new CorefModelLostError());
      r.host.load.mockRejectedValueOnce(new Error('GPU is gone'));
      expect(await r.controller.readPassage('Mira left.', [], {})).toBeNull();
      expect(r.controller.getState()).toMatchObject({ status: 'error', error: 'GPU is gone', failed: 'start' });
      r.controller.retry();
      await vi.waitFor(() => expect(r.controller.getState().status).toBe('ready'));
      expect(await r.controller.readPassage('Mira left.', [], {})).toMatchObject({ model: 'small' });
    });

    it('has no earlier choice to go back to when the chosen model does not start in a new session', async () => {
      const first = rig({ gpu: false });
      first.server.publish('small', 1);
      await first.enable('small');
      const r = rig({ gpu: false }, first);
      r.refuses.add('small');
      expect(await r.enable('small')).toMatchObject({ status: 'error', failed: 'start', returnTo: null });
    });

    it('shows no error of the old reload after a new choice', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      r.server.publish('big', 1);
      await r.enable('small');
      const errors: (string | null)[] = [];
      r.controller.subscribe(() => errors.push(r.controller.getState().error));
      r.host.resolve.mockRejectedValueOnce(new CorefModelLostError());
      const load = r.host.load.getMockImplementation()!;
      r.host.load.mockImplementationOnce(async (...args) => {
        r.controller.sync({ enabled: true, choice: 'big', blocked: false });
        r.refuses.add('small');
        await load(...args).finally(() => r.refuses.delete('small'));
      });
      expect(await r.controller.readPassage('Mira left.', [], {})).toBeNull();
      await vi.waitFor(() => expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'big', work: null }));
      expect(errors.every((error) => error === null)).toBe(true);
      expect(r.held()).toBe('big');
    });

    it('stays on the error when a read lost the model while neither model loaded', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      r.server.publish('big', 1);
      await r.enable('small');
      r.refuses.add('big').add('small');
      const load = r.host.load.getMockImplementation()!;
      let waiting: Promise<unknown> | undefined;
      r.host.load.mockImplementationOnce(async (...args) => {
        await load(...args).catch((error: unknown): never => {
          waiting = r.controller.readPassage('Mira left.', [], {});
          throw error;
        });
      });
      r.controller.sync({ enabled: true, choice: 'big', blocked: false });
      await vi.waitFor(() => expect(r.controller.getState().status).toBe('error'));
      expect(await waiting).toBeNull();
      // Small opened, Big failed, and Small failed. The read starts no other load.
      expect(r.host.load).toHaveBeenCalledTimes(3);
      expect(r.controller.getState()).toMatchObject({ status: 'error', error: 'Out of memory' });
      warn.mockRestore();
    });

    it('stays off when the feature was turned off before the reload', async () => {
      const r = rig({ gpu: false });
      r.server.publish('small', 1);
      await r.enable('small');
      r.host.load.mockClear();
      r.host.resolve.mockImplementationOnce(async () => {
        r.controller.sync({ enabled: false, choice: 'small', blocked: false });
        throw new CorefModelLostError();
      });
      expect(await r.controller.readPassage('Mira left.', [], {})).toBeNull();
      expect(r.host.load).not.toHaveBeenCalled();
      expect(r.controller.getState().status).toBe('off');
    });
  });
});
