import { useState, useEffect, useMemo, useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import { sanitizeTag, collectSanitizedTags } from "@/lib/tagUtils";
import { type DownloadState } from "@/lib/downloadState";
import { toEpoch } from "@/lib/thumbnailCache";
import { likesForSort } from "@/lib/likeCount";
import { comparePinned } from "@/lib/pinning";
import { placeHiddenGems } from "@/lib/hiddenGems";
import { kindOf, listingModels } from "@/lib/catalogKinds";
import { BROWSE_TABS, catalogKindOfTab, type BrowseTab } from "@/lib/browseTabs";
import { asStatusFacet, isViewersListing, matchesStatusFacets, type StatusFacet } from "@/lib/communityStatusFacets";
import { extractFilterPrefixes } from "@/lib/filterPrefixes";
import { awaitsFirstReview, awaitsReview, pendingFaceOf, reviewQueuedTime } from "@/lib/listingModeration";
import { listingIdOf } from "@/lib/reviewRows";
import { type WorldRecord } from "@/components/WorldDetails";

/**
 * How the pipeline treats listings that await review: `none` keeps them in their normal slot, `pin` lifts
 * them into the pinned group, and `playerView` drops new and resubmitted ones except the viewer's own.
 */
export type ReviewPinning = 'none' | 'pin' | 'playerView';

const NO_PINNED: WorldRecord[] = [];
const NO_IDS: string[] = [];

/** Oldest-queued first, then id, whatever the browser's sort. */
const byQueueTime = (a: WorldRecord, b: WorldRecord): number =>
  reviewQueuedTime(a) - reviewQueuedTime(b) || listingIdOf(a).localeCompare(listingIdOf(b));

const DEFAULT_PAGE_SIZE = 12;
const ROWS_PER_PAGE = 3; // the grid shows this many full rows per page…
const PORTRAIT_PAGE_SIZE = 10; // …except a flat count in portrait orientation.
// eslint-disable-next-line no-restricted-syntax -- a media query
const PORTRAIT_QUERY = '(orientation: portrait)';

const FILTERS_KEY = 'FORMAMORPH_communityFilters';

/** The host's preference namespace and first-visit sort. */
export interface CommunityFilterPreferences {
  storageKey: string;
  defaultSortField: 'updated_at' | 'likes';
}

/** Columns the responsive grid renders at width `w` — mirrors the Tailwind sm/md/lg/xl breakpoints
 *  on the grid class so the page size matches what's actually visible. */
const gridColumns = (w: number): number =>
  w >= 1280 ? 5 : w >= 1024 ? 4 : w >= 768 ? 3 : w >= 640 ? 2 : 1;

/** Page size = 3 rows of however many columns the grid renders at the viewport, except a flat count in portrait. */
const viewportPageSize = (): number => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return DEFAULT_PAGE_SIZE;
  if (window.matchMedia(PORTRAIT_QUERY).matches) return PORTRAIT_PAGE_SIZE;
  return gridColumns(window.innerWidth) * ROWS_PER_PAGE;
};

/** One tab's browse settings. Each tab keeps its own: a tag that exists on worlds usually doesn't on
 *  dictionaries, so carrying the filter across would silently empty the tab being switched to. The
 *  Contest tab has its own slot for the same reason — it shows worlds, but a filter set while browsing
 *  the catalog has nothing to do with the handful of listings in a contest. */
interface TabFilters {
  authorFilter: string[];
  tagFilter: string[];
  tagMode: 'any' | 'all';
  modelFilter: string[]; // the Prompts section's only; matched as substrings
  statusFilter: StatusFacet[];
  sortField: string; // updated_at | created_at | downloads | likes
  sortOrder: string; // asc | desc
  sortUpdatesFirst: boolean; // float listings with an update to the front
  showHiddenGems: boolean; // a preference, so clearing filters leaves it
}

const emptyFilters = (sortField = 'updated_at'): TabFilters => ({
  authorFilter: [],
  tagFilter: [],
  tagMode: 'any',
  modelFilter: [],
  statusFilter: [],
  sortField,
  // eslint-disable-next-line i18next/no-literal-string -- a sort order id
  sortOrder: 'desc',
  sortUpdatesFirst: true,
  showHiddenGems: true,
});

