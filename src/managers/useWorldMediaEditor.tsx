import { useEffect, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorld, useAuthoredWorldStore, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { ListToolbar } from '@/components/ListToolbar';
import { SearchField } from '@/components/ui/search-field';
import { Hint } from '@/components/ui/typography';
import type { ListEditorParts } from '@/components/listEditorHooks';
import type { ListSearch } from '@/components/listToolbarHooks';
import { matchesListSearch } from '@/lib/listSearch';
import { cn } from '@/lib/utils';
import {
  blankSections, canStack, ENTRY_ITEM_PREFIX, isAvatarSection, mediaParentKey, mediaSections, sectionTitle,
  type MediaFilter, type MediaGrouping, type MediaParent,
} from '@/lib/mediaIndex';
import { mediaFallback, selectedSection, shownMediaSections, type MediaEmptyFrame } from '@/lib/mediaSelection';
import { mediaEntryItems, searchSections } from '@/lib/mediaEntries';
import { AvatarStoreControls } from './AvatarStore';
import { MediaGallery } from './MediaGallery';
import { MediaHeader, type OptimizeControl } from './MediaHeader';
import { MediaItemPanel, MediaSummaryPanel } from './MediaPanels';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { MediaImagePanel } from './MediaImagePanel';
import { MediaEntryPanel } from './MediaEntryPanel';
import { useMediaStep } from './useMediaItemActions';
import { newLayeredEntry } from '@/lib/layeredEdit';
import { useDevRoute } from '@/lib/devRouter';

/** The values that choose what the gallery shows. */
export interface MediaViewValues {
  filter: MediaFilter;
  grouping: MediaGrouping;
  largestFirst: boolean;
  search: ListSearch;
}

/** New Layered Image: adds the entry as one Step and selects its card. */
export function useNewLayeredImage(onSelect: (id: string | null) => void) {
  const world = useAuthoredWorldStore();
  const { addMedia } = useWorldActions();
  const step = useMediaStep();
  return () => {
    const entry = newLayeredEntry(world.get('worldOverview').mediaList);
    void step(i18n.t(($) => $.editor.useWorldMediaEditor.newLayeredStep, { name: entry.name }), () => addMedia({ [entry.id]: entry }));
    onSelect(`${ENTRY_ITEM_PREFIX}${entry.id}`);
  };
}

/** The gallery's sections and items, which the list and the detail both read. */
function useMediaGalleryIndex({ filter, grouping, largestFirst, search }: MediaViewValues) {
  const worldOverview = useAuthoredWorld('worldOverview');
  const entities = useAuthoredWorld('entities');
  const entityGroups = useAuthoredWorld('entityGroups');
  const locations = useAuthoredWorld('locations');
  const dictionaries = useAuthoredWorld('dictionaries');
  const bodies = useAuthoredWorld('bodies');
  const worldItems = useAuthoredWorld('items');
  const placeholders = useDerivedWorld('allPlaceholders');
  const allSections = useMemo(
    () => mediaSections({ worldOverview, entities, entityGroups, locations, dictionaries, bodies }),
    [worldOverview, entities, entityGroups, locations, dictionaries, bodies],
  );
  // One card per Media List entry, with its uses; item pictures show only here, having no card of their own.
  const entryItems = useMemo(
    () => mediaEntryItems({ worldOverview, entities, locations, dictionaries, bodies, items: worldItems }),
    [worldOverview, entities, locations, dictionaries, bodies, worldItems],
  );
  const blankOnly = filter === 'noImages';
  const blankSource = useMemo(
    () => (blankOnly ? blankSections({ worldOverview, entities, entityGroups, locations, dictionaries, bodies }) : []),
    [blankOnly, worldOverview, entities, entityGroups, locations, dictionaries, bodies],
  );
  const shownSections = useMemo(
    () => shownMediaSections({ allSections, blankSource, entryItems, grouping, filter, largestFirst }),
    [allSections, blankSource, entryItems, grouping, filter, largestFirst],
  );
  const term = search.term.trim();
  const sections = useMemo(() => {
    if (!term) return shownSections;
    const names = { placeholders };
    return searchSections(shownSections, entryItems, (text) => matchesListSearch(text, term, names));
  }, [shownSections, entryItems, term, placeholders]);
  const allItems = useMemo(() => allSections.flatMap((s) => s.items), [allSections]);
  const selectable = useMemo(() => [...allItems, ...entryItems], [allItems, entryItems]);
  // Uses already count a linked entry's bytes, so only Unused entries add to the world's totals.
  const totalItems = useMemo(() => [...allItems, ...entryItems.filter((e) => e.unused)], [allItems, entryItems]);
  // A blank card's id is the one its filled slot takes, so an upload hands the selection to the real item.
  const blankItems = useMemo(() => blankSource.flatMap((s) => s.items), [blankSource]);
  return { blankOnly, shownSections, sections, term, allItems, selectable, totalItems, blankItems, placeholders };
}

/** The Media tab's header and search rows. `children` leads them. */
export function MediaBar({ className, extras, view, publishMeter, onGroupingChange, onLargestFirstChange, onFilterChange, optimize, children }: {
  className?: string;
  extras?: Parameters<ListEditorParts['toolbar']>[1];
  view: MediaViewValues;
  publishMeter: ReactNode;
  onGroupingChange: (grouping: MediaGrouping) => void;
  onLargestFirstChange: (largestFirst: boolean) => void;
  onFilterChange: (filter: MediaFilter) => void;
  optimize: OptimizeControl;
  children?: ReactNode;
}) {
  const { t } = useTranslation('editor');
  const { filter, grouping, largestFirst, search } = view;
  return (
    <div className={cn('flex flex-shrink-0 flex-col gap-2', className)}>
      {children}
      <MediaHeader
        publishMeter={publishMeter}
        grouping={grouping}
        onGroupingChange={onGroupingChange}
        largestFirst={largestFirst}
        onLargestFirstChange={onLargestFirstChange}
        filter={filter}
        onFilterChange={onFilterChange}
        optimize={optimize}
      />
      <ListToolbar target={extras?.target}>
        {extras?.children}
        <SearchField
          data-editor-find-skip
          placeholder={t(($) => $.editor.useWorldMediaEditor.searchMedia)}
          value={search.term}
          onChange={search.setTerm}
          onClear={search.clear}
          className="flex-1"
        />
        {extras?.after}
      </ListToolbar>
    </div>
  );
}

/**
 * The Media tab's list: a gallery of every media item in the world. A search matches a card's parent and slot
 * names. The tab builds its own parts, since `useListEditor`'s rows and search list don't fit a card grid.
 */
export function useWorldMediaList({ selectedId, onSelect, view }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  view: MediaViewValues;
}): ReactNode {
  const { t } = useTranslation('editor');
  const { blankOnly, sections, term, totalItems, placeholders } = useMediaGalleryIndex(view);
  if (!sections.length) {
    return <Hint className="p-2">{term ? t(($) => $.editor.useWorldMediaEditor.noSearchMatches, { term: view.search.typed }) : t(($) => $.editor.useWorldMediaEditor.noFilterMatches)}</Hint>;
  }
  return (
    // The list pane deselects on a bubbled click; cards select through their own handlers.
    <div onClick={(e) => e.stopPropagation()}>
      {!totalItems.length && !blankOnly && <Hint className="p-2">{t(($) => $.editor.useWorldMediaEditor.noMediaYet)}</Hint>}
      <MediaGallery sections={sections} selectedId={selectedId} onSelect={onSelect} placeholders={placeholders} />
    </div>
  );
}

