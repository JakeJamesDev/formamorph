// Must load before importing the service: its singleton constructor opens IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import EntityStorageService, { type StoredEntityRecord } from '@/services/EntityStorageService';
import { importCharacterFile } from './entityFile';
import { embedEntityCard } from './entityCard';
import { tinyWebp } from '@/test/webpFixture';
import type { Entity } from '@/types';

// Today's results for old shapes a release wrote, each case named by that release.

let stored = 0;
/** The entity the stored Library read returns for `data`, as a release stored it. */
async function readStored(data: Record<string, unknown>): Promise<Entity> {
  const id = `old-${++stored}`;
  // The record type no longer allows the old shapes these cases store.
  await EntityStorageService.storeEntity({ id, name: 'Mara', data: { id, name: 'Mara', ...data } as unknown as StoredEntityRecord['data'] });
  return EntityStorageService.getEntityData(id);
}

/** The entity the character file import returns for a card that `release` wrote holding `data`. */
async function importCard(release: string, data: Record<string, unknown>): Promise<Entity> {
  const json = JSON.stringify({ formamorphKind: 'entity', version: release, name: 'Mara', ...data });
  const file = new File([embedEntityCard(tinyWebp(), json, { w: 4, h: 4 })], 'Mara.webp', { type: 'image/webp' });
  return (await importCharacterFile(file, { deferVrm: true })).entity;
}

const paladin = { kind: 'trait', id: 'w-paladin', name: 'Paladin' };
const ash = { kind: 'entity', id: 'w-ash', name: 'Ash' };
const oathLink = (requires: unknown) => ({
  id: 'l', originalId: 'smite', kind: 'trait', originalName: 'Smite', groupId: null,
  overrides: { smite: { requires: { value: requires, blueprint: [] } } },
});

/** Shapes both seams read, each with what both return today. */
const SHARED_CASES: Array<[release: string, shape: string, Record<string, unknown>, (entity: Entity) => void]> = [
  ['3.2.2', 'flat trait gates', {
    traits: [{ id: 't-oath', name: 'Oath', requires: [paladin] }],
    traitLinks: [oathLink([paladin])],
  }, (entity) => {
    expect(entity.traits![0].requires).toEqual([{ all: [paladin] }]);
    expect(entity.traitLinks![0].overrides!.smite.requires).toEqual({ value: [{ all: [paladin] }], blueprint: [] });
  }],
  ['3.2.2', 'Condition `bearer`', {
    traits: [{ id: 't-oath', name: 'Oath', requires: [{ ...paladin, bearer: ash }] }],
  }, (entity) => {
    expect(entity.traits![0].requires).toEqual([{ all: [{ ...paladin, owner: ash }] }]);
  }],
  ['3.3.0', 'stat code boxes', {
    stats: [{ id: 'grit', name: 'Grit', type: 'number', min: 0, max: 10, value: 1, beforeCode: 'return 1;', code: 'return 2;' }],
  }, (entity) => {
    expect(entity.stats![0].scripts).toEqual([
      { id: 'grit:before', timing: 'before', code: 'return 1;' },
      { id: 'grit:after', timing: 'after', code: 'return 2;' },
    ]);
    expect(entity.stats![0]).not.toHaveProperty('beforeCode');
    expect(entity.stats![0]).not.toHaveProperty('code');
  }],
  ['3.6.2', 'bare morph-binding names', {
    stats: [{ id: 'belly', name: 'Belly', type: 'number', min: 0, max: 10, value: 1, morphBindings: ['Belly'] }],
  }, (entity) => {
    expect(entity.stats![0].morphBindings).toEqual([{ name: 'Belly' }]);
  }],
  ['3.9.0', 'trait Stat Changes', {
    traits: [{ id: 't-oath', name: 'Oath', statChanges: [{ statId: 'rage', value: 2, type: 'max' }] }],
  }, (entity) => {
    expect(entity.traits![0].modifiers).toEqual([{ id: 't-oath:0', kind: 'stat', statId: 'rage', facet: 'max', amount: 2 }]);
    expect(entity.traits![0]).not.toHaveProperty('statChanges');
  }],
  ['3.9.0', 'trait stat toggles and `enabled`', {
    stats: [{ id: 'rage', name: 'Rage', type: 'number', min: 0, max: 10, value: 1, enabled: false }],
    traits: [{ id: 't-oath', name: 'Oath', statChanges: [], statToggles: [{ statId: 'rage', enabled: true }] }],
  }, (entity) => {
    expect(entity.stats![0]).not.toHaveProperty('enabled');
    expect(entity.stats![0].enabledWhen).toEqual([{ all: [{ kind: 'trait', id: 't-oath', name: 'Oath' }] }]);
    expect(entity.traits![0]).not.toHaveProperty('statToggles');
  }],
  ['3.3.3', 'top-level diary call', {
    stats: [{
      id: 's', name: 'Mood', type: 'number', min: 0, max: 1, value: 0,
      scripts: [{ id: 'a', timing: 'after', code: 'diary(who, "Theirs.");' }],
    }],
  }, (entity) => {
    expect(entity.stats![0].scripts![0].code).toBe('entities[who].diary("Theirs.");');
  }],
  ['2.15.2', 'placeholder values as text', {
    placeholders: [{ id: 'ph', name: 'mood', values: ['calm', 'wry'], weights: { wry: 3 } }],
  }, (entity) => {
    const [ph] = entity.placeholders!;
    expect(ph.values.map((v) => v.text)).toEqual(['calm', 'wry']);
    expect(ph.weights).toEqual({ [ph.values[1].id]: 3 });
  }],
];

describe('the stored Library entity read of released old shapes', () => {
  it.each(SHARED_CASES)('reads a v%s %s', async (_release, _shape, data, check) => {
    check(await readStored(data));
  });

  it('reads a v3.6.2 presence and movement as a kind and one Routine', async () => {
    const entity = await readStored({ locations: ['dock', 'inn'], presence: 'fixed', movement: 'between' });
    expect(entity.kind).toBe('unique');
    expect(entity).not.toHaveProperty('presence');
    expect(entity).not.toHaveProperty('movement');
    expect(entity).not.toHaveProperty('locations');
    expect(entity.routines).toHaveLength(1);
    expect(entity.routines![0].starts.map((s) => s.place)).toEqual(['dock']);
    expect(entity.routines![0].traversable).toEqual(['dock', 'inn']);
  });

  it('reads a v2.9.2 single `image` as the gallery', async () => {
    const entity = await readStored({ image: 'data:portrait' });
    expect(entity.images).toEqual([{ data: 'data:portrait' }]);
    expect(entity).not.toHaveProperty('image');
  });
});

describe('the character file import of released old shapes', () => {
  it.each(SHARED_CASES)('imports a v%s %s', async (release, _shape, data, check) => {
    check(await importCard(release, data));
  });

  it('imports v2.10.0 extra images stored as text after the card portrait', async () => {
    const entity = await importCard('2.10.0', { extraImages: ['data:extra'] });
    expect(entity.images).toHaveLength(2);
    expect(entity.images![1]).toEqual({ data: 'data:extra' });
  });
});
