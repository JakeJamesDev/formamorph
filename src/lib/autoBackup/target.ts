/**
 * Where auto backups go. The auto backup module reaches storage only through this port, so a platform adds a
 * target and no rule of its own.
 */
import { parseBackupName } from '../../../electron/backupName.cjs';

/** One finished backup file. The time is the one its name carries. */
export interface BackupFile {
  name: string;
  time: number;
  size: number;
}

/**
 * What the module keeps beside the backups. `held` is the backup rotation never deletes. `partial` is the latest
 * backup that skipped unreadable rows, so a later partial backup does not take the hold from the last full one.
 */
export interface BackupMarks {
  held: string | null;
  partial: string | null;
}

export interface BackupTarget {
  /**
   * The folder backups go to, and the id this install's file names carry. `kind` says whether the folder
   * outlives an uninstall (`shared`) or goes with the app (`app`).
   */
  info(): Promise<{ folder: string; installId: string; kind: 'shared' | 'app' }>;
  /** Every install's finished backups, in any order. */
  list(): Promise<BackupFile[]>;
  /**
   * Write one backup. `fill` sends the bytes to the sink and resolves with whether there is a backup to keep.
   * The file takes its name only once every byte is stored. On a refusal or a failure, nothing stays.
   */
  write(name: string, fill: (sink: WritableStream<Uint8Array>) => Promise<boolean>): Promise<boolean>;
  read(name: string): Promise<Blob>;
  /** Delete one of this install's backups. */
  remove(name: string): Promise<void>;
  /** Delete what this install's unfinished writes left. */
  clearTemps(): Promise<void>;
  /** This install's marks. A missing or unreadable record is no marks. Other installs' marks are never read. */
  marks(): Promise<BackupMarks>;
  /** Replace this install's marks. Resolves once they are stored, and rejects when they could not be. */
  setMarks(marks: BackupMarks): Promise<void>;
}

/** The backups `installId` wrote, oldest first. */
export const ownBackups = (files: readonly BackupFile[], installId: string): BackupFile[] =>
  files.filter((file) => parseBackupName(file.name)?.installId === installId).sort((a, b) => a.time - b.time);
