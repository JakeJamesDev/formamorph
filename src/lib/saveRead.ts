import { toast } from 'react-toastify';
import { getSaveRecord } from '@/components/modals/dbUtils';
import { i18n } from '@/i18n/instance';
import { toastError } from '@/lib/linkToast';
import { offerContentUpdate } from '@/lib/needsVersion';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { logTo } from '@/lib/playthroughWrites';
import { decodeSave, storedFormOf, type DecodedSave, type FlattenSave, type LoadNotice, type SaveWorld, type StoredForm } from '@/lib/saveCodec';
import type { SaveObject, SaveRecord } from '@/types';

/** The toasts a load shows. */
export interface LoadToasts {
  /** The legacy conversion's progress toast; returns its dismiss. */
  processing: () => () => void;
  converted: () => void;
  /** An error toast under `headline`. */
  error: (error: unknown, headline: string) => void;
  /** The update offer for a save stamped newer than this app. */
  contentUpdate: (format: number) => void;
}

export const loadToasts: LoadToasts = {
  processing: () => {
    const id = toast.info(i18n.t(($) => $.game.gameLog.processingSave), {
      position: "top-right", autoClose: false, hideProgressBar: false, closeOnClick: false, pauseOnHover: true, draggable: false,
      progress: undefined,
    });
    return () => toast.dismiss(id);
  },
  converted: () => {
    toast.success(i18n.t(($) => $.game.gameLog.converted), {
      position: "top-right", autoClose: 3000, hideProgressBar: false, closeOnClick: true, pauseOnHover: true, draggable: true,
    });
  },
  error: (error, headline) => toastError(error, { headline }),
  contentUpdate: (format) => offerContentUpdate('save', format),
};

/** The log line of a loaded save; a save with no name has sentences of its own. */
export function loadedLine(name: string | undefined, withErrors: boolean): string {
  if (name == null) {
    return withErrors ? i18n.t(($) => $.game.gameLog.loadedWithErrorsUnnamed) : i18n.t(($) => $.game.gameLog.loadedFromUnnamed);
  }
  return withErrors ? i18n.t(($) => $.game.gameLog.loadedWithErrors, { name }) : i18n.t(($) => $.game.gameLog.loadedFrom, { name });
}

/** The legacy notices show as the conversion ends, before the state restore; the rest after it. */
export const shownBeforeRestore = (notice: LoadNotice): boolean => notice.kind === 'legacyConverted' || notice.kind === 'conversionFailed';

/** A save record as read, before its decode. */
export interface ReadSave {
  record: SaveObject;
  form: StoredForm;
  name: string | undefined;
  /** The Save box name the load writes: empty for the autosave slot; undefined for a locked form. */
  saveBoxName: string | undefined;
}

/** Reads the save record `saveId` from IndexedDB; null when there is none. */
export async function readSave(saveId: string): Promise<ReadSave | null> {
  // IndexedDB returns dynamically-shaped data; the codec reads its form.
  const record = await getSaveRecord(saveId) as SaveObject | null;
  if (!record) return null;
  const form = storedFormOf(record);
  const { name, isAutosave } = record as SaveRecord;
  const saveBoxName = form.kind === 'locked' ? undefined : isAutosave ? '' : name ?? i18n.t(($) => $.game.gameLog.defaultSaveName);
  return { record, form, name, saveBoxName };
}

/** Decodes a read record against `world`. A legacy form shows the processing toast while it converts. */
export async function decodeRead(read: ReadSave, world: SaveWorld, flatten: FlattenSave, toasts: LoadToasts): Promise<DecodedSave> {
  const dismiss = read.form.kind === 'legacy' ? toasts.processing() : undefined;
  try {
    return await decodeSave(read.record, world, flatten);
  } finally {
    dismiss?.();
  }
}

/** Shows what a load reported; a log line lands in `store` at the clock `at`. */
export function showLoadNotice(notice: LoadNotice, at: number, store: PlaythroughStore, toasts: LoadToasts): void {
  switch (notice.kind) {
    case 'lockedFormat': toasts.contentUpdate(notice.format); return;
    case 'orphansRemoved': logTo(store, i18n.t(($) => $.game.gameLog.removedOrphans, { count: notice.count }), 'system', at); return;
    case 'legacyConverted': toasts.converted(); return;
    case 'conversionFailed':
      console.error('Error converting old save format:', notice.error);
      toasts.error(notice.error, i18n.t(($) => $.game.gameLog.convertFailedToast));
      return;
    case 'rawLoadFailed': {
      console.error('Error loading game after conversion failure:', notice.error);
      const loadFailed = i18n.t(($) => $.game.gameLog.loadFailed);
      toasts.error(notice.error, loadFailed);
      logTo(store, loadFailed, 'system', at);
      return;
    }
    default: notice satisfies never;
  }
}
