import { describe, expect, it, vi } from 'vitest';

vi.mock('./kokoroModelPin.json', () => import('@/test/voicePin'));

import { createDownloads } from '@/lib/downloads/downloads';
import { textToSpeechDownload } from '@/lib/downloads/textToSpeechDownload';
import { embeddingFileUrl } from '@/lib/embeddingModelFiles';
import { CONFIG, FakeCaches, FakeHub, VOICE_BYTES, WEIGHTS } from '@/test/voiceRig';
import { waitSoon } from '@/test/waitSoon';
import { DEFAULT_VOICE, MODEL_CACHE_NAME, OFFICIAL_FILE_URLS, VOICE_CACHE_NAME, voiceUrl } from './kokoroModelFiles';
import { createVoiceModel, type SpeechAudio, type SpeechModel } from './voiceModel';

const MODEL = [CONFIG, WEIGHTS];
const TOTAL = 4040;
const VOICE = voiceUrl(DEFAULT_VOICE);
const EMBEDDING = embeddingFileUrl('config.json');

function rig(partial: { gpu?: boolean; hub?: FakeHub; caches?: FakeCaches; partBytes?: number } = {}) {
  const hub = partial.hub ?? new FakeHub();
  const caches = partial.caches ?? new FakeCaches();
  const voice = createVoiceModel({ fetch: hub.fetch, caches, hasWebGpu: async () => partial.gpu ?? true, partBytes: partial.partBytes });
  const module = createDownloads([textToSpeechDownload(voice)]);
  const speech: { text: string; finish: (audio: SpeechAudio) => void; fail: (error: Error) => void }[] = [];
  const model = {
    generate: vi.fn<SpeechModel['generate']>((text) => new Promise((finish, fail) => { speech.push({ text, finish, fail }); })),
    dispose: vi.fn<SpeechModel['dispose']>(async () => {}),
  };
  // The library opens the files from the cache, so a start without them would be a request.
  const engine = {
    load: vi.fn(async () => {
      expect(caches.urls()).toEqual(expect.arrayContaining(MODEL));
      return model;
    }),
    loadOfficial: vi.fn(async (): Promise<SpeechModel> => model),
  };
  const game = new AbortController();
  const item = () => module.getItems()[0];
  const until = (check: () => void) => waitSoon(check);
  return {
    hub, caches, voice, module, model, engine, speech, game, item, until,
    start: () => voice.start(engine, game.signal),
    download: () => module.download('textToSpeech'),
    cancel: () => module.cancel('textToSpeech'),
    remove: () => module.remove('textToSpeech'),
    phase: (phase: string) => until(() => expect(item().phase).toBe(phase)),
    /** Every state the row showed from now on. */
    seen() {
      const phases = new Set<string>();
      module.subscribe(() => phases.add(item().phase));
      return phases;
    },
  };
}
type Rig = ReturnType<typeof rig>;

/** Halfway through the weights, with the small file in. */
async function halfway(r: Rig, begin: () => void = r.download) {
  r.hub.hold.add(WEIGHTS);
  begin();
  await r.until(() => expect(r.item().progress?.loaded).toBe(2040));
}

async function downloaded() {
  const r = rig();
  r.download();
  await r.phase('ready');
  await r.until(() => expect(r.item().storedBytes).toBe(TOTAL + VOICE_BYTES));
  return r;
}

async function speaking() {
  const r = await downloaded();
  await r.start();
  expect(r.voice.getState().loaded).toBe(true);
  return r;
}

const quiet = () => new Promise((resolve) => { setTimeout(resolve, 20); });

/** A private window in Chromium keeps its cache in memory and takes no large entry. */
describe('a browser that refuses large cache entries', () => {
  async function privateWindow() {
    const caches = new FakeCaches();
    caches.largest = 1500;
    const r = rig({ caches, partBytes: 1500 });
    r.engine.load.mockImplementation(async () => r.model);
    r.download();
    await r.phase('ready');
    await r.until(() => expect(r.item().storedBytes).toBe(TOTAL + VOICE_BYTES));
    return r;
  }

  it('keeps the whole model, and starts it with no second request', async () => {
    const r = await privateWindow();
    const requests = r.hub.requests.length;
    await r.start();
    expect(r.voice.getState().loaded).toBe(true);
    expect(r.hub.requests).toHaveLength(requests);
  });

  it('removes every part on a delete', async () => {
    const r = await privateWindow();
    r.caches.seed(MODEL_CACHE_NAME, [EMBEDDING], 10);
    await r.remove();
    expect(r.caches.urls()).toEqual([EMBEDDING]);
    await r.phase('absent');
  });

  it('removes parts that arrived before a cancel', async () => {
    const r = await privateWindow();
    await (await r.caches.open(MODEL_CACHE_NAME)).delete(CONFIG);
    r.module.refresh();
    await r.until(() => expect(r.item().phase).not.toBe('ready'));
    r.hub.hold.add(CONFIG);
    r.download();
    await r.phase('downloading');
    r.cancel();
    await r.until(() => expect(r.caches.urls()).toEqual([]));
  });
});

