/** Which community listings this app cannot read, from the `format` the server sends with each one. */
import { kindOf } from './catalogKinds';
import { lockedFormat, type ContentKind } from './contentFormat';
import { isSupporterOnly } from './supporterListingAction';
import type { DownloadState } from './downloadState';
import type { DependencyRow } from './worldDependencies';
import type { WorldRecord } from '@/components/WorldDetails';

/** What a listing needs that this app lacks. */
export interface ListingNeed {
  kind: ContentKind;
  format: number;
  /** The first release that reads `format`, from the server's `min_version`. */
  minVersion?: string;
  /** The required source that needs it, named when the listing itself reads. */
  subject?: string;
  /** A required source with no name needs it. */
  unnamedSource?: true;
}

/** What `listing` needs, or undefined when this app reads it. An Avatar has no format. */
export function listingNeed(listing: WorldRecord): ListingNeed | undefined {
  const kind = kindOf(listing);
  if (kind === 'model') return undefined;
  const format = lockedFormat(kind, listing);
  if (format === undefined) return undefined;
  const minVersion = typeof listing.min_version === 'string' && listing.min_version ? listing.min_version : undefined;
  return { kind, format, ...(minVersion ? { minVersion } : {}) };
}

/** The state to show for a listing: a refused one offers no update, so a held copy reads as current. */
export function offeredState(state: DownloadState, need: ListingNeed | undefined): DownloadState {
  return need && state === 'update' ? 'refresh' : state;
}

/** The first required source this app cannot read, which refuses the whole world. */
export function requiredSourceNeed(world: WorldRecord, dependencies: readonly DependencyRow[]): ListingNeed | undefined {
  for (const { status, listing } of dependencies) {
    // A Supporter-only world leaves its Supporter-only sources out, so they refuse nothing.
    if (status !== 'ok' || !listing || (isSupporterOnly(world) && isSupporterOnly(listing))) continue;
    const need = listingNeed(listing);
    if (need) return listing.name ? { ...need, subject: String(listing.name) } : { ...need, unnamedSource: true };
  }
  return undefined;
}
