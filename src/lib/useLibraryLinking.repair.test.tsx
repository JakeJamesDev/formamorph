// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, waitFor } from '@testing-library/react';
import { toast } from 'react-toastify';
import EntityStorageService from '@/services/EntityStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import { openEditor } from '@/test/editedWorld';
import { libraryEntity, PNG, seedAvatar } from '@/test/worldArrivalKinds';
import * as libraryMedia from './libraryMedia';
import { linkToSource, type LibrarySource } from './linkedContent';
import { LIBRARIES, libraryItems } from './librarySources';
import { toastError } from './linkToast';
import type { Entity } from '@/types';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('./linkToast', async (importOriginal) => ({ ...(await importOriginal<object>()), toastError: vi.fn() }));

const pick = (id: string): Pick<Entity, 'vrmPick'> => ({ vrmPick: { kind: 'library', id } });
const ash = (id: string): Entity => ({ id: 'ash', name: 'Ash', ...pick(id) });

/** The player's own library entity, and a world copy of an older revision. */
async function ownedCopy(data: Entity, held: Partial<Entity>): Promise<{ source: LibrarySource; copy: Entity }> {
  await LIBRARIES.entity.store({ id: `lib-${data.id}`, name: data.name, createdAt: '2026-01-01T00:00:00.000Z', data });
  const source = { ...(await libraryItems('entity')).find((item) => item.id === `lib-${data.id}`)!, data };
  return { source, copy: { id: 'w1', name: 'Wren', aiDescription: 'As held.', ...held, link: { ...linkToSource(source), sourceRevision: 'older' } } };
}

/** Hold every call of a read until the test lets it go. */
function hold<K extends 'media' | 'avatars'>(which: K) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let spy: { mock: { calls: unknown[][] } };
  if (which === 'media') {
    const read = libraryMedia.loadMediaHashes;
    spy = vi.spyOn(libraryMedia, 'loadMediaHashes').mockImplementation(async (...args) => { await gate; return read(...args); });
  } else {
    // Only the repair reads the library's cards, for the Supporter Copy rule.
    const read = ModelStorageService.getModelMetadata.bind(ModelStorageService);
    spy = vi.spyOn(ModelStorageService, 'getModelMetadata').mockImplementation(async (...args) => { await gate; return read(...args); });
  }
  return {
    started: () => waitFor(() => expect(spy.mock.calls.length).toBeGreaterThan(0)),
    release: () => act(async () => { release(); await gate; }),
  };
}

/** Long enough for a repair or sync that should not run to have run. */
const settle = () => act(async () => { await new Promise((resolve) => { setTimeout(resolve, 60); }); });
const notices = () => vi.mocked(toast.info).mock.calls.map(([text]) => String(text));
const repairNotices = () => notices().filter((text) => /Avatar/.test(text));

