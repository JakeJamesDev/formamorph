/** DEV only: `fixture=lockedWorld` stores a world in a format this build cannot read, so the library shows its locked tile. */
import { getDevRoute } from '@/lib/devRouter';
import { READABLE_FORMATS } from '@/lib/contentFormat';
import { openWorldLibrary, putWorldRecords } from '@/lib/worldLibrary';

export const DEV_LOCKED_WORLD_ID = 'dev-locked-world';

/** Runs before the first render, so the menu's first list holds the locked world. */
export async function installDevLockedWorld(): Promise<void> {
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
