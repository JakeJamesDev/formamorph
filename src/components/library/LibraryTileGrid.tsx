import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldError } from '@/components/ui/typography';
import {
  DragOverlay,
  getScrollableAncestors,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
  type SensorDescriptor,
  type SensorOptions,
} from '@dnd-kit/core';
import { restrictToFirstScrollableAncestor } from '@dnd-kit/modifiers';
import { arrayMove, type SortingStrategy } from '@dnd-kit/sortable';
import { getEventCoordinates } from '@dnd-kit/utilities';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { sameIds } from '@/lib/useSortableIds';
import { useMountedRef } from '@/lib/useMountedRef';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  filteredPlacements,
  groupNameTakenMessage,
  isGroupNameTaken,
  readGesture,
  resolvePlacements,
  rowMajor,
  spanAt,
  SLICE_SHARE,
  type GestureReading,
  type LibraryGroup,
  type LibraryTabOrganization,
  type PackedTile,
  type PlacementMap,
  type TilePlacement,
} from '@/lib/libraryOrganization';
import type { LibraryTiles } from '@/lib/useLibraryTiles';
import { THUMB_RATIO, type ThumbAspect } from '@/lib/thumbAspect';
import { ThumbPicture } from '@/components/PictureImg';
import type { Picture } from '@/lib/layeredImages';
import { LibraryGroupTile } from '@/components/library/LibraryGroupTile';
import { FolderFace } from '@/components/library/FolderFace';
import { folderRegion, type FolderRegion } from '@/lib/folderRegion';
import { LibraryTileContextMenu } from '@/components/library/LibraryTileContextMenu';
import { useFolderZoom } from '@/components/library/useFolderZoom';
import { pulseLanding } from '@/lib/landingPulse';
import { SEASON_CAP_MARKER, SeasonCap, useSeasonCaps } from '@/components/seasonal/SeasonCap';

// How often a fresh tile is checked for being in view, only while one is waiting.
const FRESH_CHECK_MS = 400;

/** Whether the tile is on screen and nothing covers its center: no dialog over it, not scrolled out of its frame. */
function tileInView(node: HTMLElement): boolean {
  if (typeof document.elementFromPoint !== 'function') return false;
  const box = node.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;
  const hit = document.elementFromPoint(x, y);
  return !!hit && node.contains(hit);
}

/** The scroll-viewport clamp alone; a grid drag moves in both axes, so no vertical-list clamp. */
const GRID_MODIFIERS = [restrictToFirstScrollableAncestor];

/** The grid's gutter, in pixels. Matches `gap-4`, which the tile grid sets in CSS. */
const GAP = 16;

/** Tiles hold their real grid slots at all times; reorders change the slots, never a transform. */
const NULL_STRATEGY: SortingStrategy = () => null;

/** A filtered view starts no drag. */
const NO_SENSORS: SensorDescriptor<SensorOptions>[] = [];

/**
 * As many medium columns as the measured width fits, never fewer than one.
 *
 * The grid's own measured width is the source of truth, so the board fills whatever room it has —
 * an ultrawide simply gets more columns — and a width change redraws at the new cell
 * pitch. The first frame, before the ResizeObserver has reported, falls back to the window width
 * minus the board's own padding, so the opening paint already has the right column count.
 */
function fitMediumColumns(measured: number, minMediumWidth: number): number {
  const width = measured > 0
    ? measured
    : (typeof window === 'undefined' ? 1024 : window.innerWidth - 32);
  return Math.max(1, Math.floor((width + GAP) / (minMediumWidth + GAP)));
}

/**
 * The measured inner width of the grid, so its rows can be sized from its columns.
 *
 * Returns a callback ref rather than reading one: the grid element is not rendered while the tab is
 * still loading, and an effect keyed on a ref object would have run once against nothing and never
 * measured the grid that mounted afterwards.
 */
function useMeasuredWidth(): [
  (node: HTMLDivElement | null) => void,
  number,
  React.RefObject<HTMLDivElement | null>,
] {
  const [width, setWidth] = useState(0);
  const observed = useRef<ResizeObserver | null>(null);
  // The element itself, because a drag reads its box to work out which cell the pointer wants.
  const node = useRef<HTMLDivElement | null>(null);

  const measure = useCallback((next: HTMLDivElement | null) => {
    observed.current?.disconnect();
    observed.current = null;
    node.current = next;
    if (!next) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(next);
    observed.current = observer;
    setWidth(next.clientWidth);
  }, []);

  return [measure, width, node];
}

/** The spot the carried tile currently reads onto, which is what keeps the grid tall enough. */
interface Claim {
  row: number;
  col: number;
  span: number;
}

/** How long a displaced tile takes to reach its new cell. Matches the sortable rows elsewhere. */
const SLIDE_MS = 200;

/** ms one reading must hold still before the board acts on it. */
const REST_MS = 250;

/** What an armed reading is drawing: the board a release would leave, its ring, its refusal. */
interface Preview {
  /** The board to draw, or null to keep drawing the pre-drag one. */
  board: PlacementMap | null;
  /** The tile a release would folder into. */
  folderTarget: string | null;
  blocked: boolean;
}

/** Nothing armed. A constant, so re-clearing an already clear preview costs no render. */
const NOTHING_ARMED: Preview = { board: null, folderTarget: null, blocked: false };

/** The board a reading describes: every tile's home, the carried one included. */
const boardOf = (tiles: PackedTile[]): PlacementMap =>
  Object.fromEntries(tiles.map((tile) => [tile.id, { row: tile.row, col: tile.col }]));

