import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';
import type { World } from '@/types';
import { downloadBlob } from './downloadBlob';
import { linkToast, toastError } from './linkToast';
import { formatModelSize } from './localModels';
import { serializeWorldFile } from './worldFile';

/** Whether `error` is the browser refusing a write for lack of space. */
export function isQuotaError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'QuotaExceededError';
}

/** Why a disk write failed, as the player reads it. */
export const diskWriteCause = (): string => i18n.t(($) => $.shared.saveFailure.diskWriteCause);

/**
 * Whether `error` is Chromium failing to write an IndexedDB blob file to disk.
 *
 * A full disk is one cause; a file lock or denied access gives the same error. The bracketed suffix is an internal
 * result name that differs by backend, so only the prefix is matched.
 */
export function isDiskWriteError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { name, message } = error as { name?: unknown; message?: unknown };
  return name === 'DataError' && typeof message === 'string' && message.startsWith('Failed to write blobs');
}

/** The used and available space, or null when the browser gives no estimate. */
async function spaceLine(): Promise<string | null> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (estimate?.usage === undefined || estimate.quota === undefined) return null;
    const available = Math.max(0, estimate.quota - estimate.usage);
    return i18n.t(($) => $.shared.saveFailure.spaceUsed, { used: formatModelSize(estimate.usage), available: formatModelSize(available) });
  } catch {
    return null;
  }
}

/**
 * Tell the player a world download failed. Full storage names the space used and available and the fix; any
 * other failure shows the general message with View Details.
 *
 * @param error - What the download rejected with
 */
export async function toastDownloadFailure(error: unknown): Promise<void> {
  if (isDiskWriteError(error)) {
    toast.error(i18n.t(($) => $.shared.saveFailure.downloadDiskWrite), { autoClose: false });
    return;
  }
  if (!isQuotaError(error)) {
    toastError(error, i18n.t(($) => $.shared.saveFailure.downloadFailed));
    return;
  }
  const space = await spaceLine();
  const lines = [i18n.t(($) => $.shared.saveFailure.downloadStorageFull), ...(space ? [space] : []), i18n.t(($) => $.shared.saveFailure.freeSpace)];
  toast.error(lines.join(' '), { autoClose: false });
}

/** Download `world` as a world file, with no prompts: the save failed and this is the copy that remains. */
async function exportUnsaved(world: World): Promise<void> {
  try {
    downloadBlob(await serializeWorldFile(world), `${world.worldOverview?.name || 'rpg_world'}.json`);
  } catch (error) {
    toastError(error, { headline: i18n.t(($) => $.shared.saveFailure.exportFailed) });
  }
}

/**
 * Tell the player an autosave failed. Full storage says so and names the fix; any other failure shows the
 * general message with View Details.
 *
 * @param error - What the autosave rejected with
 */
export function toastAutosaveFailure(error: unknown): void {
  if (isQuotaError(error)) toast.error(i18n.t(($) => $.shared.saveFailure.autosaveStorageFull), { autoClose: false });
  else if (isDiskWriteError(error)) toast.error(i18n.t(($) => $.shared.saveFailure.autosaveDiskWrite), { autoClose: false });
  else toastError(error, { headline: i18n.t(($) => $.shared.saveFailure.autosaveFailed) });
}

/**
 * Tell the author a world save failed. Full storage names the space used and available, a failed disk write
 * names its likely causes, and both offer Export World for the unsaved world; any other failure shows the
 * general message with View Details.
 *
 * @param error - What the save rejected with
 * @param world - The world the save could not store
 * @param exportBlock - Why the world may not be exported; the toast then states it in place of the button
 */
export async function toastSaveFailure(error: unknown, world: World, exportBlock: string | null = null): Promise<void> {
  let lead: string[];
  if (isQuotaError(error)) {
    const space = await spaceLine();
    lead = [i18n.t(($) => $.shared.saveFailure.storageFull), ...(space ? [space] : [])];
  } else if (isDiskWriteError(error)) {
    lead = [i18n.t(($) => $.shared.saveFailure.saveFailed), diskWriteCause()];
  } else {
    toastError(error, { headline: i18n.t(($) => $.shared.saveFailure.saveFailed) });
    return;
  }
  if (exportBlock) {
    toast.error([...lead, i18n.t(($) => $.shared.saveFailure.blockedReason, { reason: exportBlock })].join(' '), { autoClose: false });
    return;
  }
  linkToast(
    [...lead, i18n.t(($) => $.shared.saveFailure.exportToKeep)],
    i18n.t(($) => $.shared.saveFailure.exportWorld),
    () => { void exportUnsaved(world); },
    { autoClose: false },
  );
}
