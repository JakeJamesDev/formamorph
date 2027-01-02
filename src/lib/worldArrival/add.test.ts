// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ModelStorageService from '@/services/ModelStorageService';
import type { LinkableContent } from '@/lib/linkedContent';
import type { ConnectionPlan } from '@/lib/worldReferences';
import type { Entity, LinkedGalleryImage, MediaEntry, MediaList } from '@/types';
import {
  blueprintWorld, CONTENT_KINDS, libraryBook, libraryEntity, MASK, OGG, PNG, seedAvatar, type ContentKind,
} from '@/test/worldArrivalKinds';
import { applyArrivals, ArrivalReadError, loadArrivals, type ArrivalWorld } from './index';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
afterEach(() => vi.restoreAllMocks());

const NO_ANSWERS: ConnectionPlan = { placeholders: {}, locations: {}, newLocations: [], newPlaceholders: [] };

/** Load, then Apply, one Add arrival per item. */
async function add(world: ArrivalWorld, ...items: LinkableContent[]) {
  const reads = await loadArrivals(items, world.worldOverview);
  return applyArrivals(world, items.map((item) => ({ kind: 'add' as const, item, answers: NO_ANSWERS })), reads);
}

const arrivedEntity = (world: ArrivalWorld): Entity => world.entities!.at(-1)!;
const listOf = (world: ArrivalWorld): MediaList => world.worldOverview?.mediaList ?? {};
const linkedEntry = (world: ArrivalWorld, link: unknown): MediaEntry | undefined =>
  listOf(world)[(link as LinkedGalleryImage).mediaId];

interface AddCase {
  item: () => LinkableContent | Promise<LinkableContent>;
  plays: (world: ArrivalWorld, chipsRemoved: number) => void;
}

const CASES: Record<ContentKind, AddCase> = {
  avatar: {
    item: async () => libraryEntity({ vrmPick: { kind: 'library', id: (await seedAvatar('Heron')).id } }),
    plays: (world) => {
      const [[storeId, stored]] = Object.entries(world.worldOverview?.vrmStore ?? {});
      expect(stored.name).toBe('Heron');
      expect(arrivedEntity(world).vrmPick).toEqual({ kind: 'world', id: storeId });
    },
  },
  image: {
    item: () => libraryEntity({ images: [{ data: PNG, name: 'Portrait' }] }),
    plays: (world) => expect(linkedEntry(world, arrivedEntity(world).images![0])).toMatchObject({ name: 'Portrait', data: PNG }),
  },
  layeredImage: {
    item: () => libraryEntity({
      images: [{ layered: { name: 'Rig', layers: [{ id: 'l1', name: 'Base', variants: [{ data: PNG }, { data: MASK }] }] } }],
    }),
    plays: (world) => {
      const entry = linkedEntry(world, arrivedEntity(world).images![0]);
      expect(entry).toMatchObject({ name: 'Rig', kind: 'layered' });
      const variants = entry?.kind === 'layered' ? entry.layers[0].variants : [];
      expect(variants.map((v) => linkedEntry(world, v))).toMatchObject([{ data: PNG }, { data: MASK }]);
    },
  },
  sound: {
    item: () => libraryEntity({ sound: { data: OGG, type: 'audio/ogg', name: 'Call.ogg', size: 3 } }),
    plays: (world) => expect(linkedEntry(world, arrivedEntity(world).sound)).toMatchObject({ name: 'Call', kind: 'sound', data: OGG }),
  },
  chipInText: {
    item: () => libraryEntity({ aiDescription: 'Wears {{ph:w-garb:world:p1}}.' }),
    plays: (world, chipsRemoved) => {
      expect(arrivedEntity(world).aiDescription).toBe('Wears .');
      expect(chipsRemoved).toBe(1);
    },
  },
  copy: {
    item: () => libraryEntity({
      placeholders: [{ id: 'c-garb', name: 'Garb', blueprintId: 'theirs', values: [{ id: 'v', text: 'cloak' }] }],
      blueprints: [{ id: 'theirs', name: 'Garb', values: [{ id: 'tv', text: 'tabard' }] }],
    }),
    plays: (world) => {
      expect(arrivedEntity(world).placeholders).toMatchObject([{ blueprintId: 'w-garb', values: [{ text: 'cloak' }] }]);
      expect(arrivedEntity(world)).not.toHaveProperty('blueprints');
    },
  },
  linkedTrait: {
    item: () => libraryEntity({ traitLinks: [{ id: 'k1', originalId: 'theirs', kind: 'trait', originalName: 'Brave', groupId: null }] }),
    plays: (world) => expect(arrivedEntity(world).traitLinks).toMatchObject([{ originalId: 'w-brave' }]),
  },
  linkedStat: {
    item: () => libraryEntity({ statLinks: [{ id: 'k2', originalId: 'theirs', kind: 'stat', originalName: 'Vigor', groupId: null }] }),
    plays: (world) => expect(arrivedEntity(world).statLinks).toMatchObject([{ originalId: 'w-vigor' }]),
  },
  linkedGroup: {
    item: () => libraryEntity({ traitLinks: [{ id: 'k3', originalId: 'theirs', kind: 'group', originalName: 'Virtues', groupId: null }] }),
    plays: (world) => expect(arrivedEntity(world).traitLinks).toMatchObject([{ originalId: 'w-virtues' }]),
  },
  // Skill ids travel raw, and the world supplies the Skills (`skills` R20).
  skill: {
    item: () => libraryEntity({ skills: ['their-skill'] }),
    plays: (world) => expect(arrivedEntity(world).skills).toEqual(['their-skill']),
  },
  effect: {
    item: () => libraryEntity({
      traits: [{ id: 't1', name: 'Cursed', modifiers: [{ id: 'r1', kind: 'effect', effectId: 'their-effect' }] }],
    }),
    plays: (world) => expect(arrivedEntity(world).traits![0].modifiers).toEqual([{ id: 'r1', kind: 'effect', effectId: 'their-effect' }]),
  },
  // A library item brings no Body, so the pick travels and the world supplies the Body.
  body: {
    item: () => libraryEntity({ body: { kind: 'body', id: 'their-body' } }),
    plays: (world) => expect(arrivedEntity(world).body).toEqual({ kind: 'body', id: 'their-body' }),
  },
  dictionary: {
    item: libraryBook,
    plays: (world) => {
      const tone = world.placeholders!.find((p) => p.name === 'Tone')!;
      expect(world.dictionaries![0].entries[0].value).toBe(`Speaks {{ph:${tone.id}:world:p1}}.`);
    },
  },
};

