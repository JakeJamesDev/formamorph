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
import { saveFileContent } from './savePack';
import { buildBackup, probeAutoBackup, writeAutoBackup, type BackupSelection } from './backupWrite';
import type { MascotPreset } from './formaquestion/mascotPresets';

export type JsonFileOp =
  | { op: 'serialize'; value: unknown; space?: number; mime?: string }
  | { op: 'serializeSave'; record: object }
  | { op: 'parse'; text: string }
  | { op: 'parseWorld'; file: Blob }
  | { op: 'measure'; value: unknown }
  | { op: 'publishBody'; payload: PublishPayload; contestEventId: string | null }
  | { op: 'buildBackup'; selection: BackupSelection; exportedAt: string; mascots: readonly MascotPreset[] }
  | { op: 'writeAutoBackup'; exportedAt: string; sink: WritableStream<Uint8Array>; leaveOut: readonly string[]; mascots: readonly MascotPreset[] }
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
    case 'buildBackup':
      return buildBackup(request.selection, request.exportedAt, request.mascots);
    case 'writeAutoBackup':
      return writeAutoBackup(request.exportedAt, request.sink, request.leaveOut, request.mascots);
    case 'probeAutoBackup':
      return probeAutoBackup();
    case 'indexBackup':
      return indexBackup(request.file);
    case 'restoreBackup':
      return restoreBackup(request.request, onProgress);
    case 'serialize':
      return jsonBlob(request.value, request.space, request.mime);
    case 'serializeSave':
      return jsonBlob(saveFileContent(request.record), 2);
  }
}

/** A Blob is structured-cloneable, so the serialized bytes come back without ever becoming a JS string on the
 *  main thread. */
const jsonBlob = (value: unknown, space?: number, mime?: string): Blob =>
  new Blob([JSON.stringify(value, null, space)], { type: mime || 'application/json' });
