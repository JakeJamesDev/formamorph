// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import EntityStorageService from '@/services/EntityStorageService';
import WorldStorageService from '@/services/WorldStorageService';
import { addCopyToStoredWorld } from './addToStoredWorld';
import { affectedCopies, applyUpdate, type LiveWorld } from './componentUpdateRun';
import { contentMatchesSource, linkToSource, type LibrarySource } from './linkedContent';
import { saveCopyToLibrary, toLibraryItem } from './librarySources';
import { buildEntityCardData, parseEntityCardData } from './entityFile';
import { planOwnedWriteBack } from './libraryWriteBack';
import { adoptOwnedTraits, traitWorldOf } from './portableTraits';
import { remintOwnedTraits } from './ownedTraits';
import { conditionsOf } from './requirementRows';
import { useLibraryLinking } from './useLibraryLinking';
import type { Entity, Item, Stat, TraitRequirement, WorldOption } from '@/types';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));

/** A world's Lamp and Style. Two worlds hold the same names under ids of their own. */
const listsOf = (world: string) => ({
  items: [{ id: `${world}-lamp`, name: 'Lamp' }] as Item[],
  options: [{
    id: `${world}-style`, name: 'Style', type: 'choice', shownToPlayer: true, midGame: false,
    values: [{ id: `${world}-grim`, name: 'Grim' }], default: `${world}-grim`,
  }] as WorldOption[],
});
const HOME = listsOf('home');
const AWAY = listsOf('away');
const NOWHERE: typeof HOME = { items: [], options: [] };

/** What the editor's picker stores in the home world: the item has no name, the Option has both. */
const PICKED: TraitRequirement[] = [
  { kind: 'item', id: 'home-lamp', status: 'owned' },
  { kind: 'option', id: 'home-style', name: 'Style', valueId: 'home-grim', valueName: 'Grim' },
];

/** The same Conditions as the library stores them. */
const NAMED = PICKED.map((c) => (c.kind === 'item' ? { ...c, name: 'Lamp' } : c));

/** The same Conditions after a bind to a world that held neither. */
const LOST = PICKED.map((c) => ({ ...c, id: '', ...(c.kind === 'option' ? { valueId: '' } : {}) }) as TraitRequirement);

/** An entity that holds `all` in each kind of gate it can own. */
function gated(all: TraitRequirement[], over: Partial<Entity> = {}): Entity {
  const rows = [{ all }];
  return {
    id: 'wren', name: 'Wren', kind: 'unique',
    traits: [{ id: 't-oath', name: 'Oath', modifiers: [], requires: rows }],
    enabledWhen: rows,
    routines: [{ id: 'r-night', name: 'Night', requires: rows, starts: [] }],
    stats: [{ id: 's-calm', name: 'Calm', type: 'number', value: 1, min: 0, max: 5, enabledWhen: rows } as Stat],
    ...over,
  };
}

const GATES: Record<string, (entity: Entity) => TraitRequirement[]> = {
  "a trait's Requires": (entity) => conditionsOf(entity.traits?.[0].requires),
  'the Enabled gate': (entity) => conditionsOf(entity.enabledWhen),
  "a Routine's Requires": (entity) => conditionsOf(entity.routines?.[0].requires),
  "an own stat's gate": (entity) => conditionsOf(entity.stats?.[0].enabledWhen),
};

/** The item, Option and value ids that every gate names. */
const targetsIn = (entity: Entity) => Object.fromEntries(Object.entries(GATES).map(([gate, read]) => [
  gate, read(entity).map((c) => (c.kind === 'option' ? `${c.id} ${c.valueId}` : c.id)),
]));
const everyGate = <T,>(value: T) => Object.fromEntries(Object.keys(GATES).map((gate) => [gate, value]));
const HOME_TARGETS = everyGate(['home-lamp', 'home-style home-grim']);
const AWAY_TARGETS = everyGate(['away-lamp', 'away-style away-grim']);

const noConnections = { placeholders: {}, locations: {}, newLocations: [], newPlaceholders: [] };