beforeEach(async () => {
  for (const { id } of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(id);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe('the Avatar repair when the World Editor opens', () => {
  it('places a library Avatar in a world where nothing is linked, and says so once', async () => {
    const heron = await seedAvatar('Heron');
    const { result } = openEditor({ worldLoad: {}, entities: [ash(heron.id)] });

    await waitFor(() => expect(result.current.entities[0].vrmPick?.kind).toBe('world'));
    const [[id, stored]] = Object.entries(result.current.vrmStore!);
    expect(result.current.entities[0].vrmPick).toEqual({ kind: 'world', id });
    expect(stored).toMatchObject({ name: 'Heron', file: { data: heron.file.data } });
    expect(repairNotices()).toHaveLength(1);
  });

  it('runs when the library items cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(EntityStorageService, 'getEntityMetadata').mockRejectedValue(new Error('gone'));
    const linked: Entity = { ...ash((await seedAvatar('Heron')).id), link: { libraryId: 'lib-ash', sourceRevision: 'r1' } };
    const { result } = openEditor({ worldLoad: {}, entities: [linked] });

    await waitFor(() => expect(result.current.entities[0].vrmPick?.kind).toBe('world'));
    // A linked copy the repair changed is not a Local Replacement.
    expect(result.current.entities[0].link).toEqual(linked.link);
  });

  it('names the count for several Avatars', async () => {
    const [heron, crane] = [await seedAvatar('Heron'), await seedAvatar('Crane')];
    openEditor({ worldLoad: {}, entities: [ash(heron.id), { ...ash(crane.id), id: 'b' }] });
    await waitFor(() => expect(repairNotices()).toHaveLength(1));
    expect(repairNotices()[0]).toContain('2');
  });

  it.each([['another world', 'elsewhere', 'library'], ['this world', 'w', 'world']])(
    'handles an Avatar saved from a Supporter Copy of %s', async (_case, sourceWorldId, kind) => {
      const [marked, plain] = [await seedAvatar('Heron'), await seedAvatar('Crane')];
      const library = await ModelStorageService.getModelMetadata();
      vi.spyOn(ModelStorageService, 'getModelMetadata').mockResolvedValue(library.map((model) => (
        model.id === marked.id ? { ...model, supporterCopy: { sourceWorldId } as typeof model.supporterCopy } : model
      )));
      const { result } = openEditor({ worldLoad: {}, entities: [ash(marked.id), { ...ash(plain.id), id: 'b' }] });
      // The unmarked Avatar shows that the repair ran.
      await waitFor(() => expect(result.current.entities[1].vrmPick?.kind).toBe('world'));
      expect(result.current.entities[0].vrmPick?.kind).toBe(kind);
    },
  );

  it('runs once for each load, across openings', async () => {
    const { id } = await seedAvatar('Heron');
    const worldLoad = {};
    const first = openEditor({ worldLoad, entities: [ash(id)] });
    await waitFor(() => expect(repairNotices()).toHaveLength(1));
    first.unmount();

    // Exit Without Saving put the pick back, in the same load.
    const second = openEditor({ worldLoad, entities: [ash(id)] });
    await settle();
    expect(second.result.current.entities[0].vrmPick?.kind).toBe('library');
    expect(repairNotices()).toHaveLength(1);

    act(() => second.result.current.setWorldLoad({}));
    await waitFor(() => expect(second.result.current.entities[0].vrmPick?.kind).toBe('world'));
    expect(repairNotices()).toHaveLength(2);
  });

  it('leaves the world as it was when a read fails, says so once beside a failed sync, and tries again next time', async () => {
    const { id } = await seedAvatar('Heron');
    const { copy } = await ownedCopy(libraryEntity({ id: 'wren', ...pick(id) }), {});
    const failing = vi.spyOn(ModelStorageService, 'getModelHashes').mockRejectedValue(new Error('gone'));
    const worldLoad = {};
    const entities = [copy, ash(id)];
    const first = openEditor({ worldLoad, entities });
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    await settle();
    expect(toastError).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.stringMatching(/Avatar library/));
    expect(first.result.current.entities).toBe(entities);
    first.unmount();

    failing.mockRestore();
    const second = openEditor({ worldLoad, entities: [ash(id)] });
    await waitFor(() => expect(second.result.current.entities[0].vrmPick?.kind).toBe('world'));
  });

  it('tries again when the editor closed before the read ended', async () => {
    const { id } = await seedAvatar('Heron');
    const worldLoad = {};
    const reading = hold('avatars');
    const first = openEditor({ worldLoad, entities: [ash(id)] });
    await reading.started();
    first.unmount();
    await reading.release();

    const second = openEditor({ worldLoad, entities: [ash(id)] });
    await waitFor(() => expect(second.result.current.entities[0].vrmPick?.kind).toBe('world'));
  });

  it('drops its work when a load it has not seen yet was called, and tries again next time', async () => {
    const { id } = await seedAvatar('Heron');
    const worldLoad = {};
    const isLoadPending = vi.fn(() => true);
    const entities = [ash(id)];
    const first = openEditor({ worldLoad, isLoadPending, entities });
    await waitFor(() => expect(isLoadPending).toHaveBeenCalled());
    await settle();
    expect(first.result.current.entities).toBe(entities);
    expect(repairNotices()).toEqual([]);
    first.unmount();

    const second = openEditor({ worldLoad, isLoadPending: () => false, entities });
    await waitFor(() => expect(second.result.current.entities[0].vrmPick?.kind).toBe('world'));
  });

  it('leaves a reloaded copy open to sync when the repair gives its Avatar another id', async () => {
    const { id } = await seedAvatar('Heron');
    const { copy } = await ownedCopy(libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }] }), pick(id));
    const reading = hold('media');
    const { result } = openEditor({ worldLoad: {}, entities: [copy] });
    await reading.started();
    await waitFor(() => expect(result.current.entities[0].vrmPick?.kind).toBe('world'));

    act(() => {
      result.current.setEntities([copy]);
      result.current.setVrmStore(undefined);
      result.current.setWorldLoad({});
    });
    await waitFor(() => expect(result.current.entities[0].vrmPick?.kind).toBe('world'));
    await reading.release();
    await waitFor(() => expect(result.current.entities[0].aiDescription).toBe('Revised.'));
  });

  it('keeps what the author changes while it reads', async () => {
    const [heron, crane] = [await seedAvatar('Heron'), await seedAvatar('Crane')];
    const reading = hold('avatars');
    const { result } = openEditor({ worldLoad: {}, entities: [ash(heron.id), { ...ash(crane.id), id: 'b' }] });
    await reading.started();
    const mine = { kind: 'default' } as const;
    act(() => result.current.setEntities(([a, b]) => [{ ...a, name: 'Ash the Elder' }, { ...b, vrmPick: mine }, { id: 'new', name: 'New' }]));
    await reading.release();

    await waitFor(() => expect(result.current.entities[0].vrmPick?.kind).toBe('world'));
    expect(result.current.entities.map((e) => e.name)).toEqual(['Ash the Elder', 'Ash', 'New']);
    expect(result.current.entities[1].vrmPick).toEqual(mine);
    expect(Object.values(result.current.vrmStore!).map((vrm) => vrm.name)).toEqual(['Heron']);
  });
});

