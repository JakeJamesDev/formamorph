import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { i18n } from '@/i18n/instance';
import { atCaller } from '@/lib/callerStack';
import { toastError } from '@/lib/linkToast';
import { randomUUID } from '@/lib/uuid';

interface FileExportPlugin {
  save(options: { uri: string; filename: string; mimeType: string }): Promise<void>;
}

// eslint-disable-next-line i18next/no-literal-string -- native plugin id
const FileExport = registerPlugin<FileExportPlugin>('FormamorphFileExport');

/**
 * Trigger a browser file download of an existing `href` (a regular URL or a `data:` URL) saved as
 * `filename` — the standard create-anchor/click/remove dance.
 */
function downloadUrl(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** Base64 payload of `blob`, with the `data:` prefix cut. The native Filesystem plugin takes base64. */
async function toBase64(blob: Blob): Promise<string> {
  const origin = new Error();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(atCaller(origin, reader.error, i18n.t(($) => $.game.downloadBlob.couldNotRead)));
    reader.readAsDataURL(blob);
  });
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

/** Bytes per call over the native bridge, which carries each call's payload as one string. */
const STAGE_CHUNK = 3 * 2 ** 20;

/** Write `blob` to the cache in chunks. Resolves with the file's native URI. */
async function stageFile(blob: Blob, path: string): Promise<string> {
  const directory = Directory.Cache;
  const { uri } = await Filesystem.writeFile({
    path, directory, data: await toBase64(blob.slice(0, STAGE_CHUNK)), recursive: true,
  });
  for (let start = STAGE_CHUNK; start < blob.size; start += STAGE_CHUNK) {
    await Filesystem.appendFile({ path, directory, data: await toBase64(blob.slice(start, start + STAGE_CHUNK)) });
  }
  return uri;
}

/** Stage each export separately while the native Save As picker is open. */
async function saveFile(blob: Blob, filename: string): Promise<void> {
  // eslint-disable-next-line i18next/no-literal-string -- cache path, not text
  const path = `exports/${randomUUID()}`;
  try {
    await FileExport.save({
      uri: await stageFile(blob, path),
      filename: filename.replace(/[/\\]/g, '-'),
      mimeType: blob.type || 'application/octet-stream',
    });
  } finally {
    await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch((error: unknown) => {
      console.warn('Could not remove the temporary export:', error);
    });
  }
}

/** Save a file through Android's Save As picker or a browser download. */
export function downloadBlob(blob: Blob, filename: string): void {
  if (Capacitor.isNativePlatform()) {
    saveFile(blob, filename).catch((error: unknown) => {
      // The plugin's own text names its internals, so the headline is ours and Error Details keeps the reason.
      console.error('Failed to save an export:', error);
      toastError(error, { headline: i18n.t(($) => $.game.downloadBlob.couldNotSave, { filename }) });
    });
    return;
  }
  const href = URL.createObjectURL(blob);
  downloadUrl(href, filename);
  URL.revokeObjectURL(href);
}