async function storeHome(entities: Entity[]) {
  await WorldStorageService.storeWorld({
    id: 'w-home', name: 'Sedge Landing',
    data: {
      worldOverview: { name: 'Sedge Landing' }, stats: [], traits: [], statUpdates: [], locations: [], dictionaries: [], placeholders: [],
      entities: entities as unknown as unknown[], ...HOME,
    },
  });
}

/** The World Editor's linking hook, open on a world that holds `lists` and `entities`. */
function openEditor(entities: Entity[], lists = HOME) {
  const noop = vi.fn();
  const added: Entity[] = [];
  const synced: Entity[][] = [];
  const hook = renderHook(() => useLibraryLinking({
    items: lists.items, worldOptions: lists.options,
    worldId: 'w-home', worldName: 'Sedge Landing', entities, dictionaries: [], placeholders: [], worldPlaceholders: [],
    placeholderGroups: [], locations: [], traits: [], traitGroups: [], stats: [], statGroups: [],
    updateEntity: noop, updateDictionary: noop, setEntities: (next) => { synced.push(next); }, setDictionaries: noop,
    addEntityToWorld: (entity) => { added.push(entity); }, addBookToWorld: noop, addPlaceholder: noop, addLocation: noop,
    vrmStore: undefined, setVrmStore: noop, mediaList: undefined, setMediaList: noop, setOwnedLibraryIds: noop, reopenPicker: noop,
    exportEntity: noop, exportDictionary: noop, supporterCopy: null,
  }));
  return { ...hook, added, synced };
}

/** A library item that holds the Conditions exactly as `entity` does. */
const inLibrary = (entity: Entity) => saveCopyToLibrary(entity, []);

async function savedEntity(): Promise<Entity> {
  await waitFor(async () => expect(await EntityStorageService.getEntityMetadata()).toHaveLength(1));
  return EntityStorageService.getEntityData((await EntityStorageService.getEntityMetadata())[0].id);
}

