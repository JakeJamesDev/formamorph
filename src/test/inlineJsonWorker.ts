import type { BackupSelection, RestoreRequest } from '@/lib/backup';
import type { MascotPreset } from '@/lib/formaquestion/mascotPresets';
import type { PublishPayload } from '@/lib/publishPayload';

/**
 * The JSON worker's ops, run in-process, for a `vi.mock('@/lib/jsonFileWorkerUtils', ...)` factory: jsdom
 * and node have no Worker. Spread it over `importOriginal()` so the module's other exports stay.
 */
export async function inlineJsonWorker() {
  const { runJsonFileOp } = await import('@/lib/jsonFileOps');
  return {
    serializeSaveBlob: async (record: object) => runJsonFileOp({ op: 'serializeSave', record }),
    parseJsonText: (text: string) => runJsonFileOp({ op: 'parse', text }),
    parseWorldFile: (file: Blob) => runJsonFileOp({ op: 'parseWorld', file }),
    buildPublishBodyInWorker: (payload: PublishPayload, contestEventId: string | null) =>
      runJsonFileOp({ op: 'publishBody', payload, contestEventId }),
    indexBackupInWorker: (file: Blob) => runJsonFileOp({ op: 'indexBackup', file }),
    buildBackupInWorker: (selection: BackupSelection, exportedAt: string, mascots: readonly MascotPreset[]) => runJsonFileOp({ op: 'buildBackup', selection, exportedAt, mascots }),
    restoreBackupInWorker: (request: RestoreRequest, onProgress?: (done: number) => void) =>
      runJsonFileOp({ op: 'restoreBackup', request }, onProgress as (p: unknown) => void),
  };
}
