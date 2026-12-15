import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';

/** The name a backup refused by another import carries; it survives a worker's error reply where a class does not. */
// eslint-disable-next-line no-restricted-syntax -- error class name
export const BACKUP_FILE_ERROR = 'BackupFileError';

/** Whether `raw`, a parsed file, is a Formamorph backup. */
export const isBackupFile = (raw: unknown): boolean =>
  !!raw && typeof raw === 'object' && typeof (raw as Record<string, unknown>).formamorphBackup === 'number';

/** The refusal of a backup by another import. The message is fixed English; the page words it from the name. */
export const backupFileError = (): Error =>
  Object.assign(new Error(fixedEnglish('This file is a Formamorph backup.')), { name: BACKUP_FILE_ERROR });

/** The player's sentence for a backup given to another import. */
export const backupFileMessage = (): string => i18n.t(($) => $.shared.import.backupFile);
