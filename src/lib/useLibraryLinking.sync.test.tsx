// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'react-toastify';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import { openEditor, useEditedWorld } from '@/test/editedWorld';
import { blueprintWorld, libraryBook, libraryEntity, PNG, seedAvatar } from '@/test/worldArrivalKinds';
import * as libraryMedia from './libraryMedia';
import { linkToSource, type LibrarySource, type LinkableContent } from './linkedContent';
import { LIBRARIES, libraryItems } from './librarySources';
import { planOwnedWriteBack } from './libraryWriteBack';
import { toastError } from './linkToast';
import type { Dictionary, Entity } from '@/types';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('./linkToast', async (importOriginal) => ({ ...(await importOriginal<object>()), toastError: vi.fn() }));

const GARB = '{{ph:w-garb:world:p1}}';
const TONE = '{{ph:theirs-tone:world:p1}}';
const SHARED_TONE = { id: 'theirs-tone', name: 'Tone', values: [{ id: 'v', text: 'dry' }] };

/** The player's own library item, with an older revision held by every `copyOf` it. */
async function owned(data: LinkableContent, stamps: { sourceId?: string } = {}): Promise<LibrarySource> {
  const kind = 'entries' in data ? 'dictionary' : 'entity';
  await LIBRARIES[kind].store({ id: `lib-${data.id}`, name: data.name, createdAt: '2026-01-01T00:00:00.000Z', data, ...stamps });
  return { ...(await libraryItems(kind)).find((item) => item.id === `lib-${data.id}`)!, data };
}

const copyOf = (source: LibrarySource, over: Partial<Entity> = {}): Entity =>
  ({ id: 'w1', name: 'Wren', aiDescription: 'As held.', ...over, link: { ...linkToSource(source), sourceRevision: 'older' } });

/** Hold the image read until the caller lets it go, and report when it starts. */
function holdImageRead() {
  const read = libraryMedia.loadMediaHashes;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const spy = vi.spyOn(libraryMedia, 'loadMediaHashes').mockImplementation(async (...args) => { await gate; return read(...args); });
  return { started: () => waitFor(() => expect(spy).toHaveBeenCalled()), release: () => act(async () => { release(); await gate; }) };
}

const notices = () => vi.mocked(toast.info).mock.calls.map(([text]) => String(text));
const chipNotices = () => notices().filter((text) => /blueprint chip/i.test(text));

