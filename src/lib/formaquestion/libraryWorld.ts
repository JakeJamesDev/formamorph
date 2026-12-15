/**
 * A library editor's draft as a one-item world, so Formaquestion reads it with the World Editor's page builders.
 * The world holds the draft and the placeholders it carries, and nothing else.
 */
import { useCallback, useMemo } from 'react';
import { editorToolSnapshot } from '@/lib/tools/editorToolSnapshot';
import type { Dictionary, Entity, Placeholder, SupporterCopyMarker, World } from '@/types';
import { useHelpFocus, type HelpFocus } from './helpFocus';
import { useHelpWorldSource, useWorldIndexWarmup } from './helpWorld';

/** The draft a library editor shows. */
export type LibraryItem = { kind: 'entity'; entity: Entity } | { kind: 'dictionary'; book: Dictionary };

/** A one-item world: every list empty but the draft's own. */
export type LibraryWorld = Omit<World, 'id' | 'version'>;

const carried = ({ sharedPlaceholders, blueprints }: { sharedPlaceholders?: Placeholder[]; blueprints?: Placeholder[] }): Placeholder[] =>
  [...(sharedPlaceholders ?? []), ...(blueprints ?? [])];

/** The world that holds only `item`, or nothing while the draft loads. Its carried shared placeholders and Blueprints are the world's placeholders. */
export function libraryWorldOf(item: LibraryItem | null): LibraryWorld {
  return {
    worldOverview: { name: '', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
    stats: [],
    locations: [],
    entities: item?.kind === 'entity' ? [item.entity] : [],
    traits: [],
    statUpdates: [],
    dictionaries: item?.kind === 'dictionary' ? [item.book] : [],
    placeholders: item ? carried(item.kind === 'entity' ? item.entity : item.book) : [],
  };
}

/**
 * Registers the open draft as the open world while it mounts, unsaved edits included, and `focus`, the draft, as
 * the open item under any panel inside the editor. Mount it when the editor opens, also while the draft loads, so
 * the focus sits above the World Editor's. `marker` is the item's Supporter Copy marker: undefined while unread,
 * null for a plain item.
 */
export function LibraryHelpWorld({ entity, book, focus, marker }: {
  entity?: Entity | null;
  book?: Dictionary | null;
  focus: HelpFocus | undefined;
  marker: SupporterCopyMarker | null | undefined;
}): null {
  useHelpFocus(focus);
  // One object per draft, so the World Index cache holds across reads of an unchanged draft.
  const live = useMemo(() => libraryWorldOf(entity ? { kind: 'entity', entity } : book ? { kind: 'dictionary', book } : null), [entity, book]);
  const world = useCallback(() => live, [live]);
  const snapshot = useCallback(() => editorToolSnapshot(world()), [world]);
  useWorldIndexWarmup(world, { library: true });
  useHelpWorldSource(snapshot, world, { lean: 'editor', library: true, world, supporterCopy: () => marker });
  return null;
}
