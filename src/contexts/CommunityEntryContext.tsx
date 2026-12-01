import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAgeGate } from '@/contexts/AgeGateContext';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useScreens } from '@/contexts/ScreensContext';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import type { BrowseTab } from '@/lib/browseTabs';
import { consumeCommunityListingHandoff, readCommunityListingHandoff } from '@/lib/communityListingHandoff';
import { clearCommunityListingRequest, useCommunityListingRequest } from '@/lib/communityListingRequest';

export interface ListingRef {
  id: string;
  kind: string;
}

/** The way into Community Creations, owned above every view. Every way in asks the age gate first. */
export interface CommunityEntry {
  open: boolean;
  /** The tab to open on; cleared as the browser closes. */
  tab: BrowseTab | undefined;
  setTab: (tab: BrowseTab | undefined) => void;
  /** A listing to open the details of, once the browser is open. */
  pendingListing: ListingRef | null;
  listingOpened: () => void;
  openCommunity: (tab?: BrowseTab) => void;
  /** `before` runs once the age gate is answered, just before the listing opens. */
  openListing: (listing: ListingRef, options?: { before?: () => void }) => void;
  /** An imported component's associated world. */
  findAssociatedWorld: (listingId: string) => void;
  /** The browser's own open change; closing re-reads the libraries a download wrote to. */
  onOpenChange: (open: boolean) => void;
}

const CommunityEntryContext = createContext<CommunityEntry | null>(null);

/** `held` while a game shows: requests from other surfaces and the deep link wait for the menu. */
export function CommunityEntryProvider({ held, children }: { held: boolean; children: ReactNode }) {
  const { requireAttestation } = useAgeGate();
  const { refresh: refreshLibrary } = useLibraryStore();
  const { leaveScreen } = useScreens();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<BrowseTab | undefined>(undefined);
  const [pendingListing, setPendingListing] = useState<ListingRef | null>(null);
  /** Open the browser once the age gate is answered: on `listing` when given, and on `tab` unless `keepTab`. */
  const openOn = useCallback((request: {
    listing?: ListingRef; tab?: BrowseTab; keepTab?: boolean; before?: () => void; onDecline?: () => void;
  }) => {
    requireAttestation({
      // The browser opens on the menu, so an open screen's leave step runs after the gate.
      onAccept: () => leaveScreen(() => {
        request.before?.();
        if (!request.keepTab) setTab(request.tab);
        if (request.listing) setPendingListing(request.listing);
        // A no-op when the browser is open already, as for a profile opened inside it.
        setOpen(true);
      }),
      onDecline: request.onDecline,
    });
  }, [requireAttestation, leaveScreen]);

  const openCommunity = useCallback((nextTab?: BrowseTab) => openOn({ tab: nextTab }), [openOn]);
  const openListing = useCallback((listing: ListingRef, options?: { before?: () => void }) => openOn({
    listing, keepTab: true, before: options?.before,
  }), [openOn]);
  const findAssociatedWorld = useCallback((listingId: string) => openOn({
    listing: { id: listingId, kind: 'world' }, keepTab: true,
  }), [openOn]);

  const listingOpened = useCallback(() => setPendingListing(null), []);

  const onOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    if (next) return;
    setTab(undefined);
    refreshLibrary();
  }, [refreshLibrary]);

  // Read once: after an accepted deep link has opened, ordinary visits must not replay it.
  const [externalListing, setExternalListing] = useState(() => readCommunityListingHandoff(window.location.search));
  useEffect(() => {
    if (!externalListing || held) return;
    openOn({
      listing: externalListing,
      tab: externalListing.kind,
      before: () => {
        setExternalListing(null);
        consumeCommunityListingHandoff();
      },
      // The address remains shareable after a decline, while this visit returns to the ordinary menu.
      onDecline: () => setExternalListing(null),
    });
  }, [externalListing, held, openOn]);

  // A listing another part of the app asks for, such as the Mascot tab's locked Supporter Mascot.
  const requestedListing = useCommunityListingRequest();
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !requestedListing || held) return;
    clearCommunityListingRequest(requestedListing.nonce);
    const { id, kind } = requestedListing;
    openOn({ listing: { id, kind }, tab: kind });
  }, [requestedListing, held, openOn]);

  const value = useMemo<CommunityEntry>(() => ({
    open, tab, setTab, pendingListing, listingOpened, openCommunity, openListing, findAssociatedWorld, onOpenChange,
  }), [open, tab, pendingListing, listingOpened, openCommunity, openListing, findAssociatedWorld, onOpenChange]);

  return <CommunityEntryContext.Provider value={value}>{children}</CommunityEntryContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCommunityEntry(): CommunityEntry {
  const entry = useContext(CommunityEntryContext);
  if (!entry) throw new Error('useCommunityEntry needs a CommunityEntryProvider');
  return entry;
}
