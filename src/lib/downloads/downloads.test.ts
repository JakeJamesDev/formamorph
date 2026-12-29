import { describe, expect, it, vi } from 'vitest';
import type { CharacterMentionsSettings } from '@/lib/coref/characterMentions';
import { CorefModelLostError } from '@/lib/coref/corefClient';
import { COREF_ORIGIN, corefRig, urlsOf, type CorefRig } from '@/test/corefRig';
import { waitSoon } from '@/test/waitSoon';
import { characterMentionsDownload } from './characterMentionsDownload';
import { createDownloads, type DownloadAdapter, type DownloadId, type DownloadReading } from './downloads';
import { linkedImagesDownload } from './linkedImagesDownload';

type Device = Pick<CorefRig, 'server' | 'caches' | 'storage'>;

/** What the player saved, which the next session starts with. */
type Saved = Omit<CharacterMentionsSettings, 'blocked'> & { blocked?: boolean };

/** One session of the app: the real module, adapters and controller over a fake network and cache. */
function session(saved: Saved = { enabled: false, choice: 'small' }, partial: Partial<Pick<CorefRig, 'gpu' | 'probeMs'>> = { gpu: false }, device?: Device) {
  const rig = corefRig(partial, device);
  let settings: CharacterMentionsSettings = { blocked: false, ...saved };
  let images = 5000;
  const imageCache = { bytes: vi.fn(async () => images), clear: vi.fn(async () => { images = 0; }) };
  const listeners = new Set<() => void>();
  const change = (next: Partial<CharacterMentionsSettings>) => {
    settings = { ...settings, ...next };
    rig.controller.sync(settings);
    listeners.forEach((listener) => listener());
  };
  const module = createDownloads([
    characterMentionsDownload({
      controller: rig.controller,
      settings: {
        get: () => settings,
        setEnabled: (enabled) => change({ enabled }),
        setChoice: (choice) => change({ choice }),
        subscribe: (listener) => { listeners.add(listener); },
      },
    }),
    linkedImagesDownload(imageCache),
  ]);
  const item = () => module.getItems()[0];
  // The app root publishes the saved settings at the start, and the list reads the device as it opens.
  change({});
  module.refresh();
  const until = (check: () => void) => waitSoon(check);
  const phase = (name: string) => until(() => expect(item().phase).toBe(name));
  return {
    ...rig, module, item, images: () => module.getItems()[1], imageCache, change, until, phase,
    settings: () => settings,
    device: { server: rig.server, caches: rig.caches, storage: rig.storage },
    modelRequests: () => rig.server.requests.filter((url) => !url.endsWith('manifest.json')),
  };
}

const graph = (model: string, version: number) => `${COREF_ORIGIN}${model}/${version}/graph_a.onnx`;
const sizeOf = (r: Device, model: string, version: number) =>
  urlsOf(model, version).reduce((sum, url) => sum + r.server.files.get(url)!.length, 0);
/** Long enough for a run that has nothing to download to end. */
const quiet = () => new Promise((resolve) => { setTimeout(resolve, 20); });

/** A session that published and downloaded one model. */
async function ready(choice: 'small' | 'big' | 'auto' = 'small', partial?: Partial<Pick<CorefRig, 'gpu' | 'probeMs'>>) {
  const r = session({ enabled: false, choice }, partial);
  r.server.publish('small', 1);
  r.server.publish('big', 1);
  r.module.download('characterMentions');
  await r.phase('ready');
  await r.until(() => expect(r.item().storedBytes).toBeGreaterThan(0));
  return r;
}

