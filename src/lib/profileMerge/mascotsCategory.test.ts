// Node environment on purpose: jsdom's Blob does not survive fake-indexeddb's clone, Node's does.
// Must load before the services: their singletons open IndexedDB.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearMascotImages, getMascotImage, listMascotImageIds, putMascotImage } from '@/lib/formaquestion/mascotImageStore';
import { defaultMascotRig, type MascotImageRef, type MascotRig } from '@/lib/formaquestion/mascot';
import { supporterMascotId, type MascotPreset } from '@/lib/formaquestion/mascotPresets';
import { DEFAULT_HELP_SETTINGS, helpSettingsCodec } from '@/lib/formaquestion/helpSettings';
import { currentCustomMascots, currentHelpSettings } from '@/components/formaquestion/useHelpSettings';
import { PLAYER_STORES } from '../../../electron/playerStores.cjs';
import { applyMerge, planIsEmpty, planMerge, snapshotsOf, type CategoryPlan } from './engine';
import { mergeCategories } from './categories';
import { MERGE_KEYS } from './keys';
import type { ProfileMergeBridge } from './bridge';

const SETTINGS_KEY = PLAYER_STORES.mascots.key;

/** The folder's `localStorage`, which node lacks. `full` makes it refuse every write, as a full one does. */
const storage = { full: false, held: new Map<string, string>() };
vi.stubGlobal('localStorage', {
  get length() { return storage.held.size; },
  key: (index: number) => [...storage.held.keys()][index] ?? null,
  getItem: (key: string) => storage.held.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (storage.full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    storage.held.set(key, value);
  },
  removeItem: (key: string) => { storage.held.delete(key); },
});

const stored = (id: string): MascotImageRef => ({ kind: 'stored', id });
const rigWith = (base: MascotImageRef, ...overlays: MascotImageRef[]): MascotRig => ({
  ...defaultMascotRig(),
  base,
  layers: [{ id: 'hi', name: 'Hi', kind: 'state', enabled: true, images: overlays }],
});
const mascot = (id: string, name: string, ...images: string[]): MascotPreset =>
  ({ id, name, rig: rigWith(stored(images[0]), ...images.slice(1).map(stored)) });

const reed = mascot('reed', 'Captain Reed', 'body', 'smile');
const marsh = mascot('marsh', 'Marsh', 'hat');
const heron: MascotPreset = {
  id: supporterMascotId('listing-1'), name: 'Gilded Heron',
  supporter: { listingId: 'listing-1', revision: 1, accountId: 'account-1' },
  rig: rigWith(stored('heron-body')),
};

const settingsText = (mascots: MascotPreset[], activeId = 'default') =>
  helpSettingsCodec.serialize({ ...DEFAULT_HELP_SETTINGS, mascotPresets: { activeId, mascots } });
const storeFolderSettings = (mascots: MascotPreset[], activeId?: string) => storage.held.set(SETTINGS_KEY, settingsText(mascots, activeId));

/** An AppData profile: its help settings and its Mascot images, each image holding the text `theirs-<id>`. */
function appData(mascots: MascotPreset[] | null, images: string[], activeId?: string): ProfileMergeBridge {
  const settings: Record<string, string> = mascots ? { [SETTINGS_KEY]: settingsText(mascots, activeId) } : {};
  return {
    offer: async () => ({ merged: [] }),
    summaries: async (keys) => Object.fromEntries(keys.map((key) => [
      key, key === PLAYER_STORES.mascotImages.mergeKey ? images.map((id) => ({ id, size: 6 })) : [],
    ])),
    record: async (_key, id) => (images.includes(id)
      ? { id, blob: { __blob: true, type: 'image/webp', base64: btoa(`theirs-${id}`) } }
      : null),
    settings: async () => settings,
    modelFolder: async () => ({ source: {}, target: {} }),
    fillModelFolder: async () => {},
    models: async () => ({ source: [], target: [] }),
    moveModel: async () => {},
    restart: async () => {},
    later: async () => {},
    mark: async () => true,
  };
}

