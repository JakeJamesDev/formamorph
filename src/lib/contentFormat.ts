/**
 * The newer-content gate: whether this app reads a piece of content, from the format its shape needs. Every
 * boundary content enters through asks here before any migrator or parser runs.
 */
import { i18n } from '@/i18n/instance';
import { APP_VERSION } from './appVersion';
import { APP_VERSION_FIELD, FORMAT_FIELD, KIND_FIELD, LEGACY_APP_VERSION_FIELD, stampedFormat } from './contentStamp';
import { WORLD_FORMAT, WORLD_FORMATS, detectWorldFormat } from './worldFormat';
import { SAVE_FORMAT, SAVE_FORMATS, detectSaveFormat } from './saveFormat';
import { DICTIONARY_FORMAT, DICTIONARY_FORMATS, ENTITY_FORMAT, ENTITY_FORMATS, detectDictionaryFormat, detectEntityFormat } from './componentFormat';
import { SMALL_KIND_FORMATS, detectSmallKindFormat, type SmallKind } from './smallKindFormat';
import { WrittenImportError } from './writtenImportError';
import { fixedEnglish } from './fixedEnglish';

/** The kinds the gate knows. */
export type ContentKind = 'world' | 'save' | 'entity' | 'dictionary' | SmallKind;

/** The highest format this app reads, per kind. */
export const READABLE_FORMATS: Readonly<Record<ContentKind, number>> = {
  world: WORLD_FORMAT,
  save: SAVE_FORMAT,
  entity: ENTITY_FORMAT,
  dictionary: DICTIONARY_FORMAT,
  ...SMALL_KIND_FORMATS,
};

/** Per kind: the lowest format a raw piece of content's shape needs. */
const DETECTORS: Readonly<Record<ContentKind, (raw: unknown) => number>> = {
  world: detectWorldFormat,
  save: detectSaveFormat,
  entity: detectEntityFormat,
  dictionary: detectDictionaryFormat,
  /* eslint-disable no-restricted-syntax -- content kind ids */
  mascot: (raw) => detectSmallKindFormat('mascot', raw),
  prompt: (raw) => detectSmallKindFormat('prompt', raw),
  /* eslint-enable no-restricted-syntax */
  toolPack: (raw) => detectSmallKindFormat('toolPack', raw),
  helpPreset: (raw) => detectSmallKindFormat('helpPreset', raw),
  statTemplatePack: (raw) => detectSmallKindFormat('statTemplatePack', raw),
};

/** Per kind: the format a writer stamps on `content`. */
const WRITTEN_FORMATS: Readonly<Record<ContentKind, (content: object) => number>> = {
  world: detectWorldFormat,
  save: detectSaveFormat,
  entity: detectEntityFormat,
  dictionary: detectDictionaryFormat,
  mascot: () => SMALL_KIND_FORMATS.mascot,
  prompt: () => SMALL_KIND_FORMATS.prompt,
  toolPack: () => SMALL_KIND_FORMATS.toolPack,
  helpPreset: () => SMALL_KIND_FORMATS.helpPreset,
  statTemplatePack: () => SMALL_KIND_FORMATS.statTemplatePack,
};

/** Per kind: each format's first release, for copy only. A format absent here has no known release. */
const FORMAT_RELEASES: Readonly<Record<ContentKind, ReadonlyMap<number, string>>> = {
  world: new Map(WORLD_FORMATS.map((entry) => [entry.format, entry.release])),
  save: new Map(SAVE_FORMATS.map((entry) => [entry.format, entry.release])),
  entity: new Map(ENTITY_FORMATS.formats.map((entry) => [entry.format, entry.release])),
  dictionary: new Map(DICTIONARY_FORMATS.formats.map((entry) => [entry.format, entry.release])),
  mascot: new Map(),
  prompt: new Map(),
  toolPack: new Map(),
  helpPreset: new Map(),
  statTemplatePack: new Map(),
};

export interface GateVerdict {
  readable: boolean;
  format: number;
}

/** The format `raw` needs: its stamp when it holds a usable one, else the detector's answer. */
export function contentFormat(kind: ContentKind, raw: unknown): number {
  return stampedFormat(raw) ?? DETECTORS[kind](raw);
}

/** Whether this app reads `raw` as `kind`. */
export function gateContent(kind: ContentKind, raw: unknown): GateVerdict {
  const format = contentFormat(kind, raw);
  return { readable: format <= READABLE_FORMATS[kind], format };
}

/**
 * The format `raw` needs when this app cannot read it as `kind`, else undefined. Skips the detector: it knows
 * no shape newer than this app's, so only a stamp can lock.
 */
