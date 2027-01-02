/** Canned libraries with items the app can't read, for the `backup` dev route. A backup of one saves no file. */
import { i18n } from '@/i18n/instance';
import type { BackupSide, BackupStart } from '@/components/menu/BackupRestoreDialog';
import type { BackupListing } from './backup';

const NONE: BackupListing['items'] = { worlds: [], saves: [], entities: [], dictionaries: [], avatars: [], statTemplates: [], mascots: [] };
const SOME: BackupListing['items'] = {
  ...NONE,
  worlds: [{ id: 'dev-harbor', label: 'Harbor Town' }, { id: 'dev-fen', label: 'Sedge Landing' }],
  saves: [{ id: 'dev-save', label: 'Turn 12', breadcrumb: ['Harbor Town'] }],
  entities: [{ id: 'dev-mara', label: 'Mara' }, { id: 'dev-heron', label: 'Heron' }],
  statTemplates: [{ id: 'dev-template', label: 'Drain Hunger' }],
  mascots: [{ id: 'dev-mascot', label: 'Captain Reed' }],
};

const side = (items: BackupListing['items'], unreadable: number, save: BackupSide['save']): BackupSide =>
  ({ list: async () => ({ items, unreadable }), save });
const oneMoreFails: BackupSide['save'] = async () => 1;

/** Each `fixture=` name with the step it opens on. */
export const DEV_LEFT_OUT: Record<string, { side: BackupSide; start: BackupStart }> = {
  leftOut: { side: side(SOME, 2, oneMoreFails), start: { kind: 'backup' } },
  leftOutSaved: { side: side(SOME, 2, oneMoreFails), start: { kind: 'backupSaved', leftOut: 3 } },
  leftOutAll: { side: side(NONE, 2, oneMoreFails), start: { kind: 'backup' } },
  leftOutFailed: {
    side: side(SOME, 0, async () => { throw new Error(i18n.t(($) => $.game.backup.nothingRead)); }),
    start: { kind: 'backup' },
  },
};
