/** What the player is told about content this app cannot read, and the Update it offers. */
import { i18n } from '@/i18n/instance';
import { NEWER_CONTENT_ERROR, formatRelease, type ContentKind } from './contentFormat';
import { requestClientUpdate } from '@/components/modals/UpdateRequiredDialog';

/** The release to name: this app's own table, else the server's `min_version` for a listing. */
const releaseOf = (kind: ContentKind, format: number, minVersion?: string): string | undefined =>
  formatRelease(kind, format) ?? (minVersion || undefined);

/** The short label a locked tile or listing shows. */
export function needsVersionText(kind: ContentKind, format: number, minVersion?: string): string {
  const release = releaseOf(kind, format, minVersion);
  return release ? i18n.t(($) => $.shared.needsVersionLib.requires, { release }) : i18n.t(($) => $.shared.needsVersionLib.updateRequired);
}

/** The same line for a required source with no name. */
export function requiredSourceText(kind: ContentKind, format: number, minVersion?: string): string {
  const release = releaseOf(kind, format, minVersion);
  return release
    ? i18n.t(($) => $.shared.needsVersionLib.requiredSourceRequires, { release })
    : i18n.t(($) => $.shared.needsVersionLib.requiredSourceUpdate);
}

/** The content the Update Required dialog names: "This world". */
function thisContent(kind: ContentKind): string {
  switch (kind) {
    case 'world': return i18n.t(($) => $.shared.needsVersionLib.thisContent.world);
    case 'save': return i18n.t(($) => $.shared.needsVersionLib.thisContent.save);
    case 'entity': return i18n.t(($) => $.shared.needsVersionLib.thisContent.entity);
    case 'dictionary': return i18n.t(($) => $.shared.needsVersionLib.thisContent.dictionary);
    case 'mascot': return i18n.t(($) => $.shared.needsVersionLib.thisContent.mascot);
    case 'prompt': return i18n.t(($) => $.shared.needsVersionLib.thisContent.prompt);
    case 'toolPack': return i18n.t(($) => $.shared.needsVersionLib.thisContent.toolPack);
    case 'helpPreset': return i18n.t(($) => $.shared.needsVersionLib.thisContent.helpPreset);
    case 'statTemplatePack': return i18n.t(($) => $.shared.needsVersionLib.thisContent.statTemplatePack);
  }
}

/** Raise the Update Required dialog for content this app cannot read. */
export function offerContentUpdate(kind: ContentKind, format: number, minVersion?: string): void {
  requestClientUpdate({ feature: thisContent(kind), minVersion: releaseOf(kind, format, minVersion) ?? '' });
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
