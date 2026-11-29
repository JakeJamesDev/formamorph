/**
 * The newer-content gate: whether this app reads a piece of content, from the format its shape needs. Every
 * boundary content enters through asks here before any migrator or parser runs.
 */
import { APP_VERSION } from './version';
import { APP_VERSION_FIELD, FORMAT_FIELD, KIND_FIELD, LEGACY_APP_VERSION_FIELD, stampedFormat } from './contentStamp';
import { WORLD_FORMAT, WORLD_FORMATS, detectWorldFormat } from './worldFormat';
import { WrittenImportError } from './writtenImportError';

/** The kinds the gate knows. */
export type ContentKind = 'world';

/** The highest format this app reads, per kind. */
export const READABLE_FORMATS: Readonly<Record<ContentKind, number>> = {
  world: WORLD_FORMAT,
};

/** Per kind: the lowest format a raw piece of content's shape needs. */
const DETECTORS: Readonly<Record<ContentKind, (raw: unknown) => number>> = {
  world: detectWorldFormat,
};

/** Per kind: each format's first release, for copy only. A format absent here has no known release. */
const FORMAT_RELEASES: Readonly<Record<ContentKind, ReadonlyMap<number, string>>> = {
  world: new Map(WORLD_FORMATS.map((entry) => [entry.format, entry.release])),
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

/** The first release that reads `format` of `kind`, when it is known. */
export function formatRelease(kind: ContentKind, format: number): string | undefined {
  return FORMAT_RELEASES[kind].get(format);
}

const KIND_NOUNS: Readonly<Record<ContentKind, string>> = { world: 'world' };

/** {@link NewerContentError}'s name, which survives a worker's error reply where its class does not. */
export const NEWER_CONTENT_ERROR = 'NewerContentError';

/** Content this app cannot read, refused at its boundary. */
export class NewerContentError extends WrittenImportError {
  constructor(readonly kind: ContentKind, readonly format: number) {
    super(`This ${KIND_NOUNS[kind]} needs a newer Formamorph.`);
    this.name = NEWER_CONTENT_ERROR;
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
 * its stored `version`. `format` is the detector's answer, never this app's highest.
 */
export function stampContent(kind: ContentKind, content: object): Record<string, unknown> {
  const { [LEGACY_APP_VERSION_FIELD]: _version, [KIND_FIELD]: _kind, [FORMAT_FIELD]: _format, [APP_VERSION_FIELD]: _app, ...rest } = content as Record<string, unknown>;
  return { [KIND_FIELD]: kind, [FORMAT_FIELD]: DETECTORS[kind](rest), [APP_VERSION_FIELD]: APP_VERSION, ...rest };
}
