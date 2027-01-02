/** What the Media tab's gallery shows, and whether a selection still names something in it. */

import {
  blankSections, canStack, filterSections, galleryParentKeyOf, groupSections, mediaParentKey, mediaSections, sectionSelection,
  sortSectionsLargestFirst, withAvatarsSection, type MediaFilter, type MediaGrouping, type MediaItem, type MediaSection,
  type MediaWorld,
} from './mediaIndex';
import { mediaEntryItems } from './mediaEntries';

/** The add tile's empty slot, framed until the selection moves. */
export interface MediaEmptyFrame {
  selectedId: string;
  index: number;
}

/** What the gallery lays out, before the search narrows it. */
export function shownMediaSections({ allSections, blankSource, entryItems, grouping, filter, largestFirst }: {
  allSections: MediaSection[];
  /** The blank cards' sections, which show under No Images and nowhere else. */
  blankSource: MediaSection[];
  entryItems: MediaItem[];
  grouping: MediaGrouping;
  filter: MediaFilter;
  largestFirst: boolean;
}): MediaSection[] {
  const blankOnly = filter === 'noImages';
  const filtered = filterSections(groupSections(blankOnly ? blankSource : allSections, grouping, blankOnly ? [] : entryItems), filter);
  const sorted = largestFirst ? sortSectionsLargestFirst(filtered) : filtered;
  // Unfiltered, the Avatars section always shows, so the first Avatar has a way in.
  return filter === 'all' ? withAvatarsSection(sorted, grouping) : sorted;
}

/** The section whose own card `id` selects. A search can empty a section, which then holds no selection. */
export const selectedSection = (sections: readonly MediaSection[], id: string, term: string): MediaSection | undefined =>
  sections.find((s) => sectionSelection(s.id) === id && (s.items.length || !term));

/** A gallery that loses its framed last image keeps its frame, on the new last one. */
export function mediaFallback(allItems: readonly MediaItem[], id: string): string | null {
  const key = galleryParentKeyOf(id);
  if (!key) return null;
  return allItems.filter((i) => canStack(i) && mediaParentKey(i.parent) === key).at(-1)?.id ?? null;
}

/** Whether `id` is still a selection under this filter, grouping and trimmed search. */
export function mediaKeeps(world: MediaWorld, id: string, { filter, grouping, term }: {
  filter: MediaFilter;
  grouping: MediaGrouping;
  term: string;
}): boolean {
  const allSections = mediaSections(world);
  const entryItems = mediaEntryItems(world);
  const holds = (items: readonly MediaItem[]) => items.some((i) => i.id === id);
  if (allSections.some((s) => holds(s.items)) || holds(entryItems)) return true;
  const blankSource = filter === 'noImages' ? blankSections(world) : [];
  if (blankSource.some((s) => holds(s.items))) return true;
  // The sort changes only the order, so it does not decide.
  return !!selectedSection(shownMediaSections({ allSections, blankSource, entryItems, grouping, filter, largestFirst: false }), id, term);
}
