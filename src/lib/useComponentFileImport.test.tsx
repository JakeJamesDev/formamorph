// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { act, renderHook, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useComponentFileImport } from './useComponentFileImport';
import { startBatchArrival } from './batchArrival';
import ModelStorageService from '@/services/ModelStorageService';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import { blobToDataUrl } from './imageSource';
import { offerContentUpdate } from './needsVersion';
import { makeVrm1 } from '@/test/glbFixture';
import { READABLE_FORMATS } from './contentFormat';
import type { LibraryKind } from './librarySources';
import type { ComponentFileLinks } from './componentFileLinks';
import { libraryItems } from './librarySources';
import type { LinkableContent } from './linkedContent';
import EntityStorageService from '@/services/EntityStorageService';
import WorldStorageService from '@/services/WorldStorageService';
import type { Entity } from '@/types';

import { toast } from 'react-toastify';
import { toastError } from './linkToast';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/lib/linkToast', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/linkToast')>();
  return { ...real, toastError: vi.fn(real.toastError) };
});
vi.mock('@/lib/needsVersion', async (importOriginal) => ({ ...await importOriginal<object>(), offerContentUpdate: vi.fn() }));

const found: string[] = [];

/** A host that reviews one file as soon as it mounts, the way the main menu does after reading it. */
function Harness({ content, links, kind = 'entity' }: { content: LinkableContent; links: ComponentFileLinks; kind?: LibraryKind }) {
  const { reviewFile, dialogs } = useComponentFileImport({
    onFindWorld: (listingId) => found.push(listingId),
    onImported: () => {},
  });
  return (
    <>
      <button onClick={() => { void reviewFile(kind, content, links); }}>Review</button>
      {dialogs}
    </>
  );
}

const card: Entity = { id: 'file-content', name: 'Wren', aiDescription: 'From the file.' };

async function storeWorld(id: string, name: string, over: { sourceId?: string } = {}) {
  await WorldStorageService.storeWorld({
    id,
    name,
    author: 'Ann',
    ...over,
    data: {
      worldOverview: { name },
      stats: [], locations: [], traits: [], statUpdates: [], entities: [], dictionaries: [],
      placeholders: [],
    },
  });
}

async function open(links: ComponentFileLinks, content: LinkableContent = card, kind: LibraryKind = 'entity') {
  render(<Harness content={content} links={links} kind={kind} />);
  await userEvent.click(screen.getByRole('button', { name: 'Review' }));
}

