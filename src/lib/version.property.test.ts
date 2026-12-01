import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { APP_VERSION, isSaveEnvelope, migrateSave, migrateWorld } from './version';
import { buildLongSave } from './devFixtures/longSave';
import whiteRoomSave from './devFixtures/whiteRoomSave.json';
import openChat from '@/defaultworlds/open-chat.json';
import slime from '@/defaultworlds/slime.json';
import sugarscape from '@/defaultworlds/sugarscape.json';
import type { SaveObject } from '@/types';

type Row = Record<string, unknown>;
type Raw = Record<string, unknown>;

const WORLDS: Raw[] = [openChat, slime, sugarscape] as unknown as Raw[];
const VERSIONS = [undefined, '1.2', '2.0', APP_VERSION] as const;
const COLLECTIONS = ['entities', 'locations', 'traits', 'stats'] as const;

/** One edit that turns part of a current world back into an older or partial shape. */
type Edit =
  | { op: 'drop'; collection: (typeof COLLECTIONS)[number]; index: number; key: number }
  | { op: 'legacyDescriptions'; collection: 'entities' | 'locations'; index: number }
  | { op: 'legacyTraitDescription'; index: number }
  | { op: 'dropRoot'; key: number };

const edit: fc.Arbitrary<Edit> = fc.oneof(
  fc.record({ op: fc.constant('drop' as const), collection: fc.constantFrom(...COLLECTIONS), index: fc.nat(), key: fc.nat() }),
  fc.record({ op: fc.constant('legacyDescriptions' as const), collection: fc.constantFrom('entities' as const, 'locations' as const), index: fc.nat() }),
  fc.record({ op: fc.constant('legacyTraitDescription' as const), index: fc.nat() }),
  fc.record({ op: fc.constant('dropRoot' as const), key: fc.nat() }),
);

const rowAt = (world: Raw, collection: string, index: number): Row | undefined => {
  const rows = world[collection];
  return Array.isArray(rows) && rows.length ? (rows[index % rows.length] as Row) : undefined;
};

const keyAt = (row: Row, key: number): string | undefined => {
  const keys = Object.keys(row).filter((name) => name !== 'id');
  return keys.length ? keys[key % keys.length] : undefined;
};

function applyEdit(world: Raw, change: Edit): void {
  if (change.op === 'dropRoot') {
    const name = keyAt(world, change.key);
    if (name && name !== 'worldOverview') delete world[name];
    return;
  }
  if (change.op === 'legacyTraitDescription') {
    const trait = rowAt(world, 'traits', change.index);
    if (!trait) return;
    trait.description = trait.aiDescription ?? trait.playerDescription ?? '';
    delete trait.aiDescription;
    delete trait.playerDescription;
    return;
  }
  const row = rowAt(world, change.collection, change.index);
  if (!row) return;
  if (change.op === 'legacyDescriptions') {
    row.inGameDescription = row.playerDescription;
    row.detailedDescription = row.aiDescription;
    delete row.playerDescription;
    delete row.aiDescription;
    return;
  }
  const name = keyAt(row, change.key);
  if (name) delete row[name];
}

const worldInput = fc
  .record({ base: fc.constantFrom(...WORLDS), version: fc.constantFrom(...VERSIONS), edits: fc.array(edit, { maxLength: 12 }) })
  .map(({ base, version, edits }) => {
    const world = structuredClone(base);
    if (version === undefined) delete world.version;
    else world.version = version;
    for (const change of edits) applyEdit(world, change);
    return world;
  });

const saveInput = fc
  .record({
    turns: fc.integer({ min: 1, max: 30 }),
    imageEvery: fc.integer({ min: 1, max: 10 }),
    legacyVersion: fc.boolean(),
    dropFlatHistory: fc.boolean(),
  })
  .map(({ turns, imageEvery, legacyVersion, dropFlatHistory }) => {
    const save = buildLongSave(whiteRoomSave as unknown as SaveObject, {
      turns,
      narrations: ['A narration.', 'Another narration.'],
      images: ['data:image/jpeg;base64,AAAA'],
      imageEvery,
    });
    const raw = structuredClone(save) as unknown as Raw;
    if (legacyVersion) raw.version = 2;
    if (dropFlatHistory) delete raw.messageHistory;
    return raw as unknown as SaveObject;
  });

const throughJson = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('migrateWorld properties', () => {
  it('stamps the current version and changes nothing on a second pass', () => {
    fc.assert(
      fc.property(worldInput, (raw) => {
        const once = migrateWorld(structuredClone(raw));
        expect(once.version).toBe(APP_VERSION);
        expect(migrateWorld(structuredClone(once))).toEqual(once);
      }),
      { numRuns: 60 },
    );
  });
});

describe('migrateSave properties', () => {
  it('keeps a save the same through a second pass and through a JSON export and import', () => {
    fc.assert(
      fc.property(saveInput, (raw) => {
        const once = migrateSave(structuredClone(raw));
        expect(isSaveEnvelope(once)).toBe(true);
        expect(migrateSave(structuredClone(once))).toEqual(once);
        expect(migrateSave(throughJson(once))).toEqual(once);
      }),
      { numRuns: 60 },
    );
  });
});
