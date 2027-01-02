/**
 * Formats of the small file kinds. A file with the standard fields is format 2 or above; a released file carries
 * its count in the kind's own old field instead.
 */
import { stampedFormat } from './contentStamp';

export type SmallKind = 'mascot' | 'prompt' | 'toolPack' | 'helpPreset' | 'statTemplatePack';

/** Per kind: the format its writer stamps, which is also the highest this app reads. */
export const SMALL_KIND_FORMATS: Readonly<Record<SmallKind, number>> = {
  mascot: 2,
  // From format 3 a preset's prompts hold their Locked Chips, so a missing one was deleted.
  prompt: 3,
  toolPack: 2,
  helpPreset: 2,
  statTemplatePack: 2,
};

/** Per kind: the field that counts the shape on a released file. */
/* eslint-disable no-restricted-syntax -- file field names */
const RELEASED_FORMAT_FIELDS: Readonly<Record<SmallKind, string>> = {
  mascot: 'version',
  prompt: 'formatVersion',
  toolPack: 'formamorphTools',
  helpPreset: 'formamorphHelpPreset',
  statTemplatePack: 'formamorphTemplates',
};
/* eslint-enable no-restricted-syntax */

/** The format of a file with no `format`: its released count, else 1. */
export function detectSmallKindFormat(kind: SmallKind, raw: unknown): number {
  const released = (raw as Record<string, unknown> | null | undefined)?.[RELEASED_FORMAT_FIELDS[kind]];
  return stampedFormat({ format: released }) ?? 1;
}

/** Whether `file` is a `kind` file: its `formamorphKind` says so, or it has none and its released mark holds. */
export function isSmallKindFile(kind: SmallKind, file: object, releasedMark: boolean): boolean {
  const named = (file as { formamorphKind?: unknown }).formamorphKind;
  return named === undefined ? releasedMark : named === kind;
}

/** The three standard fields a writer of `kind` puts first. */
export function smallKindStamp<K extends SmallKind>(kind: K, appVersion: string): { formamorphKind: K; format: number; appVersion: string } {
  return { formamorphKind: kind, format: SMALL_KIND_FORMATS[kind], appVersion };
}
