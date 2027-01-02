// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { SELF_ENTITY } from '@/lib/portableTraits';
import type { Dictionary, Entity, LinkedGalleryImage, MediaEntry } from '@/types';
import { NO_READS, updatedCopy } from '@/test/arrivedUpdate';
import {
  blueprintWorld, CONTENT_KINDS, libraryBook, libraryEntity, MASK, OGG, PNG, seedAvatar, type ContentKind,
} from '@/test/worldArrivalKinds';
import { applyArrivals, loadArrivals, type ArrivalWorld } from './index';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
afterEach(() => vi.restoreAllMocks());

const SOURCE: LibrarySource = { id: 'lib-1', name: 'Wren', revision: 'r2', owned: true };
const link = { libraryId: 'lib-1', sourceRevision: 'r1' };
const heldEntity = (over: Partial<Entity> = {}): Entity => ({ id: 'w1', name: 'Wren', aiDescription: 'As held.', link, ...over });
const heldBook = (over: Partial<Dictionary> = {}): Dictionary => ({ id: 'w1', name: 'Marsh Lore', entries: [], link, ...over });

/** Load, then Apply, one Update of the copy `w1`. */
async function update(world: ArrivalWorld, item: LinkableContent) {
  const reads = await loadArrivals([item], world.worldOverview);
  return applyArrivals(world, [{ kind: 'update', copyId: 'w1', item, source: SOURCE }], reads);
}

const copyIn = (world: ArrivalWorld): Entity => world.entities!.find((entity) => entity.id === 'w1')!;
const linkedEntry = (world: ArrivalWorld, held: unknown): MediaEntry | undefined =>
  world.worldOverview?.mediaList?.[(held as LinkedGalleryImage).mediaId];

interface UpdateCase {
  item: () => LinkableContent | Promise<LinkableContent>;
  /** What the copy holds before the update, where that decides the outcome. */
  held?: Partial<Entity>;
  plays: (world: ArrivalWorld, chipsRemoved: number) => void;
}