beforeEach(async () => {
  for (const { id } of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(id);
  for (const { id } of await DictionaryStorageService.getDictionaryMetadata()) await DictionaryStorageService.deleteDictionary(id);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe('library sync', () => {
  it('removes Blueprint chips from each updated copy and shows one notice for the pass', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: `Wears ${GARB}.` }));
    const ash = await owned(libraryEntity({ id: 'ash', aiDescription: `${GARB} and ${GARB}.` }));
    const { result } = openEditor({ entities: [copyOf(wren), copyOf(ash, { id: 'w2' })] });

    await waitFor(() => expect(result.current.entities.map((e) => e.aiDescription)).toEqual(['Wears .', ' and .']));
    expect(chipNotices()).toHaveLength(1);
    expect(chipNotices()[0]).toContain('3');
  });

  it('changes no Avatar pick on an entity it does not update', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', vrmPick: { kind: 'library', id: (await seedAvatar('Heron')).id } }));
    const other: Entity = { id: 'other', name: 'Ash', vrmPick: { kind: 'library', id: 'elsewhere' } };
    const { result } = openEditor({ entities: [copyOf(wren), other] });

    await waitFor(() => expect(result.current.entities[0].vrmPick?.kind).toBe('world'));
    expect(result.current.entities[1]).toBe(other);
  });

  it('keeps an edit another entity takes while files load', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }] }));
    const reading = holdImageRead();
    const { result } = openEditor({ entities: [copyOf(wren), { id: 'other', name: 'Ash' }] });
    await reading.started();
    act(() => result.current.setEntities((held) => [...held.map((e) => (e.id === 'other' ? { ...e, name: 'Ash the Elder' } : e)), { id: 'new', name: 'New' }]));
    await reading.release();

    await waitFor(() => expect(result.current.entities[0].aiDescription).toBe('Revised.'));
    expect(result.current.entities.slice(1).map((e) => e.name)).toEqual(['Ash the Elder', 'New']);
  });

  it('skips a copy whose content the author edits while files load, and does not count it', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }] }));
    const ash = await owned(libraryEntity({ id: 'ash', name: 'Ash', aiDescription: 'Revised.' }));
    const reading = holdImageRead();
    const { result } = openEditor({ entities: [copyOf(wren), copyOf(ash, { id: 'w2', name: 'Ash' })] });
    await reading.started();
    act(() => result.current.setEntities((held) => held.map((e) => (e.id === 'w1' ? { ...e, aiDescription: 'My edit.' } : e))));
    await reading.release();

    await waitFor(() => expect(result.current.entities[1].aiDescription).toBe('Revised.'));
    expect(result.current.entities[0]).toMatchObject({ aiDescription: 'My edit.', link: { sourceRevision: 'older' } });
    expect(notices()).toHaveLength(1);
    expect(notices()[0]).not.toContain('2');
  });

  it.each<[string, (held: Entity[]) => Entity[]]>([
    ['unlinks a copy whose library item is gone', (held) => held],
    ['follows a copy the author adds meanwhile', (held) => [...held, { ...held[0], id: 'w3', link: { libraryId: 'lib-ash', sourceRevision: 'older' } }]],
  ])('still skips the edited copy in the next pass, which starts when the world %s', async (_case, meanwhile) => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }] }));
    await owned(libraryEntity({ id: 'ash', aiDescription: 'Ash, revised.' }));
    const gone: Entity = { id: 'gone', name: 'Ash', link: { libraryId: 'deleted', sourceRevision: 'r1' } };
    const lookups = vi.spyOn(EntityStorageService, 'getEntityMetadata');
    const reading = holdImageRead();
    const { result } = openEditor({ entities: [copyOf(wren), gone] });
    await reading.started();
    const passes = lookups.mock.calls.length;
    act(() => result.current.setEntities((held) => meanwhile(held.map((e) => (e.id === 'w1' ? { ...e, aiDescription: 'My edit.' } : e)))));
    await reading.release();

    await waitFor(() => expect(result.current.entities[1].link).toBeUndefined());
    await waitFor(() => expect(lookups.mock.calls.length).toBeGreaterThan(passes));
    await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 50); }); });
    expect(result.current.entities[0]).toMatchObject({ aiDescription: 'My edit.', link: { sourceRevision: 'older' } });
  });

  it('drops its work when a load it has not seen yet was called, and runs again on the loaded world', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }] }));
    let pending = false;
    const reading = holdImageRead();
    const entities = [copyOf(wren)];
    const { result } = openEditor({ worldLoad: {}, isLoadPending: () => pending, entities });
    await reading.started();
    pending = true;
    await reading.release();
    await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 60); }); });
    expect(result.current.entities).toBe(entities);
    expect(notices()).toEqual([]);

    // The reloaded world follows the same item, so only the load itself can start the next pass.
    pending = false;
    act(() => {
      result.current.setEntities([copyOf(wren), { id: 'reloaded', name: 'Ash' }]);
      result.current.setWorldLoad({});
    });
    await waitFor(() => expect(result.current.entities[0].aiDescription).toBe('Revised.'));
    expect(result.current.entities[1].name).toBe('Ash');
    expect(notices()).toHaveLength(1);
  });

  it('matches Avatars against the files of the loaded world, not of the world before it', async () => {
    const [heron, crane] = [await seedAvatar('Heron'), await seedAvatar('Crane')];
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }], vrmPick: { kind: 'library', id: heron.id } }));
    const reading = holdImageRead();
    const { result } = openEditor({ worldLoad: {} });
    act(() => {
      result.current.setVrmStore({ held: { name: 'Heron', file: heron.file } });
      result.current.setEntities([copyOf(wren)]);
    });
    await reading.started();
    // The other tab replaced the file under its id.
    act(() => {
      result.current.setVrmStore({ held: { name: 'Crane', file: crane.file } });
      result.current.setEntities([copyOf(wren)]);
      result.current.setWorldLoad({});
    });
    await reading.release();

    await waitFor(() => expect(result.current.entities[0].aiDescription).toBe('Revised.'));
    const { vrmPick } = result.current.entities[0];
    expect(vrmPick?.kind === 'world' && result.current.vrmStore![vrmPick.id].file.data).toBe(heron.file.data);
  });

  // Skipped here, the next world save would write the old content over the newer library item.
  it('updates a copy the author only moves while files load, and keeps the move', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }] }));
    const reading = holdImageRead();
    const { result } = openEditor({ entities: [copyOf(wren)] });
    await reading.started();
    act(() => result.current.setEntities((held) => held.map((e) => ({ ...e, groupId: 'g-cast', order: 3, skills: ['sk-heal'] }))));
    await reading.release();

    await waitFor(() => expect(result.current.entities[0].aiDescription).toBe('Revised.'));
    expect(result.current.entities[0]).toMatchObject({ groupId: 'g-cast', order: 3, skills: ['sk-heal'], link: { sourceRevision: wren.revision } });
  });

  it('unlinks an edited copy whose library item is gone', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }] }));
    const gone: Entity = { id: 'gone', name: 'Ash', link: { libraryId: 'deleted', sourceRevision: 'r1' } };
    const reading = holdImageRead();
    const { result } = openEditor({ entities: [copyOf(wren), gone] });
    await reading.started();
    act(() => result.current.setEntities((held) => held.map((e) => (e.id === 'gone' ? { ...e, name: 'Ash the Elder' } : e))));
    await reading.release();

    await waitFor(() => expect(result.current.entities[1].link).toBeUndefined());
    expect(result.current.entities[1].name).toBe('Ash the Elder');
  });

  it('gives two copies of one item one new placeholder, and marks neither as a Local Replacement', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: `Speaks ${TONE}.`, sharedPlaceholders: [SHARED_TONE] }));
    const { result } = openEditor({ entities: [copyOf(wren), copyOf(wren, { id: 'w2' })] });

    await waitFor(() => expect(result.current.placeholders).toHaveLength(2));
    const [first, second] = result.current.entities;
    expect(first.aiDescription).toBe(`Speaks {{ph:${result.current.placeholders[1].id}:world:p1}}.`);
    expect(second.aiDescription).toBe(first.aiDescription);
    expect([first, second].map((e) => e.link?.localReplacement)).toEqual([undefined, undefined]);
  });

  it('updates a dictionary and removes its chips', async () => {
    const lore = libraryBook();
    const source = await owned({ ...lore, entries: lore.entries.map((entry) => ({ ...entry, value: `Wears ${GARB}.` })) });
    const held: Dictionary = { ...lore, id: 'd1', link: { ...linkToSource(source), sourceRevision: 'older' } };
    const { result } = openEditor({ dictionaries: [held] });

    await waitFor(() => expect(result.current.dictionaries[0].entries[0].value).toBe('Wears .'));
    expect(chipNotices()).toHaveLength(1);
  });

  it.each([
    ['images', { images: [{ data: 'data:image/png;base64,!!!' }] }, /updated images/],
    ['Avatar library', { vrmPick: { kind: 'library', id: 'any' } }, /Avatar library/],
  ])('leaves the world as it was when it cannot read the %s', async (_part, files, notice) => {
    vi.spyOn(ModelStorageService, 'getModelHashes').mockRejectedValue(new Error('gone'));
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: 'Revised.', ...files } as Partial<Entity>));
    const entities = [copyOf(wren), { id: 'gone', name: 'Ash', link: { libraryId: 'deleted' } } as Entity];
    const { result } = openEditor({ entities });

    await waitFor(() => expect(toastError).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.stringMatching(notice)));
    expect(result.current.entities).toBe(entities);
    expect(notices()).toEqual([]);
  });

  it('lets the next world save clean the owned library item once', async () => {
    const wren = await owned(libraryEntity({ id: 'wren', aiDescription: `Wears ${GARB}.` }));
    const { result } = openEditor({ entities: [copyOf(wren)] });
    await waitFor(() => expect(result.current.entities[0].aiDescription).toBe('Wears .'));

    const save = async (entity: Entity) => {
      const { placeholders, placeholderGroups, traits, traitGroups } = blueprintWorld();
      return (await planOwnedWriteBack({
        items: [], options: [], worldId: 'w', entities: [entity], dictionaries: [], locations: [], mediaList: {}, supporterCopy: null,
        placeholders: placeholders!, placeholderGroups: placeholderGroups!, traits: traits!, traitGroups: traitGroups!,
      }))();
    };
    expect(await save(result.current.entities[0])).toHaveLength(1);
    expect((await EntityStorageService.getEntityData(wren.id)).aiDescription).toBe('Wears .');
    expect(await save(result.current.entities[0])).toEqual([]);
  });
});

