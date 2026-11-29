/** What the player is told about content this app cannot read, and the Update it offers. */
import { KIND_NOUNS, NEWER_CONTENT_ERROR, formatRelease, type ContentKind } from './contentFormat';
import { requestClientUpdate } from '@/components/modals/UpdateRequiredDialog';

/** The release to name: this app's own table, else the server's `min_version` for a listing. */
const releaseOf = (kind: ContentKind, format: number, minVersion?: string): string | undefined =>
  formatRelease(kind, format) ?? (minVersion || undefined);

/** The short label a locked tile or listing shows. */
export function needsVersionText(kind: ContentKind, format: number, minVersion?: string): string {
  const release = releaseOf(kind, format, minVersion);
  return release ? `Requires ${release}` : 'Update Required';
}

/** Raise the Update Required dialog for content this app cannot read. */
export function offerContentUpdate(kind: ContentKind, format: number, minVersion?: string): void {
  requestClientUpdate({ feature: `This ${KIND_NOUNS[kind]}`, minVersion: releaseOf(kind, format, minVersion) ?? '' });
}

/**
 * Raise the Update Required dialog when `error` is a newer-content refusal.
 *
 * @param listingMinVersion - The listing's `min_version`, used when the refusal names no release
 * @returns Whether it was one, so the caller shows nothing else
 */
export function offerNewerContentUpdate(error: unknown, listingMinVersion?: string): boolean {
  const { name, kind, format, minVersion } = (error ?? {}) as { name?: unknown; kind?: ContentKind; format?: unknown; minVersion?: string };
  if (name !== NEWER_CONTENT_ERROR || typeof kind !== 'string' || typeof format !== 'number') return false;
  offerContentUpdate(kind, format, minVersion || listingMinVersion);
  return true;
}
