/**
 * Client for the JSON file worker. See `createWorkerClient` for the request/response model.
 */
import { createWorkerClient } from './createWorkerClient';
import type { BackupIndex } from './backupIndex';
import type { RestoreCounts, RestoreRequest } from './backupRestore';
import type { AutoBackupProbe, AutoBackupResult, BackupSelection, BuiltBackup } from './backupWrite';
import type { MascotPreset } from './formaquestion/mascotPresets';
import type { PublishBody } from './publishBody';
import type { PublishPayload } from './publishPayload';
import type { World } from '@/types';

// type:'module' — required in dev, where Vite serves the worker with bare ESM imports a classic worker rejects.
const createWorker = () => new Worker(new URL('./jsonFileWorker.ts', import.meta.url), { type: 'module' });
const client = createWorkerClient(createWorker);
/** Its own worker: a closing dialog or editor terminates the shared one, which would cut a backup or a restore off. */
const backupClient = createWorkerClient(createWorker);

/** Serialize `value` to a downloadable Blob off the main thread. `space` matches `JSON.stringify`'s. */
export const serializeJsonBlob = (
  value: unknown,
  space?: number,
  mime = 'application/json',
): Promise<Blob> =>
  client.run({ op: 'serialize', value, space, mime }) as Promise<Blob>;

/** Pack, stamp and serialize a save record to its file off the main thread. */
export const serializeSaveBlob = (record: object): Promise<Blob> =>
  client.run({ op: 'serializeSave', record }) as Promise<Blob>;

/** Build the gzip backup file of the selected records off the main thread. `mascots` are the player's own, which the worker can't read. */
export const buildBackupInWorker = (selection: BackupSelection, exportedAt: string, mascots: readonly MascotPreset[]): Promise<BuiltBackup> =>
  client.run({ op: 'buildBackup', selection, exportedAt, mascots }) as Promise<BuiltBackup>;

/** Write an auto backup to `sink` off the main thread. `wrote` is false when there is nothing to back up. `mascots` are as in {@link buildBackupInWorker}. */
export const writeAutoBackupInWorker = (
  exportedAt: string, sink: WritableStream<Uint8Array>, leaveOut: readonly string[], mascots: readonly MascotPreset[],
): Promise<AutoBackupResult> =>
  backupClient.run({ op: 'writeAutoBackup', exportedAt, sink, leaveOut, mascots }, undefined, [sink]) as Promise<AutoBackupResult>;

/** What an auto backup would find in the library. Rejects when a store fails. */
export const probeAutoBackupInWorker = (): Promise<AutoBackupProbe> =>
  backupClient.run({ op: 'probeAutoBackup' }) as Promise<AutoBackupProbe>;

/** Index a backup file for restore off the main thread. Rejects on a file that is not a backup. */
export const indexBackupInWorker = (file: Blob): Promise<BackupIndex> =>
  client.run({ op: 'indexBackup', file }) as Promise<BackupIndex>;

/** Restore a backup's ticked records off the main thread; `onProgress(done)` counts optimized images. */
export const restoreBackupInWorker = (request: RestoreRequest, onProgress?: (done: number) => void): Promise<RestoreCounts> =>
  backupClient.run({ op: 'restoreBackup', request }, (done) => typeof done === 'number' && onProgress?.(done)) as Promise<RestoreCounts>;

/** Parse an imported file's text off the main thread. Rejects on malformed JSON. */
export const parseJsonText = (text: string): Promise<unknown> =>
  client.run({ op: 'parse', text });

/** Read, parse and migrate an imported world file off the main thread. Rejects on a file that is not JSON. */
export const parseWorldFile = (file: Blob): Promise<World> => client.run({ op: 'parseWorld', file }) as Promise<World>;

/** Build a publish request's body and size its content off the main thread. */
export const buildPublishBodyInWorker = (payload: PublishPayload, contestEventId: string | null): Promise<PublishBody> =>
  client.run({ op: 'publishBody', payload, contestEventId }) as Promise<PublishBody>;

/** Terminate the JSON worker when it's no longer needed. */
export const terminateWorker = () => client.terminate();
