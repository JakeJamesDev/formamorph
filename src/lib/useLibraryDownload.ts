import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { toastError } from "@/lib/linkToast";
import { fetchCatalogContent } from "@/lib/fetchCatalogContent";
import { randomUUID } from "@/lib/uuid";
import { getDownloadState, type DownloadState } from "@/lib/downloadState";
import { type CatalogKind } from "@/lib/catalogKinds";
import { i18n } from "@/i18n/instance";
import { type WorldRecord } from "@/components/WorldDetails";
import type { CommunityLink } from "@/types";
import { heldState, judgeArrival, readArrival, settleArrival } from './libraryArrival';
import type { LibraryKind } from './librarySources';
import type { LinkableContent } from './linkedContent';
import { useMountedRef } from './useMountedRef';
import { listingOrigin } from './worldDependencies';
import { offerContentUpdate, offerNewerContentUpdate } from './needsVersion';

/** A local library record with its community link — the slice this flow needs, whichever kind it is. */
export interface LibraryRecord extends CommunityLink {
  id: string;
  name: string;
}

/** The download sentences for one kind, each a whole sentence. */
function kindLines(kind: CatalogKind) {
  switch (kind) {
    case 'world': return {
      get defaultName() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.world.defaultName); },
      get downloadedUnnamed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.world.downloadedUnnamed); },
      get failed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.world.failed); },
    };
    case 'entity': return {
      get defaultName() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.entity.defaultName); },
      get downloadedUnnamed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.entity.downloadedUnnamed); },
      get failed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.entity.failed); },
    };
    case 'dictionary': return {
      get defaultName() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.dictionary.defaultName); },
      get downloadedUnnamed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.dictionary.downloadedUnnamed); },
      get failed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.dictionary.failed); },
    };
    case 'model': return {
      get defaultName() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.model.defaultName); },
      get downloadedUnnamed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.model.downloadedUnnamed); },
      get failed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.model.failed); },
    };
    case 'mascot': return {
      get defaultName() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.mascot.defaultName); },
      get downloadedUnnamed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.mascot.downloadedUnnamed); },
      get failed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.mascot.failed); },
    };
    case 'prompt': return {
      get defaultName() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.prompt.defaultName); },
      get downloadedUnnamed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.prompt.downloadedUnnamed); },
      get failed() { return i18n.t(($) => $.shared.useLibraryDownload.kinds.prompt.failed); },
    };
  }
}

/** An entity or dictionary library, which `libraryArrival` stores to. */
export interface ArrivalTarget {
  kind: LibraryKind;
  /** Records already held, so a listing already downloaded can be recognized. */
  records: LibraryRecord[];
  /** Refresh the caller's list after a store. */
  refresh: () => void;
  /** Optional pass over the fetched content before it is compared (e.g. offer to shrink an oversized portrait). */
  onFetched?: (content: LinkableContent) => Promise<LinkableContent>;
}

/** How a kind outside Library Arrival reaches its library: an Avatar, a preset or a Mascot. */
export interface LibraryTarget<T> {
  kind: Exclude<CatalogKind, LibraryKind>;
  /** Records already held, so a listing already downloaded can be recognized. */
  records: LibraryRecord[];
  /**
   * Persist a downloaded copy under `id`, with `link`'s community fields stored alongside it.
   *
   * `listingName` is the catalog listing's own name — the only source of a display name for a kind whose
   * content carries none of its own (an Avatar's content is just `{ vrm, license, hash }`).
   */
  store: (
    id: string,
    content: T,
    link: Required<Pick<CommunityLink, 'sourceId' | 'downloadedAt'>> & CommunityLink,
    listingName: string,
  ) => Promise<void>;
  /** Refresh the caller's list after a store. */
  refresh: () => void;
}

/** A listing waiting for the player to agree that a download replaces the copy's changes. */
interface DirtyAsk {
  listing: WorldRecord;
  /** The revision the player is asked about. A yes covers no later one. */
  revision?: string;
  /** Content an earlier yes already fetched. */
  fetched?: LinkableContent;
}

/** The pause between two questions, longer than the dialog's fade: a second click must not answer the next one. */
export const NEXT_ASK_MS = 400;

/**
 * Download a community listing of any kind but a world into its local library.
 *
 * Unlike worlds, each listing maps to exactly one local copy: re-downloading refreshes that copy in place
 * rather than making a second one, so there's no copy-vs-overwrite picker. But it also means an update has
 * nowhere to put your edits, so an edited copy asks first — that's what `dirty` is for.
 *
 * The copy gets its own record id, never the downloaded content's. Two listings forked from one ancestor
 * share a content id, as does a local original you published; keying on it would make them collide.
 */
