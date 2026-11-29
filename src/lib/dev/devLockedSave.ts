/** DEV only: `fixture=lockedSave` stores a save in a format this build cannot read, so Load Game lists it locked. */
import { getDevRoute } from '@/lib/devRouter';
import { READABLE_FORMATS } from '@/lib/contentFormat';
import { copySaveRecord } from '@/components/modals/dbUtils';
import type { SaveRecord } from '@/types';

/** Runs before the first render, so the first Load Game list holds the locked save. */
export async function installDevLockedSave(): Promise<void> {
  if (getDevRoute()?.fixture !== 'lockedSave') return;
  await copySaveRecord({
    id: 'dev-locked-save',
    name: 'Harbor Night',
    worldId: 'dev-locked-save-world',
    format: READABLE_FORMATS.save + 1,
    version: '9.9.9',
    stateHistory: [],
    currentState: { worldName: 'The Glass Archive', timestamp: new Date().toISOString(), gameTime: 3.5 },
  } as unknown as SaveRecord);
}
