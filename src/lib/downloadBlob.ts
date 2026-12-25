import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { FileExport, writeChunk } from '@/lib/nativeFileChunks';
import { randomUUID } from '@/lib/uuid';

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

/** Bytes per call over the native bridge, which carries each call's payload as one string. */
const STAGE_CHUNK = 3 * 2 ** 20;

/** Write `blob` to the cache in chunks. Resolves with the file's native URI. */
async function stageFile(blob: Blob, path: string): Promise<string> {
  const directory = Directory.Cache;
  const uri = await writeChunk(path, directory, blob.slice(0, STAGE_CHUNK), true);
  for (let start = STAGE_CHUNK; start < blob.size; start += STAGE_CHUNK) {
    await writeChunk(path, directory, blob.slice(start, start + STAGE_CHUNK), false);
  }
  return uri as string;
}

/** Stage each export separately while the native Save As picker is open. False when the player cancels the picker. */
async function saveFile(blob: Blob, filename: string): Promise<boolean> {
  // eslint-disable-next-line i18next/no-literal-string -- cache path, not text
  const path = `exports/${randomUUID()}`;
  try {
    const { saved } = await FileExport.save({
      uri: await stageFile(blob, path),
      filename: filename.replace(/[/\\]/g, '-'),
      mimeType: blob.type || 'application/octet-stream',
    });
    return saved;
  } finally {
    await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch((error: unknown) => {
      console.warn('Could not remove the temporary export:', error);
    });
  }
}

/**
 * Save a file through Android's Save As picker or a browser download. Never rejects: resolves with false when the
 * player cancels the picker or the save fails. A browser download counts as saved once it starts.
 */
export function downloadBlob(blob: Blob, filename: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    return saveFile(blob, filename).catch((error: unknown) => {
      // The plugin's own text names its internals, so the headline is ours and Error Details keeps the reason.
      console.error('Failed to save an export:', error);
      toastError(error, { headline: i18n.t(($) => $.game.downloadBlob.couldNotSave, { filename }) });
      return false;
    });
  }
  const href = URL.createObjectURL(blob);
  downloadUrl(href, filename);
  URL.revokeObjectURL(href);
  return Promise.resolve(true);
}