describe('Character Mentions in the downloads list', () => {
  it('shows the size to download before anything is on the device', async () => {
    const before = corefRig();
    before.server.publish('small', 1);
    const r = session(undefined, undefined, before);
    await r.until(() => expect(r.item().size).toEqual({ bytes: sizeOf(r, 'small', 1), where: 'download' }));
    expect(r.item()).toMatchObject({ phase: 'absent', canDownload: true, storedBytes: 0, usedBy: [], error: null, unsupported: null });
    expect(r.modelRequests()).toEqual([]);
  });

  it('turns the setting on with Download, reports progress, and ends ready with the size on the device', async () => {
    const r = session();
    r.server.publish('small', 1);
    r.server.hold.add(graph('small', 1));
    r.module.download('characterMentions');
    expect(r.settings().enabled).toBe(true);
    await r.until(() => expect(r.item().progress?.loaded).toBeGreaterThan(0));
    expect(r.item()).toMatchObject({ phase: 'downloading', progress: { total: sizeOf(r, 'small', 1) }, updates: false });
    r.server.hold.clear();
    await r.phase('ready');
    await r.until(() => expect(r.item().storedBytes).toBe(sizeOf(r, 'small', 1)));
    expect(r.item()).toMatchObject({ progress: null, size: { bytes: sizeOf(r, 'small', 1), where: 'device' }, usedBy: ['Character Mentions'] });
  });

  it('turns the setting off with Cancel and leaves no files, and the next session downloads nothing', async () => {
    const r = session();
    r.server.publish('small', 1);
    // The first file is in and the second stops halfway.
    r.server.hold.add(`${COREF_ORIGIN}small/1/graph_b.onnx`);
    r.module.download('characterMentions');
    await r.until(() => expect(r.caches.urls()).not.toEqual([]));
    r.module.refresh();
    await r.until(() => expect(r.item().storedBytes).toBeGreaterThan(0));
    r.module.cancel('characterMentions');
    expect(r.settings().enabled).toBe(false);
    await r.until(() => expect(r.item()).toMatchObject({ phase: 'absent', progress: null, storedBytes: 0 }));
    expect(r.caches.urls()).toEqual([]);

    r.server.requests = [];
    const next = session(r.settings(), undefined, r.device);
    await quiet();
    expect(next.item().phase).toBe('absent');
    expect(next.modelRequests()).toEqual([]);
  });

  it('keeps the size to download after an early Cancel and after a lost connection', async () => {
    const device = corefRig();
    device.server.publish('small', 1);
    const r = session(undefined, undefined, device);
    const size = { bytes: sizeOf(r, 'small', 1), where: 'download' };
    await r.until(() => expect(r.item().size).toEqual(size));
    r.module.download('characterMentions');
    r.module.cancel('characterMentions');
    await quiet();
    expect(r.item()).toMatchObject({ phase: 'absent', size });

    const manifest = r.server.manifest;
    r.server.manifest = async () => { throw new Error('offline'); };
    r.module.download('characterMentions');
    await r.phase('failed');
    await quiet();
    expect(r.item().size).toEqual(size);
    r.server.manifest = manifest;
  });

  it('shows the size when Cancel came before it was known', async () => {
    const device = corefRig();
    device.server.publish('small', 1);
    const { manifest } = device.server;
    device.server.manifest = async () => { throw new Error('offline'); };
    const r = session(undefined, undefined, device);
    await quiet();
    expect(r.item().size).toBeNull();
    device.server.manifest = async function slow(this: typeof device.server) {
      await quiet();
      return manifest.call(this);
    };
    device.server.requests = [];
    r.module.download('characterMentions');
    // The size read asks first. Cancel aborts the second request, which the download made.
    await r.until(() => expect(device.server.requests).toHaveLength(2));
    r.module.cancel('characterMentions');
    await r.until(() => expect(r.item().size).toEqual({ bytes: sizeOf(r, 'small', 1), where: 'download' }));
  });

  it('keeps the setting on after a failure, can delete what arrived, and downloads on Retry', async () => {
    const r = session();
    r.server.publish('small', 1);
    r.server.corrupt.add(`${COREF_ORIGIN}small/1/host-config.json`);
    r.module.download('characterMentions');
    await r.phase('failed');
    expect(r.settings().enabled).toBe(true);
    expect(r.item().error).toMatch(/checksum/);
    await r.until(() => expect(r.item().storedBytes).toBeGreaterThan(0));
    r.server.corrupt.clear();
    r.module.download('characterMentions');
    await r.phase('ready');
    expect(r.item().error).toBeNull();
  });

  it('deletes the files of a failed download', async () => {
    const r = session();
    r.server.publish('small', 1);
    r.server.corrupt.add(`${COREF_ORIGIN}small/1/host-config.json`);
    r.module.download('characterMentions');
    await r.phase('failed');
    await r.module.remove('characterMentions');
    expect(r.caches.urls()).toEqual([]);
    expect(r.item()).toMatchObject({ phase: 'absent', error: null, storedBytes: 0 });
  });

  it('turns the setting off and removes the files with Delete, and the next session downloads nothing', async () => {
    const r = await ready();
    await r.module.remove('characterMentions');
    expect(r.settings().enabled).toBe(false);
    expect(r.caches.urls()).toEqual([]);
    expect(r.item()).toMatchObject({ phase: 'absent', storedBytes: 0, usedBy: [], size: { bytes: sizeOf(r, 'small', 1), where: 'download' } });

    r.server.requests = [];
    const next = session(r.settings(), undefined, r.device);
    await quiet();
    expect(next.item().phase).toBe('absent');
    expect(next.modelRequests()).toEqual([]);
  });

  it('turns the setting off before the files go, so nothing downloads them again', async () => {
    const r = await ready();
    const onAtDelete: boolean[] = [];
    const open = r.caches.delete.bind(r.caches);
    r.caches.delete = async () => { onAtDelete.push(r.settings().enabled); return open(); };
    await r.module.remove('characterMentions');
    expect(onAtDelete.length).toBeGreaterThan(0);
    expect(onAtDelete).not.toContain(true);
  });

  it('reports a delete that fails and keeps showing the files', async () => {
    const r = await ready();
    const blocked = vi.spyOn(r.caches, 'delete').mockRejectedValue(new Error('The cache is busy'));
    await expect(r.module.remove('characterMentions')).rejects.toThrow('The cache is busy');
    expect(r.settings().enabled).toBe(false);
    expect(r.item()).toMatchObject({ phase: 'absent', storedBytes: sizeOf(r, 'small', 1) });
    blocked.mockRestore();
    // The files are still there with the setting off, and Delete still removes them.
    await r.module.remove('characterMentions');
    expect(r.caches.urls()).toEqual([]);
    expect(r.item().storedBytes).toBe(0);
  });

  it('opens a model that is on the device without showing a download', async () => {
    const first = await ready();
    const next = session(first.settings(), undefined, first.device);
    const seen = new Set<string>();
    next.module.subscribe(() => seen.add(next.item().phase));
    await next.settled();
    await quiet();
    expect([...seen]).toEqual(['ready']);
  });

  it('has nothing to delete after the browser cleared the cache, and can download again', async () => {
    const r = await ready();
    r.caches.entries.clear();
    r.module.refresh();
    await r.phase('absent');
    expect(r.item().storedBytes).toBe(0);
    r.module.download('characterMentions');
    await r.phase('ready');
    await r.until(() => expect(r.item().storedBytes).toBe(sizeOf(r, 'small', 1)));
  });

  describe('a newer version', () => {
    /** A next session that meets version 2 and stops halfway through it. */
    async function updating() {
      const first = await ready();
      first.server.publish('small', 2);
      first.server.hold.add(graph('small', 2));
      const r = session(first.settings(), undefined, first.device);
      await r.until(() => expect(r.item().progress?.loaded).toBeGreaterThan(0));
      return r;
    }

    it('keeps the size of the model in use while the new one downloads', async () => {
      const r = await updating();
      expect(r.item()).toMatchObject({ phase: 'downloading', size: { bytes: sizeOf(r, 'small', 1), where: 'device' } });
      expect(r.item().progress?.total).toBe(sizeOf(r, 'small', 2));
      expect(r.item().updates).toBe(true);
      r.server.hold.clear();
      await r.until(() => expect(r.controller.getState().version).toBe(2));
    });

    it('keeps the model, the setting and the ready state when the player cancels it', async () => {
      const r = await updating();
      r.module.cancel('characterMentions');
      await r.phase('ready');
      await r.until(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
      expect(r.settings().enabled).toBe(true);
      expect(r.controller.getState()).toMatchObject({ status: 'ready', version: 1 });
      expect(r.item().error).toBeNull();

      r.server.requests = [];
      const next = session(r.settings(), undefined, r.device);
      await next.phase('ready');
      await quiet();
      expect(next.modelRequests()).toEqual([]);
    });

    it('downloads the next version after a canceled one', async () => {
      const r = await updating();
      r.module.cancel('characterMentions');
      await r.phase('ready');
      await r.until(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));
      r.server.publish('small', 3);
      const next = session(r.settings(), undefined, r.device);
      await next.until(() => expect(next.controller.getState().version).toBe(3));
    });

    it('says nothing when the update fails, and tries again in the next session', async () => {
      const first = await ready();
      first.server.publish('small', 2);
      first.server.corrupt.add(graph('small', 2));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const r = session(first.settings(), undefined, first.device);
      await r.until(() => expect(r.modelRequests()).toContain(graph('small', 2)));
      await r.phase('ready');
      await r.settled();
      expect(r.item().error).toBeNull();
      expect(r.settings().enabled).toBe(true);
      r.server.corrupt.clear();
      const next = session(r.settings(), undefined, r.device);
      await next.until(() => expect(next.controller.getState().version).toBe(2));
    });
  });

  describe('a switch to the other model', () => {
    async function switching() {
      const r = await ready('small', { gpu: true });
      r.server.hold.add(graph('big', 1));
      r.change({ choice: 'big' });
      await r.until(() => expect(r.item().progress?.loaded).toBeGreaterThan(0));
      return r;
    }

    it('returns Mentions Model to the earlier choice on Cancel and keeps Character Mentions on', async () => {
      const r = await switching();
      expect(r.item()).toMatchObject({ size: { bytes: sizeOf(r, 'small', 1), where: 'device' }, updates: false });
      r.module.cancel('characterMentions');
      expect(r.settings()).toMatchObject({ enabled: true, choice: 'small' });
      await r.phase('ready');
      await r.until(() => expect(r.caches.urls()).toEqual(urlsOf('small', 1)));

      r.server.requests = [];
      const next = session(r.settings(), { gpu: true }, r.device);
      await next.phase('ready');
      await quiet();
      expect(next.modelRequests()).toEqual([]);
    });

    it('names the model in use when the earlier choice is not known', async () => {
      const first = await switching();
      // The player closed the app in the middle of the switch.
      const r = session(first.settings(), { gpu: true }, first.device);
      await r.until(() => expect(r.item().progress?.loaded).toBeGreaterThan(0));
      r.module.cancel('characterMentions');
      expect(r.settings()).toMatchObject({ enabled: true, choice: 'small' });
    });

    it('shows the error and Retry when the switch fails, with the first model still on the device', async () => {
      const r = await ready('small', { gpu: true });
      r.server.corrupt.add(graph('big', 1));
      r.change({ choice: 'big' });
      await r.phase('failed');
      expect(r.item()).toMatchObject({ error: expect.stringMatching(/checksum/), size: { bytes: sizeOf(r, 'small', 1), where: 'device' } });
      expect(r.module.getActivity()).toMatchObject({ shown: true, failed: true });
      expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small' });
      expect(r.settings()).toMatchObject({ enabled: true, choice: 'big' });
      expect(r.caches.urls()).toEqual(expect.arrayContaining(urlsOf('small', 1)));
      r.server.corrupt.clear();
      r.module.download('characterMentions');
      await r.until(() => expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'big' }));
    });
  });

  /** Every phase and circle the player saw from now on. */
  const seen = (r: ReturnType<typeof session>) => {
    const phases = new Set<string>();
    let circle = false;
    r.module.subscribe(() => {
      phases.add(r.item().phase);
      circle ||= r.module.getActivity().shown;
    });
    return { phases, circle: () => circle };
  };

  describe('the speed test of Auto', () => {
    it('shows no download when the model in use passes', async () => {
      const r = await ready('big', { gpu: true });
      const shown = seen(r);
      r.change({ choice: 'auto' });
      await r.until(() => expect(r.host.resolve).toHaveBeenCalledTimes(2));
      await r.until(() => expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'big', work: null }));
      expect([...shown.phases]).toEqual(['ready']);
      expect(shown.circle()).toBe(false);
    });

    it('shows the download of the small model from its start when the model in use is too slow, and Cancel returns to Big', async () => {
      const r = await ready('big', { gpu: true, probeMs: 900 });
      r.server.hold.add(graph('small', 1));
      let testRunsBefore: number | null = null;
      r.module.subscribe(() => {
        if (r.module.getActivity().shown) testRunsBefore ??= r.host.resolve.mock.calls.length;
      });
      r.change({ choice: 'auto' });
      await r.until(() => expect(r.item().progress?.loaded).toBeGreaterThan(0));
      expect(r.item()).toMatchObject({ phase: 'downloading', progress: { total: sizeOf(r, 'small', 1) }, updates: false });
      // The circle waited for both runs of the test.
      expect(testRunsBefore).toBe(2);
      r.module.cancel('characterMentions');
      expect(r.settings()).toMatchObject({ enabled: true, choice: 'big' });
      await r.phase('ready');
    });

    it('shows no failure when the large model arrives but does not start', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const r = await ready('small', { gpu: true });
      r.refuses.add('big');
      const shown = seen(r);
      r.change({ choice: 'auto' });
      await r.until(() => expect(shown.phases).toContain('downloading'));
      await r.until(() => expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small', work: null }));
      expect([...shown.phases].sort()).toEqual(['downloading', 'ready']);
      expect(r.item()).toMatchObject({ phase: 'ready', error: null, finished: false });
      expect(r.module.getActivity()).toMatchObject({ shown: false, failed: false });
    });
  });

  describe('a model that is on the device but does not start', () => {

    it('is ready with Delete after its download, with nothing in the circle, and Delete removes it', async () => {
      const r = session();
      r.server.publish('small', 1);
      r.refuses.add('small');
      r.module.download('characterMentions');
      await r.until(() => expect(r.controller.getState()).toMatchObject({ status: 'error', failed: 'start' }));
      const bytes = sizeOf(r, 'small', 1);
      await r.until(() => expect(r.item()).toMatchObject({
        phase: 'ready', error: null, finished: true, storedBytes: bytes, size: { bytes, where: 'device' },
      }));
      expect(r.module.getActivity()).toMatchObject({ shown: false, failed: false });
      await r.module.remove('characterMentions');
      expect(r.settings().enabled).toBe(false);
      expect(r.item()).toMatchObject({ phase: 'absent', storedBytes: 0 });
    });

    it('shows no download and no failure at the start of a session', async () => {
      const first = session();
      first.server.publish('small', 1);
      first.refuses.add('small');
      first.module.download('characterMentions');
      await first.until(() => expect(first.controller.getState().failed).toBe('start'));
      const r = session(first.settings(), undefined, first.device);
      const shown = seen(r);
      r.refuses.add('small');
      await r.until(() => expect(r.controller.getState().failed).toBe('start'));
      await r.until(() => expect(r.item().storedBytes).toBeGreaterThan(0));
      expect([...shown.phases]).toEqual(['ready']);
      expect(shown.circle()).toBe(false);
    });

    it('shows no failure after the browser lost it during a game', async () => {
      const r = await ready();
      const shown = seen(r);
      r.host.resolve.mockRejectedValueOnce(new CorefModelLostError());
      r.refuses.add('small');
      expect(await r.controller.readPassage('Mira left.', [], {})).toBeNull();
      expect(r.controller.getState()).toMatchObject({ status: 'error', failed: 'start' });
      await quiet();
      expect([...shown.phases]).toEqual(['ready']);
      expect(shown.circle()).toBe(false);
    });

    it('is ready when a new model does not start and the earlier one reads on', async () => {
      const r = await ready('small', { gpu: true });
      r.refuses.add('big');
      r.change({ choice: 'big' });
      await r.until(() => expect(r.controller.getState()).toMatchObject({ status: 'ready', model: 'small', failed: 'start' }));
      await r.until(() => expect(r.item()).toMatchObject({
        phase: 'ready', error: null, storedBytes: sizeOf(r, 'small', 1) + sizeOf(r, 'big', 1), size: { bytes: sizeOf(r, 'small', 1), where: 'device' },
      }));
      expect(r.module.getActivity().shown).toBe(false);
    });
  });

  it('shows the model in use, with its size, while Auto downloads the other one', async () => {
    // The probe found the big model slow, so Auto took the small one.
    const first = await ready('auto', { gpu: true, probeMs: 900 });
    expect(first.controller.getState().model).toBe('small');
    first.server.publish('big', 2);
    first.server.hold.add(graph('big', 2));
    const r = session(first.settings(), { gpu: true }, first.device);
    await r.until(() => expect(r.item().progress?.loaded).toBeGreaterThan(0));
    expect(r.item()).toMatchObject({ phase: 'downloading', size: { bytes: sizeOf(r, 'small', 1), where: 'device' } });
    expect(r.item().progress?.total).toBe(sizeOf(r, 'big', 2));
  });

  it('gives the reason on a device that cannot use it, downloads nothing, and still deletes files', async () => {
    const first = await ready();
    const r = session({ ...first.settings(), blocked: true }, undefined, first.device);
    await r.until(() => expect(r.item().storedBytes).toBeGreaterThan(0));
    expect(r.item()).toMatchObject({ phase: 'absent', unsupported: 'Works only when “AI Language” is English' });
    r.server.requests = [];
    await r.module.remove('characterMentions');
    expect(r.caches.urls()).toEqual([]);
    expect(r.item().unsupported).not.toBeNull();
    r.module.download('characterMentions');
    await quiet();
    expect(r.settings().enabled).toBe(false);
    expect(r.modelRequests()).toEqual([]);
  });
});