/** One reading in a word, so a pointer move that means the same thing does not restart the rest. */
const readingKey = (reading: GestureReading): string =>
  `${reading.anchor.row}:${reading.anchor.col}:${reading.target?.id ?? ''}:${reading.intent}`;

/** True when two boards put every tile in the same cell. */
const samePlaces = (a: PlacementMap, b: PlacementMap): boolean => {
  const ids = Object.keys(a);
  return ids.length === Object.keys(b).length
    && ids.every((id) => b[id] && a[id].row === b[id].row && a[id].col === b[id].col);
};

/**
 * Where every tile of one board lives at this width. A filtered view packs the tiles it shows in the
 * order the full board reads; the full view reads the player's arrangement.
 *
 * @param ids - Every tile of the board, which fixes a filtered view's reading order
 * @param shown - The tiles the board draws
 */
const boardHomes = (
  org: LibraryTabOrganization,
  ids: string[],
  shown: string[],
  columns: number,
  filtered: boolean,
): PlacementMap => (filtered
  ? filteredPlacements(org, ids, shown, columns)
  : resolvePlacements(org, shown, columns));

/** Rows the grid needs to show every home it is drawing. */
const rowsFor = (
  places: PlacementMap,
  ids: string[],
  span: (id: string) => number,
  claim: Claim | null,
): number => Math.max(
  claim ? claim.row + claim.span : 1,
  ...ids.map((id) => (places[id] ? places[id].row + span(id) : 1)),
);

/** The header of the folder view: back out and rename in place. Taking a tile out is a menu item. */
function FolderHeader({ name, settings, onBack, onRename, isNameTaken }: {
  name: string;
  settings?: React.ReactNode;
  onBack: () => void;
  /** Absent in a filtered view, which shows the name without an editor. */
  onRename?: (name: string) => void;
  isNameTaken: (name: string) => boolean;
}) {
  const { t } = useTranslation('game');
  const [draft, setDraft] = useState(name);
  const [taken, setTaken] = useState(false);
  const errorId = useId();
  useEffect(() => { setDraft(name); setTaken(false); }, [name]);

  return (
    <div className="px-4 pb-3 flex flex-wrap items-center gap-3">
      <Button variant="ghost" size="sm" onClick={onBack} className="gap-1">
        <ArrowLeft className="h-4 w-4" />
        {t(($) => $.game.library.backToLibrary)}
      </Button>
      {onRename ? <Input
        value={draft}
        onChange={(e) => { setDraft(e.target.value); setTaken(false); }}
        aria-invalid={taken}
        aria-describedby={taken ? errorId : undefined}
        onBlur={() => {
          setTaken(isNameTaken(draft));
          onRename(draft);
          // A blank or taken name is refused, so the field goes back to the name the folder kept.
          setDraft((current) => (current.trim() && !isNameTaken(current) ? current : name));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setDraft(name); setTaken(false); }
        }}
        aria-label={t(($) => $.game.library.groupNameField)}
        className="h-8 w-56 font-semibold"
      /> : <span className="font-semibold">{name}</span>}
      {settings}
      {taken && <FieldError id={errorId} role="alert" className="basis-full">{groupNameTakenMessage()}</FieldError>}
    </div>
  );
}

/**
 * One library tab's grid, as sizable tiles that can be grouped into folders.
 *
 * The grid layout packs tiles at their own size — half, one, or double a medium tile — while the
 * detailed layout keeps uniform cards and shows folders as cards among them. Clicking a folder swaps the
 * grid for that folder's members, with a header that renames it in place.
 *
 * A drag reads like an Android home screen: nothing moves while the hand travels, and a rest of
 * {@link REST_MS} arms whatever the pointer is reading. A rest past the middle of a tile moves —
 * a shared row or column pushes, anything else swaps — and a rest short of it folders the carried tile
 * into the target instead. Everything else about folders stays in the context menu.
 *
 * @param items - Everything the tab holds; the arrangement decides which of them the grid draws
 * @param idOf - The library id of one item, which is what the arrangement is keyed by
 * @param tiles - This tab's arrangement and the actions the grid dispatches against it
 * @param renderCard - The tab's own card for one item, told how to fill and label its tile
 * @param placeholderOf - The art for an item with no thumbnail, in folders and under a carried tile
 * @param groupSettings - Settings shown in the folder header; omit on tabs that carry none
 * @param onCheckUpdates - Checks one item for source updates, offered on the tabs worlds can follow
 * @param onPublish - Publishes one item, offered in the context menu on the tabs that can publish
 * @param onDuplicate - Copies one item into the library, offered in the context menu
 * @param blockOf - Why Publish or Duplicate is blocked for one item; a blocked one shows disabled
 * @param onDelete - Deletes one item, offered as the context menu's last entry
 * @param canDelete - False while an item can't be deleted yet; its Delete shows disabled
 * @param itemActions - The tab's own context menu items for one item, drawn above Delete
 * @param toolbar - Controls for this tab's view, drawn above the grid
 * @param filter - Shows only the items it passes, and folders holding one. The view packs them in the saved
 *   order and turns off drag, resize, and folder edits, so it never rewrites the saved arrangement
 */