describe('useComponentFileImport', () => {
  it('updates a changed credit even when a linked file has identical entity content', async () => {
    const { result } = renderHook(() => useComponentFileImport({ onFindWorld: vi.fn(), onImported: vi.fn() }));
    const links = { source: { sourceId: 'credit-listing' } };
    await startBatchArrival()({ kind: 'entity', content: card, links, libraryDetails: { author: 'River Quill', tags: ['Guide'] } });
    const [source] = await EntityStorageService.getEntityMetadata();
    await act(async () => { await result.current.reviewFile('entity', card, links, { author: 'Fen Writer' }); });
    expect((await EntityStorageService.getEntityMetadata()).find((row) => row.id === source.id)?.author).toBe('Fen Writer');
    expect((await EntityStorageService.getEntityMetadata()).find((row) => row.id === source.id)?.tags).toEqual(['Guide']);
    expect(await EntityStorageService.getEntityData(source.id)).not.toHaveProperty('author');
  });

  beforeEach(async () => {
    found.length = 0;
    for (const id of await WorldStorageService.getWorldIds()) await WorldStorageService.deleteWorld(id);
    for (const item of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(item.id);
    for (const model of await ModelStorageService.getModelMetadata()) await ModelStorageService.deleteModel(model.id);
    vi.mocked(offerContentUpdate).mockClear();
  });

  it('offers an installed world the file names', async () => {
    await storeWorld('w-1', 'Sedge Landing', { sourceId: 'listing-w' });

    await open({ associations: [{ id: 'listing-w', name: 'Sedge Landing' }] });

    expect(await screen.findByText('Add to Your Worlds')).toBeInTheDocument();
    expect(screen.getByText('Sedge Landing')).toBeInTheDocument();
  });

  it('imports the component alone when no world is chosen', async () => {
    await storeWorld('w-1', 'Sedge Landing', { sourceId: 'listing-w' });
    await open({ associations: [{ id: 'listing-w', name: 'Sedge Landing' }] });

    await userEvent.click(await screen.findByRole('button', { name: 'Import Entity' }));

    await waitFor(async () => expect(await libraryItems('entity')).toHaveLength(1));
    const stored = await WorldStorageService.getWorldData('w-1') as { entities: Entity[] };
    expect(stored.entities).toHaveLength(0);
  });

  it('gives a chosen world a linked copy of the component', async () => {
    await storeWorld('w-1', 'Sedge Landing', { sourceId: 'listing-w' });
    await open({ associations: [{ id: 'listing-w', name: 'Sedge Landing' }] });

    await userEvent.click(await screen.findByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Import Entity' }));

    await waitFor(async () => {
      const stored = await WorldStorageService.getWorldData('w-1') as { entities: Entity[] };
      expect(stored.entities).toHaveLength(1);
    });
    const stored = await WorldStorageService.getWorldData('w-1') as { entities: Entity[] };
    const library = await libraryItems('entity');
    expect(stored.entities[0].link?.libraryId).toBe(library[0].id);
    expect(stored.entities[0].aiDescription).toBe('From the file.');
  });

  describe('chips removed over several worlds', () => {
    const chipped: Entity = {
      id: 'file-content', name: 'Wren', aiDescription: 'Wears {{ph:garb:world:p1}}, speaks {{ph:tone:world:p2}}.',
      sharedPlaceholders: [{ id: 'tone', name: 'Tone', values: [{ id: 'v', text: 'dry' }] }],
    };
    const tone = { id: 'tone', name: 'Tone', values: [{ id: 'v', text: 'dry' }] };

    /** Two ticked worlds with a Blueprint the card's text names; the second asks about Tone unless it holds it. */
    async function importIntoBoth(secondHasTone: boolean) {
      for (const [n, hasTone] of [[1, true], [2, secondHasTone]] as const) {
        await storeWorld(`w-${n}`, `World ${n}`, { sourceId: `listing-${n}` });
        await WorldStorageService.updateWorldContent(`w-${n}`, (data) => ({
          ...data,
          placeholders: [{ id: 'garb', name: 'Garb', groupId: 'bp', values: [] }, ...(hasTone ? [tone] : [])],
          placeholderGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
        }));
      }
      vi.mocked(toast.info).mockClear();
      await open({ associations: [{ id: 'listing-1', name: 'World 1' }, { id: 'listing-2', name: 'World 2' }] }, chipped);
      for (const box of await screen.findAllByRole('checkbox')) await userEvent.click(box);
      await userEvent.click(screen.getByRole('button', { name: 'Import Entity' }));
    }

    it('says so once, with the count of all of them', async () => {
      await importIntoBoth(true);

      await waitFor(() => expect(toast.info).toHaveBeenCalled());
      expect(toast.info).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('2'));
    });

    it('still says so for the worlds written when the last Connect step is canceled', async () => {
      await importIntoBoth(false);

      await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(toast.info).toHaveBeenCalledTimes(1));
    });
  });

  it('names a world that fails, and still gives the other ticked world its copy', async () => {
    await storeWorld('w-1', 'Gone World', { sourceId: 'listing-1' });
    await storeWorld('w-2', 'Sedge Landing', { sourceId: 'listing-2' });
    vi.mocked(toastError).mockClear();
    await open({ associations: [{ id: 'listing-1', name: 'Gone World' }, { id: 'listing-2', name: 'Sedge Landing' }] });
    for (const box of await screen.findAllByRole('checkbox')) await userEvent.click(box);
    await WorldStorageService.deleteWorld('w-1');

    await userEvent.click(screen.getByRole('button', { name: 'Import Entity' }));

    await waitFor(async () => {
      const stored = await WorldStorageService.getWorldData('w-2') as { entities: Entity[] };
      expect(stored.entities).toHaveLength(1);
    });
    expect(toastError).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({ headline: expect.stringContaining('Gone World') }));
  });

  it('gives a ticked world its copy when the listing lands before Import', async () => {
    await storeWorld('w-1', 'Sedge Landing', { sourceId: 'listing-w' });
    await open({ source: { sourceId: 'listing-e' }, associations: [{ id: 'listing-w', name: 'Sedge Landing' }] });
    await userEvent.click(await screen.findByRole('checkbox'));
    await EntityStorageService.storeEntity({
      id: 'lib-1', name: 'Wren', createdAt: '2026-01-01T00:00:00.000Z', sourceId: 'listing-e',
      data: { id: 'lib-1', name: 'Wren', aiDescription: 'Downloaded meanwhile.' },
    });

    await userEvent.click(screen.getByRole('button', { name: 'Import Entity' }));

    const copies = async () => (await WorldStorageService.getWorldData('w-1') as { entities: Entity[] }).entities;
    await waitFor(async () => expect(await copies()).toHaveLength(1));
    expect((await copies())[0]).toMatchObject({ aiDescription: 'From the file.', link: { libraryId: 'lib-1' } });
    expect(await libraryItems('entity')).toHaveLength(1);
  });

  it('hands a world this machine has not got to Community Creations', async () => {
    await open({ associations: [{ id: 'listing-w', name: 'The Long Thaw' }] });

    expect(await screen.findByText('Worlds You Do Not Have')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Listing' }));

    expect(found).toEqual(['listing-w']);
  });

  it('imports a file naming an unreachable world without reporting anything missing', async () => {
    // Offline: the file's world is neither installed nor reachable, which resolves nothing and blocks
    // nothing. The component still lands.
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      await open({ associations: [{ id: 'listing-w', name: 'The Long Thaw' }] });
      expect(await screen.findByText(/Can't connect to Community Creations/)).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Import Entity' }));

      await waitFor(async () => expect(await libraryItems('entity')).toHaveLength(1));
    } finally {
      online.mockRestore();
    }
  });

  it('opens the update review when the file\'s source is already in the library', async () => {
    await EntityStorageService.storeEntity({
      id: 'lib-1',
      name: 'Wren',
      createdAt: '2026-01-01T00:00:00.000Z',
      data: { id: 'lib-1', name: 'Wren', aiDescription: 'What the library holds.' },
      sourceId: 'listing-e',
    });
    await storeWorld('w-1', 'Sedge Landing');
    await WorldStorageService.updateWorldContent('w-1', (data) => ({
      ...data,
      entities: [{ id: 'copy', name: 'Wren', link: { libraryId: 'lib-1', sourceRevision: 'old' } }],
    }));

    await open({ source: { sourceId: 'listing-e', sourceName: 'Wren' } });

    expect(await screen.findByText('Update Available')).toBeInTheDocument();
    expect(screen.getByText(/differs from the library entity/)).toBeInTheDocument();
    // Nothing is written until Apply Updates.
    expect(await libraryItems('entity')).toHaveLength(1);
  });

  const routines = [{ id: 'r1', name: 'Routine 1', starts: [{ id: 's1', place: 'loc-1', weight: 1, schedule: [] }] }];
  const holdWren = (over: Partial<Entity>) => EntityStorageService.storeEntity({
    id: 'lib-1',
    name: 'Wren',
    createdAt: '2026-01-01T00:00:00.000Z',
    data: { id: 'lib-1', name: 'Wren', aiDescription: 'What the library holds.', ...over },
    sourceId: 'listing-e',
  });

  const holdEdited = (over: Partial<Entity> = {}) => EntityStorageService.storeEntity({
    id: 'lib-1',
    name: 'Wren',
    createdAt: '2026-01-01T00:00:00.000Z',
    editedAt: '2026-02-02T00:00:00.000Z',
    dirty: true,
    data: { id: 'lib-1', name: 'Wren', aiDescription: 'My changes.', ...over },
    sourceId: 'listing-e',
  });
  const fromListing = { source: { sourceId: 'listing-e', sourceName: 'Wren' } };

  it('asks before one file replaces an edited copy, and Cancel changes nothing', async () => {
    await holdEdited();
    const was = await EntityStorageService.getEntityMetadata();
    await open(fromListing);

    expect(await screen.findByText('Replace your library entity?')).toBeInTheDocument();
    expect(screen.getByText(/“Wren” has changes/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(await EntityStorageService.getEntityMetadata()).toEqual(was);
    expect(await EntityStorageService.getEntityData('lib-1')).toMatchObject({ aiDescription: 'My changes.' });
  });

  const EXTRA = /Apply Updates also replaces the changes in your library/;
  const heldText = async () => (await EntityStorageService.getEntityData('lib-1')).aiDescription;
  const linkWorld = async (id: string) => {
    await storeWorld(id, id);
    await WorldStorageService.updateWorldContent(id, (data) => ({
      ...data, entities: [{ id: 'copy', name: 'Wren', link: { libraryId: 'lib-1', sourceRevision: 'old' } }],
    }));
  };
  const worldCopy = async (id: string) => (await WorldStorageService.getWorldData(id) as { entities: Entity[] }).entities[0];
  const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
  /** A save from the editor while a dialog is open. */
  const editorSave = () => act(async () => {
    await EntityStorageService.storeEntity({
      id: 'lib-1', name: 'Wren', createdAt: '2026-01-01T00:00:00.000Z', editedAt: '2026-03-03T00:00:00.000Z', dirty: true,
      data: { id: 'lib-1', name: 'Wren', aiDescription: 'Saved meanwhile.' },
    });
  });

  it('replaces an edited copy after Replace', async () => {
    await holdEdited();
    await open(fromListing);

    await press('Replace');

    await waitFor(async () => expect(await heldText()).toBe('From the file.'));
  });

  it('asks about a dictionary in its own words', async () => {
    const entries = (value: string) => [{ id: 'd1', name: 'Tide', key: ['tide'], value }];
    await DictionaryStorageService.storeDictionary({
      id: 'book-1', name: 'Tides', createdAt: '2026-01-01T00:00:00.000Z', sourceId: 'listing-d', dirty: true,
      data: { id: 'book-1', name: 'Tides', entries: entries('Mine') } as never,
    });

    await open({ source: { sourceId: 'listing-d' } }, { id: 'f', name: 'Tides', entries: entries('Theirs') } as never, 'dictionary');

    expect(await screen.findByText('Replace your library dictionary?')).toBeInTheDocument();
    await press('Cancel');
    await DictionaryStorageService.deleteDictionary('book-1');
  });

  it('asks again when the copy changes while the question is open', async () => {
    await holdEdited();
    await open(fromListing);
    await screen.findByRole('button', { name: 'Replace' });
    await editorSave();

    await press('Replace');

    expect(await screen.findByText('Replace your library entity?')).toBeInTheDocument();
    expect(await heldText()).toBe('Saved meanwhile.');
  });

  it.each(['gone', 'unedited'])('stores the file without a second question when the copy is %s by then', async (change) => {
    await holdEdited();
    await open(fromListing);
    await screen.findByRole('button', { name: 'Replace' });
    await EntityStorageService.deleteEntity('lib-1');
    if (change === 'unedited') {
      await EntityStorageService.storeEntity({
        id: 'lib-1', name: 'Wren', createdAt: '2026-01-01T00:00:00.000Z', downloadedAt: '2026-04-04T00:00:00.000Z',
        sourceId: 'listing-e', data: { id: 'lib-1', name: 'Wren', aiDescription: 'Downloaded meanwhile.' },
      });
    }

    await press('Replace');

    await waitFor(async () => {
      const [row] = await EntityStorageService.getEntityMetadata();
      expect((await EntityStorageService.getEntityData(row.id)).aiDescription).toBe('From the file.');
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('opens the review after Replace when a world links to the copy while the question is open', async () => {
    await holdEdited();
    await open(fromListing);
    await screen.findByRole('button', { name: 'Replace' });
    await act(() => linkWorld('w-1'));

    await press('Replace');

    expect(await screen.findByText('Update Available')).toBeInTheDocument();
    expect(await heldText()).toBe('My changes.');
  });

  it('shows only the review, with the extra line, for an edited copy that worlds use', async () => {
    await holdEdited();
    await linkWorld('w-1');

    await open(fromListing);

    expect(await screen.findByText(EXTRA)).toBeInTheDocument();
    expect(screen.queryByText('Replace your library entity?')).not.toBeInTheDocument();
    await press('Apply Updates');
    await waitFor(async () => expect((await worldCopy('w-1')).aiDescription).toBe('From the file.'));
    expect(await heldText()).toBe('From the file.');
  });

  it('writes one revision across a Retry after a partial failure', async () => {
    await holdEdited();
    await linkWorld('w-1');
    await linkWorld('w-2');
    await open(fromListing);
    await screen.findByText(EXTRA);
    const linked = await WorldStorageService.getWorldData('w-2') as { entities: Entity[] };
    await WorldStorageService.updateWorldContent('w-2', (data) => ({ ...data, entities: [] }));

    await press('Apply Updates');
    await screen.findByRole('button', { name: 'Retry' });
    const revision = async () => (await EntityStorageService.getEntityMetadata())[0].editedAt;
    const first = await revision();
    await WorldStorageService.updateWorldContent('w-2', (data) => ({ ...data, entities: linked.entities }));
    await press('Retry');

    await waitFor(async () => expect((await worldCopy('w-2')).aiDescription).toBe('From the file.'));
    expect(await revision()).toBe(first);
    expect((await worldCopy('w-2')).link?.sourceRevision).toBe(first);
    expect((await worldCopy('w-1')).link?.sourceRevision).toBe(first);
  });

  it('writes nothing from a stale review and opens it again', async () => {
    await EntityStorageService.storeEntity({
      id: 'lib-1', name: 'Wren', createdAt: '2026-01-01T00:00:00.000Z', sourceId: 'listing-e',
      data: { id: 'lib-1', name: 'Wren', aiDescription: 'What the library holds.' },
    });
    await linkWorld('w-1');
    await open(fromListing);
    await screen.findByText('Update Available');
    expect(screen.queryByText(EXTRA)).not.toBeInTheDocument();
    await editorSave();

    await press('Apply Updates');

    expect(await screen.findByText(EXTRA)).toBeInTheDocument();
    expect(await heldText()).toBe('Saved meanwhile.');
    expect((await worldCopy('w-1')).link?.sourceRevision).toBe('old');
  });

  it('refuses a file over a copy this app cannot read, and asks for the newer app', async () => {
    await holdEdited();
    const format = READABLE_FORMATS.entity + 1;
    await EntityStorageService.storeEntity({
      id: 'lib-1', name: 'Wren', createdAt: '2026-01-01T00:00:00.000Z', data: { id: 'lib-1', name: 'Wren' },
    });
    const list = vi.spyOn(EntityStorageService, 'getEntityMetadata');
    const rows = await EntityStorageService.getEntityMetadata();
    list.mockResolvedValue(rows.map((row) => ({ ...row, lockedFormat: format })));

    await open(fromListing);

    await waitFor(() => expect(offerContentUpdate).toHaveBeenCalledWith('entity', format));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    list.mockRestore();
    expect(await heldText()).toBeUndefined();
  });

  const carrying = async (): Promise<Entity> => {
    const file = new File([makeVrm1({ title: 'Ferry' })], 'ferry.vrm', { type: 'model/vrm' });
    return { ...card, vrm: { name: 'Ferry', hash: '', file: { data: await blobToDataUrl(file), type: 'model/vrm', name: file.name } } } as Entity;
  };

  it('leaves no Avatar behind after Cancel', async () => {
    await holdEdited();
    await open(fromListing, await carrying());

    await press('Cancel');

    expect(await ModelStorageService.getModelMetadata()).toEqual([]);
  });

  it('adds a carried Avatar only at Apply Updates, and gives the world that Avatar', async () => {
    await holdEdited();
    await linkWorld('w-1');
    const content = await carrying();
    // fake-indexeddb returns a stored Blob that jsdom's FileReader rejects; a browser returns the Blob itself.
    const bytes = await (await fetch((content as { vrm: { file: { data: string } } } & Entity).vrm.file.data)).blob();
    const real = ModelStorageService.getModelData.bind(ModelStorageService);
    const read = vi.spyOn(ModelStorageService, 'getModelData').mockImplementation(async (id) => ({ ...await real(id), blob: bytes }));
    await open(fromListing, content);
    await press('View Changes');
    expect(await screen.findByText('Ferry')).toBeInTheDocument();
    expect(await ModelStorageService.getModelMetadata()).toEqual([]);

    await press('Apply Updates');

    await waitFor(async () => expect((await worldCopy('w-1')).vrmPick?.kind).toBe('world'));
    expect(await ModelStorageService.getModelMetadata()).toHaveLength(1);
    read.mockRestore();
  });

  it('keeps the fields a card cannot carry, in the library and in the linked copy', async () => {
    await holdWren({ kind: 'unique', routines, strangerName: 'A woman', locationRefs: [{ id: 'loc-1', name: 'Dock' }] });
    await storeWorld('w-1', 'Sedge Landing');
    await WorldStorageService.updateWorldContent('w-1', (data) => ({
      ...data,
      locations: [{ id: 'loc-1', name: 'Dock' }],
      entities: [{ id: 'copy', name: 'Wren', kind: 'unique', link: { libraryId: 'lib-1', sourceRevision: 'old', connections: { 'loc-1': 'loc-1' } } }],
    }));
    await open({ source: { sourceId: 'listing-e', sourceName: 'Wren' } });

    await userEvent.click(await screen.findByRole('button', { name: 'Apply Updates' }));

    await waitFor(async () => expect(await EntityStorageService.getEntityData('lib-1'))
      .toMatchObject({ aiDescription: 'From the file.' }));
    expect(await EntityStorageService.getEntityData('lib-1')).toMatchObject({ kind: 'unique', routines, strangerName: 'A woman' });
    await waitFor(async () => {
      const stored = await WorldStorageService.getWorldData('w-1') as { entities: Entity[] };
      expect(stored.entities[0].aiDescription).toBe('From the file.');
      expect(stored.entities[0].routines?.[0].starts).toMatchObject([{ place: 'loc-1' }]);
    });
  });

  it('writes a credits change without dropping what the card cannot carry', async () => {
    await holdWren({ aiDescription: 'From the file.', strangerName: 'A woman' });
    const { result } = renderHook(() => useComponentFileImport({ onFindWorld: vi.fn(), onImported: vi.fn() }));

    await act(async () => { await result.current.reviewFile('entity', card, { source: { sourceId: 'listing-e' } }, { author: 'Fen Writer' }); });

    expect((await EntityStorageService.getEntityMetadata()).find((row) => row.id === 'lib-1')?.author).toBe('Fen Writer');
    expect(await EntityStorageService.getEntityData('lib-1')).toMatchObject({ strangerName: 'A woman' });
  });

  it('refuses to replace an item it cannot read', async () => {
    await holdWren({ strangerName: 'A woman' });
    vi.spyOn(EntityStorageService, 'getEntityData').mockRejectedValueOnce(new Error('blocked'));
    const { result } = renderHook(() => useComponentFileImport({ onFindWorld: vi.fn(), onImported: vi.fn() }));

    await act(async () => { await result.current.reviewFile('entity', card, { source: { sourceId: 'listing-e' } }); });

    expect(toast.error).toHaveBeenCalled();
    expect(await EntityStorageService.getEntityData('lib-1')).toMatchObject({ strangerName: 'A woman' });
  });

  it('reads a placeholder value change as different content', async () => {
    const placeholders = (text: string) => [{ id: 'p1', name: 'mood', values: [{ id: 'v1', text }] }];
    await holdWren({ aiDescription: '{{ph:p1:world:x1}}', placeholders: placeholders('calm') });
    await storeWorld('w-1', 'Sedge Landing');
    await WorldStorageService.updateWorldContent('w-1', (data) => ({
      ...data, entities: [{ id: 'copy', name: 'Wren', link: { libraryId: 'lib-1', sourceRevision: 'old' } }],
    }));

    await open({ source: { sourceId: 'listing-e' } }, { ...card, aiDescription: '{{ph:p1:world:x1}}', placeholders: placeholders('furious') });

    expect(await screen.findByText('Update Available')).toBeInTheDocument();
  });

  it('applies an imported revision to the library item and to the world that answered Update', async () => {
    await EntityStorageService.storeEntity({
      id: 'lib-1',
      name: 'Wren',
      createdAt: '2026-01-01T00:00:00.000Z',
      data: { id: 'lib-1', name: 'Wren', aiDescription: 'What the library holds.' },
      sourceId: 'listing-e',
    });
    await storeWorld('w-1', 'Sedge Landing');
    await WorldStorageService.updateWorldContent('w-1', (data) => ({
      ...data,
      entities: [{ id: 'copy', name: 'Wren', link: { libraryId: 'lib-1', sourceRevision: 'old' } }],
    }));
    await open({ source: { sourceId: 'listing-e', sourceName: 'Wren' } });

    await userEvent.click(await screen.findByRole('button', { name: 'Apply Updates' }));

    await waitFor(async () => {
      const stored = await WorldStorageService.getWorldData('w-1') as { entities: Entity[] };
      expect(stored.entities[0].aiDescription).toBe('From the file.');
    });
    expect(await EntityStorageService.getEntityData('lib-1'))
      .toMatchObject({ aiDescription: 'From the file.' });
  });
});