beforeEach(async () => {
  for (const row of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(row.id);
  for (const id of await WorldStorageService.getWorldIds()) await WorldStorageService.deleteWorld(id);
});
afterEach(cleanup);

describe('the item and Option a library entity\'s Conditions name', () => {
  it('stay when it is added to a stored world', async () => {
    await storeHome([]);
    const source: LibrarySource = { id: 'lib-1', name: 'Wren', revision: 'r1', owned: true };

    await addCopyToStoredWorld('w-home', gated(PICKED), source, noConnections);
    const [copy] = (await WorldStorageService.getWorldData('w-home') as unknown as { entities: Entity[] }).entities;

    expect(targetsIn(copy)).toEqual(HOME_TARGETS);
  });

  it('stay when it is added in the World Editor', async () => {
    const { result, added } = openEditor([]);
    await act(async () => { await result.current.beginAdd([{ kind: 'entity', item: gated(PICKED) }]); });

    expect(targetsIn(added[0])).toEqual(HOME_TARGETS);
  });

  it('stay when an opened world takes a new revision', async () => {
    const source = await inLibrary(gated(PICKED, { aiDescription: 'Revised.' }));
    const { synced } = openEditor([gated(PICKED, { link: { libraryId: source.id, sourceRevision: 'older' } })]);

    await waitFor(() => expect(synced).toHaveLength(1));
    expect(synced[0][0].aiDescription).toBe('Revised.');
    expect(targetsIn(synced[0][0])).toEqual(HOME_TARGETS);
  });

  it('come back by name when a copy that lost them takes a new revision', async () => {
    const source = await inLibrary(gated(NAMED));
    const { synced } = openEditor([gated(LOST, { link: { libraryId: source.id, sourceRevision: 'older' } })], AWAY);

    await waitFor(() => expect(synced).toHaveLength(1));
    expect(targetsIn(synced[0][0])).toEqual(AWAY_TARGETS);
  });

  it('are saved to the library with their current names, and bind by name in another world', async () => {
    // The author renamed the Option after picking it.
    const entity = gated(PICKED.map((c) => (c.kind === 'option' ? { ...c, name: 'Mood', valueName: 'Dark' } : c)));
    const { result } = openEditor([entity]);
    await act(async () => { result.current.controlFor(entity, false).onFace(); });
    const saved = await savedEntity();

    expect(targetsIn(saved)).toEqual(HOME_TARGETS);
    for (const read of Object.values(GATES)) expect(read(saved).map((c) => c.name)).toEqual(['Lamp', 'Style']);
    const joined = adoptOwnedTraits(saved, traitWorldOf({ traits: [], ...AWAY })!);
    expect(targetsIn(joined)).toEqual(AWAY_TARGETS);
  });

  it('stay when Check for Updates writes to the open world', async () => {
    const source = await inLibrary(gated(PICKED, { aiDescription: 'Revised.' }));
    const written: Entity[] = [];
    const live: LiveWorld = {
      id: 'w-home', name: 'Sedge Landing', ...HOME, traits: [], traitGroups: [],
      entities: [gated(PICKED, { link: { libraryId: source.id, sourceRevision: 'older' } })],
      dictionaries: [], placeholders: [], locations: [],
      writeItem: (item) => { written.push(item as Entity); }, addPlaceholder: vi.fn(),
    };
    const [row] = await affectedCopies(source, [live]);
    await applyUpdate(row, 'update', source, source.data!, [live]);

    expect(targetsIn(written[0])).toEqual(HOME_TARGETS);
  });
});

describe('a world save, for a linked entity with item and Option Conditions', () => {
  const save = async (copy: Entity, lists = HOME) => (await planOwnedWriteBack({
    ...lists, worldId: 'w-home', entities: [copy], dictionaries: [], placeholders: [], placeholderGroups: [], locations: [], traits: [], traitGroups: [], supporterCopy: null,
  }))();
  const linked = (source: LibrarySource, all: TraitRequirement[]) => gated(all, { link: linkToSource(source) });

  it('names the item in an older library entity once', async () => {
    const source = await inLibrary(gated(PICKED));

    expect(await save(linked(source, PICKED))).toHaveLength(1);
    const saved = await savedEntity();
    expect(GATES['the Enabled gate'](saved)[0]).toMatchObject({ id: 'home-lamp', name: 'Lamp' });
    expect(await save(linked({ ...source, data: saved }, PICKED))).toEqual([]);
  });

  it('keeps a good library entity when only the copy lost its targets', async () => {
    const source = await inLibrary(gated(PICKED));

    await save(linked(source, LOST));

    expect(targetsIn(await savedEntity())).toEqual(HOME_TARGETS);
  });

  it('writes an edit and keeps the targets only the copy lost', async () => {
    const source = await inLibrary(gated(PICKED));

    expect(await save({ ...linked(source, LOST), aiDescription: 'Edited.' }, NOWHERE)).toHaveLength(1);

    const saved = await savedEntity();
    expect(saved.aiDescription).toBe('Edited.');
    expect(targetsIn(saved)).toEqual(HOME_TARGETS);
  });

  it('keeps a library entity that names its item when the copy lost it', async () => {
    const source = await inLibrary(gated(NAMED));

    expect(await save(linked(source, LOST), NOWHERE)).toEqual([]);

    expect(targetsIn(await savedEntity())).toEqual(HOME_TARGETS);
  });

  it('keeps the names when the world deletes the item and Option, so another world still binds them', async () => {
    const source = await inLibrary(gated(NAMED));

    await save({ ...linked(source, PICKED), aiDescription: 'Edited.' }, NOWHERE);

    const joined = adoptOwnedTraits(await savedEntity(), traitWorldOf({ traits: [], ...AWAY })!);
    expect(targetsIn(joined)).toEqual(AWAY_TARGETS);
  });

  it('matches its named library entity, so Link to Library offers it', async () => {
    const world = traitWorldOf({ traits: [], ...HOME })!;

    expect(contentMatchesSource(gated(PICKED), gated(NAMED), world)).toBe(true);
    expect(contentMatchesSource(gated(PICKED), gated([NAMED[1]]), world)).toBe(false);
  });
});

describe('the item a linked stat or trait requires in place of its Blueprint', () => {
  /** A world whose Blueprints hold a Calm stat and an Oath trait under ids of its own. */
  const worldOf = (world: string) => traitWorldOf({
    ...(world === 'home' ? HOME : AWAY),
    traits: [{ id: `${world}-oath`, name: 'Oath', groupId: `${world}-tbp`, modifiers: [] }],
    traitGroups: [{ id: `${world}-tbp`, name: 'Blueprints', parentId: null, system: 'blueprints' }],
    stats: [{ id: `${world}-calm`, name: 'Calm', type: 'number', value: 1, min: 0, max: 5, groupId: `${world}-sbp` } as Stat],
    statGroups: [{ id: `${world}-sbp`, name: 'Blueprints', parentId: null, system: 'blueprints' }],
  })!;
  const override = { value: [{ all: [PICKED[0]] }], blueprint: [] };
  const wren: Entity = {
    id: 'wren', name: 'Wren', kind: 'unique',
    statLinks: [{ id: 'sl', originalId: 'home-calm', kind: 'stat', originalName: 'Calm', groupId: null, overrides: { 'home-calm': { enabledWhen: override } } }],
    traitLinks: [{ id: 'tl', originalId: 'home-oath', kind: 'trait', originalName: 'Oath', groupId: null, overrides: { 'home-oath': { requires: override } } }],
  };
  const requiredBy = (entity: Entity, world: string) => [
    ...conditionsOf(entity.statLinks?.[0].overrides?.[`${world}-calm`]?.enabledWhen?.value),
    ...conditionsOf(entity.traitLinks?.[0].overrides?.[`${world}-oath`]?.requires?.value),
  ];
  const named = (id: string) => ({ kind: 'item', id, status: 'owned', name: 'Lamp' });

  it('is stored by name, and binds by name in another world', () => {
    const stored = toLibraryItem(wren, [], [], worldOf('home'));
    expect(requiredBy(stored, 'home')).toEqual([named('home-lamp'), named('home-lamp')]);

    const joined = adoptOwnedTraits(stored, worldOf('away'));
    expect(requiredBy(joined, 'away')).toEqual([named('away-lamp'), named('away-lamp')]);
  });

  it('is carried by name on an exported card', () => {
    const card = buildEntityCardData(wren, [], {}, undefined, worldOf('home'));
    const joined = adoptOwnedTraits(parseEntityCardData(JSON.parse(JSON.stringify(card))), worldOf('away'));
    expect(requiredBy(joined, 'away')).toEqual([named('away-lamp'), named('away-lamp')]);
  });

  it('follows the entity\'s own trait when the copy takes fresh ids', () => {
    const own = { value: [{ all: [{ kind: 'trait', id: 't-vow' } as TraitRequirement] }], blueprint: [] };
    const vowed: Entity = {
      ...wren, traits: [{ id: 't-vow', name: 'Vow', modifiers: [] }],
      statLinks: [{ ...wren.statLinks![0], overrides: { 'home-calm': { enabledWhen: own } } }],
      traitLinks: [{ ...wren.traitLinks![0], overrides: { 'home-oath': { requires: own } } }],
    };
    const copy = remintOwnedTraits(vowed);

    expect(copy.traits![0].id).not.toBe('t-vow');
    expect(requiredBy(copy, 'home').map((r) => 'id' in r && r.id)).toEqual([copy.traits![0].id, copy.traits![0].id]);
  });

  it('reads the same in the copy and its library entity', () => {
    const stored = toLibraryItem(wren, [], [], worldOf('home'));
    const joined = adoptOwnedTraits(stored, worldOf('away'));

    expect(contentMatchesSource(wren, stored, worldOf('home'))).toBe(true);
    expect(contentMatchesSource(joined, stored, worldOf('away'))).toBe(true);
    // With no world to bind them in, the two compare by the names they store.
    expect(contentMatchesSource(joined, stored)).toBe(true);
    const bare = { ...stored, statLinks: stored.statLinks!.map(({ overrides: _o, ...link }) => link) };
    expect(contentMatchesSource(wren, bare, worldOf('home'))).toBe(false);
  });
});