/** The selected card's or section's panel, or the world's summary. */
export function useWorldMediaDetail({ selectedId, onSelect, view, onGoTo, emptyFrame, setEmptyFrame }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  view: MediaViewValues;
  onGoTo: (parent: MediaParent) => void;
  emptyFrame: MediaEmptyFrame | null;
  setEmptyFrame: (frame: MediaEmptyFrame | null) => void;
}): { detail: ReactNode; held: boolean; fallback: string | null } {
  const { t } = useTranslation('editor');
  const worldOverview = useAuthoredWorld('worldOverview');
  const entities = useAuthoredWorld('entities');
  const { blankOnly, shownSections, term, allItems, selectable, totalItems, blankItems, placeholders } = useMediaGalleryIndex(view);
  const item = selectedId ? selectable.find((i) => i.id === selectedId) ?? blankItems.find((i) => i.id === selectedId) : undefined;
  const section = selectedId && !item ? selectedSection(shownSections, selectedId, term) : undefined;
  // DEV: the `layeredEditor` route opens the world's first Layered Image in its full-screen editor.
  const devRoute = useDevRoute();
  const devLayered = devRoute?.modal === 'layeredEditor'
    ? Object.values(worldOverview.mediaList ?? {}).find((e) => e.kind === 'layered')?.id : undefined;
  useEffect(() => { if (devLayered) onSelect(`${ENTRY_ITEM_PREFIX}${devLayered}`); }, [devLayered, onSelect]);

  // A gallery's image opens its parent's image panel, framed on that image.
  const panelParent = item && canStack(item) ? item.parent : undefined;
  const panelKey = panelParent && mediaParentKey(panelParent);
  const panelImages = useMemo(
    () => (panelKey ? allItems.filter((i) => canStack(i) && mediaParentKey(i.parent) === panelKey) : []),
    [allItems, panelKey],
  );
  // The add tile frames an empty slot, which no item holds yet. It lasts until the selection moves.
  const openFrame = emptyFrame && emptyFrame.selectedId === selectedId ? emptyFrame.index : undefined;
  // An image landing in the empty slot takes the selection, so the frame follows it.
  const landed = openFrame !== undefined ? panelImages[openFrame] : undefined;
  useEffect(() => { if (landed) onSelect(landed.id); }, [landed, onSelect]);
  const framePanel = (index: number) => {
    const next = panelImages[index];
    if (next) {
      setEmptyFrame(null);
      onSelect(next.id);
    } else if (selectedId) {
      setEmptyFrame({ selectedId, index });
    }
  };
  const pick = panelParent?.kind === 'entity' ? entities.find((e) => e.id === panelParent.id)?.vrmPick : undefined;
  const avatar = pick?.kind === 'world' ? allItems.find((i) => i.key === `avatar:${pick.id}`) : undefined;

  const detail = panelParent
    ? (
      <MediaImagePanel
        parent={panelParent}
        images={panelImages}
        framed={openFrame ?? item?.galleryIndex ?? 0}
        onFrame={framePanel}
        avatar={avatar}
        placeholders={placeholders}
        onGoTo={onGoTo}
        onSelect={onSelect}
      />
    )
    : item?.uses
    ? <MediaEntryPanel key={item.id} item={item} placeholders={placeholders} onGoTo={onGoTo} onSelect={onSelect} openEditor={!!devLayered && item.mediaId === devLayered} />
    : item
    ? <MediaItemPanel item={item} placeholders={placeholders} onGoTo={onGoTo} />
    : section && blankOnly
      ? (
        <div className="space-y-1">
          <ListDetailFirstRow align="center">
            <h2 className="text-title font-semibold">{sectionTitle(section)}</h2>
          </ListDetailFirstRow>
          <Hint>{t(($) => $.editor.useWorldMediaEditor.cardsWithoutImage, { count: section.items.length })}</Hint>
        </div>
      )
    : section
      ? (
        <MediaSummaryPanel
          title={sectionTitle(section)}
          items={section.items}
          placeholders={placeholders}
          onSelect={onSelect}
          controls={isAvatarSection(section) ? <AvatarStoreControls /> : undefined}
        />
      )
      : totalItems.length
        ? (
          <div className="space-y-3">
            <MediaSummaryPanel title={t(($) => $.editor.useWorldMediaEditor.worldMedia)} items={totalItems} placeholders={placeholders} onSelect={onSelect} />
            <Hint>{t(($) => $.editor.useWorldMediaEditor.selectCard)}</Hint>
          </div>
        )
        : null;

  return { detail, held: !!item || !!section, fallback: selectedId ? mediaFallback(allItems, selectedId) : null };
}