describe('an Add arrival', () => {
  it.each(CONTENT_KINDS)('brings its %s into the world', async (kind) => {
    const arrived = await add(blueprintWorld(), await CASES[kind].item());
    CASES[kind].plays(arrived.world, arrived.chipsRemoved);
  });

  it('shares one new placeholder and one file between two items that need them', async () => {
    const carries = (id: string): Entity => libraryEntity({
      id, images: [{ data: PNG }], aiDescription: 'Speaks {{ph:theirs-tone:world:p1}}.',
      sharedPlaceholders: [{ id: 'theirs-tone', name: 'Tone', values: [{ id: 'v', text: 'dry' }] }],
    });
    const { world } = await add(blueprintWorld(), carries('a'), carries('b'));
    const [first, second] = world.entities!;

    expect(world.placeholders!.filter((p) => p.name === 'Tone')).toHaveLength(1);
    expect(second.aiDescription).toBe(first.aiDescription);
    expect(Object.keys(listOf(world))).toHaveLength(1);
    expect(second.images).toEqual(first.images);
  });

  it('adds together the chips each item lost', async () => {
    const chipped = (id: string) => libraryEntity({ id, aiDescription: '{{ph:w-garb:world:p1}}' });
    expect((await add(blueprintWorld(), chipped('a'), chipped('b'))).chipsRemoved).toBe(2);
  });

  it('reuses the file and the Avatar the world already has, and returns those stores unchanged', async () => {
    const avatar = await seedAvatar('Stork');
    const base = blueprintWorld();
    const world: ArrivalWorld = {
      ...base,
      worldOverview: {
        mediaList: { m1: { id: 'm1', name: 'Held', kind: 'image', data: PNG } },
        vrmStore: { s1: { name: 'Held', file: avatar.file } },
      },
    };
    const arrived = await add(world, libraryEntity({ images: [{ data: PNG }], vrmPick: { kind: 'library', id: avatar.id } }));

    expect(arrivedEntity(arrived.world)).toMatchObject({ images: [{ mediaId: 'm1' }], vrmPick: { kind: 'world', id: 's1' } });
    expect(arrived.world.worldOverview).toBe(world.worldOverview);
  });

  it('changes no part it has nothing for', async () => {
    const world = blueprintWorld();
    const arrived = await add(world, libraryEntity());

    const changed = Object.keys(world).filter((key) => world[key as keyof ArrivalWorld] !== arrived.world[key as keyof ArrivalWorld]);
    expect(changed).toEqual(['entities']);
  });

  it('gives a pick of an Avatar this device lacks no Avatar, and leaves every other pick', async () => {
    const other: Entity = { id: 'held', name: 'Ash', vrmPick: { kind: 'library', id: 'elsewhere' } };
    const { world } = await add({ ...blueprintWorld(), entities: [other] }, libraryEntity({ vrmPick: { kind: 'library', id: 'gone' } }));

    expect(arrivedEntity(world)).not.toHaveProperty('vrmPick');
    expect(world.entities![0]).toBe(other);
  });

  it('keeps files embedded in a world with no Media List', async () => {
    const { world } = await add({ ...blueprintWorld(), worldOverview: {} }, libraryEntity({ images: [{ data: PNG }] }));

    expect(arrivedEntity(world).images).toEqual([{ data: PNG }]);
    expect(world.worldOverview).toEqual({});
  });

  it('applies to the world as it stands after Load', async () => {
    const item = libraryEntity({ images: [{ data: PNG }] });
    const loaded = blueprintWorld();
    const reads = await loadArrivals([item], loaded.worldOverview);
    const edited: ArrivalWorld = {
      ...loaded,
      entities: [{ id: 'new', name: 'Added meanwhile' }],
      worldOverview: { mediaList: { m2: { id: 'm2', name: 'Meanwhile', kind: 'image', data: MASK } } },
    };
    const { world } = applyArrivals(edited, [{ kind: 'add', item, answers: NO_ANSWERS }], reads);

    expect(world.entities!.map((e) => e.name)).toEqual(['Added meanwhile', 'Wren']);
    expect(Object.values(listOf(world)).map((entry) => entry.name)).toEqual(['Meanwhile', 'Wren 1']);
  });

  it('takes the files into a Media List that appears after Load', async () => {
    const item = libraryEntity({ images: [{ data: PNG }] });
    const reads = await loadArrivals([item], {});
    const { world } = applyArrivals({ ...blueprintWorld(), worldOverview: { mediaList: {} } }, [{ kind: 'add', item, answers: NO_ANSWERS }], reads);

    expect(linkedEntry(world, arrivedEntity(world).images![0])).toMatchObject({ data: PNG });
  });

  it('fails Load as a whole when the Avatar library cannot be read', async () => {
    vi.spyOn(ModelStorageService, 'getModelHashes').mockRejectedValue(new Error('gone'));
    const item = libraryEntity({ images: [{ data: PNG }], vrmPick: { kind: 'library', id: 'any' } });

    await expect(loadArrivals([item], { mediaList: {} })).rejects.toEqual(expect.objectContaining({ part: 'avatar' }));
    await expect(loadArrivals([item], { mediaList: {} })).rejects.toBeInstanceOf(ArrivalReadError);
  });

  it('fails Load when the library holds the Avatar but cannot read its file', async () => {
    const item = libraryEntity({ vrmPick: { kind: 'library', id: (await seedAvatar('Heron')).id } });
    // The library leaves such a record out of its hashes.
    vi.spyOn(ModelStorageService, 'getModelHashes').mockResolvedValue(new Map());

    await expect(loadArrivals([item], undefined)).rejects.toMatchObject({ part: 'avatar' });
  });

  it('adds an entity without an Avatar when the library no longer holds it', async () => {
    const { world } = await add({}, libraryEntity({ vrmPick: { kind: 'library', id: 'elsewhere' } }));

    expect(arrivedEntity(world).vrmPick).toBeUndefined();
  });
});