/** Plan and apply the named categories of the whole merge. */
async function merge(bridge: ProfileMergeBridge, keys: string[] = [MERGE_KEYS.mascots]) {
  const categories = mergeCategories(bridge, 1).filter((category) => keys.includes(category.key));
  const { source, target } = await snapshotsOf(categories);
  const plans = planMerge(categories, source, target);
  const results = await applyMerge(plans, categories);
  return { plans, results };
}

const planOf = (plans: CategoryPlan[]) => plans.find((plan) => plan.key === MERGE_KEYS.mascots)!;
const ids = (items: { id: string }[]) => items.map((item) => item.id).sort();
const imageText = async (id: string) => (await getMascotImage(id))?.text();
const put = (id: string) => putMascotImage(id, new Blob([`mine-${id}`], { type: 'image/webp' }));

beforeEach(async () => {
  storage.full = false;
  storage.held.clear();
  await clearMascotImages();
});

describe('the Mascots merge category', () => {
  it('brings a Mascot the folder lacks with all its images, and leaves an unused image behind', async () => {
    const { plans, results } = await merge(appData([reed], ['body', 'smile', 'stray']));

    expect(ids(planOf(plans).add)).toEqual(['reed']);
    expect(currentCustomMascots().map((m) => m.name)).toEqual(['Captain Reed']);
    expect(await imageText('body')).toBe('theirs-body');
    expect(await imageText('smile')).toBe('theirs-smile');
    expect((await listMascotImageIds()).sort()).toEqual(['body', 'smile']);
    expect(results[0]).toMatchObject({ added: 1, kept: 0, skipped: [] });
  });

  it('keeps the folder version of a Mascot on both sides, and copies only the image it lacks', async () => {
    storeFolderSettings([{ ...reed, name: 'Reed of the folder' }, marsh]);
    await put('body');
    await put('hat');
    const theirs = [{ ...reed, name: 'Reed of AppData' }, marsh];

    const { plans, results } = await merge(appData(theirs, ['body', 'smile', 'hat']));

    expect(ids(planOf(plans).add)).toEqual(['reed']);
    expect(ids(planOf(plans).keep)).toEqual(['marsh']);
    expect(results[0]).toMatchObject({ added: 1, kept: 1 });
    expect(currentCustomMascots().map((m) => m.name)).toEqual(['Reed of the folder', 'Marsh']);
    expect(await imageText('body')).toBe('mine-body');
    expect(await imageText('smile')).toBe('theirs-smile');
  });

  it('keeps a Mascot whose missing image AppData lacks too', async () => {
    storeFolderSettings([reed]);
    await put('body');

    const { plans } = await merge(appData([reed], ['body']));

    expect(planOf(plans).add).toEqual([]);
    expect(ids(planOf(plans).keep)).toEqual(['reed']);
    expect(planIsEmpty(plans)).toBe(true);
  });

  it('skips a Supporter Mascot and does not count it', async () => {
    const { plans } = await merge(appData([heron], ['heron-body']));

    const plan = planOf(plans);
    expect([...plan.add, ...plan.replace, ...plan.keep]).toEqual([]);
    expect(currentCustomMascots()).toEqual([]);
    expect(await listMascotImageIds()).toEqual([]);
  });

  it('lists each Mascot once, with its images, after the settings category copied the help settings', async () => {
    const { results } = await merge(appData([reed, marsh], ['body', 'smile', 'hat'], 'marsh'), [MERGE_KEYS.settings, MERGE_KEYS.mascots]);

    expect(results.map((r) => r.key)).toEqual([MERGE_KEYS.settings, MERGE_KEYS.mascots]);
    expect(results[1]).toMatchObject({ added: 2, skipped: [] });
    expect(currentCustomMascots().map((m) => m.id)).toEqual(['reed', 'marsh']);
    expect((await listMascotImageIds()).sort()).toEqual(['body', 'hat', 'smile']);
  });

  it('does not change the active Mascot of a folder that has help settings', async () => {
    storeFolderSettings([marsh], 'marsh');

    await merge(appData([reed], ['body', 'smile'], 'reed'), [MERGE_KEYS.settings, MERGE_KEYS.mascots]);

    expect(currentHelpSettings().mascotPresets.activeId).toBe('marsh');
    expect(currentCustomMascots().map((m) => m.id)).toEqual(['marsh', 'reed']);
  });

  it('skips a Mascot with the reason when storage refuses the list, and goes on', async () => {
    storage.full = true;

    const { results } = await merge(appData([reed, marsh], ['body', 'smile', 'hat']));

    expect(results[0].added).toBe(0);
    expect(results[0].skipped).toEqual(expect.arrayContaining([
      { label: 'Captain Reed', reason: 'The quota has been exceeded.' },
      { label: 'Marsh', reason: 'The quota has been exceeded.' },
    ]));
    expect(currentCustomMascots()).toEqual([]);
  });

  it('lists no Mascot whose image the AppData profile can no longer send', async () => {
    const bridge = appData([reed], ['body', 'smile']);
    const send = bridge.record;
    bridge.record = async (key, id) => (id === 'smile' ? null : send(key, id));

    const { results } = await merge(bridge);

    expect(results[0]).toMatchObject({ added: 0, skipped: [{ label: 'Captain Reed' }] });
    expect(currentCustomMascots()).toEqual([]);
  });

  it('lists no Mascot whose image write aborts at commit', async () => {
    const write = IDBObjectStore.prototype.put;
    // A full disk: the request succeeds, then the transaction aborts.
    const full = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      const request = write.apply(this, args);
      request.addEventListener('success', () => this.transaction.abort());
      return request;
    });
    try {
      const { results } = await merge(appData([reed], ['body', 'smile']));

      expect(results[0]).toMatchObject({ added: 0, skipped: [{ label: 'Captain Reed' }] });
      expect(currentCustomMascots()).toEqual([]);
      expect(await listMascotImageIds()).toEqual([]);
    } finally {
      full.mockRestore();
    }
  });

  /** Every image stored with the type `image/lost` reads as a row whose file is gone. */
  async function withLostFiles(run: () => Promise<void>) {
    const slice = Blob.prototype.slice;
    const gone = vi.spyOn(Blob.prototype, 'slice').mockImplementation(function (this: Blob, ...args) {
      const part = slice.apply(this, args);
      if (this.type === 'image/lost') part.arrayBuffer = () => Promise.reject(new DOMException('gone', 'NotReadableError'));
      return part;
    });
    try {
      await run();
    } finally {
      gone.mockRestore();
    }
  }

  it('counts an image row that outlived its file as missing, and rewrites only that image', async () => {
    storeFolderSettings([reed]);
    await putMascotImage('body', new Blob(['dead'], { type: 'image/lost' }));
    await put('smile');

    await withLostFiles(async () => {
      const { plans, results } = await merge(appData([reed], ['body', 'smile']));

      expect(ids(planOf(plans).add)).toEqual(['reed']);
      expect(results[0]).toMatchObject({ added: 1, skipped: [] });
    });
    expect(await imageText('body')).toBe('theirs-body');
    expect(await imageText('smile')).toBe('mine-smile');
  });

  it('skips a Mascot whose AppData image cannot be read either, and goes on', async () => {
    const bridge = appData([reed, marsh], ['body', 'smile', 'hat']);
    const send = bridge.record;
    // The reader sends a file it cannot read as null.
    bridge.record = async (key, id) => (id === 'smile' ? { id, blob: null } : send(key, id));

    const { results } = await merge(bridge);

    expect(results[0]).toMatchObject({ added: 1, skipped: [{ label: 'Captain Reed' }] });
    expect(currentCustomMascots().map((m) => m.id)).toEqual(['marsh']);
  });

  it('plans nothing from an AppData profile with no help settings or a bad value', async () => {
    const none = await merge(appData(null, ['body']));
    expect(planIsEmpty(none.plans)).toBe(true);

    const bad = appData(null, ['body']);
    bad.settings = async () => ({ [SETTINGS_KEY]: '{not json' });
    expect(planIsEmpty((await merge(bad)).plans)).toBe(true);
  });
});
