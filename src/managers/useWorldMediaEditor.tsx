import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useGameData } from '@/contexts/GameDataContext';
import { ListToolbar } from '@/components/ListToolbar';
import { SearchField } from '@/components/ui/search-field';
import { Hint } from '@/components/ui/typography';
import type { ListEditorParts } from '@/components/listEditorHooks';
import type { MountedTab } from '@/views/worldEditor/tabs/rules';
import type { ListSearch } from '@/components/listToolbarHooks';
import { matchesListSearch } from '@/lib/listSearch';
import { cn } from '@/lib/utils';
import {
  blankSections, canStack, ENTRY_ITEM_PREFIX, galleryParentKeyOf, filterSections, groupSections, isAvatarSection, mediaParentKey, mediaSections, sectionSelection, sectionTitle, sortSectionsLargestFirst, withAvatarsSection,
  type MediaFilter, type MediaParent,
} from '@/lib/mediaIndex';
import { useMediaViewPrefs } from '@/lib/useMediaViewPrefs';
import { mediaEntryItems, searchSections } from '@/lib/mediaEntries';
import { AvatarStoreControls } from './AvatarStore';
import { MediaGallery } from './MediaGallery';
import { MediaHeader, MediaListActions, type OptimizeControl } from './MediaHeader';
import { MediaItemPanel, MediaSummaryPanel } from './MediaPanels';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { MediaImagePanel } from './MediaImagePanel';
import { MediaEntryPanel } from './MediaEntryPanel';
import { useImportMedia } from './useImportMedia';
import { useMediaStep } from './useMediaItemActions';
import { newLayeredEntry } from '@/lib/layeredEdit';
import { useDevRoute } from '@/lib/devRouter';

/**
 * The Media tab's List Editor parts: a gallery of every media item in the world, and the panel for the
 * selected card or section, under a header row with the Publish Size meter, grouping, Largest First and a
 * filter. A search matches a card's parent and slot names. It builds the parts itself rather
 * than through `useListEditor`, whose rows and search list don't fit a card grid.
 */