const CASES: Record<ContentKind, UpdateCase> = {
  avatar: {
    item: async () => libraryEntity({ vrmPick: { kind: 'library', id: (await seedAvatar('Heron')).id } }),
    held: { vrmPick: { kind: 'world', id: 'old' } },
    plays: (world) => {
      const [[storeId, stored]] = Object.entries(world.worldOverview?.vrmStore ?? {});
      expect(stored.name).toBe('Heron');
      expect(copyIn(world).vrmPick).toEqual({ kind: 'world', id: storeId });
    },
  },
  image: {
    item: () => libraryEntity({ images: [{ data: PNG, name: 'Portrait' }] }),
    plays: (world) => expect(linkedEntry(world, copyIn(world).images![0])).toMatchObject({ name: 'Portrait', data: PNG }),
  },
  layeredImage: {
    item: () => libraryEntity({
      images: [{ layered: { name: 'Rig', layers: [{ id: 'l1', name: 'Base', variants: [{ data: PNG }, { data: MASK }] }] } }],
    }),
    plays: (world) => {
      const entry = linkedEntry(world, copyIn(world).images![0]);
      const variants = entry?.kind === 'layered' ? entry.layers[0].variants : [];
      expect(variants.map((v) => linkedEntry(world, v))).toMatchObject([{ data: PNG }, { data: MASK }]);
    },
  },
  sound: {
    item: () => libraryEntity({ sound: { data: OGG, type: 'audio/ogg', name: 'Call.ogg', size: 3 } }),
    plays: (world) => expect(linkedEntry(world, copyIn(world).sound)).toMatchObject({ name: 'Call', kind: 'sound', data: OGG }),
  },
  chipInText: {
    item: () => libraryEntity({
      aiDescription: 'Wears {{ph:w-garb:world:p1}}.',
      placeholders: [{ id: 'c-garb', name: 'Garb', blueprintId: 'theirs', values: [{ id: 'v', text: 'a {{ph:theirs:world:p2}} cloak' }] }],
      blueprints: [{ id: 'theirs', name: 'Garb', values: [{ id: 'tv', text: 'tabard' }] }],
      traits: [{ id: 't1', name: 'Dressed', aiDescription: 'In {{ph:w-garb:world:p3}}.', modifiers: [] }],
    }),
    plays: (world, chipsRemoved) => {
      expect(copyIn(world).aiDescription).toBe('Wears .');
      expect(copyIn(world).placeholders![0].values[0].text).toMatch(/^a \{\{ph:w-garb:world:[^}]+\}\} cloak$/);
      expect(copyIn(world).traits![0].aiDescription).toBe('In {{ph:w-garb:world:p3}}.');
      expect(chipsRemoved).toBe(1);
    },
  },
  copy: {
    item: () => libraryEntity({
      placeholders: [{ id: 'c-garb', name: 'Garb', blueprintId: 'theirs', values: [{ id: 'v', text: 'cloak' }] }],
      blueprints: [{ id: 'theirs', name: 'Garb', values: [{ id: 'tv', text: 'tabard' }] }],
    }),
    plays: (world) => {
      expect(copyIn(world).placeholders).toMatchObject([{ blueprintId: 'w-garb', values: [{ text: 'cloak' }] }]);
      expect(copyIn(world)).not.toHaveProperty('blueprints');
    },
  },
  linkedTrait: {
    item: () => libraryEntity({ traitLinks: [{ id: 'k1', originalId: 'theirs', kind: 'trait', originalName: 'Brave', groupId: null }] }),
    plays: (world) => expect(copyIn(world).traitLinks).toMatchObject([{ originalId: 'w-brave' }]),
  },
  linkedStat: {
    item: () => libraryEntity({ statLinks: [{ id: 'k2', originalId: 'theirs', kind: 'stat', originalName: 'Vigor', groupId: null }] }),
    plays: (world) => expect(copyIn(world).statLinks).toMatchObject([{ originalId: 'w-vigor' }]),
  },
  linkedGroup: {
    item: () => libraryEntity({ traitLinks: [{ id: 'k3', originalId: 'theirs', kind: 'group', originalName: 'Virtues', groupId: null }] }),
    plays: (world) => expect(copyIn(world).traitLinks).toMatchObject([{ originalId: 'w-virtues' }]),
  },
  // The world owns which Skills and which Body its copy uses.
  skill: {
    item: () => libraryEntity({ skills: ['their-skill'] }),
    held: { skills: ['w-heal'] },
    plays: (world) => expect(copyIn(world).skills).toEqual(['w-heal']),
  },
  effect: {
    item: () => libraryEntity({
      traits: [{ id: 't1', name: 'Cursed', modifiers: [{ id: 'r1', kind: 'effect', effectId: 'their-effect' }] }],
    }),
    plays: (world) => expect(copyIn(world).traits![0].modifiers).toEqual([{ id: 'r1', kind: 'effect', effectId: 'their-effect' }]),
  },
  body: {
    item: () => libraryEntity({ body: { kind: 'body', id: 'their-body' } }),
    held: { body: { kind: 'body', id: 'w-body' } },
    plays: (world) => expect(copyIn(world).body).toEqual({ kind: 'body', id: 'w-body' }),
  },
  dictionary: {
    item: libraryBook,
    plays: (world) => {
      const tone = world.placeholders!.find((p) => p.name === 'Tone')!;
      expect(world.dictionaries![0].entries[0].value).toBe(`Speaks {{ph:${tone.id}:world:p1}}.`);
      expect(world.dictionaries![0].id).toBe('w1');
    },
  },
};

