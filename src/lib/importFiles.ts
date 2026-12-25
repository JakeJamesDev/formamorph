import type { ChangeEvent } from 'react';
import type { KeptReason } from '@/lib/batchArrival';
import { toast } from 'react-toastify';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { describeError, showErrorDetails } from '@/lib/errorDetails';
import { filesFrom } from '@/lib/filesFrom';
import { linkToast } from '@/lib/linkToast';
import { diskWriteCause, isDiskWriteError, isQuotaError } from '@/lib/saveFailureToast';
import { NEWER_CONTENT_ERROR, newerContentMessage } from '@/lib/contentFormat';
import { BACKUP_FILE_ERROR, backupFileMessage } from '@/lib/backupFileKind';
import { importReportDetails, importReportNames, isEmptyImportReport, type ImportReport } from '@/lib/importReport';

/**
 * Shared bits of the multi-file import handlers (worlds, characters, dictionaries, saves), which all follow
 * the same shape: take the files, skip the bad ones, summarize once.
 */

export { filesFrom };

/** The shared pack-import step: take the picked file, reset the input, hand its text reader to `importText`. */
export function importPackFile(
  event: ChangeEvent<HTMLInputElement>,
  importText: (readText: () => Promise<string | null>) => Promise<void>,
): void {
  const [file] = filesFrom(event);
  if (file) void importText(() => file.text());
}

/** What a batch import imports; each kind has its own whole sentences. */
export type ImportNoun = 'save' | 'world' | 'dictionary' | 'entity' | 'avatar';

/** `Imported 3 worlds.`, or with `skipped`, `Imported 3 worlds (1 skipped).` Lorebooks join an entity count. */
function importedSentence(count: number, noun: ImportNoun, lorebooks: number, skipped: number): string {
  if (noun === 'entity' && lorebooks) {
    const values = { count, skipped, lorebooks: i18n.t(($) => $.shared.import.lorebooks, { count: lorebooks }) };
    return skipped
      ? i18n.t(($) => $.shared.import.importedSkipped.entityLorebooks, values)
      : i18n.t(($) => $.shared.import.imported.entityLorebooks, values);
  }
  const values = { count, skipped };
  switch (noun) {
    case 'save':
      return skipped ? i18n.t(($) => $.shared.import.importedSkipped.save, values) : i18n.t(($) => $.shared.import.imported.save, values);
    case 'world':
      return skipped ? i18n.t(($) => $.shared.import.importedSkipped.world, values) : i18n.t(($) => $.shared.import.imported.world, values);
    case 'dictionary':
      return skipped
        ? i18n.t(($) => $.shared.import.importedSkipped.dictionary, values)
        : i18n.t(($) => $.shared.import.imported.dictionary, values);
    case 'entity':
      return skipped ? i18n.t(($) => $.shared.import.importedSkipped.entity, values) : i18n.t(($) => $.shared.import.imported.entity, values);
    case 'avatar':
      return skipped ? i18n.t(($) => $.shared.import.importedSkipped.avatar, values) : i18n.t(($) => $.shared.import.imported.avatar, values);
  }
}

/**
 * The one summary a batch import reports: `Imported 5 worlds (1 skipped).` Warns when anything was skipped,
 * so a partial import can't look like a clean one. `lorebooks` counts the lorebooks an entity import added.
 */
export function importSummaryToast(
  ok: number,
  skipped: number,
  noun: ImportNoun,
  lorebooks = 0,
): void {
  (skipped ? toast.warning : toast.success)(importedSentence(ok, noun, lorebooks, skipped));
}

/** One file a batch import skipped. */
export interface SkippedImport {
  fileName: string;
  /** Text written for the player. */
  cause: string;
  /** The raw parser or storage failure behind `cause`; it shows only in View Details. */
  error?: unknown;
  /** The skipped part is the lorebook inside `fileName`, not the file. */
  lorebook?: boolean;
}

/** The written cause for a file a batch kept the library's copy over. */
export function keptCause(reason: KeptReason): string {
  switch (reason) {
    case 'changes': return i18n.t(($) => $.shared.import.kept.changes);
    case 'repeat': return i18n.t(($) => $.shared.import.kept.repeat);
    case 'locked': return i18n.t(($) => $.shared.import.kept.locked);
  }
}

