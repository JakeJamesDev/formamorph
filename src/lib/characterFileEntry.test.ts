// Must load before importing the service: its singleton constructor opens IndexedDB.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EntityStorageService, { type StoredEntityRecord } from '@/services/EntityStorageService';
import { buildEntityCardData, importCharacterFile, parseEntityCardData } from './entityFile';
import { embedEntityCard } from './entityCard';
import { READABLE_FORMATS } from './contentFormat';
import { migrateLibraryEntity } from './version';
import { tinyWebp } from '@/test/webpFixture';
import type { Entity, Placeholder } from '@/types';

vi.mock('./version', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./version')>();
  return { ...actual, migrateLibraryEntity: vi.fn(actual.migrateLibraryEntity) };
});

const entry = vi.mocked(migrateLibraryEntity);
beforeEach(() => entry.mockClear());

const cardFile = (json: string) =>
  new File([embedEntityCard(tinyWebp(), json, { w: 4, h: 4 })], 'Mara.webp', { type: 'image/webp' });

const importCard = async (card: Record<string, unknown>): Promise<Entity> =>
  (await importCharacterFile(cardFile(JSON.stringify(card)), { deferVrm: true })).entity;

/** An old-shape character, as a v3.9.0 file and a Library record both held it. */
const OLD_MARA = {
  name: 'Mara',
  traits: [
    { id: 't-oath', name: 'Oath', requires: [{ kind: 'trait', id: 'w-paladin', name: 'Paladin', bearer: { kind: 'you' } }],
      statChanges: [{ statId: 'rage', value: 2, type: 'max' }], statToggles: [{ statId: 'rage', enabled: true }] },
  ],
  stats: [
    { id: 'rage', name: 'Rage', type: 'number', min: 0, max: 10, value: 1, enabled: false, morphBindings: ['Belly'],
      beforeCode: 'return 1;', code: 'diary(who, "Theirs.");' },
  ],
  placeholders: [{ id: 'ph', name: 'mood', values: ['calm', 'wry'], weights: { wry: 3 } }],
};

/** A def with each value id replaced by its place, so two reads that mint ids compare equal. */
const byPlace = (ph: Placeholder) => {
  const place = new Map(ph.values.map((v, i) => [v.id, `v${i}`]));
  return {
    ...ph,
    values: ph.values.map((v) => ({ ...v, id: place.get(v.id) })),
    weights: Object.fromEntries(Object.entries(ph.weights ?? {}).map(([id, w]) => [place.get(id) ?? id, w])),
  };
};

describe('the character file import on the Library entity entry', () => {
  it('runs the entry once on the file', async () => {
    await importCard({ formamorphKind: 'entity', version: '3.9.0', ...OLD_MARA });
    expect(entry).toHaveBeenCalledTimes(1);
  });

  it('refuses a file from a newer format before the entry runs', () => {
    const newer = { formamorphKind: 'entity', format: READABLE_FORMATS.entity + 1, name: 'Mara' };
    expect(() => parseEntityCardData(newer)).toThrow('requires a Formamorph update');
    expect(entry).not.toHaveBeenCalled();
  });

  it('reads an old file and the same character from the Library to equal traits, stats and placeholders', async () => {
    const file = await importCard({ formamorphKind: 'entity', version: '3.9.0', ...OLD_MARA });
    // The record type does not allow the old shapes this case stores.
    await EntityStorageService.storeEntity({ id: 'mara', name: 'Mara', data: { id: 'mara', ...OLD_MARA } as unknown as StoredEntityRecord['data'] });
    const stored = await EntityStorageService.getEntityData('mara');

    expect(file.traits).toEqual(stored.traits);
    expect(file.stats).toEqual(stored.stats);
    expect(file.placeholders!.map(byPlace)).toEqual(stored.placeholders!.map(byPlace));
    // The case holds an old shape in each field it compares.
    expect(file.traits![0].modifiers).toHaveLength(1);
    expect(file.stats![0].enabledWhen).toHaveLength(1);
    expect(file.stats![0].scripts).toHaveLength(2);
    expect(file.placeholders![0].values[0].text).toBe('calm');
  });
});