describe('the Avatar repair beside library sync', () => {
  const revised = (id: string) => libraryEntity({ id: 'wren', aiDescription: 'Revised.', images: [{ data: PNG }], ...pick(id) });

  it('lands while sync reads, and sync still updates the copy and keeps the Avatar', async () => {
    const { id } = await seedAvatar('Heron');
    const { copy, source } = await ownedCopy(revised(id), pick(id));
    const syncing = hold('media');
    const { result } = openEditor({ worldLoad: {}, entities: [copy, ash(id)] });
    await syncing.started();
    await waitFor(() => expect(result.current.entities.map((e) => e.vrmPick?.kind)).toEqual(['world', 'world']));
    await syncing.release();

    await waitFor(() => expect(result.current.entities[0].aiDescription).toBe('Revised.'));
    expect(result.current.entities[0].link).toMatchObject({ sourceRevision: source.revision });
    expect(result.current.entities[0].link?.localReplacement).toBeUndefined();
    const [stored] = Object.keys(result.current.vrmStore!);
    expect(Object.keys(result.current.vrmStore!)).toEqual([stored]);
    expect(result.current.entities.map((e) => e.vrmPick)).toEqual([{ kind: 'world', id: stored }, { kind: 'world', id: stored }]);
  });

  it('lands after sync, and keeps the update', async () => {
    const { id } = await seedAvatar('Heron');
    const { copy } = await ownedCopy(revised(id), pick(id));
    const repairing = hold('avatars');
    const { result } = openEditor({ worldLoad: {}, entities: [copy, ash(id)] });
    await repairing.started();
    await waitFor(() => expect(result.current.entities[0].aiDescription).toBe('Revised.'));
    await repairing.release();

    await waitFor(() => expect(result.current.entities[1].vrmPick?.kind).toBe('world'));
    expect(result.current.entities[0]).toMatchObject({ aiDescription: 'Revised.', vrmPick: result.current.entities[1].vrmPick });
    expect(Object.keys(result.current.vrmStore!)).toHaveLength(1);
  });

  it("keeps an author's edit made before the repair lands, which sync then skips", async () => {
    const { id } = await seedAvatar('Heron');
    const { copy } = await ownedCopy(revised(id), pick(id));
    const syncing = hold('media');
    const repairing = hold('avatars');
    const { result } = openEditor({ worldLoad: {}, entities: [copy] });
    await syncing.started();
    act(() => result.current.setEntities(([e]) => [{ ...e, aiDescription: 'My edit.' }]));
    await repairing.release();
    await waitFor(() => expect(result.current.entities[0].vrmPick?.kind).toBe('world'));
    await syncing.release();
    await settle();
    expect(result.current.entities[0]).toMatchObject({ aiDescription: 'My edit.', link: { sourceRevision: 'older' } });
  });
});