describe('Text to Speech in the downloads list', () => {
  it('shows the size to download before anything is on the device', async () => {
    const r = rig();
    r.module.refresh();
    await quiet();
    expect(r.item()).toEqual({
      id: 'textToSpeech', phase: 'absent', progress: null, error: null, size: { bytes: TOTAL, where: 'download' },
      updates: false, storedBytes: 0, unsupported: null, canDownload: true, usedBy: [], finished: false,
    });
    expect(r.hub.requests).toEqual([]);
  });

  it('downloads the model and the default voice without starting the model', async () => {
    const r = rig();
    await halfway(r);
    expect(r.item()).toMatchObject({ phase: 'downloading', progress: { loaded: 2040, total: TOTAL } });
    // The small file that is in can already be deleted.
    await r.until(() => expect(r.item().storedBytes).toBeGreaterThanOrEqual(40));
    expect(r.module.getActivity()).toEqual({ shown: true, downloading: true, failed: false, percent: 50 });
    r.hub.hold.clear();
    await r.phase('ready');
    await r.until(() => expect(r.item()).toMatchObject({ progress: null, size: { bytes: TOTAL + VOICE_BYTES, where: 'device' } }));
    expect(r.caches.urls()).toEqual(MODEL);
    expect(r.caches.urls(VOICE_CACHE_NAME)).toEqual([VOICE]);
    expect(r.voice.getState().loaded).toBe(false);
  });

  it('is ready without the default voice when only that does not arrive', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = rig();
    r.hub.refuse.set(VOICE, 404);
    r.download();
    await r.phase('ready');
    expect(r.item().error).toBeNull();

    const held = rig();
    held.hub.hold.add(VOICE);
    held.download();
    await held.phase('ready');
  });

  it('downloads nothing again for a player who has the model without a voice', async () => {
    const caches = new FakeCaches();
    caches.seed(MODEL_CACHE_NAME, [CONFIG], 40);
    caches.seed(MODEL_CACHE_NAME, [WEIGHTS], 4000);
    const r = rig({ caches });
    r.module.refresh();
    await r.phase('ready');
    await r.start();
    expect(r.voice.getState().loaded).toBe(true);
    expect(r.hub.requests).toEqual([]);
  });

  it('stops the transfer on Cancel and leaves no file of the model, but keeps a saved voice and the official files', async () => {
    const r = rig();
    r.caches.seed(MODEL_CACHE_NAME, [...OFFICIAL_FILE_URLS, EMBEDDING], 10);
    r.caches.seed(VOICE_CACHE_NAME, [voiceUrl('am_adam')], 10);
    await halfway(r);
    expect(r.caches.urls()).toContain(CONFIG);
    r.cancel();
    expect(r.item()).toMatchObject({ phase: 'absent', progress: null, error: null });
    await r.until(() => expect(r.caches.urls()).toEqual([...OFFICIAL_FILE_URLS, EMBEDDING]));
    expect(r.hub.aborted).toContain(WEIGHTS);
    expect(r.caches.urls(VOICE_CACHE_NAME)).toContain(voiceUrl('am_adam'));
  });

  it('downloads again right after a Cancel', async () => {
    const r = rig();
    await halfway(r);
    r.cancel();
    r.hub.hold.clear();
    r.download();
    await r.phase('ready');
    await quiet();
    expect(r.item().phase).toBe('ready');
    expect(r.caches.urls()).toEqual(MODEL);
  });

  it.each([
    ['a refused file', (hub: FakeHub) => hub.refuse.set(WEIGHTS, 503), /503/],
    ['a file that ends early', (hub: FakeHub) => hub.short.add(WEIGHTS), /A downloaded file is incomplete/],
  ])('shows %s as the error, and Retry gets only the missing file', async (_name, fault, message) => {
    const r = rig();
    fault(r.hub);
    r.download();
    await r.phase('failed');
    expect(r.item().error).toMatch(message);
    await r.until(() => expect(r.item().storedBytes).toBe(40 + VOICE_BYTES));
    expect(r.caches.urls()).toEqual([CONFIG]);

    r.hub.refuse.clear();
    r.hub.short.clear();
    r.hub.requests = [];
    r.download();
    expect(r.item().error).toBeNull();
    await r.phase('ready');
    expect(r.hub.requests).toEqual([WEIGHTS]);
  });

  it('deletes the model, the voices and the official files, and leaves the other model in the cache', async () => {
    const r = await downloaded();
    r.caches.seed(MODEL_CACHE_NAME, [...OFFICIAL_FILE_URLS, EMBEDDING], 10);
    r.caches.seed(VOICE_CACHE_NAME, [voiceUrl('am_adam')], 10);
    await r.remove();
    expect(r.caches.urls()).toEqual([EMBEDDING]);
    expect(r.caches.urls(VOICE_CACHE_NAME)).toEqual([]);
    expect(r.item()).toMatchObject({ phase: 'absent', storedBytes: 0, size: { bytes: TOTAL, where: 'download' } });
  });

  it.each([
    ['an update when official files of an earlier build are here', MODEL_CACHE_NAME, OFFICIAL_FILE_URLS, true],
    ['a first download beside a saved voice', VOICE_CACHE_NAME, [voiceUrl('am_adam')], false],
  ])('is %s', async (_name, cache, files, updates) => {
    const r = rig();
    r.caches.seed(cache, files, 10);
    r.module.refresh();
    await halfway(r);
    await r.until(() => expect(r.item().storedBytes).toBeGreaterThan(10));
    expect(r.item()).toMatchObject({ phase: 'downloading', updates });
  });

  it('counts the official files of an earlier build, so a player can delete them', async () => {
    const r = rig();
    r.caches.seed(MODEL_CACHE_NAME, OFFICIAL_FILE_URLS, 500);
    r.module.refresh();
    await r.until(() => expect(r.item().storedBytes).toBe(1000));
    expect(r.item().phase).toBe('absent');
    await r.remove();
    expect(r.item().storedBytes).toBe(0);
  });

  it('ends a running download with Delete', async () => {
    const r = rig();
    await halfway(r);
    await r.remove();
    expect(r.caches.urls()).toEqual([]);
    expect(r.item()).toMatchObject({ phase: 'absent', storedBytes: 0, error: null });
    expect(r.hub.aborted).toContain(WEIGHTS);
  });

  it('reports a delete that fails and keeps showing the files', async () => {
    const r = await downloaded();
    r.caches.locked = true;
    await expect(r.remove()).rejects.toThrow('The cache is busy');
    expect(r.item()).toMatchObject({ phase: 'ready', storedBytes: TOTAL + VOICE_BYTES });
  });

  it('goes back to Download after the browser cleared the cache', async () => {
    const r = await downloaded();
    r.caches.stores.clear();
    r.module.refresh();
    await r.phase('absent');
  });

  it('knows that WebGPU is missing before a list opens', async () => {
    const r = rig({ gpu: false });
    await r.until(() => expect(r.item().unsupported).toMatch(/doesn't support WebGPU/));
  });

  it('gives the reason without WebGPU, downloads nothing, and still deletes files', async () => {
    const caches = new FakeCaches();
    caches.seed(MODEL_CACHE_NAME, OFFICIAL_FILE_URLS, 500);
    const r = rig({ gpu: false, caches });
    r.module.refresh();
    await r.until(() => expect(r.item().unsupported).toMatch(/doesn't support WebGPU/));
    await r.until(() => expect(r.item()).toMatchObject({ phase: 'absent', size: { bytes: 1000, where: 'device' } }));
    await r.remove();
    expect(caches.urls()).toEqual([]);
    r.download();
    await quiet();
    expect(r.hub.requests).toEqual([]);
    expect(r.item().size).toEqual({ bytes: TOTAL, where: 'download' });
  });
});

describe('starting the model', () => {
  it('shows no failure when a second game starts the official model after the first one was left', async () => {
    const caches = new FakeCaches();
    caches.seed(MODEL_CACHE_NAME, OFFICIAL_FILE_URLS, 500);
    const r = rig({ caches });
    let first: Promise<void> | undefined;
    await halfway(r, () => { first = r.start(); });
    const seen = r.seen();
    r.game.abort();
    const second = r.voice.start(r.engine, new AbortController().signal);
    await quiet();
    r.hub.drop.add(WEIGHTS);
    r.hub.hold.clear();
    await Promise.all([first, second]);
    expect(r.engine.loadOfficial).toHaveBeenCalledOnce();
    expect(r.voice.getState()).toMatchObject({ loaded: true, download: 'idle', error: null });
    expect(seen).not.toContain('failed');
    expect(r.module.getActivity().shown).toBe(false);
  });

  it('ends the voice request of a reading that a delete stops', async () => {
    const r = await speaking();
    r.model.generate.mockImplementation((_text, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
    }));
    const reading = r.voice.generate('One.', { voice: 'am_adam', speed: 1 });
    await r.remove();
    expect(await reading).toBeNull();
    expect(r.item()).toMatchObject({ phase: 'absent', storedBytes: 0 });
  });

  it('opens a model from the list with no request', async () => {
    const r = await downloaded();
    r.hub.requests = [];
    await r.start();
    expect(r.voice.getState().loaded).toBe(true);
    expect(r.hub.requests).toEqual([]);
  });

  it('downloads first, shows that in the row, and then starts', async () => {
    const r = rig();
    let started: Promise<void> | undefined;
    await halfway(r, () => { started = r.start(); });
    expect(r.item().phase).toBe('downloading');
    expect(r.engine.load).not.toHaveBeenCalled();
    r.hub.hold.clear();
    await started;
    expect(r.voice.getState().loaded).toBe(true);
    expect(r.item().phase).toBe('ready');
  });

  it('joins a download that the list started', async () => {
    const r = rig();
    await halfway(r);
    const started = r.start();
    r.hub.hold.clear();
    await started;
    expect(r.voice.getState().loaded).toBe(true);
    expect(r.hub.requests.filter((url) => url === WEIGHTS)).toHaveLength(1);
  });

  it('ends without a model or an error after a Cancel', async () => {
    const r = rig();
    let started: Promise<void> | undefined;
    await halfway(r, () => { started = r.start(); });
    r.cancel();
    await expect(started).resolves.toBeUndefined();
    expect(r.engine.load).not.toHaveBeenCalled();
    expect(r.voice.getState()).toMatchObject({ loaded: false, download: 'idle', error: null });
  });

  it('finishes the download but starts nothing after the player left the game', async () => {
    const r = rig();
    let started: Promise<void> | undefined;
    await halfway(r, () => { started = r.start(); });
    r.game.abort();
    r.hub.hold.clear();
    await started;
    expect(r.item().phase).toBe('ready');
    expect(r.engine.load).not.toHaveBeenCalled();
  });

  it('starts in the next game after the player left one during the download', async () => {
    const r = rig();
    let first: Promise<void> | undefined;
    await halfway(r, () => { first = r.start(); });
    r.game.abort();
    const next = r.voice.start(r.engine, new AbortController().signal);
    r.hub.hold.clear();
    await Promise.all([first, next]);
    expect(r.engine.load).toHaveBeenCalledOnce();
    expect(r.voice.getState().loaded).toBe(true);
  });

  it('frees a model that finished starting after the player left', async () => {
    const r = await downloaded();
    let finish = () => {};
    r.engine.load.mockImplementation(() => new Promise((resolve) => { finish = () => resolve(r.model); }));
    const started = r.start();
    await r.until(() => expect(r.engine.load).toHaveBeenCalled());
    r.game.abort();
    finish();
    await started;
    expect(r.model.dispose).toHaveBeenCalledOnce();
    expect(r.voice.getState().loaded).toBe(false);
  });

  it('rejects when the model itself does not start, and keeps the row ready', async () => {
    const r = await downloaded();
    r.engine.load.mockRejectedValue(new Error('WebGPU device lost'));
    await expect(r.start()).rejects.toThrow('WebGPU device lost');
    expect(r.item()).toMatchObject({ phase: 'ready', error: null });
  });

  describe('offline', () => {
    function offline(officialFiles = OFFICIAL_FILE_URLS) {
      const r = rig();
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      r.caches.seed(MODEL_CACHE_NAME, officialFiles, 10);
      r.hub.offline = true;
      return r;
    }

    it('starts the official model of an earlier build, and the row never shows a failure', async () => {
      const r = offline();
      const seen = r.seen();
      await r.start();
      expect(r.engine.loadOfficial).toHaveBeenCalledOnce();
      expect(r.voice.getState().loaded).toBe(true);
      expect(r.item()).toMatchObject({ phase: 'absent', error: null });
      expect([...seen]).not.toContain('failed');
      expect(r.caches.urls()).toEqual(OFFICIAL_FILE_URLS);
    });

    it('shows the failed download when the official model does not start either', async () => {
      const r = offline();
      r.engine.loadOfficial.mockRejectedValue(new Error('WebGPU device lost'));
      await expect(r.start()).resolves.toBeUndefined();
      expect(r.item()).toMatchObject({ phase: 'failed', error: 'Failed to fetch' });
    });

    it('shows the failure when an official file is missing', async () => {
      const r = offline(OFFICIAL_FILE_URLS.slice(1));
      await r.start();
      expect(r.engine.loadOfficial).not.toHaveBeenCalled();
      expect(r.item()).toMatchObject({ phase: 'failed', error: 'Failed to fetch' });
    });

    it('shows the failure of a download from the list', async () => {
      const r = offline();
      r.download();
      await r.phase('failed');
    });

    it('shows the failure of a download from the list that a window joined, and starts the official model', async () => {
      const r = offline();
      r.hub.offline = false;
      await halfway(r);
      const started = r.start();
      await quiet(); // the window joins the download
      r.hub.drop.add(WEIGHTS);
      await started;
      expect(r.voice.getState().loaded).toBe(true);
      expect(r.item()).toMatchObject({ phase: 'failed', error: 'network error' });
    });

    it('shows the failure of a download whose window left the game', async () => {
      const r = offline();
      r.hub.offline = false;
      let started: Promise<void> | undefined;
      await halfway(r, () => { started = r.start(); });
      r.game.abort();
      r.hub.drop.add(WEIGHTS);
      await started;
      expect(r.engine.loadOfficial).not.toHaveBeenCalled();
      expect(r.item()).toMatchObject({ phase: 'failed', error: 'network error' });
    });
  });
});

describe('a loaded model', () => {
  const audio: SpeechAudio = { audio: new Float32Array([0.5]), sampling_rate: 24000 };

  it('speaks, and passes a failed sentence on', async () => {
    const r = await speaking();
    const first = r.voice.generate('One', { voice: 'af_heart', speed: 1 });
    r.speech[0].finish(audio);
    await expect(first).resolves.toBe(audio);
    const second = r.voice.generate('Two', { voice: 'af_heart', speed: 1 });
    r.speech[1].fail(new Error('Too long'));
    await expect(second).rejects.toThrow('Too long');
  });

  it('stops a generation at once on Delete, frees the model after it, and then removes the files', async () => {
    const r = await speaking();
    const sentence = r.voice.generate('One', { voice: 'af_heart', speed: 1 });
    const removed = r.remove();
    await expect(sentence).resolves.toBeNull();
    await expect(r.voice.generate('Two', { voice: 'af_heart', speed: 1 })).resolves.toBeNull();
    await quiet();
    // The model still computes the first sentence.
    expect(r.model.dispose).not.toHaveBeenCalled();
    expect(r.caches.urls()).toEqual(MODEL);
    r.speech[0].finish(audio);
    await removed;
    expect(r.model.dispose).toHaveBeenCalledOnce();
    expect(r.voice.getState().loaded).toBe(false);
    expect(r.caches.urls()).toEqual([]);
  });

  it('downloads again at the next use after Delete', async () => {
    const r = await speaking();
    await r.remove();
    r.hub.requests = [];
    await r.start();
    expect(r.hub.requests).toEqual(expect.arrayContaining([...MODEL, VOICE]));
    expect(r.voice.getState().loaded).toBe(true);
  });

  it('drops a model that is still starting on Delete', async () => {
    const r = await downloaded();
    let finish = () => {};
    r.engine.load.mockImplementation(() => new Promise((resolve) => { finish = () => resolve(r.model); }));
    const started = r.start();
    await r.until(() => expect(r.engine.load).toHaveBeenCalled());
    const removed = r.remove();
    finish();
    await Promise.all([started, removed]);
    expect(r.model.dispose).toHaveBeenCalledOnce();
    expect(r.voice.getState().loaded).toBe(false);
    expect(r.caches.urls()).toEqual([]);
  });

  it('holds a start during a Delete until the files are gone', async () => {
    const r = await speaking();
    void r.voice.generate('One', { voice: 'af_heart', speed: 1 });
    const removed = r.remove();
    const started = r.start();
    r.speech[0].finish(audio);
    await Promise.all([removed, started]);
    expect(r.voice.getState().loaded).toBe(true);
    expect(r.caches.urls()).toEqual(MODEL);
  });

  it('keeps the files on Unload and can start again', async () => {
    const r = await speaking();
    await r.voice.unload();
    expect(r.voice.getState().loaded).toBe(false);
    expect(r.item().phase).toBe('ready');
    await r.start();
    expect(r.voice.getState().loaded).toBe(true);
  });
});