export function useWorldMediaEditor({ selectedId, onSelect, search, onGoTo, publishMeter, optimize, clearsStale = true }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  search: ListSearch;
  onGoTo: (parent: MediaParent) => void;
  /** The header's Publish Size meter. */
  publishMeter: ReactNode;
  /** The Optimize Images run: its progress, and the click that starts it. */
  optimize: OptimizeControl;
  /** Off where the host clears the selection by its own rules. */
  clearsStale?: boolean;
}): ListEditorParts & { selection: MountedTab } {
  const { worldOverview, entities, entityGroups, locations, dictionaries, bodies, items: worldItems, placeholders, addMedia } = useGameData();
  const { t } = useTranslation('editor');
  const step = useMediaStep();
  const newLayered = () => {
    const entry = newLayeredEntry(worldOverview.mediaList);
    void step(i18n.t(($) => $.editor.useWorldMediaEditor.newLayeredStep, { name: entry.name }), () => addMedia({ [entry.id]: entry }));
    onSelect(`${ENTRY_ITEM_PREFIX}${entry.id}`);
  };
  // DEV: the `layeredEditor` route opens the world's first Layered Image in its full-screen editor.
  const devRoute = useDevRoute();
  const devLayered = devRoute?.modal === 'layeredEditor'
    ? Object.values(worldOverview.mediaList ?? {}).find((e) => e.kind === 'layered')?.id : undefined;
  useEffect(() => { if (devLayered) onSelect(`${ENTRY_ITEM_PREFIX}${devLayered}`); }, [devLayered, onSelect]);
  const allSections = useMemo(
    () => mediaSections({ worldOverview, entities, entityGroups, locations, dictionaries, bodies }),
    [worldOverview, entities, entityGroups, locations, dictionaries, bodies],
  );
  // One card per Media List entry, with its uses; item pictures show only here, having no card of their own.
  const entryItems = useMemo(
    () => mediaEntryItems({ worldOverview, entities, locations, dictionaries, bodies, items: worldItems }),
    [worldOverview, entities, locations, dictionaries, bodies, worldItems],
  );
  const importMedia = useImportMedia(onSelect);
  const { grouping, setGrouping, largestFirst, setLargestFirst } = useMediaViewPrefs();
  // The filter lasts while the editor is open.
  const [filter, setFilter] = useState<MediaFilter>('all');
  // Blank cards show under No Images and nowhere else.
  const blankOnly = filter === 'noImages';
  const blankSource = useMemo(
    () => (blankOnly ? blankSections({ worldOverview, entities, entityGroups, locations, dictionaries, bodies }) : []),
    [blankOnly, worldOverview, entities, entityGroups, locations, dictionaries, bodies],
  );
  // What the gallery lays out, before the search narrows it.
  const shownSections = useMemo(() => {
    const filtered = filterSections(groupSections(blankOnly ? blankSource : allSections, grouping, blankOnly ? [] : entryItems), filter);
    const sorted = largestFirst ? sortSectionsLargestFirst(filtered) : filtered;
    // Unfiltered, the Avatars section always shows, so the first Avatar has a way in.
    return filter === 'all' ? withAvatarsSection(sorted, grouping) : sorted;
  }, [allSections, entryItems, blankSource, blankOnly, grouping, filter, largestFirst]);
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
  const item = selectedId ? selectable.find((i) => i.id === selectedId) ?? blankItems.find((i) => i.id === selectedId) : undefined;
  const section = selectedId && !item ? shownSections.find((s) => sectionSelection(s.id) === selectedId && (s.items.length || !term)) : undefined;
  const held = !!item || !!section;
  // An undo or a removal elsewhere can take the selected item away.
  const stale = !!selectedId && !held;
  // A gallery that loses its framed last image keeps its frame, on the new last one.
  const galleryKey = stale ? galleryParentKeyOf(selectedId) : undefined;
  const fallback = galleryKey ? allItems.filter((i) => canStack(i) && mediaParentKey(i.parent) === galleryKey).at(-1)?.id : undefined;
  useEffect(() => { if (clearsStale && stale) onSelect(fallback ?? null); }, [clearsStale, stale, fallback, onSelect]);

  // A gallery's image opens its parent's image panel, framed on that image.
  const panelParent = item && canStack(item) ? item.parent : undefined;
  const panelKey = panelParent && mediaParentKey(panelParent);
  const panelImages = useMemo(
    () => (panelKey ? allItems.filter((i) => canStack(i) && mediaParentKey(i.parent) === panelKey) : []),
    [allItems, panelKey],
  );
  // The add tile frames an empty slot, which no item holds yet. It lasts until the selection moves.
  const [emptyFrame, setEmptyFrame] = useState<{ selectedId: string; index: number } | null>(null);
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

  const list = !sections.length
    ? <Hint className="p-2">{term ? t(($) => $.editor.useWorldMediaEditor.noSearchMatches, { term: search.typed }) : t(($) => $.editor.useWorldMediaEditor.noFilterMatches)}</Hint>
    : (
      // The list pane deselects on a bubbled click; cards select through their own handlers.
      <div onClick={(e) => e.stopPropagation()}>
        {!totalItems.length && !blankOnly && <Hint className="p-2">{t(($) => $.editor.useWorldMediaEditor.noMediaYet)}</Hint>}
        <MediaGallery sections={sections} selectedId={selectedId} onSelect={onSelect} placeholders={placeholders} />
      </div>
    );

  return {
    search,
    toolbar: (className, extras) => (
      <div className={cn('flex flex-shrink-0 flex-col gap-2', className)}>
        {importMedia.input}
        {importMedia.dialog}
        <MediaHeader
          publishMeter={publishMeter}
          grouping={grouping}
          onGroupingChange={setGrouping}
          largestFirst={largestFirst}
          onLargestFirstChange={setLargestFirst}
          filter={filter}
          onFilterChange={setFilter}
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
    ),
    list,
    detail,
    footer: undefined,
    listActions: <MediaListActions onImport={importMedia.open} onNewLayered={newLayered} />,
    fills: false,
    ownsSlot: false,
    showDetail: held,
    onBack: () => onSelect(null),
    selection: { holds: (id) => id !== selectedId || !stale, replacement: () => fallback ?? null },
  };
}