export function LibraryTileGrid<T>({
  items,
  idOf,
  nameOf,
  tiles,
  layout,
  aspect,
  minMediumWidth,
  detailedColumnsClass,
  thumbnailOf,
  placeholderOf,
  renderCard,
  groupSettings,
  groupPresetName,
  emptyState,
  onCheckUpdates,
  onPublish,
  onDuplicate,
  blockOf,
  onDelete,
  canDelete,
  itemActions,
  toolbar,
  filter,
  seasonCaps = false,
}: {
  items: T[];
  idOf: (item: T) => string;
  nameOf: (item: T) => string;
  tiles: LibraryTiles;
  layout: 'grid' | 'detailed';
  aspect: ThumbAspect;
  /** The narrowest a medium tile may render, in px; the grid fits as many columns as that allows. */
  minMediumWidth: number;
  detailedColumnsClass: string;
  thumbnailOf: (item: T) => Picture | undefined;
  placeholderOf?: (item: T) => React.ReactNode;
  renderCard: (item: T, options: {
    layout: 'grid' | 'detailed';
    fill: boolean;
    compact: boolean;
  }) => React.ReactNode;
  groupSettings?: (groupId: string) => React.ReactNode;
  groupPresetName?: (groupId: string) => string | undefined;
  emptyState?: React.ReactNode;
  onCheckUpdates?: (id: string) => void;
  onPublish?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  blockOf?: (id: string, action: 'publish' | 'duplicate') => string | null;
  onDelete?: (id: string) => void;
  canDelete?: (id: string) => boolean;
  itemActions?: (id: string) => React.ReactNode;
  toolbar?: React.ReactNode;
  filter?: (item: T) => boolean;
  /** Each tile wears a snow cap while a seasonal scene dresses the menu. */
  seasonCaps?: boolean;
}) {
  const capsOn = useSeasonCaps();
  const capping = seasonCaps && capsOn;
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  // The drag in progress. The grid layout draws the pre-drag board until a reading has rested, and the
  // armed reading's board after — so the only movement on screen is one the player waited for. The
  // detailed layout has no cells to read, so it keeps the flat list's own live reorder.
  const [activeId, setActiveId] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<string[] | null>(null);
  const [preview, setPreview] = useState<Preview>(NOTHING_ARMED);
  const [claim, setClaim] = useState<Claim | null>(null);
  // The tile elements and the board they were last painted at, which is what a slide is measured from.
  // The column count is stored too, because a cell only means a distance on the board it was read from;
  // so does each tile's span, because a resize has to be animated from the size that was on screen.
  const tileNodes = useRef(new Map<string, HTMLDivElement>());
  // The folder header, which the zoom slides in with the rest of the folder and freezes on the way out.
  const headerNode = useRef<HTMLDivElement | null>(null);
  const paintedRef = useRef<{
    columns: number;
    places: PlacementMap;
    spans: Record<string, number>;
  } | null>(null);
  const [overlaySize, setOverlaySize] = useState<{ width: number; height: number } | null>(null);
  const drawnRef = useRef<string[] | null>(null);
  // The gesture's fixed facts: the board as it stood when the drag began, which every reading is
  // computed against, and which cell of its own footprint the player grabbed.
  const preTilesRef = useRef<PackedTile[]>([]);
  const carriedRef = useRef<{ id: string; grabCell: TilePlacement } | null>(null);
  // The ghost's geometry: how far into the tile the press landed, its box, and the scroll viewport the
  // overlay is clamped to — so the ghost's corner can be read from the pointer without the DOM.
  const ghostRef = useRef<{
    grab: { x: number; y: number };
    size: { width: number; height: number };
    bounds: DOMRect | null;
  } | null>(null);
  // The tile just let go of. It is in its cell on the commit paint; the slide leaves it there.
  const releasedRef = useRef<string | null>(null);
  // The pointer's latest reading, which is what a release commits — armed or not, so a drag too quick
  // to have rested still drops on the spot under the pointer. `keyRef` is what the rest is waiting out.
  const readingRef = useRef<GestureReading | null>(null);
  const keyRef = useRef<string | null>(null);
  const restRef = useRef<number | null>(null);
  const mountedRef = useMountedRef();
  // A drag cut short by an unmount leaves the rest countdown running. Nothing else clears it:
  // `disarm` runs on a drag that ends, and a drag that never ends never calls it.
  useEffect(() => () => {
    if (restRef.current !== null) {
      clearTimeout(restRef.current);
      restRef.current = null;
    }
  }, []);
  // Where the pointer actually is. dnd-kit's own delta is the MODIFIED translate, so the carried
  // tile's clamp to the scroll viewport bleeds into it: near the bottom of a list the read stops
  // short of the hand and every far-side rest reads as a near-side one. The pointer is never clamped.
  const pointRef = useRef<{ x: number; y: number } | null>(null);
  const [measureGrid, width, gridNode] = useMeasuredWidth();

  const openGroup = openGroupId ? tiles.group(openGroupId) : undefined;
  useEffect(() => {
    // A folder disbanded from anywhere — its last member deleted, its own Delete Group — drops the
    // view back to the library rather than leaving an empty room open.
    if (openGroupId && !openGroup) setOpenGroupId(null);
  }, [openGroupId, openGroup]);

  const locked = !!filter;
  const allIds = useMemo(() => new Set(items.map(idOf)), [items, idOf]);
  // What the grid draws: every item, or only the ones the filter passes.
  const byId = useMemo(
    () => new Map(items.filter((item) => !filter || filter(item)).map((item) => [idOf(item), item] as const)),
    [items, idOf, filter],
  );
  // A folder's full tile list: the members this tab holds.
  const membersOf = useCallback(
    (group: LibraryGroup) => group.members.filter((id) => allIds.has(id)),
    [allIds],
  );
  // The tiles of a list the view draws: all of them, or the ones the filter passes and folders holding one.
  const shownOf = useCallback(
    (ids: string[]) => (locked
      ? ids.filter((id) => byId.has(id) || !!tiles.group(id)?.members.some((m) => byId.has(m)))
      : ids),
    [locked, byId, tiles],
  );
  // The grid's full tile list, which fixes the reading order a filtered view packs in.
  const gridIds = useMemo(
    () => (openGroup ? membersOf(openGroup) : tiles.topLevel),
    [openGroup, membersOf, tiles.topLevel],
  );
  const renderedIds = useMemo(() => shownOf(gridIds), [shownOf, gridIds]);

  const mediumCols = fitMediumColumns(width, minMediumWidth);
  const baseCols = mediumCols * 2;

  const spanOf = useCallback(
    (id: string) => spanAt(tiles.size(id), baseCols),
    [tiles, baseCols],
  );

  // A tile new since the player last looked pulses once, the first time it is actually in view.
  const { isFresh, markSeen, group: groupById } = tiles;
  useEffect(() => {
    const waiting = renderedIds.filter((id) => !groupById(id) && isFresh(id));
    if (waiting.length === 0) return;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      for (const id of waiting) {
        const node = tileNodes.current.get(id);
        if (!node || !tileInView(node)) continue;
        pulseLanding(node);
        markSeen(id);
      }
    };
    const timer = window.setInterval(check, FRESH_CHECK_MS);
    return () => clearInterval(timer);
  }, [renderedIds, groupById, isFresh, markSeen]);

  // Where every tile lives at this width: the arrangement the player left, seeded through the packer at
  // a width they have never used, with anything homeless dropped into the first free block.
  const homes = useMemo(
    () => (layout !== 'grid' ? {} : boardHomes(tiles.organization, gridIds, renderedIds, baseCols, locked)),
    [layout, locked, tiles.organization, gridIds, renderedIds, baseCols],
  );

  // The board on screen right now. While a grid drag runs this IS the preview: tiles hold real cells at
  // every moment, and the slide effect below animates them when those cells change.
  const live = preview.board ?? homes;
  const drawnIds = layout === 'grid' ? rowMajor(live, renderedIds) : drawn ?? renderedIds;

  // Row height comes from the medium tile's ratio, so a medium tile is exactly the size it always was
  // and the half and double sizes fall out of it.
  const cellWidth = width > 0 ? (width - (baseCols - 1) * GAP) / baseCols : 0;
  const cellHeight = cellWidth > 0 ? ((2 * cellWidth + GAP) / THUMB_RATIO[aspect] - GAP) / 2 : 0;
  const pitch = { x: cellWidth + GAP, y: cellHeight + GAP };
  const rowHeight = Math.max(1, Math.round(cellHeight));

  // The part of a folder's board its tile represents: the board itself, read the same way as `homes`
  // above, and the top-left region of it the face draws. Answered for any folder on the tab, the open
  // one included, because a fly-out zooms out to a tile that is not on screen when it is asked for.
  const faceOf = useCallback((groupId: string): {
    members: string[];
    places: PlacementMap;
  } & FolderRegion => {
    const group = tiles.group(groupId);
    const ids = group ? membersOf(group) : [];
    const members = shownOf(ids);
    const places = group ? boardHomes(tiles.organization, ids, members, baseCols, locked) : {};
    return {
      members,
      places,
      ...folderRegion({
        members, places, spanOf, tileSpan: spanOf(groupId), baseCols, cellWidth, rowHeight, gap: GAP,
      }),
    };
  }, [tiles, membersOf, shownOf, baseCols, locked, spanOf, cellWidth, rowHeight]);

  // Each folder tile's face, held for the tiles the library is drawing right now.
  const folderFaces = useMemo(() => {
    const faces = new Map<string, ReturnType<typeof faceOf>>();
    if (layout !== 'grid' || openGroup) return faces;
    for (const id of renderedIds) if (tiles.group(id)) faces.set(id, faceOf(id));
    return faces;
  }, [layout, openGroup, renderedIds, tiles, faceOf]);

  const memberPlaceholder = (memberId: string) => {
    const member = byId.get(memberId);
    return member && placeholderOf ? placeholderOf(member) : undefined;
  };

  /**
   * One folder's face, drawn the same way wherever that folder is: on the board, and under the
   * pointer while it is carried. Both read one call, so the two renders always match.
   */
  const renderFace = (face: ReturnType<typeof faceOf>) => (
    <FolderFace
      members={face.members}
      places={face.places}
      hidden={face.hidden}
      regionWidth={face.width}
      spanOf={spanOf}
      thumbnailOf={(memberId) => {
        const member = byId.get(memberId);
        return member ? thumbnailOf(member) : undefined;
      }}
      placeholderOf={memberPlaceholder}
      columns={baseCols}
      boardWidth={width}
      rowHeight={rowHeight}
      gap={GAP}
      tileWidth={face.tileWidth}
      aspect={aspect}
    />
  );

  // A click on a folder tile, Open Group, and Library all zoom between the tile and its board. The
  // disband effect above keeps the direct setter: there is no tile left to zoom toward once the folder
  // is gone.
  const { openGroup: flyIntoGroup, closeGroup } = useFolderZoom({
    gridNode,
    headerNode,
    tileNodes,
    openGroupId,
    setOpenGroupId,
    busy: activeId !== null,
    enabled: layout === 'grid',
    regionOf: faceOf,
  });

  // The slide, run before the browser paints the new cells: each moved tile is pushed back to where it
  // was, the push is forced into the layout, and then released. Doing it here rather than through state
  // is what makes the movement answer the gesture instead of trailing a frame or two behind it.
  useLayoutEffect(() => {
    const before = paintedRef.current;
    const measured = cellWidth > 0 && cellHeight > 0;
    const spans = Object.fromEntries(drawnIds.map((id) => [id, spanOf(id)]));
    // A cell means something different on a board of a different width, so a board painted at one
    // column count is no distance at all from a board painted at another. Both the unmeasured grid and
    // the width that just changed drop the comparison rather than animate against it.
    paintedRef.current = layout === 'grid' && measured
      ? { columns: baseCols, places: live, spans }
      : null;
    const released = releasedRef.current;
    if (!activeId) releasedRef.current = null;
    if (!before || !measured || before.columns !== baseCols) return;

    // Each moved tile is pushed back to where it was — and a resized one back to the size it was —
    // then the push is forced into the layout and released. The carried tile is left out: the overlay
    // under the pointer is already drawing it.
    for (const [id, at] of Object.entries(live)) {
      const node = tileNodes.current.get(id);
      const was = before.places[id];
      if (!node || !was || id === activeId || id === released) continue;
      const dx = (was.col - at.col) * pitch.x;
      const dy = (was.row - at.row) * pitch.y;
      const from = before.spans[id] ?? spans[id];
      const resized = from !== spans[id];
      if (!dx && !dy && !resized) continue;

      node.style.transition = 'none';
      node.style.transform = dx || dy ? `translate3d(${dx}px, ${dy}px, 0)` : '';
      if (resized) {
        node.style.width = `${from * cellWidth + (from - 1) * GAP}px`;
        node.style.height = `${from * cellHeight + (from - 1) * GAP}px`;
      }
      // Read the box back, so the browser has a start value to animate away from.
      void node.offsetHeight;
      node.style.transition = resized
        ? `transform ${SLIDE_MS}ms ease, width ${SLIDE_MS}ms ease, height ${SLIDE_MS}ms ease`
        : `transform ${SLIDE_MS}ms ease`;
      node.style.transform = '';
      if (resized) {
        // A transition cannot end at `auto`, so the target is written in pixels and the box handed
        // back to the grid once the animation settles.
        node.style.width = `${spans[id] * cellWidth + (spans[id] - 1) * GAP}px`;
        node.style.height = `${spans[id] * cellHeight + (spans[id] - 1) * GAP}px`;
        const settle = () => {
          node.style.width = '';
          node.style.height = '';
        };
        node.addEventListener('transitionend', settle, { once: true });
        node.addEventListener('transitioncancel', settle, { once: true });
      }
    }
  });

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
  );

  // The tile a slide-aside just moved, so the same collision events cannot re-trigger it before the
  // board's rects are re-measured. Cleared as soon as the drag settles over anything else.
  const settledRef = useRef<string | null>(null);

  const setDrawnBoth = (next: string[]) => {
    drawnRef.current = next;
    setDrawn(next);
  };

  /** Slide the over tile out of the way: the carried tile takes its slot in the live drawn order. */
  const dodge = (activeIdNow: string, overId: string) => {
    const current = drawnRef.current ?? renderedIds;
    const from = current.indexOf(activeIdNow);
    const to = current.indexOf(overId);
    if (from === -1 || to === -1 || from === to) return;
    settledRef.current = overId;
    setDrawnBoth(arrayMove(current, from, to));
  };

  /**
   * Where the pointer sits on the board, in base cells.
   *
   * The grid's own box carries the scroll, so a point on the screen and that box are the whole reading:
   * the board sliding under a still hand moves the reading with it, as it should. Half the gutter is
   * counted into the cell on each side of it, so a tile's own middle reads as its middle — otherwise
   * the gutters pile up on one side and the reading drifts a fraction of a cell per column, which is
   * enough to put a rest on a tile's center in the wrong half of it.
   */
  const pointerOn = () => {
    const grid = gridNode.current;
    const at = pointRef.current;
    if (!grid || !at || cellWidth <= 0 || cellHeight <= 0) return null;
    const box = grid.getBoundingClientRect();
    const x = (at.x - box.left + GAP / 2) / pitch.x;
    const y = (at.y - box.top + GAP / 2) / pitch.y;
    if (x < 0 || y < 0) return null;
    return { pointer: { x, y }, cell: { row: Math.floor(y), col: Math.floor(x) }, box };
  };

  /**
   * The ghost's top-left corner in base cells: the pointer less the press offset, held inside the
   * scroll viewport exactly as the overlay's modifier holds the ghost. Computed rather than read off
   * the overlay, which is drawn a move behind the pointer.
   */
  const ghostOn = (box: DOMRect) => {
    const ghost = ghostRef.current;
    const at = pointRef.current;
    if (!ghost || !at) return undefined;
    let left = at.x - ghost.grab.x;
    let top = at.y - ghost.grab.y;
    const { bounds, size } = ghost;
    if (bounds) {
      left = Math.min(Math.max(left, bounds.left), bounds.right - size.width);
      top = Math.min(Math.max(top, bounds.top), bounds.bottom - size.height);
    }
    return { x: (left - box.left) / pitch.x, y: (top - box.top) / pitch.y };
  };

  /** Stop the rest countdown and put the board back to what it was drawing before anything armed. */
  const disarm = () => {
    if (restRef.current !== null) {
      clearTimeout(restRef.current);
      restRef.current = null;
    }
    setPreview(NOTHING_ARMED);
  };

  /**
   * Folders never nest, and a folder's own view holds no folders to make. Where neither can happen the
   * reader is handed a far slice that covers the whole target, so every rest on it reads as a move.
   */
  const sliceFor = (carriedId: string) =>
    (openGroupId || tiles.group(carriedId) ? 1 : SLICE_SHARE);

  /**
   * The per-move reading, for the grid layout: what the pointer means against the board as it stood
   * when the drag began. Nothing is drawn from it yet — a reading has to hold still for {@link REST_MS}
   * before the board acts on it, so travel across the board moves nothing at all.
   *
   * The claim follows the reading rather than the rest, because it only keeps the grid tall enough to
   * point into: a spot the player cannot reach is a spot they cannot rest on.
   */
  const readDrag = () => {
    const carried = carriedRef.current;
    const read = carried && pointerOn();
    if (!carried || !read) return;

    const reading = readGesture({
      tiles: preTilesRef.current,
      carriedId: carried.id,
      columns: baseCols,
      grabCell: carried.grabCell,
      pointerCell: read.cell,
      pointer: read.pointer,
      ghost: ghostOn(read.box),
      share: sliceFor(carried.id),
    });
    readingRef.current = reading;
    const key = readingKey(reading);
    if (key === keyRef.current) return;
    keyRef.current = key;
    setClaim({ ...reading.anchor, span: spanOf(carried.id) });
    disarm();
    restRef.current = window.setTimeout(() => {
      restRef.current = null;
      if (!mountedRef.current) return;
      setPreview({
        // A blocked reading and a folder reading both leave the board alone: one because it cannot
        // happen, the other because grouping is not a rearrangement.
        board: reading.blocked || reading.intent === 'folder' ? null : boardOf(reading.tiles),
        folderTarget: reading.intent === 'folder' ? reading.target?.id ?? null : null,
        blocked: reading.blocked,
      });
    }, REST_MS);
  };

  const readRef = useRef(readDrag);
  useEffect(() => { readRef.current = readDrag; });

  /**
   * The pointer itself drives the reading, on the same two streams dnd-kit's sensors read.
   *
   * dnd-kit's own move event carries the MODIFIED translate, so the carried tile's clamp to the scroll
   * viewport does two things to it: it shifts the position, and once the clamp bites the event stops
   * firing entirely — the drag goes deaf exactly where a player is reaching for the last row.
   * `pointermove` is no good either, because the browser coalesces those to the frame and a reading
   * would run several moves behind the hand. dnd-kit's event is still wired up alongside this, because
   * a list scrolling under a still hand moves the board without moving the pointer.
   */
  useEffect(() => {
    if (!activeId || layout !== 'grid') return;
    const track = (event: Event) => {
      const at = getEventCoordinates(event as MouseEvent | TouchEvent);
      if (!at) return;
      pointRef.current = at;
      readRef.current();
    };
    window.addEventListener('mousemove', track, { capture: true, passive: true });
    window.addEventListener('touchmove', track, { capture: true, passive: true });
    return () => {
      window.removeEventListener('mousemove', track, { capture: true });
      window.removeEventListener('touchmove', track, { capture: true });
    };
  }, [activeId, layout]);

  /**
   * The per-move reading for the detailed layout, which has no cells to simulate. Crossing onto a card
   * slides it aside at once — there is nothing else a hover could mean, so there is nothing to wait to
   * find out.
   */
  const slideAside = (event: DragMoveEvent | DragOverEvent) => {
    const { active, over } = event;
    const id = String(active.id);
    const overId = over && String(over.id) !== id ? String(over.id) : null;
    if (settledRef.current && settledRef.current !== overId) settledRef.current = null;
    if (!overId || overId === settledRef.current) return;
    dodge(id, overId);
  };

  const updateDrag = (event: DragMoveEvent | DragOverEvent) => {
    if (!overlaySize) {
      const initial = event.active.rect.current.initial;
      if (initial) setOverlaySize({ width: initial.width, height: initial.height });
    }
    if (layout === 'grid') readDrag();
    else slideAside(event);
  };

  const resetDrag = () => {
    disarm();
    pointRef.current = null;
    settledRef.current = null;
    drawnRef.current = null;
    preTilesRef.current = [];
    carriedRef.current = null;
    ghostRef.current = null;
    releasedRef.current = null;
    readingRef.current = null;
    keyRef.current = null;
    setDrawn(null);
    setClaim(null);
    setActiveId(null);
    setOverlaySize(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (layout === 'grid') {
      // The reading under the hand at the moment of release, armed or not: a drag too quick to have
      // rested still drops where it was let go. A blocked reading commits nothing at all.
      const reading = readingRef.current;
      const id = String(event.active.id);
      resetDrag();
      releasedRef.current = id;
      if (!reading || reading.blocked) return;

      if (reading.intent === 'folder' && reading.target) {
        const target = reading.target.id;
        if (tiles.group(target)) tiles.addTo(id, target);
        else tiles.groupWith(id, target);
        return;
      }
      const settled = boardOf(reading.tiles);
      if (!samePlaces(settled, homes)) {
        tiles.commitPlacements(baseCols, settled, renderedIds, openGroupId);
      }
      return;
    }

    // The drop persists the order on screen, with one last stock arrayMove toward the card released on,
    // so a drop too quick to have slid anything still drops where every plain sortable would put it.
    let order = drawnRef.current ?? renderedIds;
    resetDrag();
    const { active, over } = event;
    if (!over) return;

    const id = String(active.id);
    if (String(over.id) !== id) {
      const from = order.indexOf(id);
      const to = order.indexOf(String(over.id));
      if (from !== -1 && to !== -1 && from !== to) order = arrayMove(order, from, to);
    }
    if (!sameIds(order, renderedIds)) tiles.commitOrder(order, openGroupId);
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    resetDrag();
    setActiveId(id);
    if (layout !== 'grid') {
      drawnRef.current = [...renderedIds];
      setDrawn(drawnRef.current);
      return;
    }

    const home = homes[id];
    const grid = gridNode.current;
    const pressed = getEventCoordinates(event.activatorEvent);
    if (!home || !grid || !pressed || cellWidth <= 0 || cellHeight <= 0) return;

    // Seeded from the press, because the first reading can arrive before the tracker is listening.
    pointRef.current = { x: pressed.x, y: pressed.y };

    const tileNode = tileNodes.current.get(id);
    const tileBox = tileNode?.getBoundingClientRect();
    if (tileNode && tileBox) {
      ghostRef.current = {
        grab: { x: pressed.x - tileBox.left, y: pressed.y - tileBox.top },
        size: { width: tileBox.width, height: tileBox.height },
        bounds: getScrollableAncestors(tileNode)[0]?.getBoundingClientRect() ?? null,
      };
    }

    // Which cell of its own footprint the player took hold of. It only decides where an open-space
    // drop goes: over a target the reader snaps the footprint and the grab offset drops out.
    const box = grid.getBoundingClientRect();
    const span = spanOf(id);
    const inside = (cell: number) => Math.min(Math.max(0, cell), span - 1);
    carriedRef.current = {
      id,
      grabCell: {
        row: inside(Math.floor((pressed.y - box.top + GAP / 2) / pitch.y) - home.row),
        col: inside(Math.floor((pressed.x - box.left + GAP / 2) / pitch.x) - home.col),
      },
    };
    preTilesRef.current = renderedIds
      .filter((tileId) => homes[tileId])
      .map((tileId) => ({ id: tileId, ...homes[tileId], span: spanOf(tileId) }));
    setClaim({ ...home, span });
  };

  // A folder as the view shows it: in a filtered view, only its members the filter passes.
  const shownGroup = (group: LibraryGroup): LibraryGroup =>
    (locked ? { ...group, members: group.members.filter((m) => byId.has(m)) } : group);

  const renderTile = (id: string) => {
    const stored = tiles.group(id);
    const group = stored && shownGroup(stored);
    const item = byId.get(id);
    if (!group && !item) return null;

    const spot = live[id];
    const face = folderFaces.get(id);
    const size = tiles.size(id);
    const compact = layout === 'grid' && size === 'small';
    // The carried tile's empty slot wears no cap.
    const capped = capping && id !== activeId;
    // `transform` and `transition` are left out on purpose: the slide effect owns both, and a value
    // written here would be reset by React on the very next render mid-gesture.
    const style: React.CSSProperties | undefined = spot && layout === 'grid'
      ? {
        gridColumn: `${spot.col + 1} / span ${spanOf(id)}`,
        gridRow: `${spot.row + 1} / span ${spanOf(id)}`,
      }
      : undefined;

    return (
      <LibraryTileContextMenu
        key={id}
        id={id}
        name={group?.name ?? (item ? nameOf(item) : '')}
        tiles={tiles}
        layout={layout}
        renderedIds={renderedIds}
        baseCols={baseCols}
        arrange={!locked}
        onOpenGroup={flyIntoGroup}
        onCheckUpdates={onCheckUpdates}
        onPublish={onPublish}
        onDuplicate={onDuplicate}
        blockOf={blockOf}
        onDelete={onDelete}
        canDelete={canDelete}
        itemActions={itemActions}
      >
          <div
            ref={(node) => {
              if (node) tileNodes.current.set(id, node);
              else tileNodes.current.delete(id);
            }}
            style={style}
            data-tile-id={id}
            data-group-target={id === preview.folderTarget ? '' : undefined}
            {...(capped ? SEASON_CAP_MARKER : undefined)}
            className={cn(
              'relative min-w-0',
              layout === 'detailed' && 'h-full',
              // The carried tile's slot is empty, because the overlay is already drawing it. Leaving
              // a dimmed copy here would put two of the same tile on screen at once, which the flat grid
              // never did: it floated the card itself and left a gap behind.
              id === activeId && 'opacity-0',
            )}
          >
            {/* Inner highlight, per the app standard — an outer ring clips against neighbors. Drawn as
                an overlay because an inset ring on the wrapper itself would paint behind the card. */}
            {id === preview.folderTarget && (
              <div className="pointer-events-none absolute inset-0 z-10 rounded-lg ring-2 ring-inset ring-primary" />
            )}
            {group ? (
              <LibraryGroupTile
                group={group}
                aspect={aspect}
                thumbnails={group.members.map((memberId) => {
                  const member = byId.get(memberId);
                  return member ? thumbnailOf(member) : undefined;
                })}
                placeholders={placeholderOf && group.members.map(memberPlaceholder)}
                face={face && renderFace(face)}
                layout={layout}
                fill={layout === 'grid'}
                compact={compact}
                presetName={groupPresetName?.(group.id)}
                onOpen={flyIntoGroup}
              />
            ) : (
              renderCard(item as T, { layout, fill: layout === 'grid', compact })
            )}
            {capped && <SeasonCap seedKey={id} />}
          </div>
      </LibraryTileContextMenu>
    );
  };

  const gridStyle: React.CSSProperties = layout === 'grid'
    ? {
      gridTemplateColumns: `repeat(${baseCols}, minmax(0, 1fr))`,
      gridTemplateRows: `repeat(${rowsFor(live, drawnIds, spanOf, claim)}, ${rowHeight}px)`,
    }
    : {};

  /**
   * The overlay's stand-in for the carried tile: the thumbnail — or a folder's own face — in a box the
   * size the tile had. The real card components register sortables, which the overlay must not, so
   * this is a plain clone rather than a second render of the card.
   *
   * A folder in the grid layout draws the face component from the same region function as its tile, so
   * the picture under the hand is the picture the player picked up. The face draws plain thumbnails and
   * registers nothing, which is what makes it safe here. The detailed layout has no face to draw, so it
   * keeps the mosaic.
   *
   * Half opacity, and nothing else: the flat grid carried the card itself at exactly this, with no
   * shadow or ring under the hand. The one exception is a spot that cannot take the tile, which says so
   * under the hand rather than waiting for the release to do nothing.
   */
  const overlayContent = (id: string) => {
    const stored = tiles.group(id);
    const group = stored && shownGroup(stored);
    const item = byId.get(id);
    const thumb = item ? thumbnailOf(item) : undefined;
    // The board's own face for this folder. A folder is never inside a folder, so a drag that
    // carries one is always on the library board, which is where `folderFaces` is filled.
    const face = group && folderFaces.get(id);
    return (
      <div className={cn(
        'relative h-full w-full overflow-hidden rounded-lg bg-card opacity-50',
        // The tile's own frame, which the face is drawn to sit under.
        face && 'border-2 border-border',
        preview.blocked && 'ring-2 ring-inset ring-destructive',
      )}>
        {face ? renderFace(face) : group ? (
          <div data-folder-mosaic className="grid h-full w-full grid-cols-2 grid-rows-2 gap-px">
            {Array.from({ length: 4 }, (_, i) => {
              const member = byId.get(group.members[i] ?? '');
              const memberThumb = member ? thumbnailOf(member) : undefined;
              return memberThumb
                ? <ThumbPicture key={i} src={memberThumb} aspect={aspect} alt="" className="h-full w-full" />
                : <div key={i} className="h-full w-full bg-muted">{member && placeholderOf?.(member)}</div>;
            })}
          </div>
        ) : thumb
          ? <ThumbPicture src={thumb} aspect={aspect} alt="" className="h-full w-full" />
          : <div className="h-full w-full bg-muted">{item && placeholderOf?.(item)}</div>}
      </div>
    );
  };

  return (
    <EditorDndContext
      // A mouse press and a long press on touch, rather than one pointer sensor: a tile is also a scroll
      // surface on a phone, so a drag there has to be asked for by holding still first.
      sensors={locked ? NO_SENSORS : sensors}
      onDragStart={handleDragStart}
      // Both events feed the same reading. onDragOver alone misses movement within one tile — from
      // its edge into its middle — since it fires only when the over tile changes; onDragMove alone
      // lags one frame on tile changes, because its `over` is recomputed after the move.
      onDragOver={updateDrag}
      onDragMove={updateDrag}
      onDragCancel={resetDrag}
      onDragEnd={handleDragEnd}
      // The scroll-viewport clamp alone, not the vertical-list pair: a grid drag moves in both axes, so
      // dragging a tile past an edge must scroll this finite frame rather than grow the page.
      modifiers={GRID_MODIFIERS}
    >
      {toolbar && <div className="px-4 pb-3 flex items-center gap-2">{toolbar}</div>}
      {openGroup && (
        <div ref={headerNode} data-folder-header>
          <FolderHeader
            name={openGroup.name}
            settings={groupSettings?.(openGroup.id)}
            onBack={closeGroup}
            onRename={locked ? undefined : (name) => tiles.rename(openGroup.id, name)}
            isNameTaken={(name) => isGroupNameTaken(Object.values(tiles.organization.groups), name, openGroup.id)}
          />
        </div>
      )}
      <ScrollArea className="flex-1 min-h-0 px-4" capRoom={capping}>
        {renderedIds.length === 0 && !openGroup ? emptyState : (
          <div
            ref={measureGrid}
            data-library-focus-root
            tabIndex={-1}
            style={gridStyle}
            className={cn('grid gap-4', layout === 'detailed' && detailedColumnsClass)}
          >
            <StableSortableContext items={drawnIds} strategy={NULL_STRATEGY}>
              {drawnIds.map(renderTile)}
            </StableSortableContext>
          </div>
        )}
      </ScrollArea>
      {/* The carried tile itself, rendered in a portal that follows the pointer. Its in-flow element
          stays in the board — moving slot to slot with the live order, dimmed — which IS the hole the
          drop will fill. */}
      {/* No drop animation: the old grid settled in one frame, and the default 250ms slide fights the
          synchronous state reset — its side effect re-hides the just-revealed tile, which reads as a
          flash. On release the overlay vanishes and the tile stands in its slot, same paint. */}
      <DragOverlay dropAnimation={null}>
        {activeId && overlaySize && (
          <div
            style={overlaySize}
            data-drag-overlay
            className="pointer-events-none"
            data-drag-blocked={preview.blocked ? '' : undefined}
          >
            {overlayContent(activeId)}
          </div>
        )}
      </DragOverlay>
    </EditorDndContext>
  );
}
