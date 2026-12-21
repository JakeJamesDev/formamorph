/**
 * The JSON file worker's operations, kept pure so they run and test without a worker around them.
 */
import { measurePublishBytes } from './publishLimits';
import { buildPublishBody } from './publishBody';
import type { PublishPayload } from './publishPayload';
import { migrateWorld } from './version';
import { assertReadable } from './contentFormat';
import { indexBackup } from './backupIndex';
import { backupFileError, isBackupFile } from './backupFileKind';
import { restoreBackup, type RestoreRequest } from './backupRestore';
import { probeAutoBackup, writeAutoBackup, writeBackup, type BackupSelection, type BuiltBackup } from './backupWrite';
import { blobSink } from './gzip';

export type JsonFileOp =
  | { op: 'serialize'; value: unknown; space?: number; mime?: string }
  | { op: 'parse'; text: string }
  | { op: 'parseWorld'; file: Blob }
  | { op: 'measure'; value: unknown }
  | { op: 'publishBody'; payload: PublishPayload; contestEventId: string | null }
  | { op: 'buildBackup'; selection: BackupSelection; exportedAt: string }
  | { op: 'writeAutoBackup'; exportedAt: string; sink: WritableStream<Uint8Array> }
  | { op: 'probeAutoBackup' }
  | { op: 'indexBackup'; file: Blob }
  | { op: 'restoreBackup'; request: RestoreRequest };

/** Run one request. Most ops are synchronous; the backup ops return a promise, and `restoreBackup`
 *  reports image progress through `onProgress`. */
export function runJsonFileOp(request: JsonFileOp, onProgress?: (progress: unknown) => void): unknown {
  switch (request.op) {
    case 'parse':
      return JSON.parse(request.text);
    case 'parseWorld':
      return request.file.text().then((text) => {
        const raw: unknown = JSON.parse(text);
        if (isBackupFile(raw)) throw backupFileError();
        return migrateWorld(assertReadable('world', raw));
      });
    case 'measure':
      return measurePublishBytes(request.value);
    case 'publishBody':
      return buildPublishBody(request.payload, request.contestEventId);
    case 'buildBackup': {
      const { sink, blob } = blobSink('application/gzip');
      return writeBackup(request.selection, request.exportedAt, sink)
        .then(({ wrote, leftOut }): BuiltBackup => ({ file: wrote ? blob() : null, leftOut }));
    }
    case 'writeAutoBackup':
      return writeAutoBackup(request.exportedAt, request.sink);
    case 'probeAutoBackup':
      return probeAutoBackup();
    case 'indexBackup':
      return indexBackup(request.file);
    case 'restoreBackup':
      return restoreBackup(request.request, onProgress);
    case 'serialize': {
      // A Blob is structured-cloneable, so the serialized bytes come back without ever becoming a JS string
      // on the main thread.
      return new Blob([JSON.stringify(request.value, null, request.space)], { type: request.mime || 'application/json' });
    }
  }
}
