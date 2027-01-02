// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Entity } from '@/types';
import ModelStorageService from '@/services/ModelStorageService';
import { blueprintWorld, seedAvatar } from '@/test/worldArrivalKinds';
import { loadRepair, repairAvatars, type ArrivalWorld } from './index';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
afterEach(() => vi.restoreAllMocks());

const picking = (id: string, avatar: string): Entity => ({ id, name: id, vrmPick: { kind: 'library', id: avatar } });
const repair = async (world: ArrivalWorld) => repairAvatars(world, await loadRepair(world, 'w'));

describe('the Avatar repair', () => {
  it('returns the same world when there is nothing to place', async () => {
    const world: ArrivalWorld = { entities: [picking('a', 'elsewhere'), { id: 'b', name: 'b', vrmPick: { kind: 'default' } }] };
    expect(await repair(world)).toEqual({ world, avatars: 0 });
    expect((await repair(world)).world).toBe(world);
  });

  it('stores one Avatar for the two entities that pick it', async () => {
    const heron = await seedAvatar('Heron');
    const { world, avatars } = await repair({ ...blueprintWorld(), entities: [picking('a', heron.id), picking('b', heron.id)] });
    const [stored, ...others] = Object.keys(world.worldOverview!.vrmStore!);
    expect(others).toEqual([]);
    expect(world.entities!.map((entity) => entity.vrmPick)).toEqual(Array(2).fill({ kind: 'world', id: stored }));
    expect(avatars).toBe(1);
  });

  it('counts two library records of one file once', async () => {
    const [heron, again] = [await seedAvatar('Heron'), await seedAvatar('Heron')];
    expect(again.id).not.toBe(heron.id);
    const { world, avatars } = await repair({ entities: [picking('a', heron.id), picking('b', again.id)] });
    expect(Object.keys(world.worldOverview!.vrmStore!)).toHaveLength(1);
    expect(avatars).toBe(1);
  });

  it('uses an Avatar the world already stores, and counts it', async () => {
    const heron = await seedAvatar('Heron');
    // Stored without a hash, as an older world holds it.
    const vrmStore = { held: { name: 'Mine', file: heron.file } };
    const { world, avatars } = await repair({ worldOverview: { vrmStore }, entities: [picking('a', heron.id)] });
    expect(world.entities![0].vrmPick).toEqual({ kind: 'world', id: 'held' });
    expect(world.worldOverview!.vrmStore).toBe(vrmStore);
    expect(avatars).toBe(1);
  });

  it('repairs beside a pick this device cannot read, which stays', async () => {
    const elsewhere = picking('b', 'elsewhere');
    const { world } = await repair({ entities: [picking('a', (await seedAvatar('Heron')).id), elsewhere] });
    expect(world.entities![0].vrmPick?.kind).toBe('world');
    expect(world.entities![1]).toBe(elsewhere);
  });

  it('fails when the library holds an Avatar whose file it cannot read', async () => {
    const heron = await seedAvatar('Heron');
    // The library leaves such a record out of its hashes.
    vi.spyOn(ModelStorageService, 'getModelHashes').mockResolvedValue(new Map());
    await expect(repair({ entities: [picking('a', heron.id)] })).rejects.toMatchObject({ part: 'avatar' });
  });

  it('repairs a world whose pictures cannot be read', async () => {
    const broken = { ...picking('a', (await seedAvatar('Heron')).id), images: [{ data: 'data:image/png;base64,!!!' }] };
    const { world } = await repair({ worldOverview: { mediaList: {} }, entities: [broken] });
    expect(world.entities![0].vrmPick?.kind).toBe('world');
  });
});
