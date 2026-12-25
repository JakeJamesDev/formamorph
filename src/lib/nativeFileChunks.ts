import { registerPlugin } from '@capacitor/core';
import { Filesystem, type Directory } from '@capacitor/filesystem';
import { i18n } from '@/i18n/instance';
import { atCaller } from '@/lib/callerStack';

interface FileExportPlugin {
  /** `saved` is false when the player cancels the picker. */
  save(options: { uri: string; filename: string; mimeType: string }): Promise<{ saved: boolean }>;
  /** The device's `Build.VERSION.SDK_INT`. */
  sdkInt(): Promise<{ sdkInt: number }>;
}

// eslint-disable-next-line i18next/no-literal-string -- native plugin id
export const FileExport = registerPlugin<FileExportPlugin>('FormamorphFileExport');

/** Base64 payload of `blob`, with the `data:` prefix cut. The native Filesystem plugin takes base64. */
export async function toBase64(blob: Blob): Promise<string> {
  const origin = new Error();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(atCaller(origin, reader.error, i18n.t(($) => $.game.downloadBlob.couldNotRead)));
    reader.readAsDataURL(blob);
  });
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

/**
 * Add one chunk to a native file. The first chunk creates the file and its folders; later ones append.
 * Resolves with the file's native URI for the first chunk, and null after it.
 */
export async function writeChunk(path: string, directory: Directory, chunk: Blob, first: boolean): Promise<string | null> {
  const data = await toBase64(chunk);
  if (!first) {
    await Filesystem.appendFile({ path, directory, data });
    return null;
  }
  return (await Filesystem.writeFile({ path, directory, data, recursive: true })).uri;
}
