// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useLibraryLinking } from './useLibraryLinking';
import { NEXT_ASK_MS } from './useLibraryDownload';
import { exportEntityCard } from './entityFile';
import { buildDictionaryFile } from './dictionaryFile';
import { LIBRARIES, libraryItemData, libraryItems, type LibraryKind } from './librarySources';
import { linkToSource } from './linkedContent';
import { passTime, skipUntil, useMovingClock } from '@/test/fakeClock';
import { makeVrm1 } from '@/test/glbFixture';
import { blobToDataUrl } from './imageSource';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import type { ComponentFileSource } from './componentFileLinks';
import * as libraryMedia from './libraryMedia';
import { albus, BLUEPRINT_GROUP, garb, pinsOf, trustStats } from '@/test/pinnedBlueprintFixture';
import type { Dictionary, Entity, MediaList, Placeholder, PlaceholderGroup, Stat, StatGroup } from '@/types';

const webp = vi.hoisted(() => (payload: string): string => {
  const body = new TextEncoder().encode(payload);
  const pad = body.length & 1;
  const bytes = new Uint8Array(20 + body.length + pad);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('RIFF'), 0);
  view.setUint32(4, bytes.length - 8, true);
  bytes.set(new TextEncoder().encode('WEBPVP8 '), 8);
  view.setUint32(16, body.length, true);
  bytes.set(body, 20);
  return `data:image/webp;base64,${btoa(String.fromCharCode(...bytes))}`;
});

vi.mock('./imageOptim', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./imageOptim')>()),
  optimizeToWebpDataUrl: vi.fn(async (url: string) => webp(`encoded:${url}`)),
  measureDataUrl: vi.fn(async () => ({ w: 64, h: 64, bytes: 100 })),
}));
vi.mock('./morphArtCanvas', () => ({ morphCardImage: vi.fn(async (seed: string, name: string) => webp(`art:${seed}:${name}`)) }));
vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/jsonFileWorkerUtils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...(await (await import('@/test/inlineJsonWorker')).inlineJsonWorker()),
}));

const noop = vi.fn();
const EMPTY_MEDIA: MediaList = {};
type OpenImport = (kind: LibraryKind) => void;
interface World { entities: Entity[]; dictionaries: Dictionary[]; placeholders: Placeholder[]; mediaList?: boolean; placeholderGroups?: PlaceholderGroup[]; stats?: Stat[]; statGroups?: StatGroup[] }

let world: World;
let open: OpenImport;

function Harness({ initial }: { initial: World }) {
  const [entities, setEntities] = useState(initial.entities);
  const [dictionaries, setDictionaries] = useState(initial.dictionaries);
  world = { entities, dictionaries, placeholders: initial.placeholders };
  const { dialogs, openImportFile } = useLibraryLinking({
    items: [], worldOptions: [],
    worldId: 'w', worldName: 'Sedge', entities, dictionaries,
    placeholders: initial.placeholders, worldPlaceholders: initial.placeholders,
    placeholderGroups: initial.placeholderGroups ?? [], locations: [], traits: [], traitGroups: [], stats: initial.stats ?? [], statGroups: initial.statGroups ?? [],
    updateEntity: noop, updateDictionary: noop, setEntities, setDictionaries,
    addEntityToWorld: (entity) => setEntities((held) => [...held, entity]),
    addBookToWorld: (book) => setDictionaries((held) => [...held, book]),
    addPlaceholder: noop, addLocation: noop,
    vrmStore: undefined, setVrmStore: noop, mediaList: initial.mediaList ? EMPTY_MEDIA : undefined, setMediaList: noop,
    setOwnedLibraryIds: noop, reopenPicker: noop, exportEntity: noop, exportDictionary: noop, supporterCopy: null,
  });
  open = openImportFile;
  return <>{dialogs}</>;
}

const start = (over: Partial<World> = {}) => render(
  <Harness initial={{ entities: [], dictionaries: [], placeholders: [], ...over }} />,
);

const entityData = (id: string, text: string, over: Partial<Entity> = {}): Entity => ({ id, name: 'Wren', aiDescription: text, ...over });

/** A library entity. With a `sourceId` it follows another author's listing; without, it is the player's own. */
async function hold(text: string, { sourceId, ...over }: { sourceId?: string } & Partial<Entity> = {}) {
  await LIBRARIES.entity.store({
    id: 'held', name: 'Wren', createdAt: '2026-01-01T00:00:00.000Z', data: entityData('held', text, over),
    ...(sourceId ? { sourceId, downloadedAt: '2026-01-01T00:00:00.000Z', dirty: false } : {}),
  });
}