describe('the circle', () => {
  const HIDDEN = { shown: false, downloading: false, failed: false, percent: null };

  it.each([
    ['the list', (r: ReturnType<typeof session>) => r.module.download('characterMentions')],
    ['the setting', (r: ReturnType<typeof session>) => r.change({ enabled: true })],
  ])('shows while a download from %s runs, and goes away when it ends', async (_, start) => {
    const r = session();
    r.server.publish('small', 1);
    r.server.hold.add(graph('small', 1));
    expect(r.module.getActivity()).toEqual(HIDDEN);
    start(r);
    expect(r.module.getActivity()).toEqual({ shown: true, downloading: true, failed: false, percent: null });
    await r.until(() => expect(r.module.getActivity().percent).toBeGreaterThan(0));
    r.server.hold.clear();
    await r.phase('ready');
    expect(r.module.getActivity()).toEqual(HIDDEN);
    expect(r.item().finished).toBe(true);
  });

  /** A next session that finds version 2 by itself. */
  async function nextVersion(prepare: (server: Device['server']) => void) {
    const first = await ready();
    first.server.publish('small', 2);
    prepare(first.server);
    return session(first.settings(), undefined, first.device);
  }

  it('shows for an update that starts by itself, and counts it as finished only when it is in', async () => {
    const r = await nextVersion((server) => server.hold.add(graph('small', 2)));
    await r.until(() => expect(r.module.getActivity().downloading).toBe(true));
    expect(r.item().finished).toBe(false);
    r.server.hold.clear();
    await r.until(() => expect(r.module.getActivity().shown).toBe(false));
    expect(r.controller.getState().version).toBe(2);
    expect(r.item().finished).toBe(true);
  });

  it('shows no failure and nothing finished after an update that fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await nextVersion((server) => server.corrupt.add(graph('small', 2)));
    const seen: { downloading: boolean; failed: boolean }[] = [];
    r.module.subscribe(() => seen.push(r.module.getActivity()));
    await r.until(() => expect(seen.some((each) => each.downloading)).toBe(true));
    await r.until(() => expect(r.module.getActivity()).toEqual(HIDDEN));
    await r.settled();
    expect(seen.some((each) => each.failed)).toBe(false);
    expect(r.item()).toMatchObject({ phase: 'ready', finished: false });
  });

  it('counts a canceled update as not finished', async () => {
    const r = await nextVersion((server) => server.hold.add(graph('small', 2)));
    await r.until(() => expect(r.item().progress?.loaded).toBeGreaterThan(0));
    r.module.cancel('characterMentions');
    await r.phase('ready');
    expect(r.module.getActivity()).toEqual(HIDDEN);
    expect(r.item().finished).toBe(false);
  });

  it('keeps a failure until it was seen, keeps the error in the list, and shows a new failure again', async () => {
    const r = session();
    r.server.publish('small', 1);
    r.server.corrupt.add(graph('small', 1));
    r.module.download('characterMentions');
    await r.phase('failed');
    const failed = { shown: true, downloading: false, failed: true, percent: null };
    expect(r.module.getActivity()).toEqual(failed);
    r.module.refresh();
    await quiet();
    expect(r.module.getActivity()).toEqual(failed);

    r.module.markFailuresSeen();
    expect(r.module.getActivity()).toEqual(HIDDEN);
    r.module.refresh();
    await quiet();
    expect(r.module.getActivity()).toEqual(HIDDEN);
    expect(r.item()).toMatchObject({ phase: 'failed', error: expect.stringMatching(/checksum/) });

    r.module.download('characterMentions');
    expect(r.module.getActivity()).toMatchObject({ downloading: true, failed: false });
    await r.phase('failed');
    expect(r.module.getActivity()).toEqual(failed);
  });

  const PART: DownloadReading = { phase: 'downloading', progress: null, error: null, size: null, storedBytes: 0, unsupported: null };
  const at = (loaded: number, total: number): DownloadReading => ({ ...PART, progress: { loaded, total } });
  const ended = (phase: 'ready' | 'absent' | 'failed'): DownloadReading => ({ ...PART, phase });

  /** Two items whose clients say what the test gives them. */
  function two() {
    const item = (id: DownloadId) => {
      let reading = ended('absent');
      let notify = () => {};
      const adapter: DownloadAdapter = {
        id, read: () => reading, subscribe: (listener) => { notify = listener; },
        refresh: async () => {}, uses: () => [], remove: async () => {}, start: () => {},
      };
      return { adapter, show: (next: DownloadReading) => { reading = next; notify(); } };
    };
    const [a, b] = [item('characterMentions'), item('linkedImages')];
    const module = createDownloads([a.adapter, b.adapter]);
    return { module, a, b, percent: () => module.getActivity().percent };
  }

  it('combines two downloads by size, and counts a finished one as full until the last one ends', () => {
    const { a, b, module, percent } = two();
    a.show(at(50, 100));
    expect(percent()).toBe(50);
    b.show(at(0, 300));
    expect(percent()).toBe(12);
    a.show(ended('ready'));
    expect(percent()).toBe(25);
    b.show(at(150, 300));
    expect(percent()).toBe(62);
    b.show(ended('ready'));
    expect(module.getActivity()).toEqual(HIDDEN);
    // The next download starts at zero.
    b.show(at(0, 300));
    expect(percent()).toBe(0);
  });

  it.each(['absent', 'failed'] as const)('drops a download that ends as %s from the count', (phase) => {
    const { a, b, percent } = two();
    a.show(at(90, 100));
    b.show(at(30, 300));
    a.show(ended(phase));
    expect(percent()).toBe(10);
  });

  it('keeps the progress while the files of a finished transfer load', () => {
    const { a, percent } = two();
    a.show(at(100, 100));
    a.show(PART);
    expect(percent()).toBe(100);
  });

  it('starts over when the player changes the model during a first download', async () => {
    const r = session();
    r.server.publish('small', 1);
    r.server.publish('big', 1);
    r.server.hold.add(graph('small', 1));
    r.change({ enabled: true, choice: 'small' });
    await r.until(() => expect(r.module.getActivity().percent).toBeGreaterThan(0));
    r.change({ choice: 'big' });
    expect(r.module.getActivity()).toEqual({ shown: true, downloading: true, failed: false, percent: null });
  });

  it('shows a running download beside a seen failure without the failure', () => {
    const { a, b, module } = two();
    a.show(ended('failed'));
    b.show(at(30, 300));
    expect(module.getActivity()).toEqual({ shown: true, downloading: true, failed: true, percent: 10 });
    module.markFailuresSeen();
    expect(module.getActivity()).toEqual({ shown: true, downloading: true, failed: false, percent: 10 });
    expect(module.getItems()[0].phase).toBe('failed');
  });

  it('forgets that a download finished once its files are gone', () => {
    const { a, module } = two();
    a.show(at(1, 2));
    a.show(ended('ready'));
    expect(module.getItems()[0].finished).toBe(true);
    a.show(ended('absent'));
    a.show(ended('ready'));
    expect(module.getItems()[0].finished).toBe(false);
  });
});

