import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { waitSoon } from '@/test/waitSoon';
import { EMBEDDING_MODEL_BYTES, EMBEDDING_MODEL_URLS } from '@/lib/embeddingModelFiles';
import { embeddingModelNeeds, needsEmbeddingModel, type EmbeddingModelSettings } from '@/lib/embeddingModelNeeds';
import { embeddingModelState, subscribeEmbeddingModelState } from '@/lib/embeddingModelState';
import {
  embedTexts, isEmbeddingModelReady, loadEmbeddingModel, openCachedEmbeddingModel,
} from '@/lib/embeddingWorkerClient';
import { RETIRED_MODEL_URLS } from '@/lib/retiredEmbeddingModel';
import { createDownloads } from './downloads';
import { semanticModelDownload } from './semanticModelDownload';

const OFF: EmbeddingModelSettings = {
  memoryDigests: true, limitMemories: true, memoryLimit: 20, memoryPriority: 0, sceneRecall: false, semanticLore: false,
  thinkingMode: 'staged', characterDiaries: true, limitDiaryEntries: true, diaryEntryLimit: 10, diaryPriority: 0,
};
const VOICE = 'https://huggingface.co/JakeJamesDev/Kokoro/resolve/abc/onnx/model.onnx';
/** The bytes of one file in the fake cache. */
const FILE = 4;
const ALL = EMBEDDING_MODEL_URLS.length * FILE;

