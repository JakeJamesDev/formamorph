/**
 * The three standard fields every Formamorph file and published item carries, and the legacy read of
 * released files. A leaf module: the migrators import it, so it imports nothing of theirs.
 */

/** The field that names what a file is. */
export const KIND_FIELD = 'formamorphKind';
/** The field that holds the lowest format the content's shape needs. */
// eslint-disable-next-line no-restricted-syntax -- file field name
export const FORMAT_FIELD = 'format';
/** The field that names the build that wrote the content. The gate never reads it. */
export const APP_VERSION_FIELD = 'appVersion';
/** The released name of {@link APP_VERSION_FIELD} on worlds, saves, entities and dictionaries. */
// eslint-disable-next-line no-restricted-syntax -- file field name
export const LEGACY_APP_VERSION_FIELD = 'version';

/** A stamped format, when the content holds a usable one: a whole number of at least 1. */
export function stampedFormat(raw: unknown): number | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const value = (raw as Record<string, unknown>)[FORMAT_FIELD];
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : undefined;
}

/**
 * A copy of `raw` with the stamp read back into the stored shape: `appVersion` (or the released `version`)
 * becomes `version`, and `formamorphKind` and `format` drop, so a stored record never holds a stale stamp.
 */
export function withoutStamp(raw: unknown): Record<string, unknown> {
  const { [KIND_FIELD]: _kind, [FORMAT_FIELD]: _format, [APP_VERSION_FIELD]: appVersion, ...rest } = { ...(raw as Record<string, unknown>) };
  if (typeof appVersion === 'string' && typeof rest[LEGACY_APP_VERSION_FIELD] !== 'string') {
    rest[LEGACY_APP_VERSION_FIELD] = appVersion;
  }
  return rest;
}