const emptyByTab = (defaultSortField: string): Record<BrowseTab, TabFilters> =>
  Object.fromEntries(BROWSE_TABS.map((t) => [t, emptyFilters(defaultSortField)])) as Record<BrowseTab, TabFilters>;

/** What one row compares on for a sort field. */
const sortValue = (world: WorldRecord, field: string): number => {
  if (field === 'likes') return likesForSort(world);
  if (field === 'downloads') return world.downloads || 0;
  return toEpoch(world[field]);
};

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((v) => String(v)).filter(Boolean) : [];

/** Rebuild the stored settings field by field, so a hand-edited or outdated key can only ever lose
 *  settings rather than seed the pipeline with a shape it doesn't understand. */
function readStoredFilters(storageKey: string, defaultSortField: string): Record<BrowseTab, TabFilters> {
  const out = emptyByTab(defaultSortField);
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (!raw || typeof raw !== 'object') return out;
    for (const tab of BROWSE_TABS) {
      const saved = (raw as Record<string, unknown>)[tab];
      if (!saved || typeof saved !== 'object') continue;
      const s = saved as Record<string, unknown>;
      out[tab] = {
        authorFilter: stringList(s.authorFilter),
        tagFilter: stringList(s.tagFilter).map(sanitizeTag).filter(Boolean),
        tagMode: s.tagMode === 'all' ? 'all' : 'any',
        modelFilter: stringList(s.modelFilter).map((m) => m.trim()).filter(Boolean),
        statusFilter: stringList(s.statusFilter)
          .map(asStatusFacet)
          .filter((f): f is StatusFacet => f !== null),
        sortField: typeof s.sortField === 'string' ? s.sortField : defaultSortField,
        // eslint-disable-next-line i18next/no-literal-string -- sort order ids
        sortOrder: s.sortOrder === 'asc' ? 'asc' : 'desc',
        sortUpdatesFirst: s.sortUpdatesFirst !== false,
        showHiddenGems: s.showHiddenGems !== false,
      };
    }
  } catch { /* a corrupt key falls back to the defaults, which the write effect then rewrites */ }
  return out;
}

/**
 * The Community Creations browse pipeline: search/author/tag/status/sort filters, client-side hide
 * preferences (persisted), and pagination sized to the responsive grid. Derives the filtered/sorted/paged
 * list from the catalog.
 *
 * `tab` scopes the whole pipeline: the catalog holds every kind in one list, so it's narrowed once here
 * and everything downstream — authors, tags, search, sort, paging — follows without needing to know. The
 * filter settings are held per tab and restored between sessions; the search box deliberately isn't, since
 * text left over from a previous session reads as an empty catalog rather than as a filter.
 *
 * `downloadStateOf` powers the "updates first" sort and the download-related status facets. It's a function
 * rather than a map of local copies because each kind keeps its copies in its own library: handing this one
 * library's map would silently make the sort a no-op on the other tabs, which is exactly what it did.
 *
 * `viewerId` is the signed-in account, which the Liked and Mine facets need; without one they match nothing.
 *
 * `order` replaces the sort stage for a tab whose order is not the reader's to choose — the contest tab,
 * whose entries are shuffled until results are announced and stand by likes after. The filters still apply;
 * only what happens after them changes.
 *
 * `review` splits listings that await review out of the paged rows. Pinned rows pass the same filters,
 * show on page 1 only, and do not count toward the page size.
 */
export interface CommunityBrowserFilterOptions {
  tab?: BrowseTab;
  viewerId?: string;
  /** Replaces the sort, for a list with its own order. */
  order?: (list: WorldRecord[]) => WorldRecord[];
  preferences?: CommunityFilterPreferences;
  review?: ReviewPinning;
}