export function lockedFormat(kind: ContentKind, raw: unknown): number | undefined {
  const stamp = stampedFormat(raw);
  return stamp !== undefined && stamp > READABLE_FORMATS[kind] ? stamp : undefined;
}

/** The first release that reads `format` of `kind`, when it is known. */
export function formatRelease(kind: ContentKind, format: number): string | undefined {
  return FORMAT_RELEASES[kind].get(format);
}

/** Each kind's noun in the fixed English message a worker sends, as in "This world". */
/* eslint-disable no-restricted-syntax -- the worker's fixed English message (ruling B); needsVersion's feature phrase reads them until ticket 21 moves it */
export const KIND_NOUNS: Readonly<Record<ContentKind, string>> = {
  world: 'world',
  save: 'save',
  entity: 'entity',
  dictionary: 'dictionary',
  mascot: 'mascot card',
  prompt: 'prompt preset',
  toolPack: 'Tool pack',
  helpPreset: 'Formaquestion preset',
  statTemplatePack: 'template pack',
};

/** {@link NewerContentError}'s name, which survives a worker's error reply where its class does not. */
export const NEWER_CONTENT_ERROR = 'NewerContentError';
/* eslint-enable no-restricted-syntax */

/** The player's sentence for content of `kind` this app cannot read. */
export function newerContentMessage(kind: ContentKind): string {
  switch (kind) {
    case 'world': return i18n.t(($) => $.shared.contentFormat.newerContent.world);
    case 'save': return i18n.t(($) => $.shared.contentFormat.newerContent.save);
    case 'entity': return i18n.t(($) => $.shared.contentFormat.newerContent.entity);
    case 'dictionary': return i18n.t(($) => $.shared.contentFormat.newerContent.dictionary);
    case 'mascot': return i18n.t(($) => $.shared.contentFormat.newerContent.mascot);
    case 'prompt': return i18n.t(($) => $.shared.contentFormat.newerContent.prompt);
    case 'toolPack': return i18n.t(($) => $.shared.contentFormat.newerContent.toolPack);
    case 'helpPreset': return i18n.t(($) => $.shared.contentFormat.newerContent.helpPreset);
    case 'statTemplatePack': return i18n.t(($) => $.shared.contentFormat.newerContent.statTemplatePack);
  }
}

/** Content this app cannot read, refused at its boundary. */
export class NewerContentError extends WrittenImportError {
  constructor(readonly kind: ContentKind, readonly format: number, readonly minVersion?: string) {
    super(fixedEnglish(`This ${KIND_NOUNS[kind]} requires a Formamorph update.`));
    this.name = NEWER_CONTENT_ERROR;
    // On the page the message reads the catalog by kind; a worker keeps the fixed English (ruling B).
    if (typeof window !== 'undefined') {
      // eslint-disable-next-line i18next/no-literal-string -- Error property name, not text
      Object.defineProperty(this, 'message', { get: () => newerContentMessage(kind), configurable: true, enumerable: false });
    }
  }
}

/** `raw` unchanged when this app reads it as `kind`; else throws {@link NewerContentError}. */
export function assertReadable<T>(kind: ContentKind, raw: T): T {
  const verdict = gateContent(kind, raw);
  if (!verdict.readable) throw new NewerContentError(kind, verdict.format);
  return raw;
}

/**
 * `content` as a file or published item writes it: the three standard fields first, then the content without
 * its stored `version`. `format` is the one the content's shape needs.
 */
export function stampContent(kind: ContentKind, content: object): Record<string, unknown> {
  const { [LEGACY_APP_VERSION_FIELD]: _version, [KIND_FIELD]: _kind, [FORMAT_FIELD]: _format, [APP_VERSION_FIELD]: _app, ...rest } = content as Record<string, unknown>;
  return { ...stampFields(kind, rest), ...rest };
}

/** `content` as a library write stores it: no file stamp, and `format` set to what its shape needs now. */
export function withStoredFormat<T extends object>(kind: ContentKind, content: T): T {
  const { [KIND_FIELD]: _kind, [FORMAT_FIELD]: _format, ...rest } = content as Record<string, unknown>;
  return { ...rest, [FORMAT_FIELD]: WRITTEN_FORMATS[kind](rest) } as T;
}

/** The three standard fields a file of `kind` holding `content` (with no stamp of its own) starts with. */
export function stampFields<K extends ContentKind>(kind: K, content: object): { formamorphKind: K; format: number; appVersion: string } {
  return { [KIND_FIELD]: kind, [FORMAT_FIELD]: WRITTEN_FORMATS[kind](content), [APP_VERSION_FIELD]: APP_VERSION };
}
