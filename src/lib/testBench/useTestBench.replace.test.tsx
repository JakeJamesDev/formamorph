// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import * as libraryMedia from '@/lib/libraryMedia';
import { toastError } from '@/lib/linkToast';
import ModelStorageService from '@/services/ModelStorageService';
import { blueprintWorld, libraryEntity, OGG, PNG, seedAvatar } from '@/test/worldArrivalKinds';
import type { ReplacementPick } from '@/lib/sourceChecks';
import type { Entity, World } from '@/types';
import { useTestBench } from './useTestBench';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/linkToast', async (importOriginal) => ({ ...(await importOriginal<object>()), toastError: vi.fn() }));
// The server's answer is this suite's starting point, not its subject.
vi.mock('./useSourceChecks', () => {
  const checks = {
    status: 'done', copies: [], findings: [], checkedAt: undefined, run: () => {},
    missing: [{ id: 'w1', name: 'Wren', kind: 'entity', sourceId: 'gone', sourceName: 'Wren', required: false, status: 'not_found' }],
  };
  return { useSourceChecks: () => checks };
});
vi.mock('./useBenchPass', () => {
  const pass = { findings: [], failed: false, bytes: null };
  return { useBenchPass: () => pass };
});

const held: Entity = {
  // A Persona-Only entity, the kind of entity that keeps a list of places through the world migration.
  id: 'w1', name: 'Wren', persona: true, personaOnly: true, aiDescription: 'As held.', groupId: 'g-cast', locations: ['dock'], skills: ['w-heal'],
  body: { kind: 'body', id: 'w-body' }, link: { libraryId: 'gone' },
};
const ash: Entity = { id: 'other', name: 'Ash', vrmPick: { kind: 'library', id: 'elsewhere' } };

const pick = (brings: Partial<Entity>): ReplacementPick => ({
  source: { id: 'lib-9', name: 'Heron', revision: 'r9', owned: true }, data: libraryEntity({ name: 'Heron', ...brings }),
});

const wrapper = ({ children }: { children: ReactNode }) => <GameDataProvider>{children}</GameDataProvider>;

/** World Doctor over an open world whose copy `w1` lost its source, with the Replace picker open on it. */
function openPicker() {
  const view = renderHook(() => ({
    game: useGameData(),
    bench: useTestBench({ selectedLocationId: null, isMobile: false, advanced: true, navigateToItem: () => {} }),
  }), { wrapper });
  act(() => view.result.current.game.loadWorldData({
    id: 'w', statUpdates: [], ...blueprintWorld(), entities: [held, ash],
    entityGroups: [{ id: 'g-cast', name: 'Cast', parentId: null }],
    locations: [{ id: 'dock', name: 'Dock' }],
    worldOverview: { name: 'Sedge', mediaList: {} },
  } as unknown as World));
  act(() => view.result.current.bench.panelProps.issues.sources!.onRepair('w1', 'replace'));
  const world = () => view.result.current.game.getWorldData();
  return { ...view, world, replace: (chosen: ReplacementPick) => act(async () => { await view.result.current.bench.onReplacePicked(chosen); }) };
}

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe('Replace From Library in World Doctor', () => {
  it("places the item's files and keeps what the world owns on the copy", async () => {
    const { world, replace } = openPicker();
    await replace(pick({
      vrmPick: { kind: 'library', id: (await seedAvatar('Heron')).id }, images: [{ data: PNG }], skills: ['their-skill'],
      sound: { data: OGG, type: 'audio/ogg', name: 'Call.ogg', size: 3 }, body: { kind: 'body', id: 'their-body' },
    }));

    const [copy, other] = world().entities;
    const media = Object.values(world().worldOverview.mediaList!);
    expect(copy).toMatchObject({
      id: 'w1', name: 'Heron', groupId: 'g-cast', locations: ['dock'], skills: ['w-heal'], body: { kind: 'body', id: 'w-body' },
      vrmPick: { kind: 'world', id: Object.keys(world().worldOverview.vrmStore!)[0] },
      images: [{ mediaId: media.find((entry) => entry.kind === 'image')!.id }],
      sound: { mediaId: media.find((entry) => entry.kind === 'sound')!.id },
      link: { libraryId: 'lib-9', sourceRevision: 'r9' },
    });
    expect(other.vrmPick).toEqual({ kind: 'library', id: 'elsewhere' });
  });

  it('removes Blueprint chips from the copy and shows one notice', async () => {
    const { world, replace } = openPicker();
    await replace(pick({ aiDescription: 'Wears {{ph:w-garb:world:p1}}.' }));

    expect(world().entities[0].aiDescription).toBe('Wears .');
    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it('keeps an edit the author makes while the files load', async () => {
    const { result, world } = openPicker();
    const read = libraryMedia.loadMediaHashes;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.spyOn(libraryMedia, 'loadMediaHashes').mockImplementation(async (...args) => { await gate; return read(...args); });
    const replacing = result.current.bench.onReplacePicked(pick({ images: [{ data: PNG }] }));
    act(() => result.current.game.setEntities((list) => list.map((e) => (e.id === 'other' ? { ...e, name: 'Ash the Elder' } : e))));
    await act(async () => { release(); await replacing; });

    expect(world().entities.map((e) => e.name)).toEqual(['Heron', 'Ash the Elder']);
  });

  it.each([
    ['Avatar library', { vrmPick: { kind: 'library', id: 'any' } }, /Avatar library/],
    ['images', { images: [{ data: 'data:image/png;base64,!!!' }] }, /images/],
  ])('leaves the world as it was when it cannot read the %s', async (_part, brings, message) => {
    vi.spyOn(ModelStorageService, 'getModelHashes').mockRejectedValue(new Error('gone'));
    const { world, replace } = openPicker();
    const before = world().entities;
    await replace(pick(brings as Partial<Entity>));

    expect(world().entities).toBe(before);
    expect(toastError).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.stringMatching(message));
  });
});