describe('Check for Updates over the open world', () => {
  it('keeps both updates of two copies, gives them one new placeholder, and shows one chip notice', async () => {
    // Another author's item, which library sync leaves for the player to accept.
    const wren = await owned(
      libraryEntity({ id: 'wren', aiDescription: `Speaks ${TONE} in ${GARB}.`, sharedPlaceholders: [SHARED_TONE] }), { sourceId: 'listing' },
    );
    let edited!: ReturnType<typeof useEditedWorld>;
    const Editor = () => {
      edited = useEditedWorld({ entities: [copyOf(wren), copyOf(wren, { id: 'w2' })] });
      return edited.linking.dialogs;
    };
    render(<Editor />);
    act(() => edited.linking.controlFor(edited.entities[0], false).menu.find((row) => row.label === 'Check for Updates')!.onClick());
    fireEvent.click(await screen.findByRole('button', { name: 'Apply Updates' }));

    await waitFor(() => expect(chipNotices()).toHaveLength(1));
    expect(chipNotices()[0]).toContain('2');
    expect(edited.placeholders).toHaveLength(2);
    const text = `Speaks {{ph:${edited.placeholders[1].id}:world:p1}} in .`;
    expect(edited.entities.map((e) => e.aiDescription)).toEqual([text, text]);
  });
});
