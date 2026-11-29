/** DEV only: `fixture=lockedWorld` stores a world in a format this build cannot read, so the library shows its locked tile. */
import { getDevRoute } from '@/lib/devRouter';
import { READABLE_FORMATS } from '@/lib/contentFormat';
import { openWorldLibrary, putWorldRecords } from '@/lib/worldLibrary';

export const DEV_LOCKED_WORLD_ID = 'dev-locked-world';

/** Runs before the first render, so the menu's first list holds the locked world. */
export async function installDevLockedWorld(): Promise<void> {
  if (getDevRoute()?.fixture === 'lockedComponents') return installDevLockedComponents();
  if (getDevRoute()?.fixture !== 'lockedWorld') return;
  const db = await openWorldLibrary();
  try {
    await putWorldRecords(db, [{
      id: DEV_LOCKED_WORLD_ID,
      name: 'The Glass Archive',
      author: 'Dev',
      sourceId: 'dev-locked-listing',
      createdAt: new Date().toISOString(),
      data: { format: READABLE_FORMATS.world + 1, worldOverview: { name: 'The Glass Archive' } },
    }]);
  } finally {
    db.close();
  }
}

/** `fixture=lockedComponents`: an entity and a dictionary in formats this build cannot read, beside a readable one each. */
async function installDevLockedComponents(): Promise<void> {
  const [{ default: entities }, { default: dictionaries }, { STORE_TARGETS }] = await Promise.all([
    import('@/services/EntityStorageService'), import('@/services/DictionaryStorageService'), import('@/lib/backupRestore'),
  ]);
  // A newer app's records arrive as a restore writes them; an app write here would stamp this build's format.
  const restore = async (category: 'entities' | 'dictionaries', record: { id: string; name: string; sourceId?: string; data: object }) => {
    const db = await STORE_TARGETS[category].open();
    try {
      await STORE_TARGETS[category].write(db, [record]);
    } finally {
      db.close();
    }
  };
  const newerEntity = { id: 'dev-locked-entity', name: 'Vesper', format: READABLE_FORMATS.entity + 1 };
  const newerBook = { id: 'dev-locked-dictionary', name: 'Glass Lore', entries: [], format: READABLE_FORMATS.dictionary + 1 };
  await Promise.all([
    restore('entities', { id: newerEntity.id, name: newerEntity.name, sourceId: 'dev-locked-entity-listing', data: newerEntity }),
    entities.storeEntity({ id: 'dev-readable-entity', name: 'Sorrel', data: { id: 'dev-readable-entity', name: 'Sorrel' } }),
    restore('dictionaries', { id: newerBook.id, name: newerBook.name, data: newerBook }),
    dictionaries.storeDictionary({ id: 'dev-readable-dictionary', name: 'Fen Lore', data: { id: 'dev-readable-dictionary', name: 'Fen Lore', entries: [] } }),
  ]);
}