let device: FakeEmbeddingDevice;
beforeEach(() => { device = stubEmbeddingDevice(); });
afterEach(async () => {
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

const until = (check: () => void) => waitSoon(check);
const loads = (count: number) => until(() => expect(device.loads()).toBe(count));
/** Gives what must not happen the time to happen. */
const quiet = () => new Promise((resolve) => { setTimeout(resolve, 30); });

/** The real module, adapter and client, over a fake worker and cache. */
function session(stored: Partial<EmbeddingModelSettings> = {}, searchOn = false) {
  let settings = { ...OFF, ...stored };
  let search = searchOn;
  /** The help window's own question. An answer keeps a later download from turning its search on. */
  let answered = searchOn;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  const module = createDownloads([semanticModelDownload({
    settings: {
      get: () => settings,
      change: (values) => { settings = { ...settings, ...values }; tell(); },
      subscribe: (listener) => { listeners.add(listener); },
    },
    search: {
      isOn: () => search,
      turnOff: () => { search = false; answered = true; tell(); },
      remember: () => {
        const before = { search, answered };
        return () => { ({ search, answered } = before); tell(); };
      },
      subscribe: (listener) => { listeners.add(listener); },
    },
  })]);
  const item = () => module.getItems()[0];
  return {
    module, item,
    settings: () => settings,
    search: () => search,
    answered: () => answered,
    remember: () => module.remember('semanticModel'),
    phase: (name: string) => until(() => expect(item().phase).toBe(name)),
    download: () => module.download('semanticModel'),
    cancel: () => module.cancel('semanticModel'),
    remove: () => module.remove('semanticModel'),
    /** The game's own start, as a session makes it. */
    play: () => { void loadEmbeddingModel('game').catch(() => {}); },
    help: () => loadEmbeddingModel('help').catch(() => {}),
    look: async () => { module.refresh(); await quiet(); },
  };
}

const EVERY_SETTING = { memoryPriority: 0.5, sceneRecall: true, semanticLore: true, diaryPriority: 0.5 };
const EVERY_NAME = ['Memory Priority', 'Scene Recall', 'Semantic Lore', 'Diary Priority', 'Semantic Search'];

describe('Download in the list', () => {
  it.each([
    ['an update when files of the earlier model are here', [RETIRED_MODEL_URLS[0]], true],
    ['a first download beside another model', [VOICE], false],
  ])('is %s', async (_name, cached, updates) => {
    device.cached = [...cached];
    const s = session();
    s.download();
    await loads(1);
    await quiet();
    expect(s.item()).toMatchObject({ phase: 'downloading', updates });
    device.finish();
    await s.phase('ready');
  });

  it('gets the model, changes no setting and keeps no model in memory', async () => {
    const s = session();
    const before = s.settings();
    await s.look();
    expect(s.item()).toMatchObject({ phase: 'absent', storedBytes: 0, canDownload: true, size: { bytes: EMBEDDING_MODEL_BYTES, where: 'download' } });
    s.download();
    await loads(1);
    expect(s.item()).toMatchObject({ phase: 'downloading', progress: null });
    device.finish();
    await s.phase('ready');
    await until(() => expect(isEmbeddingModelReady()).toBe(false));
    await quiet();
    expect(s.item()).toMatchObject({ phase: 'ready', finished: true, usedBy: [], storedBytes: ALL, size: { bytes: ALL, where: 'device' } });
    expect(s.settings()).toBe(before);
    expect(s.search()).toBe(false);
  });

  it('keeps the model in memory for a game that joined the download', async () => {
    const s = session({ semanticLore: true });
    s.download();
    await loads(1);
    s.play();
    device.finish();
    await s.phase('ready');
    await quiet();
    expect(isEmbeddingModelReady()).toBe(true);
    expect(device.loads()).toBe(1);
  });

  it('counts its progress against the full size, whatever the files announced so far', async () => {
    const s = session();
    s.download();
    await loads(1);
    device.report(1000, 1000, 'tokenizer.json');
    expect(s.item().progress).toEqual({ loaded: 1000, total: EMBEDDING_MODEL_BYTES });
    device.report(EMBEDDING_MODEL_BYTES, EMBEDDING_MODEL_BYTES, 'model.onnx');
    expect(s.item().progress).toEqual({ loaded: EMBEDDING_MODEL_BYTES, total: EMBEDDING_MODEL_BYTES });
    device.finish();
    await s.phase('ready');
  });
});

describe('a download that starts by itself', () => {
  it('shows in the list and in the circle, also when the list was made after it started', async () => {
    const first = session({ semanticLore: true });
    first.play();
    await first.phase('downloading');
    const late = session({ semanticLore: true });
    for (const { item, module } of [first, late]) {
      expect(item().phase).toBe('downloading');
      expect(module.getActivity()).toMatchObject({ shown: true, downloading: true });
    }
    device.finish();
    await late.phase('ready');
    expect(late.module.getActivity().shown).toBe(false);
  });

  it('shows nothing while a model on the device opens', async () => {
    device = stubEmbeddingDevice({ cached: true });
    const s = session({ semanticLore: true });
    const seen = new Set<boolean>();
    s.module.subscribe(() => seen.add(s.module.getActivity().shown));
    s.play();
    await s.phase('ready');
    await quiet();
    expect([...seen]).toEqual([false]);
  });
});

describe('Delete', () => {
  const held = async (stored: Partial<EmbeddingModelSettings>, searchOn = false) => {
    device = stubEmbeddingDevice({ cached: true });
    device.cached.push(VOICE);
    const s = session(stored, searchOn);
    s.play();
    await s.phase('ready');
    await until(() => expect(isEmbeddingModelReady()).toBe(true));
    return s;
  };

  it('names the active uses and no other', async () => {
    expect((await held(EVERY_SETTING, true)).item().usedBy).toEqual(EVERY_NAME);
    expect(session({ ...EVERY_SETTING, memoryDigests: false, semanticLore: false }).item().usedBy).toEqual(['Diary Priority']);
    expect(session().item().usedBy).toEqual([]);
  });

  it('turns every named use off, frees the model and leaves the voice model, and nothing needs a download after it', async () => {
    const s = await held(EVERY_SETTING, true);
    await openCachedEmbeddingModel('recall');
    await loadEmbeddingModel('testBench');
    await s.remove();
    expect(s.settings()).toMatchObject({ memoryPriority: 0, sceneRecall: false, semanticLore: false, diaryPriority: 0 });
    expect(s.search()).toBe(false);
    expect(needsEmbeddingModel(embeddingModelNeeds(s.settings()))).toBe(false);
    expect(isEmbeddingModelReady()).toBe(false);
    expect(device.cached).toEqual([VOICE]);
    expect(s.item()).toMatchObject({ phase: 'absent', storedBytes: 0, usedBy: [], error: null, finished: false });
    // The drainer and a turn in progress ask for vectors, and the recall Tool opens what is there.
    await expect(embedTexts(['late'], 'document')).rejects.toThrow();
    expect(await openCachedEmbeddingModel('recall')).toBe(false);
    await quiet();
    expect(device.loads()).toBe(1);
  });

  it.each([
    ['just before the files went', true],
    ['while they went', false],
  ])('opens nothing for a Tool that looked into the cache %s', async (_, first) => {
    device = stubEmbeddingDevice({ cached: true });
    const s = session();
    const early = first ? openCachedEmbeddingModel('recall') : null;
    const removal = s.remove();
    expect(await (early ?? openCachedEmbeddingModel('recall'))).toBe(false);
    await removal;
    await quiet();
    expect(device.loads()).toBe(0);
    expect(s.item().phase).toBe('absent');
  });

  it('lets a setting that goes on right after it download the model again', async () => {
    const s = await held({ semanticLore: true });
    const removal = s.remove();
    const again = loadEmbeddingModel('game', 'semanticLore');
    await removal;
    await loads(2);
    expect(embeddingModelState()).toMatchObject({ downloading: true, rows: ['semanticLore'] });
    device.finish();
    await again;
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('counts and removes the files of the earlier model too', async () => {
    device.cached = [...RETIRED_MODEL_URLS, VOICE];
    const s = session();
    await s.look();
    expect(s.item()).toMatchObject({ phase: 'absent', storedBytes: RETIRED_MODEL_URLS.length * FILE });
    await s.remove();
    expect(device.cached).toEqual([VOICE]);
    expect(s.item().storedBytes).toBe(0);
  });

  it('counts no file of the earlier model after the new one has replaced it', async () => {
    device.cached = [...RETIRED_MODEL_URLS];
    // The removal takes longer than the row's look at the device.
    const open = device.openCache as (name: string) => Promise<Cache>;
    vi.stubGlobal('caches', {
      open: async (name: string) => {
        const cache = await open(name);
        return { ...cache, delete: async (url: string) => { await quiet(); return cache.delete(url); } };
      },
    });
    const s = session();
    s.download();
    await loads(1);
    device.finish();
    await s.phase('ready');
    await until(() => expect(s.item().storedBytes).toBe(ALL));
  });

  it('stops a download and turns off a Semantic Search that waits for it', async () => {
    device.cached = [EMBEDDING_MODEL_URLS[1]];
    const s = session();
    const help = s.help();
    await loads(1);
    await until(() => expect(s.item()).toMatchObject({ phase: 'downloading', storedBytes: FILE, usedBy: ['Semantic Search'] }));
    await s.remove();
    await help;
    expect(device.cached).toEqual([]);
    expect(s.item().phase).toBe('absent');
  });

  it('shows no failure when it comes as a download that the browser could not store ends', async () => {
    device.cached = [EMBEDDING_MODEL_URLS[1]];
    device.keepsNothing = true;
    const s = session();
    s.download();
    await loads(1);
    let removed: Promise<void> | undefined;
    const stop = subscribeEmbeddingModelState(() => {
      if (embeddingModelState().ready) removed ??= s.remove();
    });
    device.finish();
    await until(() => expect(removed).toBeDefined());
    stop();
    await removed;
    await quiet();
    expect(s.item()).toMatchObject({ phase: 'absent', error: null });
  });

  it('reports files that could not go, with the settings off and the true state in the row', async () => {
    const s = await held({ semanticLore: true });
    const open = device.openCache as (name: string) => Promise<Cache>;
    vi.stubGlobal('caches', { open: async (name: string) => ({ ...await open(name), delete: async () => { throw new Error('The cache is busy'); } }) });
    await expect(s.remove()).rejects.toThrow('The cache is busy');
    expect(s.settings().semanticLore).toBe(false);
    expect(s.item()).toMatchObject({ phase: 'ready', storedBytes: ALL });
    // The failed removal does not block a later load.
    await loadEmbeddingModel('game');
    expect(isEmbeddingModelReady()).toBe(true);
  });
});

describe('Cancel', () => {
  it.each([
    ['the game', { game: true, help: false }],
    ['the help window', { game: false, help: true }],
    ['both', { game: true, help: true }],
    ['only the list', { game: false, help: false }],
  ])('stops the download and turns off every active use, whoever started it: %s', async (_, waits) => {
    const s = session(EVERY_SETTING, true);
    device.cached = [EMBEDDING_MODEL_URLS[1], RETIRED_MODEL_URLS[0], VOICE];
    s.download();
    if (waits.game) s.play();
    if (waits.help) void s.help();
    await loads(1);
    expect(s.item().phase).toBe('downloading');
    s.cancel();
    await s.phase('absent');
    expect(needsEmbeddingModel(embeddingModelNeeds(s.settings()))).toBe(false);
    expect(s.search()).toBe(false);
    expect(s.item().usedBy).toEqual([]);
    await until(() => expect(device.cached).toEqual([RETIRED_MODEL_URLS[0], VOICE]));
    expect(embeddingModelState()).toMatchObject({ ready: false, downloading: false, error: null });
    expect(s.module.getActivity().shown).toBe(false);
    await quiet();
    expect(device.loads()).toBe(1);
  });

  it('answers the help window’s question, also when no setting used the download', async () => {
    const s = session();
    s.download();
    await loads(1);
    expect(s.answered()).toBe(false);
    s.cancel();
    await s.phase('absent');
    expect(s.answered()).toBe(true);
  });

  it('lets a Download right after it run to its end', async () => {
    const s = session();
    s.download();
    await loads(1);
    // The second click comes while the stopped worker still ends.
    let clicked = false;
    const stop = s.module.subscribe(() => {
      if (clicked || s.item().phase !== 'absent') return;
      clicked = true;
      s.download();
    });
    s.cancel();
    await loads(2);
    stop();
    await quiet();
    expect(s.item().phase).toBe('downloading');
    device.finish();
    await s.phase('ready');
    await until(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('does nothing to a download that just failed', async () => {
    const s = session({ semanticLore: true });
    s.play();
    await loads(1);
    let phase = '';
    // The click comes with the error, while the row still looks at the device.
    const stop = subscribeEmbeddingModelState(() => {
      if (embeddingModelState().error === null || phase) return;
      phase = s.item().phase;
      s.cancel();
    });
    device.fail('HTTP 503');
    await until(() => expect(phase).toBe('downloading'));
    stop();
    await s.phase('failed');
    expect(s.settings().semanticLore).toBe(true);
  });

  it('does nothing to a download that just ended', async () => {
    const s = session({ semanticLore: true });
    s.play();
    await loads(1);
    let phase = '';
    // The click comes as the model gets ready, while the row still looks at the device.
    const stop = subscribeEmbeddingModelState(() => {
      if (!embeddingModelState().ready || phase) return;
      phase = s.item().phase;
      s.cancel();
    });
    device.finish();
    await until(() => expect(phase).toBe('downloading'));
    stop();
    await s.phase('ready');
    await quiet();
    expect(s.settings().semanticLore).toBe(true);
    expect(isEmbeddingModelReady()).toBe(true);
    expect(device.cached).toEqual(EMBEDDING_MODEL_URLS);
  });
});

describe('what turns the uses on again', () => {
  it('gives back the values and the open question that Delete changed, and nothing that was off', async () => {
    const s = session({ memoryPriority: 0.25, diaryPriority: 0.75 });
    const before = s.settings();
    const restore = s.remember();
    await s.remove();
    expect(s.settings()).toMatchObject({ memoryPriority: 0, diaryPriority: 0 });
    expect(s.answered()).toBe(true);
    restore();
    expect(s.settings()).toEqual(before);
    expect(s.answered()).toBe(false);
  });

  it('gives back Semantic Search when it was the only use', async () => {
    const s = session({}, true);
    const restore = s.remember();
    await s.remove();
    restore();
    expect(s.item().usedBy).toEqual(['Semantic Search']);
  });

  it('turns on Memory Priority and Semantic Lore at their defaults when nothing was on', () => {
    const s = session();
    s.remember()();
    expect(s.settings()).toMatchObject({ memoryPriority: 0.5, semanticLore: true, sceneRecall: false, diaryPriority: 0 });
    expect(s.search()).toBe(false);
  });
});

it('looks at the device again on request, also after the browser cleared its cache', async () => {
  device = stubEmbeddingDevice({ cached: true });
  const s = session();
  expect((await s.module.look('semanticModel'))?.phase).toBe('ready');
  device.cached = [];
  expect((await s.module.look('semanticModel'))?.phase).toBe('absent');
  expect(device.loads()).toBe(0);
});

describe('a failed download', () => {
  it('leaves the settings on and shows the error, and Retry starts one new download', async () => {
    const s = session({ semanticLore: true }, true);
    s.play();
    await loads(1);
    device.fail('network down');
    await s.phase('failed');
    expect(s.item().error).toBe('network down');
    expect(s.module.getActivity()).toMatchObject({ shown: true, failed: true });
    expect(s.settings().semanticLore).toBe(true);
    s.download();
    await loads(2);
    await quiet();
    expect(device.loads()).toBe(2);
  });

  it('leaves a Semantic Search off whose first download failed, also after the list got the model', async () => {
    const s = session();
    const help = s.help();
    await loads(1);
    device.fail('network down');
    await help;
    await s.phase('failed');
    expect(s.item().usedBy).toEqual([]);
    s.download();
    await loads(2);
    expect(s.item().usedBy).toEqual([]);
    device.finish();
    await s.phase('ready');
    expect(s.search()).toBe(false);
    await until(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('shows a model whose files are all here but do not start as on this device', async () => {
    device = stubEmbeddingDevice({ cached: true });
    device.holdLoads = true;
    const s = session({ semanticLore: true });
    const shown = new Set<string>();
    s.module.subscribe(() => shown.add(s.item().phase));
    s.play();
    await loads(1);
    device.fail('bad file');
    await s.phase('ready');
    await quiet();
    expect(shown).not.toContain('failed');
    expect(s.item()).toMatchObject({ error: null, storedBytes: ALL });
    expect(s.module.getActivity().shown).toBe(false);
    expect(embeddingModelState().error).toBe('bad file');
  });

  it('goes with Delete', async () => {
    device.cached = [EMBEDDING_MODEL_URLS[1]];
    const s = session({ semanticLore: true });
    s.play();
    await loads(1);
    device.fail('network down');
    await s.phase('failed');
    await s.remove();
    expect(s.item()).toMatchObject({ phase: 'absent', error: null, storedBytes: 0 });
    expect(embeddingModelState().error).toBeNull();
  });
});

describe('a browser that keeps no files', () => {
  beforeEach(() => { device.keepsNothing = true; });
  const REASON = 'Could not store the files on this device';

  it('fails a download that the list started, and Retry stores the files', async () => {
    const s = session();
    s.download();
    await loads(1);
    device.finish();
    await s.phase('failed');
    expect(s.item().error).toBe(REASON);
    await until(() => expect(isEmbeddingModelReady()).toBe(false));
    await quiet();
    expect(s.item().phase).toBe('failed');
    device.keepsNothing = false;
    s.download();
    await loads(2);
    device.finish();
    await s.phase('ready');
  });

  it('shows no failure for a download that the game started, whose model runs from memory', async () => {
    const s = session({ semanticLore: true });
    s.play();
    await loads(1);
    device.finish();
    await s.phase('absent');
    await quiet();
    expect(s.item()).toMatchObject({ phase: 'absent', error: null });
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('turns off what used the model from memory when Cancel stops the Download that stores it', async () => {
    const s = session({ semanticLore: true }, true);
    s.play();
    void s.help();
    await loads(1);
    device.finish();
    await until(() => expect(isEmbeddingModelReady()).toBe(true));
    await s.phase('absent');
    s.download();
    await loads(2);
    s.cancel();
    await s.phase('absent');
    expect(s.settings().semanticLore).toBe(false);
    expect(s.search()).toBe(false);
  });

  it('fails the list’s request that joined the game’s download, and Retry gets the files while the game runs the model', async () => {
    const s = session({ semanticLore: true });
    s.play();
    s.download();
    await loads(1);
    device.finish();
    await s.phase('failed');
    expect(s.item().error).toBe(REASON);
    expect(isEmbeddingModelReady()).toBe(true);

    device.keepsNothing = false;
    s.download();
    await loads(2);
    device.finish();
    await s.phase('ready');
    await quiet();
    expect(isEmbeddingModelReady()).toBe(true);
    expect(s.settings().semanticLore).toBe(true);
  });
});
