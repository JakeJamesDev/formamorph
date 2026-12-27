/** Canned auto backups for the `restoreOffer` and `backup` dev routes. A restore from them writes nothing. */
import { backupName } from '../../electron/backupName.cjs';
import type { RestoreSource } from '@/components/menu/BackupRestoreDialog';
import type { BackupFile } from '@/lib/autoBackup/target';
import { blobSink, gzipInto } from '@/lib/gzip';

const DAY = 24 * 60 * 60 * 1000;
const NEWEST = Date.UTC(2026, 11, 20, 18, 24, 0);
const SIZES = [311_000_000, 308_400_000, 1_240_000_000];

export const DEV_BACKUPS: BackupFile[] = SIZES.map((size, n) => {
  const time = NEWEST - n * DAY;
  return { name: backupName(n < 2 ? 'aaaaaaaaaaaa' : 'bbbbbbbbbbbb', time), time, size };
});

/** An autosave of Harbor Town, `turn` minutes into the day. */
const autosave = (turn: number) => ({
  id: `dev-auto-${turn}`, name: `Autosave · Turn ${turn}`, isAutosave: true, worldId: 'dev-harbor',
  currentState: { worldName: 'Harbor Town', timestamp: new Date(NEWEST - DAY + turn * 60_000).toISOString() },
});

/** A PNG of one clear pixel, as base64. */
const DEV_PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

async function* sampleBundle() {
  yield JSON.stringify({
    formamorphBackup: 1,
    appVersion: __APP_VERSION__,
    exportedAt: new Date(NEWEST).toISOString(),
    data: {
      worlds: [{ id: 'dev-harbor', name: 'Harbor Town', data: {} }],
      // Autosaves Kept is 1 by default, so two of these show disabled.
      saves: [{ id: 'dev-save', name: 'Turn 12', data: {} }, autosave(10), autosave(11), autosave(12)],
      entities: [{ id: 'dev-mara', name: 'Mara', data: {} }, { id: 'dev-heron', name: 'Heron', data: {} }],
      dictionaries: [],
      avatars: [],
      statTemplates: [{ id: 'dev-template', name: 'Drain Hunger', description: '', code: 'return 1;', kind: 'script', timings: ['after'] }],
      mascots: [{ id: 'dev-mascot', name: 'Captain Reed', rig: { base: { kind: 'stored', id: 'dev-mascot-base' }, layers: [] } }],
      mascotImages: [{ id: 'dev-mascot-base', type: 'image/png', file: DEV_PIXEL }],
    },
  });
}

/** The oldest backup reads as damaged, which shows the message and the way back to the list. */
export const devRestoreSource: RestoreSource = {
  restoreList: async () => ({ backups: DEV_BACKUPS, folder: 'C:\\Users\\user\\Documents\\Formamorph\\Backups' }),
  read: async (name) => {
    const { sink, blob } = blobSink('application/gzip');
    await gzipInto(sampleBundle(), sink);
    return name === DEV_BACKUPS[2].name ? blob().slice(0, 60) : blob();
  },
  undisturbed: (task) => task(),
  restore: async () => {},
};
