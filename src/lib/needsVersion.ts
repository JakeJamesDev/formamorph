/** What the player is told about content this app cannot read, and the Update it offers. */
import { NEWER_CONTENT_ERROR, formatRelease, type ContentKind } from './contentFormat';
import { requestClientUpdate } from '@/components/modals/UpdateRequiredDialog';

const SUBJECTS: Partial<Record<ContentKind, string>> = { world: 'This world', save: 'This save', entity: 'This entity', dictionary: 'This dictionary' };

/** The short line a locked tile or listing shows. */
export function needsVersionText(kind: ContentKind, format: number): string {
  const release = formatRelease(kind, format);
  return release ? `Needs ${release}` : 'Needs a newer Formamorph';
}

/** Raise the Update Required dialog for content this app cannot read. */
export function offerContentUpdate(kind: ContentKind, format: number): void {
  requestClientUpdate({ feature: SUBJECTS[kind] ?? 'This content', minVersion: formatRelease(kind, format) ?? '' });
}

/**
 * Raise the Update Required dialog when `error` is a newer-content refusal.
 *
 * @returns Whether it was one, so the caller shows nothing else
 */
export function offerNewerContentUpdate(error: unknown): boolean {
  const { name, kind, format } = (error ?? {}) as { name?: unknown; kind?: ContentKind; format?: unknown };
  if (name !== NEWER_CONTENT_ERROR || typeof kind !== 'string' || typeof format !== 'number') return false;
  offerContentUpdate(kind, format);
  return true;
}