describe('an Update arrival', () => {
  it.each(CONTENT_KINDS)('brings its %s to the copy', async (kind) => {
    const { item, held, plays } = CASES[kind];
    const lists = kind === 'dictionary' ? { dictionaries: [heldBook()] } : { entities: [heldEntity(held)] };
    const arrived = await update({ ...blueprintWorld(), ...lists }, await item());
    plays(arrived.world, arrived.chipsRemoved);
  });

  it.each(['skills', 'body'] as const)('leaves a copy with no %s without one, since the item names its own world\'s', async (field) => {
    const item = libraryEntity({ skills: ['their-skill'], body: { kind: 'body', id: 'their-body' } });
    const { world } = await update({ ...blueprintWorld(), entities: [heldEntity()] }, item);
    expect(copyIn(world)).not.toHaveProperty(field);
  });

  it("removes a Blueprint chip from a dictionary's text", async () => {
    const item: Dictionary = { ...libraryBook(), entries: [{ id: 'e1', name: 'Reed', key: ['reed'], value: 'Wears {{ph:w-garb:world:p1}}.' }] };
    const { world, chipsRemoved } = await update({ ...blueprintWorld(), dictionaries: [heldBook()] }, item);
    expect([world.dictionaries![0].entries[0].value, chipsRemoved]).toEqual(['Wears .', 1]);
  });

  it('counts a chip that binding drops with the chips it scrubs', async () => {
    // The item's own text names its Blueprint, which binds to the world's before the scrub.
    const item = libraryEntity({
      aiDescription: 'Wears {{ph:theirs:world:p1}} and {{ph:w-garb:world:p2}}.',
      placeholders: [{ id: 'c-garb', name: 'Garb', blueprintId: 'theirs', values: [{ id: 'v', text: 'cloak' }] }],
      blueprints: [{ id: 'theirs', name: 'Garb', values: [{ id: 'tv', text: 'tabard' }] }],
    });
    const { world, chipsRemoved } = await update({ ...blueprintWorld(), entities: [heldEntity()] }, item);
    expect(copyIn(world).aiDescription).toBe('Wears  and .');
    expect(chipsRemoved).toBe(2);
  });

  it('changes only its own copy and the parts that copy needs', async () => {
    const other: Entity = { id: 'other', name: 'Ash', vrmPick: { kind: 'library', id: 'elsewhere' }, aiDescription: '{{ph:w-garb:world:p1}}' };
    const world = { ...blueprintWorld(), entities: [other, heldEntity()] };
    const arrived = await update(world, libraryEntity({ aiDescription: 'Revised.' }));

    expect(arrived.world.entities![0]).toBe(other);
    expect(arrived.chipsRemoved).toBe(0);
    const changed = Object.keys(world).filter((key) => world[key as keyof ArrivalWorld] !== arrived.world[key as keyof ArrivalWorld]);
    expect(changed).toEqual(['entities']);
  });

  it("keeps an entity's connected placeholder and adds the one its item newly names", async () => {
    const world = {
      ...blueprintWorld(), placeholders: [...blueprintWorld().placeholders!, { id: 'w-mood', name: 'Mood', values: [{ id: 'm', text: 'calm' }] }],
      entities: [heldEntity({ link: { ...link, connections: { 'theirs-tone': 'w-mood' } } })],
    };
    const named = (id: string, name: string) => ({ id, name, values: [{ id: 'v', text: 'dry' }] });
    const arrived = await update(world, libraryEntity({
      aiDescription: '{{ph:theirs-tone:world:p1}} {{ph:theirs-gait:world:p2}}', sharedPlaceholders: [named('theirs-tone', 'Tone'), named('theirs-gait', 'Gait')],
    }));

    expect(arrived.world.placeholders!.slice(world.placeholders.length).map((p) => p.name)).toEqual(['Gait']);
    const gait = arrived.world.placeholders!.at(-1)!.id;
    expect(copyIn(arrived.world)).toMatchObject({
      aiDescription: `{{ph:w-mood:world:p1}} {{ph:${gait}:world:p2}}`,
      link: { connections: { 'theirs-tone': 'w-mood', 'theirs-gait': gait } },
    });
  });

  it('binds an owned trait\'s Conditions to the world, and its "playing as" itself to the copy', async () => {
    const requires = [{ all: [{ kind: 'trait' as const, id: 'theirs', name: 'Brave' }, { kind: 'playingAs' as const, id: SELF_ENTITY, name: 'Wren' }] }];
    const { world } = await update({ ...blueprintWorld(), entities: [heldEntity()] }, libraryEntity({ traits: [{ id: 't1', name: 'Oath', modifiers: [], requires }] }));
    expect(copyIn(world).traits![0].requires).toEqual([
      { all: [{ kind: 'trait', id: 'w-brave', name: 'Brave' }, { kind: 'playingAs', id: 'w1', name: 'Wren' }] },
    ]);
  });

  it('returns the same world when the copy is gone', () => {
    const world = blueprintWorld();
    for (const item of [libraryEntity(), libraryBook()]) {
      expect(applyArrivals(world, [{ kind: 'update', copyId: 'w1', item, source: SOURCE }], NO_READS)).toEqual({ world, chipsRemoved: 0 });
      expect(applyArrivals(world, [{ kind: 'update', copyId: 'w1', item, source: SOURCE }], NO_READS).world).toBe(world);
    }
  });

  it('gives a pick of an Avatar this device lacks no Avatar', async () => {
    const { world } = await update({ ...blueprintWorld(), entities: [heldEntity()] }, libraryEntity({ vrmPick: { kind: 'library', id: 'gone' } }));
    expect(copyIn(world)).not.toHaveProperty('vrmPick');
  });
});

