import { useState, useMemo } from "react";
import { toast } from "react-toastify";
import { toastError } from "@/lib/linkToast";
import { fetchCatalogContent } from "@/lib/fetchCatalogContent";
import { randomUUID } from "@/lib/uuid";
import { getDownloadState, type DownloadState } from "@/lib/downloadState";
import { type CatalogKind } from "@/lib/catalogKinds";
import { i18n } from "@/i18n/instance";
import { type WorldRecord } from "@/components/WorldDetails";
import type { CommunityLink, LibraryDetails } from "@/types";
import { splitLibraryContent } from './contentAuthor';
import { adoptListingVrm } from './entityVrmCarry';
import { assertReadable } from './contentFormat';
import { withoutStamp } from './contentStamp';
import { offerContentUpdate, offerNewerContentUpdate } from './needsVersion';

/** A local library record with its community link — the slice this flow needs, whichever kind it is. */
export interface LibraryRecord extends CommunityLink {
  id: string;
  name: string;
  /** Set when this app cannot read the copy: the format its content needs. */
  lockedFormat?: number;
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

/** The kinds whose listings carry the standard fields and pass the newer-content gate here. */
const gatedKind = (kind: CatalogKind): kind is 'entity' | 'dictionary' => kind === 'entity' || kind === 'dictionary';

/**
 * How one kind reaches its library. Characters and dictionaries differ only in which service they store
 * through and what their content looks like, so that difference is passed in rather than branched on.
 */
export interface LibraryTarget<T> {
  kind: CatalogKind;
  /** Records already held, so a listing already downloaded can be recognized. */
  records: LibraryRecord[];
  /**
   * Persist a downloaded copy under `id`, with `link`'s community fields stored alongside it.
   *
   * `listingName` is the catalog listing's own name — the only source of a display name for a kind whose
   * content carries none of its own (an Avatar's content is just `{ vrm, license, hash }`). A kind whose
   * content already names itself, like an entity or a dictionary, simply ignores the parameter.
   */
  store: (
    id: string,
    content: T,
    link: Required<Pick<CommunityLink, 'sourceId' | 'downloadedAt'>> & CommunityLink & { libraryDetails?: LibraryDetails },
    listingName: string,
  ) => Promise<void>;
  /** Refresh the caller's list after a store. */
  refresh: () => void;
  /** Optional pre-store pass (e.g. offer to shrink an oversized portrait); returns the content to store. */
  onFetched?: (content: T) => Promise<T>;
}

/**
 * Download a community character or dictionary into its local library.
 *
 * Unlike worlds, each listing maps to exactly one local copy: re-downloading refreshes that copy in place
 * rather than making a second one, so there's no copy-vs-overwrite picker. But it also means an update has
 * nowhere to put your edits, so an edited copy asks first — that's what `dirty` is for.
 *
 * The copy gets its own record id, never the downloaded content's. Two listings forked from one ancestor
 * share a content id, as does a local original you published; keying on it would make them collide.
 */
export function useLibraryDownload<T extends { id?: string }>(target: LibraryTarget<T>) {
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({});
  /** The listing awaiting an "this will replace your edits" answer, or null. */
  const [dirtyConfirm, setDirtyConfirm] = useState<WorldRecord | null>(null);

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

  /** Fetch and store, replacing any copy of this listing. */
  const run = async (listing: WorldRecord) => {
    const listingId = listing._id || listing.id;
    const lines = kindLines(target.kind);
    // Indeterminate until the size is known, so the card swaps to a bar immediately.
    setDownloadProgress((p) => ({ ...p, [listingId]: -1 }));
    try {
      const content = await fetchCatalogContent(listingId, (fraction) =>
        setDownloadProgress((p) => ({ ...p, [listingId]: fraction })));

      // Refused before anything is stored; the stored record holds no stamp.
      const readable = gatedKind(target.kind) ? withoutStamp(assertReadable(target.kind, content)) : content;
      const adopted = await adoptListingVrm(target.kind, readable as T);
      const shared = gatedKind(target.kind)
        ? splitLibraryContent(adopted, listing.author?.username)
        : { content: readable as T, libraryDetails: undefined };
      const item = shared.content;
      const final = target.onFetched ? await target.onFetched(item) : item;

      // Re-download reuses this listing's existing copy (one copy per listing); a first download mints a
      // fresh id rather than storing under the *content's* own id. That id belongs to the author's
      // original: a hand-made character you never published, or another listing forked from the same
      // ancestor, can carry it too — writing there would silently replace a record this flow can't see,
      // since the guard below only knows copies by `sourceId`. Worlds mint per-copy ids for this reason.
      const recordId = copyFor(listing)?.id ?? `downloaded-${randomUUID()}`;

      await target.store(recordId, { ...final, id: recordId }, {
        sourceId: listingId,
        downloadedAt: new Date().toISOString(),
        sourceUpdatedAt: listing.updated_at,
        // A fresh download is by definition unedited; this also clears the flag on a copy you'd edited.
        dirty: false,
        // Who published it, so a picker can say whose content a linked copy follows. The name is for
        // display; the id is what decides whether a save of yours may push to your linked copies.
        sourceAuthorId: listing.author?.id,
        sourceAuthorName: listing.author?.username,
        ...(shared.libraryDetails ? { libraryDetails: shared.libraryDetails } : {}),
      }, listing.name || lines.defaultName);
      target.refresh();
      toast.success(listing.name
        ? i18n.t(($) => $.shared.useLibraryDownload.downloaded, { name: listing.name })
        : lines.downloadedUnnamed);
    } catch (error) {
      if (offerNewerContentUpdate(error)) return;
      console.error(`Error downloading ${target.kind}:`, error);
      toastError(error, lines.failed);
    } finally {
      setDownloadProgress((p) => { const next = { ...p }; delete next[listingId]; return next; });
    }
  };

  /**
   * Start a download. An edited copy asks first — the replacement would otherwise discard the user's work
   * with no warning and nowhere to recover it from.
   */
  const startDownload = (listing: WorldRecord) => {
    const listingId = listing._id || listing.id;
    // The card's click handler calls this directly, so a double-click would start two runs on one listing:
    // their progress writes fight over a single key, and whichever finishes first deletes it — dropping the
    // bar while the other is still streaming — then both store to the same record.
    if (downloadProgress[listingId] !== undefined) return;

    const copy = copyFor(listing);
    // An edited copy this app cannot read holds edits from a newer app, so no update replaces it.
    if (copy?.dirty && copy.lockedFormat !== undefined && gatedKind(target.kind)) {
      offerContentUpdate(target.kind, copy.lockedFormat);
      return;
    }
    if (copy?.dirty) {
      setDirtyConfirm(listing);
      return;
    }
    run(listing);
  };

  const confirmDirtyDownload = () => {
    const listing = dirtyConfirm;
    setDirtyConfirm(null);
    if (listing) run(listing);
  };

  return {
    downloadProgress,
    downloadStateFor,
    copyFor,
    /** Exposed so callers can memoize on it — `downloadStateFor`'s only input. */
    copyBySource,
    startDownload,
    dirtyConfirm,
    setDirtyConfirm,
    confirmDirtyDownload,
  };
}
