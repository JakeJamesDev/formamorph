// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Mock } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { toast } from 'react-toastify';
import { useLibraryDownload, type LibraryRecord } from './useLibraryDownload';
import * as fetchModule from './fetchCatalogContent';
import type { AvatarListingContent, CommunityLink } from '@/types';
import { READABLE_FORMATS } from './contentFormat';
import { LIBRARIES, libraryItemData, type LibraryKind } from './librarySources';
import { libraryRevision, type LinkableContent } from './linkedContent';
import { STORE_TARGETS } from './backupRestore';
import type { IdRecord } from './backupIndex';
import { requestClientUpdate } from '@/components/modals/UpdateRequiredDialog';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import { skipUntil, useMovingClock } from '@/test/fakeClock';

vi.mock('@/components/modals/UpdateRequiredDialog', () => ({ requestClientUpdate: vi.fn() }));

const listing = (id: string, updatedAt = '2026-07-02T00:00:00.000Z') =>
  ({ _id: id, name: 'Mara', updated_at: updatedAt });

/** An Avatar listing's content, which names itself nothing. */
const content = { id: 'author-original-id', vrm: 'data:model/vrm;base64,AA==' } as unknown as AvatarListingContent & { id: string };

type Store = Mock<(...args: [id: string, content: unknown, link: CommunityLink, listingName: string]) => Promise<void>>;

const setup = (records: LibraryRecord[] = [], store: Store = vi.fn()) => {
  const hook = renderHook(() =>
    useLibraryDownload<AvatarListingContent>({ kind: 'model', records, store, refresh: vi.fn() }));
  return { hook, store };
};

beforeEach(() => { useMovingClock(); });
afterEach(() => { vi.useRealTimers(); });

