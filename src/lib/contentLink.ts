import { i18n } from '@/i18n/instance';
import type { ContentLink } from '@/types';

/** What a world's copy is, where it follows a source at all. A copy with no record is an independent
 *  copy and has no state — the editor shows it nothing. */
export type ContentLinkState = 'linked' | 'local-replacement';

/** The words every surface uses for each state, so the row tip and the header label cannot drift. */
export function contentLinkLabel(state: ContentLinkState): string {
  switch (state) {
    case 'linked': return i18n.t(($) => $.game.contentLink.linked);
    case 'local-replacement': return i18n.t(($) => $.game.contentLink.localReplacement);
  }
}

/** One field of a record a hand-edited or later-version world may have written as anything at all. Shared
 *  by every reader of a link record, so a blank and a number mean the same absence everywhere. */
export const linkText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

/**
 * The state to show beside a world's copy, or null for an independent copy.
 *
 * A record has to name what it follows — a library item or a published listing. A record carrying only a
 * display name or only the replacement flag identifies nothing, so it reads as independent rather than as
 * a link to something unnamed.
 */
export function contentLinkState(link: ContentLink | undefined | null): ContentLinkState | null {
  if (!link || (!linkText(link.libraryId) && !linkText(link.sourceId))) return null;
  return link.localReplacement ? 'local-replacement' : 'linked';
}

/** What a link made in this editing session reads as until the world save commits it. */
export const pendingLinkLabel = (): string => i18n.t(($) => $.game.contentLink.pendingSave);

/** The state alone, for the row marker's accessible name. `pending` holds the library ids linked this session
 *  and not yet saved with the world. Null for an independent copy. */
export function contentLinkStateLabel(link: ContentLink | undefined | null, pending: readonly string[] = []): string | null {
  const state = contentLinkState(link);
  if (!state) return null;
  return link?.libraryId && pending.includes(link.libraryId) ? pendingLinkLabel() : contentLinkLabel(state);
}

/** The state and the source on one line, for the footer button's tip and the row marker: "Linked · Sedge".
 *  Null for an independent copy. */
export function contentLinkStatusLine(link: ContentLink | undefined | null, pending: readonly string[] = []): string | null {
  const label = contentLinkStateLabel(link, pending);
  if (!label) return null;
  const source = contentLinkSourceName(link);
  return source ? `${label} · ${source}` : label;
}

/** The source's display name, or null when the record carries none. An id is never shown in its place. */
export function contentLinkSourceName(link: ContentLink | undefined | null): string | null {
  return link ? linkText(link.sourceName) : null;
}

/**
 * Drop a `link` that is not a record. A hand-edited world, an older file, or a future one can put anything
 * there, and a non-record has no fields to read at all.
 *
 * Only the container is checked. The fields inside are left exactly as written — including keys this
 * version does not know, so a world saved by a later version keeps whatever it wrote — and the readers
 * above are the ones that decide what a field is worth. Returns the same reference when there is nothing
 * to drop, so a second run is a no-op.
 */
export function normalizeLinkedItem<T extends object>(item: T): T {
  if (!('link' in item)) return item;
  const link = (item as { link?: unknown }).link;
  if (link !== null && typeof link === 'object' && !Array.isArray(link)) return item;
  const { link: _drop, ...rest } = item as T & { link?: unknown };
  return rest as T;
}