describe('the Library entity entry on a character file object', () => {
  const current = {
    id: 'mara', name: 'Mara', pronouns: 'she/her', aiDescription: 'A smith from {{ph:sp:world:p1}}.',
    images: [
      { data: 'data:portrait', requires: [{ all: [{ kind: 'trait', id: 't-oath', name: 'Oath' }] }] },
      { data: 'data:extra', name: 'Hurt' },
    ],
    enabledWhen: [{ all: [{ kind: 'time', dayparts: ['morning'] }] }],
    traits: [{
      id: 't-oath', name: 'Oath', groupId: 'g-vows', requires: [{ all: [{ kind: 'trait', id: 'w-paladin', name: 'Paladin', owner: { kind: 'you' } }] }],
      modifiers: [{ id: 'm', kind: 'stat', statId: 'rage', facet: 'max', amount: 2, target: 'global' }],
      scripts: [{ id: 'ts', timing: 'after', code: 'return 3;' }],
    }],
    traitGroups: [{ id: 'g-vows', name: 'Vows', parentId: null, maxPicks: 1 }],
    traitLinks: [{
      id: 'l', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null,
      overrides: { smite: {
        requires: { value: [{ all: [{ kind: 'trait', id: 't-oath', name: 'Oath' }] }], blueprint: [] },
        modifiers: { value: [{ id: 'lm', kind: 'stat', statId: 'rage', facet: 'value', amount: 1, target: 'global' }], blueprint: [] },
        scripts: { value: [{ id: 'ls', timing: 'after', code: 'return 4;' }], blueprint: [] },
      } },
    }],
    stats: [{
      id: 'rage', name: 'Rage', type: 'number', min: 0, max: 10, value: 1, morphBindings: [{ name: 'Belly' }], groupId: 'sg',
      enabledWhen: [{ all: [{ kind: 'trait', id: 't-oath', name: 'Oath' }] }],
      scripts: [{ id: 's', timing: 'after', code: 'return 2;' }],
    }],
    statGroups: [{ id: 'sg', name: 'Moods', parentId: null }],
    statLinks: [{
      id: 'sl', originalId: 'grit', originalName: 'Grit',
      overrides: { morphBindings: { value: [{ name: 'Arms' }], blueprint: [] }, scripts: { value: [{ id: 'gs', timing: 'after', code: 'return 5;' }], blueprint: [] } },
    }],
    placeholders: [{ id: 'ph', name: 'mood', blueprintId: 'bp', values: [{ id: 'v1', text: 'calm' }] }],
    openings: [{ id: 'o', kind: 'narration', text: 'Mara looks up.' }],
  } as unknown as Entity;
  const shared = [{ id: 'sp', name: 'town', values: [{ id: 'v2', text: 'Ashford' }] }] as Placeholder[];
  const blueprint = { id: 'bp', name: 'oath', values: [{ id: 'v3', text: 'steel' }] } as Placeholder;

  it('returns a current-shape file object as it is', () => {
    const card = buildEntityCardData(current, [...shared, blueprint]);
    for (const key of ['extraImages', 'primaryImageRequires', 'traitGroups', 'traitLinks', 'statGroups', 'statLinks', 'placeholders', 'sharedPlaceholders', 'blueprints', 'openings']) {
      expect(card).toHaveProperty(key);
    }
    expect(migrateLibraryEntity(card)).toBe(card);
  });

  it('keeps every key it does not migrate and adds no key to an old file', () => {
    const old = {
      formamorphKind: 'entity', version: '2.10.0', locationHint: 'kept',
      extraImages: ['data:extra'], primaryImageRequires: [{ kind: 'time', dayparts: ['morning'] }],
      primaryImageName: 'Calm', enabledWhen: [{ kind: 'time', dayparts: ['night'] }], ...OLD_MARA,
    };
    const out = migrateLibraryEntity(old) as Record<string, unknown>;
    expect(out).not.toBe(old);
    for (const key of ['formamorphKind', 'version', 'locationHint', 'extraImages', 'primaryImageRequires', 'primaryImageName', 'enabledWhen'] as const) {
      expect(out[key]).toBe(old[key]);
    }
    expect(Object.keys(out).filter((key) => !(key in old))).toEqual([]);
  });
});
