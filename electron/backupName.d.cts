export const TEMP_SUFFIX: string;
export function backupName(installId: string, time: number): string;
export function parseBackupName(name: unknown): { installId: string; time: number } | null;

/** What the auto backup module keeps beside the backups. */
export interface BackupMarks {
  /** The backup rotation never deletes. */
  held: string | null;
  /** The backups that skipped unreadable rows. One never takes the hold while a full backup exists. */
  partials: string[];
  /** A restore completed while the newest backup was partial, so the next backup that skips no rows ends the hold. */
  releaseDue: boolean;
}
export function cleanMarks(value: unknown): BackupMarks;
export function parseMarks(text: string): BackupMarks;