export function useLibraryDownload<T extends { id?: string }>(target: LibraryTarget<T> | ArrivalTarget) {
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({});
  // Questions wait their turn: one that arrives while another is open must not take its place.
  const [asks, setAsks] = useState<DirtyAsk[]>([]);
  const [betweenAsks, setBetweenAsks] = useState(false);
  const ask = betweenAsks ? undefined : asks[0];
  const mounted = useMountedRef();
  /** Listings with a run under way. A second click lands before the progress state does. */
  const running = useRef(new Set<string>());

  useEffect(() => {
    if (!betweenAsks) return;
    const timer = setTimeout(() => setBetweenAsks(false), NEXT_ASK_MS);
    return () => clearTimeout(timer);
  }, [betweenAsks]);

  const addAsk = (next: DirtyAsk) => {
    if (mounted.current) setAsks((held) => [...held, next]);
  };

  /** Close the open question. */
  const closeAsk = () => {
    if (!ask) return;
    setAsks((held) => held.filter((other) => other !== ask));
    setBetweenAsks(true);
  };

  // One local copy per listing, so this maps to a single record rather than a list.
  const copyBySource = useMemo(() => {
    const map = new Map<string, LibraryRecord>();
    for (const r of target.records) {
      if (r.sourceId) map.set(r.sourceId, r);
    }
    return map;
  }, [target.records]);

  const copyFor = (listing: WorldRecord): LibraryRecord | undefined =>
    copyBySource.get(listing._id || listing.id);

  const downloadStateFor = (listing: WorldRecord): DownloadState => {
    const copy = copyFor(listing);
    return getDownloadState(listing.updated_at, copy ? [copy] : []);
  };

  /** Show a listing's download progress, or clear it. */
  const showProgress = (listingId: string, fraction?: number) => {
    if (!mounted.current) return;
    setDownloadProgress(({ [listingId]: _old, ...rest }) => (fraction === undefined ? rest : { ...rest, [listingId]: fraction }));
  };

  const fetchContent = (listingId: string) =>
    fetchCatalogContent(listingId, (fraction) => showProgress(listingId, fraction));

  /** Run one listing's download under its progress bar. `work` answers whether anything was stored. */
  const track = async (listing: WorldRecord, work: (listingId: string) => Promise<boolean>) => {
    const listingId = listing._id || listing.id;
    const lines = kindLines(target.kind);
    running.current.add(listingId);
    // Indeterminate until the size is known, so the card swaps to a bar immediately.
    showProgress(listingId, -1);
    try {
      if (!await work(listingId)) return;
      target.refresh();
      toast.success(listing.name
        ? i18n.t(($) => $.shared.useLibraryDownload.downloaded, { name: listing.name })
        : lines.downloadedUnnamed);
    } catch (error) {
      if (offerNewerContentUpdate(error)) return;
      console.error(`Error downloading ${target.kind}:`, error);
      toastError(error, lines.failed);
    } finally {
      running.current.delete(listingId);
      showProgress(listingId);
    }
  };

  /** Fetch and store through the kind's own library, replacing any copy of this listing. */
  const runStore = (own: LibraryTarget<T>, listing: WorldRecord) => track(listing, async (listingId) => {
    const content = await fetchContent(listingId) as T;

    // Re-download reuses this listing's existing copy (one copy per listing); a first download mints a
    // fresh id rather than storing under the *content's* own id. That id belongs to the author's
    // original, or to another listing forked from the same ancestor — writing there would silently
    // replace a record this flow can't see, since the guard below only knows copies by `sourceId`.
    const recordId = copyFor(listing)?.id ?? `downloaded-${randomUUID()}`;

    await own.store(recordId, { ...content, id: recordId }, {
      sourceId: listingId,
      downloadedAt: new Date().toISOString(),
      sourceUpdatedAt: listing.updated_at,
      // A fresh download is by definition unedited; this also clears the flag on a copy you'd edited.
      dirty: false,
      // Who published it, so a picker can say whose content a linked copy follows. The name is for
      // display; the id is what decides whether a save of yours may push to your linked copies.
      sourceAuthorId: listing.author?.id,
      sourceAuthorName: listing.author?.username,
    }, listing.name || kindLines(own.kind).defaultName);
    return true;
  });

  /** Fetch and store through Library Arrival. `agreed` is what the player said yes to. */
  const runArrival = (own: ArrivalTarget, listing: WorldRecord, agreed?: Omit<DirtyAsk, 'listing'>) => track(listing, async (listingId) => {
    let content = agreed?.fetched;
    if (!content) {
      content = readArrival(own.kind, await fetchContent(listingId));
      if (own.onFetched) content = await own.onFetched(content);
    }
    const settled = await settleArrival(await judgeArrival(own.kind, content, listingOrigin(listing)), agreed?.revision);
    if (settled.status === 'locked') offerContentUpdate(own.kind, settled.format);
    else if (settled.status === 'edited') addAsk({ listing, revision: settled.held.revision, fetched: content });
    return settled.status === 'stored';
  });

  /** Ask before the fetch when the library holds changes; else download. */
  const startArrival = async (own: ArrivalTarget, listing: WorldRecord) => {
    const listingId = listing._id || listing.id;
    running.current.add(listingId);
    try {
      const state = await heldState(own.kind, listingOrigin(listing));
      if (state.verdict === 'locked') offerContentUpdate(own.kind, state.format);
      else if (state.verdict === 'edited') addAsk({ listing, revision: state.held.revision });
      else await runArrival(own, listing);
    } catch (error) {
      console.error(`Error downloading ${own.kind}:`, error);
      toastError(error, kindLines(own.kind).failed);
    } finally {
      running.current.delete(listingId);
    }
  };

  /**
   * Start a download. An edited copy asks first — the replacement would otherwise discard the user's work
   * with no warning and nowhere to recover it from.
   */
  const startDownload = (listing: WorldRecord) => {
    // The card's click handler calls this directly, so a double-click would start two runs on one listing:
    // their progress writes fight over a single key, and whichever finishes first deletes it — dropping the
    // bar while the other is still streaming — then both store to the same record.
    if (running.current.has(listing._id || listing.id)) return;

    if (!('store' in target)) void startArrival(target, listing);
    else if (copyFor(listing)?.dirty) addAsk({ listing });
    else void runStore(target, listing);
  };

  const confirmDirtyDownload = () => {
    if (!ask) return;
    closeAsk();
    if ('store' in target) void runStore(target, ask.listing);
    else void runArrival(target, ask.listing, ask);
  };

  return {
    downloadProgress,
    downloadStateFor,
    copyFor,
    /** Exposed so callers can memoize on it — `downloadStateFor`'s only input. */
    copyBySource,
    startDownload,
    dirtyConfirm: ask?.listing ?? null,
    dismissDirtyConfirm: closeAsk,
    confirmDirtyDownload,
  };
}