/** The written cause for a file that could not be stored. */
export function storageCause(error: unknown, noun: ImportNoun): string {
  if (isQuotaError(error)) return i18n.t(($) => $.shared.import.storageFull);
  return isDiskWriteError(error) ? diskWriteCause() : cannotSaveCause(noun);
}

function cannotSaveCause(noun: ImportNoun): string {
  switch (noun) {
    case 'save': return i18n.t(($) => $.shared.import.cannotSave.save);
    case 'world': return i18n.t(($) => $.shared.import.cannotSave.world);
    case 'dictionary': return i18n.t(($) => $.shared.import.cannotSave.dictionary);
    case 'entity': return i18n.t(($) => $.shared.import.cannotSave.entity);
    case 'avatar': return i18n.t(($) => $.shared.import.cannotSave.avatar);
  }
}

/** The written cause for a world file that failed before storing: its content, or the read itself. */
export function worldFileCause(error: unknown): string {
  const { name } = (error ?? {}) as { name?: unknown };
  // A worker's error arrives as a plain Error that keeps only its name; the world parse gates worlds only.
  if (name === NEWER_CONTENT_ERROR) return newerContentMessage('world');
  if (name === BACKUP_FILE_ERROR) return backupFileMessage();
  return name === 'SyntaxError' || name === 'InvalidWorldDataError'
    ? i18n.t(($) => $.shared.import.invalidWorldFile)
    : i18n.t(($) => $.shared.import.cannotReadFile);
}

const skippedDetails = ({ fileName, cause, error, lorebook }: SkippedImport): string =>
  [lorebook ? i18n.t(($) => $.shared.import.lorebookIn, { fileName }) : fileName, cause, ...(error === undefined ? [] : [describeError(error, cause).details])].join('\n');

/** One stored file and what its import could not keep. */
export interface StoredImport {
  fileName: string;
  report: ImportReport;
}

/**
 * The summary with its skipped files and the stored files whose report is not empty. One skipped or lossy file is named; several keep a count.
 * `already` counts the files the library already held, which are neither imported nor skipped.
 * View Details lists each skipped file's cause and raw failure, then each lossy file's report. Warns when
 * anything was imported or already held, errors when every file was skipped.
 */
export function importReportToast(
  ok: number,
  skipped: readonly SkippedImport[],
  noun: ImportNoun,
  lorebooks = 0,
  stored: readonly StoredImport[] = [],
  already = 0,
): void {
  const lossy = stored.filter(({ report }) => !isEmptyImportReport(report));
  const held = already ? [i18n.t(($) => $.shared.import.alreadyInLibrary, { count: already })] : [];
  if (!skipped.length && !lossy.length) {
    if (!held.length) importSummaryToast(ok, 0, noun, lorebooks);
    else toast.success([...(ok ? [importedSentence(ok, noun, lorebooks, 0)] : []), ...held].join(' '));
    return;
  }
  const lines = skipped.length === 1
    ? [
      ...(ok ? [importedSentence(ok, noun, lorebooks, 0)] : []),
      ...held,
      skipped[0].lorebook
        ? i18n.t(($) => $.shared.import.couldNotImportLorebook, { fileName: skipped[0].fileName })
        : i18n.t(($) => $.shared.import.couldNotImport, { fileName: skipped[0].fileName }),
      skipped[0].cause,
    ]
    // With files already held and none stored, only skips make the count sentence worth its line.
    : [...(ok || skipped.length || !held.length ? [importedSentence(ok, noun, lorebooks, skipped.length)] : []), ...held];
  if (lossy.length === 1) {
    const parts = formatList(importReportNames(lossy[0].report), 'unit');
    lines.push(i18n.t(($) => $.shared.import.partsNotImported, { fileName: lossy[0].fileName, parts }));
  } else if (lossy.length) {
    lines.push(i18n.t(($) => $.shared.import.partsNotImportedFiles, { files: lossy.length }));
  }
  const details = [
    ...skipped.map(skippedDetails),
    ...lossy.map(({ fileName, report }) => importReportDetails(fileName, report)),
  ];
  const entry = { message: lines.join(' '), details: details.join('\n\n') };
  linkToast(lines, i18n.t(($) => $.shared.toast.viewDetails), () => showErrorDetails(entry), {}, ok || already ? 'warning' : 'error');
}