/** The world's copy of the held item, as Add From Library leaves it. */
async function linkedCopy(): Promise<Entity> {
  const [source] = await libraryItems('entity');
  return entityData('w1', 'As held', { link: linkToSource(source) });
}

async function card(text: string, source: ComponentFileSource | undefined, over: Partial<Entity> & { vrm?: unknown } = {}) {
  const blob = await exportEntityCard(entityData('lib-1', text, over), undefined, source ? { source } : {});
  return new File([blob], 'Wren.webp', { type: 'image/webp' });
}

/** Pick the file, then confirm the import dialog. */
async function importFile(file: File, { kind = 'entity' as LibraryKind, link = true } = {}) {
  act(() => open(kind));
  fireEvent.change(document.querySelector<HTMLInputElement>('input[type="file"][accept=".json,.png,.webp"]')!, { target: { files: [file] } });
  const dialog = await screen.findByRole('dialog');
  if (!link) fireEvent.click(within(dialog).getByRole('checkbox'));
  const add = kind === 'entity' ? 'Add Entity' : 'Add Dictionary';
  fireEvent.click(within(dialog).getByRole('button', { name: add }));
}

const items = () => libraryItems('entity');
const textOf = async (id: string) => ((await libraryItemData('entity', id)) as Entity).aiDescription;
const question = () => skipUntil(() => screen.getByRole('alertdialog'));
const answer = async (name: 'Replace' | 'Cancel') => fireEvent.click(within(await question()).getByRole('button', { name }));
const EXTRA = 'The linked copy in this world changes too, and its unsaved edits are lost.';
const LINK_OTHER = 'Source updates apply to this copy. Edits here stay in this world.';
const UNCHANGED = '“Wren” is already in your library with different content. This file replaces it there.';

beforeEach(() => { useMovingClock(); });
afterEach(() => { vi.useRealTimers(); });

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  for (const item of await libraryItems('entity')) await EntityStorageService.deleteEntity(item.id);
  for (const item of await libraryItems('dictionary')) await DictionaryStorageService.deleteDictionary(item.id);
  for (const model of await ModelStorageService.getModelMetadata()) await ModelStorageService.deleteModel(model.id);
});