const chip = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: 'p' });
const book = (over: Partial<Dictionary> = {}): Dictionary => ({
  id: 'book-1', name: 'Sedge Lore', entries: [{ id: 'e1', name: 'Sedge', key: ['sedge'], value: 'Reeds.' }], ...over,
});
const person = (over: Partial<Entity> = {}): Entity => ({ id: 'ent-1', name: 'Wren', playerDescription: 'A ferryman.', ...over });

describe('an Update arrival, field by field', () => {
  const sedgeSource = { id: 'lib-1', name: 'Sedge Lore', revision: 'r2', owned: true };

  it('takes the authored content of the source and keeps what the world owns', () => {
    const copy = person({
      id: 'world-copy', groupId: 'group-1', order: 2, locations: ['loc-1'],
      link: { libraryId: 'lib-1', sourceRevision: 'r1' },
    });
    const next = updatedCopy(copy, person({ id: 'lib-1', name: 'Wren the Elder' }), {
      id: 'lib-1', name: 'Wren the Elder', revision: 'r2', owned: true,
    }).item;
    expect(next).toMatchObject({
      id: 'world-copy', groupId: 'group-1', order: 2, locations: ['loc-1'], name: 'Wren the Elder',
    });
    expect(next.link).toEqual({ libraryId: 'lib-1', sourceName: 'Wren the Elder', sourceRevision: 'r2' });
  });

  it('ignores the location references of the source and keeps the membership of the copy', () => {
    const copy = person({ locations: ['here'], link: { libraryId: 'lib-1' } });
    const source = person({ locationRefs: [{ id: 'there', name: 'Their Inn' }] });
    const next = updatedCopy(copy, source, { id: 'lib-1', name: 'Wren', revision: 'r2', owned: true }).item;
    expect(next.locations).toEqual(['here']);
    expect(next.locationRefs).toBeUndefined();
  });

  it('mints the placeholders of the source afresh and re-aims the chips of the copy at them', () => {
    const copy = book({
      placeholders: [{ id: 'p-old', name: 'River', values: [{ id: 'v1', text: 'Sedge' }] }],
      link: { libraryId: 'lib-1' },
    });
    const source = book({
      entries: [{ id: 'e1', name: 'Sedge', key: ['sedge'], value: `Beside the ${chip('p-lib')}.` }],
      placeholders: [{ id: 'p-lib', name: 'River', values: [{ id: 'v1', text: 'Sedge' }] }],
    });

    const next = updatedCopy(copy, source, sedgeSource).item;

    const minted = next.placeholders?.[0];
    expect(minted?.name).toBe('River');
    // Neither the id the source wrote nor the one the copy held: a fresh one this world owns.
    expect(minted?.id).not.toBe('p-lib');
    expect(minted?.id).not.toBe('p-old');
    // The chip follows the mint, so the updated text still resolves.
    expect(next.entries[0].value).toContain(minted?.id);
    expect(next.entries[0].value).not.toContain('p-lib');
  });

  it('routes a world reference through the stored connection even after the source renames it', () => {
    const worldShared = [{ id: 'w-cap', name: 'Royal Seat', values: [{ id: 'v1', text: 'Sedge' }] }];
    const copy = book({ link: { libraryId: 'lib-1', connections: { 's-cap': 'w-cap' } } });
    const source = book({
      entries: [{ id: 'e1', name: 'Seat', key: ['seat'], value: `Ruled from ${chip('s-cap')}.` }],
      // The source has since renamed the reference and changed its own value for it.
      sharedPlaceholders: [{ id: 's-cap', name: 'Crown City', values: [{ id: 'v9', text: 'Aldreth' }] }],
    });

    const result = updatedCopy(copy, source, sedgeSource, { placeholders: worldShared });

    expect(result.item.entries[0].value).toBe(`Ruled from ${chip('w-cap')}.`);
    expect(result.item.link?.connections).toEqual({ 's-cap': 'w-cap' });
    // The world's own value for the reference stands; nothing of the source's is copied over it.
    expect(result.toAdd).toEqual([]);
  });

  it('carries a location connection over, which no adopt pass settles', () => {
    const copy = person({
      locations: ['w-inn'],
      link: { libraryId: 'lib-1', connections: { 'src-inn': 'w-inn' } },
    });
    const source = person({ name: 'Wren the Elder', locationRefs: [{ id: 'src-inn', name: 'The Inn' }] });

    const next = updatedCopy(copy, source, { id: 'lib-1', name: 'Wren', revision: 'r2', owned: true }).item;

    expect(next.link?.connections).toEqual({ 'src-inn': 'w-inn' });
    expect(next.locations).toEqual(['w-inn']);
  });

  it('drops the connection for a reference the source no longer names', () => {
    const copy = book({ link: { libraryId: 'lib-1', connections: { 'src-gone': 'w-gone', 'src-cap': 'w-cap' } } });
    const worldShared = [{ id: 'w-cap', name: 'Capital', values: [{ id: 'v1', text: 'Sedge' }] }];
    const source = book({
      entries: [{ id: 'e1', name: 'Seat', key: ['seat'], value: `Ruled from ${chip('src-cap')}.` }],
      sharedPlaceholders: [{ id: 'src-cap', name: 'Capital', values: [{ id: 'v9', text: 'Aldreth' }] }],
    });

    const next = updatedCopy(copy, source, sedgeSource, { placeholders: worldShared }).item;

    // The stale key would otherwise keep the World Doctor reporting a connection nothing can repair.
    expect(next.link?.connections).toEqual({ 'src-cap': 'w-cap' });
  });

  it('gives a reference the source newly introduced a placeholder of its own and records it', () => {
    const copy = book({ link: { libraryId: 'lib-1', connections: {} } });
    const source = book({
      entries: [{ id: 'e1', name: 'Weather', key: ['weather'], value: `It is ${chip('s-new')}.` }],
      sharedPlaceholders: [{ id: 's-new', name: 'Weather', values: [{ id: 'v1', text: 'Raining' }] }],
    });

    const result = updatedCopy(copy, source, sedgeSource);

    expect(result.toAdd).toHaveLength(1);
    expect(result.toAdd[0].name).toBe('Weather');
    expect(result.item.link?.connections).toEqual({ 's-new': result.toAdd[0].id });
  });

  it('reuses the entry ids of the copy in order, so a selected entry survives the update', () => {
    const copy = book({ entries: [{ id: 'own-1', name: 'Sedge', key: ['sedge'], value: 'Reeds.' }] });
    const next = updatedCopy(
      copy,
      book({
        entries: [
          { id: 'lib-1', name: 'Sedge', key: ['sedge'], value: 'Rushes.' },
          { id: 'lib-2', name: 'Ferry', key: ['ferry'], value: 'A punt.' },
        ],
      }),
      sedgeSource,
    ).item;
    expect(next.entries[0]).toMatchObject({ id: 'own-1', value: 'Rushes.' });
    expect(next.entries[1].id).not.toBe('lib-2');
    expect(next.entries[1]).toMatchObject({ value: 'A punt.' });
  });
});
