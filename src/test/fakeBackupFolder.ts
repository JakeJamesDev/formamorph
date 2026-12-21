import { parseBackupName } from '../../electron/backupName.cjs';
import type { BackupMarks, BackupTarget } from '@/lib/autoBackup/target';

/** A backup folder in memory that keeps the target port's promises, with a failure to switch on. */
export function fakeBackupFolder(names: string[]) {
  const files = new Set(names);
  const temps = new Set<string>();
  const problem: { reading?: Promise<void>; read?: Error; write?: Error; remove?: Error; marks?: Error; temps?: Error; missing?: boolean } = {};
  const marks: BackupMarks = { held: null, partials: [], releaseDue: false };
  const target: BackupTarget = {
    marks: async () => ({ ...marks }),
    setMarks: async (next) => {
      if (problem.marks) throw problem.marks;
      Object.assign(marks, next);
    },
    info: async () => ({ folder: 'C:\\Backups', installId: 'aaaaaaaaaaaa', kind: 'shared' }),
    list: async () => {
      if (problem.read) throw problem.read;
      // Both targets read a missing folder as an empty one.
      if (problem.missing) return [];
      return [...files].map((name) => ({ name, time: parseBackupName(name)!.time, size: 1 }));
    },
    write: async (name, fill) => {
      const kept = await fill(new WritableStream());
      if (problem.write) throw problem.write;
      if (kept) files.add(name);
      return kept;
    },
    read: async (name) => {
      await problem.reading;
      if (!files.has(name)) throw new Error('ENOENT');
      return new Blob([name]);
    },
    remove: async (name) => {
      if (problem.remove) throw problem.remove;
      files.delete(name);
    },
    clearTemps: async () => {
      if (problem.temps) throw problem.temps;
      temps.clear();
    },
  };
  return { target, temps, problem, marks, names: () => [...files].sort() };
}