describe('A World Editor import with the link on', () => {
  it('links to the item the library holds instead of making a second one', async () => {
    await hold('Keeps the ferry.');
    start();

    await importFile(await card('Keeps the ferry.', { libraryId: 'held' }));

    await waitFor(() => expect(world.entities).toHaveLength(1));
    expect(world.entities[0].link?.libraryId).toBe('held');
    expect(await items()).toHaveLength(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('asks nothing for a card whose portrait is generated art', async () => {
    await hold('Keeps the ferry.', { sourceId: 'listing-e' });
    start();

    await importFile(await card('Keeps the ferry.', { sourceId: 'listing-e' }));

    await waitFor(() => expect(world.entities).toHaveLength(1));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('follows the listing a new file names, and does not read as the player\'s own', async () => {
    start();

    await importFile(await card('Keeps the ferry.', { sourceId: 'listing-e' }));

    await waitFor(() => expect(world.entities).toHaveLength(1));
    const [item] = await items();
    expect(item).toMatchObject({ sourceId: 'listing-e', owned: false });
    expect(world.entities[0].link).toMatchObject({ libraryId: item.id, sourceId: 'listing-e' });
  });

  it('says what the link does for another author\'s item', async () => {
    start();
    act(() => open('entity'));
    fireEvent.change(document.querySelector<HTMLInputElement>('input[type="file"][accept=".json,.png,.webp"]')!, {
      target: { files: [await card('Keeps the ferry.', { sourceId: 'listing-e' })] },
    });
    const dialog = await screen.findByRole('dialog');

    const shown = [...dialog.querySelectorAll('p')].filter((line) => !line.className.includes('invisible'));
    expect(shown.map((line) => line.textContent).join()).toContain(LINK_OTHER);
  });

  it('asks before it replaces an unedited item, and Cancel writes nothing', async () => {
    await hold('Keeps the ferry.', { sourceId: 'listing-e' });
    start();

    await importFile(await card('Keeps the gate.', { sourceId: 'listing-e' }));

    expect((await question()).textContent).toContain(UNCHANGED);
    expect((await question()).textContent).not.toContain(EXTRA);
    await answer('Cancel');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(await textOf('held')).toBe('Keeps the ferry.');
    expect(world.entities).toHaveLength(0);
  });

  it('replaces the player\'s own item on Yes, and updates the linked copy this world holds', async () => {
    await hold('Keeps the ferry.');
    start({ entities: [await linkedCopy()] });

    await importFile(await card('Keeps the gate.', { libraryId: 'held' }));

    expect((await question()).textContent).toContain(EXTRA);
    await answer('Replace');
    await waitFor(() => expect(world.entities).toHaveLength(2));
    expect(await textOf('held')).toBe('Keeps the gate.');
    expect(world.entities[1].link?.libraryId).toBe('held');
    await waitFor(() => expect(world.entities[0].aiDescription).toBe('Keeps the gate.'));
  });

  it('leaves the linked copy of another author\'s item behind the new revision', async () => {
    await hold('Keeps the ferry.', { sourceId: 'listing-e' });
    const copy = await linkedCopy();
    start({ entities: [copy] });

    await importFile(await card('Keeps the gate.', { sourceId: 'listing-e' }));

    expect((await question()).textContent).not.toContain(EXTRA);
    await answer('Replace');
    await waitFor(() => expect(world.entities).toHaveLength(2));
    const [item] = await items();
    expect(world.entities[0]).toEqual(copy);
    expect(world.entities[1].link?.sourceRevision).toBe(item.revision);
    expect(item.revision).not.toBe(copy.link?.sourceRevision);
  });

  it('holds the question back, so a double click cannot answer it', async () => {
    await hold('Keeps the ferry.');
    start();

    await importFile(await card('Keeps the gate.', { libraryId: 'held' }));
    await passTime(200);

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await question()).toBeTruthy();
  });

  it('drops the held-back question when the editor closes', async () => {
    await hold('Keeps the ferry.');
    start();
    const set = vi.spyOn(globalThis, 'setTimeout');
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    try {
      await importFile(await card('Keeps the gate.', { libraryId: 'held' }));
      const pause = () => set.mock.results[set.mock.calls.findIndex(([, ms]) => ms === NEXT_ASK_MS)]?.value;
      await waitFor(() => expect(pause()).toBeDefined());

      cleanup();

      expect(clear).toHaveBeenCalledWith(pause());
    } finally {
      set.mockRestore();
      clear.mockRestore();
    }
  });

  it('asks again when the item changes while the question is open', async () => {
    await hold('Keeps the ferry.');
    start();
    await importFile(await card('Keeps the gate.', { libraryId: 'held' }));
    await question();
    await LIBRARIES.entity.store({
      id: 'held', name: 'Wren', createdAt: '2026-01-01T00:00:00.000Z', editedAt: '2026-05-01T00:00:00.000Z',
      data: entityData('held', 'Keeps the mill.'),
    });

    await answer('Replace');

    await waitFor(async () => expect(await question()).toBeTruthy());
    expect(await textOf('held')).toBe('Keeps the mill.');
    await answer('Replace');
    await waitFor(() => expect(world.entities).toHaveLength(1));
    expect(await textOf('held')).toBe('Keeps the gate.');
  });

  it('leaves the library alone with the link off', async () => {
    await hold('Keeps the ferry.');
    start();

    await importFile(await card('Keeps the gate.', { libraryId: 'held' }), { link: false });

    await waitFor(() => expect(world.entities).toHaveLength(1));
    expect(world.entities[0].link).toBeUndefined();
    expect(await textOf('held')).toBe('Keeps the ferry.');
  });

  it('updates the held copy when the new one cannot be added after the write', async () => {
    await hold('Keeps the ferry.');
    start({ entities: [await linkedCopy()], mediaList: true });
    vi.spyOn(libraryMedia, 'loadMediaHashes').mockRejectedValueOnce(new Error('unreadable'));

    await importFile(await card('Keeps the gate.', { libraryId: 'held' }));
    await answer('Replace');

    await waitFor(() => expect(world.entities[0].aiDescription).toBe('Keeps the gate.'));
    expect(world.entities).toHaveLength(1);
  });

  it('keeps the fields a card cannot carry in the world\'s copy', async () => {
    await hold('Keeps the ferry.', { strangerName: 'A woman' });
    start();

    await importFile(await card('Keeps the gate.', { libraryId: 'held' }));
    await answer('Replace');

    await waitFor(() => expect(world.entities).toHaveLength(1));
    expect(world.entities[0].strangerName).toBe('A woman');
    expect(world.entities[0].id).not.toBe('held');
  });
});

/** A dictionary whose chip names a Placeholder of its own world, so the world has a reference to connect. */
const lore = (): File => {
  const book: Dictionary = {
    id: 'd', name: 'Court Terms',
    entries: [{ id: 'k', name: 'Throne', key: ['throne'], value: 'The seat of {{ph:src-cap:world:pl-1}}.' }],
    sharedPlaceholders: [{ id: 'src-cap', name: 'Capital', values: [{ id: 'v', text: 'Aldreth' }] }],
  };
  const file = { ...buildDictionaryFile(book), source: { sourceId: 'listing-d' } };
  return new File([JSON.stringify(file)], 'Court Terms.json', { type: 'application/json' });
};
const capital: Placeholder = { id: 'w-cap', name: 'Capital', values: [{ id: 'v', text: 'Sedge' }] };
const connectStep = () => screen.findByRole('dialog', { name: 'Connect World References' });

describe('The connection step of an import', () => {
  it.each([true, false])('has no Back and cancels without writing (link %s)', async (link) => {
    start({ placeholders: [capital] });

    await importFile(lore(), { kind: 'dictionary', link });
    const dialog = await connectStep();

    expect(within(dialog).queryByRole('button', { name: 'Back' })).toBeNull();
    expect(await libraryItems('dictionary')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await libraryItems('dictionary')).toHaveLength(0);
    expect(world.dictionaries).toHaveLength(0);
  });

  it('writes the library only once it is confirmed', async () => {
    start({ placeholders: [capital] });

    await importFile(lore(), { kind: 'dictionary' });
    const dialog = await connectStep();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Connect & Add' }));

    await waitFor(() => expect(world.dictionaries).toHaveLength(1));
    const [item] = await libraryItems('dictionary');
    expect(world.dictionaries[0].link).toMatchObject({ libraryId: item.id, connections: { 'src-cap': 'w-cap' } });
  });

  it('asks again when the item changes while the step is open', async () => {
    const holdBook = (text: string, editedAt?: string) => LIBRARIES.dictionary.store({
      id: 'held', name: 'Court Terms', createdAt: '2026-01-01T00:00:00.000Z', sourceId: 'listing-d', dirty: false,
      downloadedAt: '2026-01-01T00:00:00.000Z', ...(editedAt ? { editedAt, dirty: true } : {}),
      data: { id: 'held', name: 'Court Terms', entries: [{ id: 'k', name: 'Throne', key: ['throne'], value: text }] },
    });
    await holdBook('An empty seat.');
    start({ placeholders: [capital] });
    await importFile(lore(), { kind: 'dictionary' });
    await answer('Replace');
    const dialog = await connectStep();
    await holdBook('A broken seat.', '2026-05-01T00:00:00.000Z');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Connect & Add' }));

    await question();
    expect(world.dictionaries).toHaveLength(0);
    await answer('Replace');
    await waitFor(() => expect(world.dictionaries).toHaveLength(1));
    expect(screen.queryByRole('dialog', { name: 'Connect World References' })).toBeNull();
  });

  it('adds a card\'s Avatar to the library only with the item', async () => {
    const file = new File([makeVrm1({ title: 'Kite' })], 'Kite.vrm', { type: 'model/vrm' });
    const vrm = { name: 'Kite', hash: 'h', file: { data: await blobToDataUrl(file), type: 'model/vrm', name: 'Kite.vrm' } };
    // fake-indexeddb returns a stored Blob that jsdom cannot read; a browser returns the Blob itself.
    const read = ModelStorageService.getModelData.bind(ModelStorageService);
    vi.spyOn(ModelStorageService, 'getModelData').mockImplementation(async (id) => ({ ...await read(id), blob: file }));
    await hold('Keeps the ferry.');
    start();

    await importFile(await card('Keeps the gate.', { libraryId: 'held' }, { vrm, vrmPick: { kind: 'library', id: 'gone' } }));
    await question();
    expect(await ModelStorageService.getModelMetadata()).toHaveLength(0);
    await answer('Replace');

    await waitFor(() => expect(world.entities).toHaveLength(1));
    expect(await ModelStorageService.getModelMetadata()).toHaveLength(1);
  });
});

describe('a card whose band pins a Blueprint, imported into the open world', () => {
  it('moves the Pin to the world’s Blueprint and adds no placeholder', async () => {
    const otherGarb: Placeholder = { ...garb, id: 'n-garb', values: [{ id: 'n-plate', text: 'plate' }] };
    const origin = { items: [], options: [], traits: [], traitGroups: [], entities: [], blueprints: [garb] };
    const blob = await exportEntityCard(albus, [garb], {}, undefined, origin);
    start({ placeholders: [otherGarb], placeholderGroups: [BLUEPRINT_GROUP], ...trustStats });

    await importFile(new File([blob], 'Albus.webp', { type: 'image/webp' }), { link: false });

    await waitFor(() => expect(world.entities).toHaveLength(1));
    expect(pinsOf(world.entities[0])).toEqual([{ placeholderId: 'n-garb', value: 'plate', valueId: 'n-plate' }]);
  });
});