describe('an item this device cannot use', () => {
  it('shows no progress or error, and starts nothing, whatever its client says', () => {
    const start = vi.fn();
    const module = createDownloads([{
      id: 'characterMentions',
      read: () => ({
        phase: 'failed', progress: { loaded: 1, total: 2 }, error: 'Broken', size: null, storedBytes: 0, unsupported: 'Not on this device',
      }),
      subscribe: () => {}, refresh: async () => {}, uses: () => [], remove: async () => {}, start,
    }]);
    expect(module.getItems()[0]).toMatchObject({ phase: 'absent', progress: null, error: null, unsupported: 'Not on this device' });
    module.download('characterMentions');
    expect(start).not.toHaveBeenCalled();
  });
});

describe('Linked Images in the downloads list', () => {
  it('shows the size of the copies and deletes them', async () => {
    const r = session();
    await r.until(() => expect(r.images().size).toEqual({ bytes: 5000, where: 'device' }));
    expect(r.images()).toMatchObject({ phase: 'ready', canDownload: false, storedBytes: 5000, usedBy: [] });
    await r.module.remove('linkedImages');
    expect(r.imageCache.clear).toHaveBeenCalledOnce();
    expect(r.images()).toMatchObject({ phase: 'absent', storedBytes: 0, size: { bytes: 0 } });
  });

  it('reports a delete that fails and keeps showing the copies', async () => {
    const r = session();
    await r.until(() => expect(r.images().storedBytes).toBe(5000));
    r.imageCache.clear.mockRejectedValueOnce(new Error('The database is locked'));
    await expect(r.module.remove('linkedImages')).rejects.toThrow('The database is locked');
    expect(r.images()).toMatchObject({ phase: 'ready', storedBytes: 5000 });
  });

  it('reads the cache again when a view opens', async () => {
    const r = session();
    await r.until(() => expect(r.images().storedBytes).toBe(5000));
    r.imageCache.bytes.mockResolvedValue(9000);
    r.module.refresh();
    await r.until(() => expect(r.images().storedBytes).toBe(9000));
  });
});