export function useCommunityBrowserFilters(
  remoteWorlds: WorldRecord[],
  downloadStateOf: (record: WorldRecord) => DownloadState,
  open: boolean,
  // eslint-disable-next-line no-restricted-syntax -- tab and review ids
  { tab = 'world', viewerId, order, preferences, review = 'none' }: CommunityBrowserFilterOptions = {},
) {
  const storageKey = preferences?.storageKey ?? FILTERS_KEY;
  const defaultSortField = preferences?.defaultSortField ?? 'updated_at';
  const kind = catalogKindOfTab(tab);
  const [searchQuery, setSearchQuery] = useState('');
  const [filtersByTab, setFiltersByTab] = useState<Record<BrowseTab, TabFilters>>(() => readStoredFilters(storageKey, defaultSortField));
  const [currentPage, setCurrentPage] = useState(1);
  // Read from the viewport at once, so the first frame's skeletons are already a full page.
  const [pageSize, setPageSize] = useState(viewportPageSize);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(filtersByTab));
  }, [filtersByTab, storageKey]);

  const filters = filtersByTab[tab] ?? emptyFilters();

  // One setter per field, each writing through to the tab being browsed. `tab` is read from a ref so the
  // setters keep a stable identity — they are dependencies of the memo below, which sorts the whole catalog.
  const tabRef = useRef<BrowseTab>(tab);
  tabRef.current = tab;
  const patch = useCallback((change: Partial<TabFilters>) => {
    const t = tabRef.current;
    setFiltersByTab((prev) => ({ ...prev, [t]: { ...(prev[t] ?? emptyFilters()), ...change } }));
  }, []);
  const setterFor = useCallback(<K extends keyof TabFilters>(field: K): Dispatch<SetStateAction<TabFilters[K]>> =>
    (value) => {
      const t = tabRef.current;
      setFiltersByTab((prev) => {
        const current = prev[t] ?? emptyFilters();
        const next = typeof value === 'function'
          ? (value as (prev: TabFilters[K]) => TabFilters[K])(current[field])
          : value;
        return { ...prev, [t]: { ...current, [field]: next } };
      });
    }, []);

  const setAuthorFilter = useMemo(() => setterFor('authorFilter'), [setterFor]);
  const setTagFilter = useMemo(() => setterFor('tagFilter'), [setterFor]);
  const setTagMode = useMemo(() => setterFor('tagMode'), [setterFor]);
  const setModelFilter = useMemo(() => setterFor('modelFilter'), [setterFor]);
  const setStatusFilter = useMemo(() => setterFor('statusFilter'), [setterFor]);
  const setSortField = useMemo(() => setterFor('sortField'), [setterFor]);
  const setSortOrder = useMemo(() => setterFor('sortOrder'), [setterFor]);
  const setSortUpdatesFirst = useMemo(() => setterFor('sortUpdatesFirst'), [setterFor]);
  const setShowHiddenGems = useMemo(() => setterFor('showHiddenGems'), [setterFor]);

  const toggleStatus = useCallback((facet: StatusFacet) => {
    setStatusFilter((prev) => (prev.includes(facet) ? prev.filter((f) => f !== facet) : [...prev, facet]));
  }, [setStatusFilter]);

  /** Clear this tab's include filters. Sort is left alone — it is a view preference, not a narrowing, and
   *  resetting it would move the grid under a reader who only wanted their filters gone. */
  const clearFilters = useCallback(() => {
    setSearchQuery('');
    patch({ authorFilter: [], tagFilter: [], modelFilter: [], statusFilter: [] });
  }, [patch]);

  const {
    authorFilter, tagFilter, tagMode, modelFilter, statusFilter, sortField, sortOrder, sortUpdatesFirst, showHiddenGems,
  } = filters;

  /**
   * Search-box input, with any finished `author:`/`tag:`/`status:`/`model:` token lifted out into a filter chip.
   *
   * Typed filters become the same chips the popover adds rather than a second, invisible way to narrow the
   * list: one place shows everything currently applied.
   *
   * `commit` is set when Enter is pressed, which also finishes the token still under the cursor.
   */
  const applySearchInput = useCallback((raw: string, commit = false) => {
    const { prefixes, rest } = extractFilterPrefixes(raw, commit, { model: kind === 'prompt' });
    setSearchQuery(rest);
    if (!prefixes.length) return;
    const t = tabRef.current;
    setFiltersByTab((prev) => {
      const current = prev[t] ?? emptyFilters();
      const next = { ...current };
      for (const prefix of prefixes) {
        if (prefix.kind === 'author') {
          if (!next.authorFilter.some((a) => a.toLowerCase() === prefix.value.toLowerCase())) {
            next.authorFilter = [...next.authorFilter, prefix.value];
          }
        } else if (prefix.kind === 'tag') {
          const tag = sanitizeTag(prefix.value);
          if (tag && !next.tagFilter.includes(tag)) next.tagFilter = [...next.tagFilter, tag];
        } else if (prefix.kind === 'model') {
          if (!next.modelFilter.some((m) => m.toLowerCase() === prefix.value.toLowerCase())) {
            next.modelFilter = [...next.modelFilter, prefix.value];
          }
        } else if (!next.statusFilter.includes(prefix.value)) {
          next.statusFilter = [...next.statusFilter, prefix.value];
        }
      }
      return { ...prev, [t]: next };
    });
  }, [kind]);

  // Community-browser hide preferences (client-side, persisted in localStorage). Global across the kind
  // tabs, unlike the filters above: hiding an author is "never show me this", not a way to browse.
  const [hiddenWorldIds, setHiddenWorldIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('FORMAMORPH_hiddenWorldIds') || '[]'); }
    catch { return []; }
  });
  const [hiddenTags, setHiddenTags] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('FORMAMORPH_hiddenTags') || '[]');
      // Sanitize + dedupe on load so legacy entries match current tags.
      return Array.from(new Set((Array.isArray(raw) ? raw : []).map(sanitizeTag).filter(Boolean)));
    } catch { return []; }
  });
  const [hiddenAuthors, setHiddenAuthors] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('FORMAMORPH_hiddenAuthors') || '[]');
      return Array.from(new Set((Array.isArray(raw) ? raw : []).filter(Boolean)));
    } catch { return []; }
  });

  // Persist community-browser hide preferences
  useEffect(() => {
    localStorage.setItem('FORMAMORPH_hiddenWorldIds', JSON.stringify(hiddenWorldIds));
  }, [hiddenWorldIds]);
  useEffect(() => {
    localStorage.setItem('FORMAMORPH_hiddenTags', JSON.stringify(hiddenTags));
  }, [hiddenTags]);
  useEffect(() => {
    localStorage.setItem('FORMAMORPH_hiddenAuthors', JSON.stringify(hiddenAuthors));
  }, [hiddenAuthors]);

  const hideRemoteWorld = (worldId: string) => {
    setHiddenWorldIds((prev) => (prev.includes(worldId) ? prev : [...prev, worldId]));
  };
  const hideRemoteTag = (tag: string) => {
    const t = sanitizeTag(tag);
    if (!t) return;
    setHiddenTags((prev) => (prev.includes(t) ? prev : [...prev, t]));
  };
  const hideRemoteAuthor = (name: string) => {
    const n = String(name || '').trim();
    if (!n) return;
    setHiddenAuthors((prev) => (prev.some((a) => a.toLowerCase() === n.toLowerCase()) ? prev : [...prev, n]));
  };
  const resetHiddenWorlds = () => {
    setHiddenWorldIds([]);
    setHiddenTags([]);
    setHiddenAuthors([]);
  };
  // Whole-array setters for the Hidden popover's tag/author autocomplete boxes (TokenAutocomplete
  // hands back the full array and allows free text, so normalize the same way the single-add helpers do).
  const setHiddenTagsList = (tags: string[]) =>
    setHiddenTags(Array.from(new Set(tags.map(sanitizeTag).filter(Boolean))));
  const setHiddenAuthorsList = (names: string[]) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of names) {
      const n = String(raw || '').trim();
      const key = n.toLowerCase();
      if (n && !seen.has(key)) { seen.add(key); out.push(n); }
    }
    setHiddenAuthors(out);
  };
  const unhideWorld = (id: string) => setHiddenWorldIds((prev) => prev.filter((w) => w !== id));
  const unhideTag = (tag: string) => setHiddenTags((prev) => prev.filter((t) => t !== tag));
  const unhideAuthor = (name: string) => setHiddenAuthors((prev) => prev.filter((a) => a !== name));
  // Resolve a hidden world id to its name from the catalog (falls back to a short id).
  const hiddenWorldName = (id: string) =>
    remoteWorlds.find((w) => (w._id || w.id) === id)?.name || `${id.slice(0, 8)}…`;

  // Unique authors/tags from the cached catalog (excluding hidden ones), for the filter autocomplete.
  // The catalog is one list of every kind; narrow it once so nothing below has to re-ask.
  const kindWorlds = useMemo(
    () => remoteWorlds.filter((w) => kindOf(w) === kind),
    [remoteWorlds, kind],
  );

  const allAuthors = useMemo(() => {
    const hidden = new Set(hiddenAuthors.map((a) => a.toLowerCase()));
    const set = new Set<string>();
    kindWorlds.forEach((w) => {
      const name = w.author?.username;
      if (name && !hidden.has(name.toLowerCase())) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [kindWorlds, hiddenAuthors]);
  // hiddenTags are already sanitized; collectSanitizedTags normalizes the rest.
  const allTags = useMemo(
    () => collectSanitizedTags(kindWorlds.map((w) => w.tags), new Set(hiddenTags)),
    [kindWorlds, hiddenTags],
  );

  // One entry per spelling, ignoring case; the first spelling seen names it.
  const allModels = useMemo(() => {
    const byKey = new Map<string, string>();
    kindWorlds.forEach((w) => listingModels(w).forEach((m) => {
      const key = m.toLowerCase();
      if (!byKey.has(key)) byKey.set(key, m);
    }));
    return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b));
  }, [kindWorlds]);

  // Client-side browse pipeline: hide filters → text search → author/tag/model/status include filters → sort.
  // Every include filter must hold — status facets stack with each other and with author and tag alike.
  // With "updates first" on, listings with an available update are floated to the front, each group then
  // ordered by the chosen sort field/direction.
  const { pinnedRows, sortedRows } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const authors = authorFilter.map((a) => a.toLowerCase());
    const tags = tagFilter.map((t) => sanitizeTag(t)).filter(Boolean);
    const models = modelFilter.map((m) => m.toLowerCase());
    const list = kindWorlds.filter((world) => {
      const id = world._id || world.id;
      if (hiddenWorldIds.includes(id)) return false;
      if ((world.tags || []).some((t: string) => hiddenTags.includes(sanitizeTag(t)))) return false;
      if (hiddenAuthors.some((a) => a.toLowerCase() === (world.author?.username || '').toLowerCase())) return false;
      // A pinned update shows its pending name, so search finds that name too.
      const pendingName = pendingFaceOf(world, review === 'pin')?.name;
      if (q && !`${world.name || ''} ${pendingName || ''} ${world.description || ''}`.toLowerCase().includes(q)) return false;
      if (authors.length && !authors.includes((world.author?.username || '').toLowerCase())) return false;
      if (tags.length) {
        const worldTags = new Set((world.tags || []).map((t: string) => sanitizeTag(t)).filter(Boolean));
        const ok = tagMode === 'all' ? tags.every((t) => worldTags.has(t)) : tags.some((t) => worldTags.has(t));
        if (!ok) return false;
      }
      if (models.length) {
        const listed = listingModels(world).map((m) => m.toLowerCase());
        if (!listed.some((m) => models.some((chip) => m.includes(chip)))) return false;
      }
      if (statusFilter.length && !matchesStatusFacets(world, statusFilter, downloadStateOf(world), viewerId)) {
        return false;
      }
      return true;
    });

    let pinned = NO_PINNED;
    let rows = list;
    if (review === 'pin') {
      pinned = list.filter(awaitsReview).sort(byQueueTime);
      rows = list.filter((world) => !awaitsReview(world));
    } else if (review === 'playerView') {
      rows = list.filter((world) => !awaitsFirstReview(world) || isViewersListing(world, viewerId));
    }

    if (order) return { pinnedRows: pinned, sortedRows: order(rows) };
    const dir = sortOrder === 'asc' ? 1 : -1;
    const sorted = [...rows].sort((a, b) => {
      const pinOrder = comparePinned(a, b); // pins lead under every sort, as on the server
      if (pinOrder !== 0) return pinOrder;
      if (sortUpdatesFirst) {
        const au = downloadStateOf(a) === 'update' ? 1 : 0;
        const bu = downloadStateOf(b) === 'update' ? 1 : 0;
        if (au !== bu) return bu - au; // updates first, regardless of sort direction
      }
      const av = sortValue(a, sortField);
      const bv = sortValue(b, sortField);
      return (av - bv) * dir;
    });

    return { pinnedRows: pinned, sortedRows: sorted };
  }, [kindWorlds, searchQuery, authorFilter, tagFilter, tagMode, modelFilter, statusFilter, viewerId, hiddenWorldIds, hiddenTags, hiddenAuthors, sortField, sortOrder, sortUpdatesFirst, downloadStateOf, order, review]);

  // Hidden Gems take slots on page 1 of the plain Worlds browse only; any search or filter turns placement off.
  const placesGems = tab === 'world' && !order && showHiddenGems && !searchQuery.trim()
    && !authorFilter.length && !tagFilter.length && !modelFilter.length && !statusFilter.length;
  const { filteredRemoteWorlds, placedGemIds } = useMemo(() => {
    if (!placesGems) return { filteredRemoteWorlds: sortedRows, placedGemIds: NO_IDS };
    const { rows, placed } = placeHiddenGems(sortedRows, pageSize);
    return { filteredRemoteWorlds: rows, placedGemIds: placed.length ? placed.map((w) => String(w._id || w.id)) : NO_IDS };
  }, [placesGems, sortedRows, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRemoteWorlds.length / pageSize));
  // Memoized: the browser defers this list, and a fresh array each render would never settle.
  const pagedRemoteWorlds = useMemo(
    () => filteredRemoteWorlds.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredRemoteWorlds, currentPage, pageSize],
  );
  const pinnedRemoteWorlds = currentPage === 1 ? pinnedRows : NO_PINNED;
  /** Ids of the rows in gem slots on the current page. */
  const hiddenGemIds = currentPage === 1 ? placedGemIds : NO_IDS;

  /** How many narrowings are in force on this tab — what the mobile "Filters" badge counts. Hides are
   *  included: an empty-looking grid is as often a hide as a filter. */
  const activeFilterCount =
    authorFilter.length + tagFilter.length + modelFilter.length + statusFilter.length
    + hiddenWorldIds.length + hiddenTags.length + hiddenAuthors.length;

  useEffect(() => {
    if (!open) return;
    const portraitMq = window.matchMedia(PORTRAIT_QUERY);
    const recompute = () => setPageSize(viewportPageSize());
    recompute();
    window.addEventListener('resize', recompute);
    portraitMq.addEventListener('change', recompute);
    return () => { window.removeEventListener('resize', recompute); portraitMq.removeEventListener('change', recompute); };
  }, [open]);

  // Reset to page 1 when the result set changes; clamp if hiding shrinks it below the current page.
  // `kind` included: switching tabs shortens the list, so a page-5 view would otherwise land on nothing.
  // `review` included: turning Pin Pending on from a later page would leave the pinned group out of sight.
  useEffect(() => { setCurrentPage(1); }, [searchQuery, authorFilter, tagFilter, tagMode, modelFilter, statusFilter, sortField, sortOrder, showHiddenGems, kind, review]);
  useEffect(() => { if (currentPage > totalPages) setCurrentPage(totalPages); }, [currentPage, totalPages]);

  return {
    searchQuery, setSearchQuery, applySearchInput,
    authorFilter, setAuthorFilter,
    tagFilter, setTagFilter,
    tagMode, setTagMode,
    modelFilter, setModelFilter,
    statusFilter, setStatusFilter, toggleStatus,
    sortField, setSortField,
    sortOrder, setSortOrder,
    sortUpdatesFirst, setSortUpdatesFirst,
    showHiddenGems, setShowHiddenGems,
    clearFilters, activeFilterCount,
    currentPage, setCurrentPage, pageSize,
    hiddenWorldIds, hiddenTags, hiddenAuthors,
    hideRemoteWorld, hideRemoteTag, hideRemoteAuthor,
    setHiddenTagsList, setHiddenAuthorsList,
    resetHiddenWorlds, unhideWorld, unhideTag, unhideAuthor, hiddenWorldName,
    allAuthors, allTags, allModels,
    filteredRemoteWorlds, totalPages, pagedRemoteWorlds, pinnedRemoteWorlds, hiddenGemIds,
  };
}
