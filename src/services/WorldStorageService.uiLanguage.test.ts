import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import WorldStorageService, { type StoredWorldRecord } from './WorldStorageService';
import { contentHash } from '@/lib/contentHash';
import type { BundledWorlds } from '@/lib/defaultWorlds';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { shapeOf } from '@/test/shapeOf';

// A bundled world whose overview has no description, so the Library record takes the default one.
const raw = JSON.stringify({ worldOverview: { name: 'Sample', author: '', systemPrompt: '' }, stats: [], locations: [], entities: [], traits: [], statUpdates: [] });
const bundled: BundledWorlds = { hashOf: async () => contentHash(raw), read: async () => raw };

const readRaw = (id: string): Promise<StoredWorldRecord | undefined> =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open('worldsDB');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const req = db.transaction(['worlds'], 'readonly').objectStore('worlds').get(id);
      req.onsuccess = () => { resolve(req.result); db.close(); };
      req.onerror = () => { reject(req.error); db.close(); };
    };
  });

async function seedUnder(language: string): Promise<StoredWorldRecord> {
  await i18n.changeLanguage(language);
  await WorldStorageService.loadDefaultWorlds([{ id: 'sample', defaultName: 'Sample' }], bundled);
  const record = await readRaw('sample');
  await WorldStorageService.deleteWorld('sample');
  return record as StoredWorldRecord;
}

afterEach(async () => {
  await WorldStorageService.deleteWorld('sample').catch(() => {});
});

describe('a default world seeded under another UI Language', () => {
  it('stores the same record shape, with the description in the language of the seed', async () => {
    const english = await seedUnder('en');
    const test = await seedUnder(TEST_LANGUAGE);

    expect(english.description).toBe('Default Sample world');
    expect(test.description).not.toBe(english.description);
    expect(test.description).toContain('Sample');
    expect(shapeOf(test)).toEqual(shapeOf(english));
  });
});