beforeEach(() => {
  vi.spyOn(fetchModule, 'fetchCatalogContent').mockResolvedValue(content);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(requestClientUpdate).mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe('useLibraryDownload record id', () => {
  it('never stores under the downloaded content’s own id', async () => {
    // That id belongs to the author's original, so writing there could replace a local record this flow
    // can't see — the guard only knows copies by sourceId. Worlds mint a per-copy id for the same reason.
    const { hook, store } = setup();

    await act(async () => { hook.result.current.startDownload(listing('L1')); });
    await waitFor(() => expect(store).toHaveBeenCalled());

    const [recordId, stored] = store.mock.calls[0];
    expect(recordId).not.toBe('author-original-id');
    expect(recordId).toMatch(/^downloaded-/);
    expect((stored as { id: string }).id).toBe(recordId); // content id normalized to the record it lives in
  });

  it('reuses the existing copy’s id, so a re-download refreshes in place', async () => {
    const held: LibraryRecord = { id: 'downloaded-existing', name: 'Mara', sourceId: 'L1' };
    const { hook, store } = setup([held]);

    await act(async () => { hook.result.current.startDownload(listing('L1')); });
    await waitFor(() => expect(store).toHaveBeenCalled());

    expect(store.mock.calls[0][0]).toBe('downloaded-existing'); // one copy per listing, not a second
  });

  it('gives two listings that share a content id their own records', async () => {
    const { hook, store } = setup();

    await act(async () => { hook.result.current.startDownload(listing('L1')); });
    await waitFor(() => expect(store).toHaveBeenCalledTimes(1));
    await act(async () => { hook.result.current.startDownload(listing('L2')); });
    await waitFor(() => expect(store).toHaveBeenCalledTimes(2));

    // Both listings publish content with the same author id; they must not collapse into one record.
    expect(store.mock.calls[0][0]).not.toBe(store.mock.calls[1][0]);
  });

  it('stamps the community link on the stored copy', async () => {
    const { hook, store } = setup();

    await act(async () => { hook.result.current.startDownload(listing('L1', '2026-07-09T00:00:00.000Z')); });
    await waitFor(() => expect(store).toHaveBeenCalled());

    expect(store.mock.calls[0][2]).toMatchObject({
      sourceId: 'L1',
      sourceUpdatedAt: '2026-07-09T00:00:00.000Z',
      dirty: false, // a fresh download is unedited — and this clears the flag on a copy you'd edited
    });
  });

  it('passes the listing\'s own name, for a kind whose content names itself nothing', async () => {
    // An Avatar's content is just `{ vrm, license, hash }` — the only name available is the listing's.
    const { hook, store } = setup();

    await act(async () => { hook.result.current.startDownload({ ...listing('L1'), author: { id: 'publisher', username: 'Wren' } }); });
    await waitFor(() => expect(store).toHaveBeenCalled());

    expect(store.mock.calls[0][3]).toBe('Mara');
    expect(store.mock.calls[0][1]).not.toHaveProperty('author');
  });
});

describe('useLibraryDownload guards', () => {
  it('asks before replacing an edited copy', async () => {
    const held: LibraryRecord = { id: 'downloaded-1', name: 'Mara', sourceId: 'L1', dirty: true };
    const { hook, store } = setup([held]);

    await act(async () => { hook.result.current.startDownload(listing('L1')); });

    expect(store).not.toHaveBeenCalled(); // nothing written until the user answers
    expect(hook.result.current.dirtyConfirm).not.toBeNull();
  });

  it('replaces the edited copy once confirmed', async () => {
    const held: LibraryRecord = { id: 'downloaded-1', name: 'Mara', sourceId: 'L1', dirty: true };
    const { hook, store } = setup([held]);

    await act(async () => { hook.result.current.startDownload(listing('L1')); });
    await act(async () => { hook.result.current.confirmDirtyDownload(); });
    await waitFor(() => expect(store).toHaveBeenCalled());

    expect(store.mock.calls[0][0]).toBe('downloaded-1');
  });

  it('does not ask when the held copy is unedited', async () => {
    const held: LibraryRecord = { id: 'downloaded-1', name: 'Mara', sourceId: 'L1', dirty: false };
    const { hook, store } = setup([held]);

    await act(async () => { hook.result.current.startDownload(listing('L1')); });
    await waitFor(() => expect(store).toHaveBeenCalled());

    expect(hook.result.current.dirtyConfirm).toBeNull();
  });

  it('ignores a second click while a download is already running', async () => {
    // Two runs on one listing share a progress key: whichever finishes first deletes it while the other is
    // still streaming, dropping the bar mid-download, and both then write the same record.
    //
    // Asserted on the fetch count, not the store count: a pending fetch is what a second run would
    // duplicate, and it's observable the moment the click lands rather than after any resolution.
    vi.mocked(fetchModule.fetchCatalogContent).mockImplementation(() => new Promise(() => {}));
    const { hook } = setup();

    await act(async () => { hook.result.current.startDownload(listing('L1')); });
    await act(async () => { hook.result.current.startDownload(listing('L1')); }); // double-click

    expect(fetchModule.fetchCatalogContent).toHaveBeenCalledTimes(1);
  });

  it('keeps the first question open when a second one arrives, then asks the second after a pause', async () => {
    const records = ['L1', 'L2'].map((sourceId) => ({ id: `held-${sourceId}`, name: 'Mara', sourceId, dirty: true }));
    const { hook, store } = setup(records);
    vi.useFakeTimers();
    try {
      act(() => {
        hook.result.current.startDownload(listing('L1'));
        hook.result.current.startDownload(listing('L2'));
      });
      expect(hook.result.current.dirtyConfirm?._id).toBe('L1');

      await act(async () => { hook.result.current.confirmDirtyDownload(); });
      // A second click in the same place answers nothing.
      expect(hook.result.current.dirtyConfirm).toBeNull();
      await act(async () => { hook.result.current.confirmDirtyDownload(); });
      expect(store.mock.calls.map((call) => call[0])).toEqual(['held-L1']);

      act(() => { vi.runAllTimers(); });
      expect(hook.result.current.dirtyConfirm?._id).toBe('L2');
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows a different listing to download concurrently', async () => {
    // The guard is per listing, not global — two cards must still download at once.
    vi.mocked(fetchModule.fetchCatalogContent).mockImplementation(() => new Promise(() => {}));
    const { hook } = setup();

    await act(async () => { hook.result.current.startDownload(listing('L1')); });
    await act(async () => { hook.result.current.startDownload(listing('L2')); });

    expect(fetchModule.fetchCatalogContent).toHaveBeenCalledTimes(2);
  });
});

/** Entities and dictionaries download through Library Arrival, here on the real library. */
describe.each(['entity', 'dictionary'] as const)('downloading into the %s library', (kind: LibraryKind) => {
  const published = (text: string, over: object = {}) => ({
    id: 'author-original-id', name: 'Mara',
    ...(kind === 'entity' ? { aiDescription: text } : { entries: [{ id: 'd1', name: 'Tide', key: ['tide'], value: text }] }), ...over,
  } as unknown as LinkableContent);
  const hold = async (text: string, fields: object = {}, data: object = {}) => {
    const target = STORE_TARGETS[kind === 'entity' ? 'entities' : 'dictionaries'];
    const db = await target.open();
    await target.write(db, [{
      id: 'held', name: 'Mara', sourceId: 'L1', downloadedAt: 'T1', dirty: true, editedAt: 'T-edit', ...fields,
      data: { ...published(text), id: 'held', ...data },
    } as IdRecord]);
    db.close();
  };
  const rows = () => LIBRARIES[kind].list();
  const text = async () => {
    const data = await libraryItemData(kind, 'held');
    return data && ('entries' in data ? data.entries[0].value : data.aiDescription);
  };
  const serve = (item: LinkableContent) => vi.mocked(fetchModule.fetchCatalogContent).mockResolvedValue(item);

  const start = (onFetched?: (item: LinkableContent) => Promise<LinkableContent>) => {
    const refresh = vi.fn();
    const hook = renderHook(() => useLibraryDownload({ kind, records: [], refresh, onFetched }));
    act(() => { hook.result.current.startDownload(listing('L1')); });
    return { hook, refresh };
  };

  beforeEach(async () => {
    vi.spyOn(toast, 'success').mockReturnValue('t');
    for (const row of await rows()) {
      await (kind === 'entity' ? EntityStorageService.deleteEntity(row.id) : DictionaryStorageService.deleteDictionary(row.id));
    }
    serve(published('new'));
  });

  it('downloads a listing whose content has a blank name under the listing name', async () => {
    serve(published('new', { name: '' }));
    const { refresh } = start();

    await waitFor(() => expect(refresh).toHaveBeenCalled());

    expect((await rows()).map((row) => row.name)).toEqual(['Mara']);
  });

  it('asks before it fetches, and a yes replaces the copy under a new revision', async () => {
    await hold('mine');
    const { hook, refresh } = start();
    await skipUntil(() => expect(hook.result.current.dirtyConfirm).not.toBeNull());
    expect(fetchModule.fetchCatalogContent).not.toHaveBeenCalled();
    expect(await text()).toBe('mine');

    act(() => { hook.result.current.confirmDirtyDownload(); });
    await waitFor(() => expect(refresh).toHaveBeenCalled());

    expect(await text()).toBe('new');
    expect((await rows()).map((row) => row.id)).toEqual(['held']);
    // Check for Updates offers the change to linked worlds by this marker.
    expect(libraryRevision((await rows())[0])).not.toBe('T-edit');
  });

  it('leaves the copy alone when the player says no, and can ask again', async () => {
    await hold('mine');
    const { hook } = start();
    await skipUntil(() => expect(hook.result.current.dirtyConfirm).not.toBeNull());

    act(() => { hook.result.current.dismissDirtyConfirm(); });
    expect(hook.result.current.dirtyConfirm).toBeNull();
    act(() => { hook.result.current.startDownload(listing('L1')); });

    await skipUntil(() => expect(hook.result.current.dirtyConfirm).not.toBeNull());
    expect(fetchModule.fetchCatalogContent).not.toHaveBeenCalled();
    expect(await text()).toBe('mine');
  });

  it('asks again when the copy gets another edit during the fetch, and does not fetch twice', async () => {
    await hold('mine');
    vi.mocked(fetchModule.fetchCatalogContent).mockImplementation(async () => {
      await hold('mine, later', { editedAt: 'T-later' });
      return published('new');
    });
    const { hook, refresh } = start();
    await skipUntil(() => expect(hook.result.current.dirtyConfirm).not.toBeNull());
    act(() => { hook.result.current.confirmDirtyDownload(); });
    expect(hook.result.current.dirtyConfirm).toBeNull();

    await skipUntil(() => expect(hook.result.current.dirtyConfirm).not.toBeNull());
    expect(await text()).toBe('mine, later');
    expect(refresh).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(hook.result.current.downloadProgress).toEqual({});

    act(() => { hook.result.current.confirmDirtyDownload(); });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(await text()).toBe('new');
    expect(fetchModule.fetchCatalogContent).toHaveBeenCalledTimes(1);
  });

  it('asks when an unedited copy gets its first edit during the fetch', async () => {
    await hold('old', { dirty: false, editedAt: undefined });
    vi.mocked(fetchModule.fetchCatalogContent).mockImplementation(async () => {
      await hold('mine');
      return published('new');
    });
    const { hook } = start();

    await skipUntil(() => expect(hook.result.current.dirtyConfirm).not.toBeNull());
    expect(await text()).toBe('mine');
  });

  it('compares what the picture prompt returned, not what was fetched', async () => {
    await hold('resized', { dirty: false, editedAt: undefined });
    const { refresh } = start(async () => published('resized'));

    await waitFor(() => expect(refresh).toHaveBeenCalled());

    // The same content keeps its revision.
    expect(libraryRevision((await rows())[0])).toBe('T1');
  });

  it('refuses a listing in a newer format before the picture prompt, and stores nothing', async () => {
    serve(published('new', { format: READABLE_FORMATS[kind] + 1 }));
    const prompt = vi.fn(async (item: LinkableContent) => item);
    start(prompt);

    await waitFor(() => expect(requestClientUpdate).toHaveBeenCalledWith(expect.objectContaining({ feature: kind === 'entity' ? 'This entity' : 'This dictionary' })));
    expect(prompt).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
  });

  it('never replaces an edited copy this app cannot read, and fetches nothing', async () => {
    await hold('mine', {}, { format: READABLE_FORMATS[kind] + 1 });
    const { hook } = start();

    await waitFor(() => expect(requestClientUpdate).toHaveBeenCalled());
    expect(hook.result.current.dirtyConfirm).toBeNull();
    expect(fetchModule.fetchCatalogContent).not.toHaveBeenCalled();
    expect((await rows())[0]).toMatchObject({ dirty: true, lockedFormat: READABLE_FORMATS[kind] + 1 });
  });

  it('runs one download for a double click', async () => {
    const { hook, refresh } = start();
    act(() => { hook.result.current.startDownload(listing('L1')); });

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchModule.fetchCatalogContent).toHaveBeenCalledTimes(1);
  });
});
