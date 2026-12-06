import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { focusedElement } from '@/components/screenFocus';
import { useAgeGate } from '@/contexts/AgeGateContext';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useScreenLeaveRef, useScreens } from '@/contexts/ScreensContext';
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
  /** The tab to open on; cleared as the browser closes. */
  tab: BrowseTab | undefined;
  /** Changes with each request, so a repeat request selects its tab again. */
  requestKey: number;
  /** A listing to open the details of, once the browser is open. */
  pendingListing: ListingRef | null;
  listingOpened: () => void;
  openCommunity: (tab?: BrowseTab) => void;
  /** `before` runs once the age gate is answered, just before the listing opens. */
  openListing: (listing: ListingRef, options?: { before?: () => void }) => void;
  /** An imported component's associated world. */
  findAssociatedWorld: (listingId: string) => void;
  /** The control focused as the browser was asked for, read when its screen opens. */
  openedFrom: HTMLElement | null;
  /** The browser's own close; it re-reads the libraries a download wrote to. */
  close: () => void;
}

const CommunityEntryContext = createContext<CommunityEntry | null>(null);

/** `held` while a game shows: requests from other surfaces and the deep link wait for the menu. */
export function CommunityEntryProvider({ held, children }: { held: boolean; children: ReactNode }) {
  const { requireAttestation } = useAgeGate();
  const { refresh: refreshLibrary } = useLibraryStore();
  const { leaveScreen, openScreen, closeScreen } = useScreens();
  const [tab, setTab] = useState<BrowseTab | undefined>(undefined);
  const [requestKey, setRequestKey] = useState(0);
  const [pendingListing, setPendingListing] = useState<ListingRef | null>(null);
  const [openedFrom, setOpenedFrom] = useState<HTMLElement | null>(null);
  /** Open the browser once the age gate is answered: on `listing` when given, and on `tab` unless `keepTab`. */
  const openOn = useCallback((request: {
    listing?: ListingRef; tab?: BrowseTab; keepTab?: boolean; before?: () => void; onDecline?: () => void;
  }) => {
    // Read before the gate, whose own control is gone by the time the screen closes.
    const asked = focusedElement();
    requireAttestation({
      // Another screen's leave step runs after the gate. An open browser closes and opens in one commit, so it stays.
      onAccept: () => leaveScreen(() => {
        setOpenedFrom(asked);
        request.before?.();
        if (!request.keepTab) setTab(request.tab);
        if (request.listing) setPendingListing(request.listing);
        setRequestKey((n) => n + 1);
        openScreen('community');
      }),
      onDecline: request.onDecline,
    });
  }, [requireAttestation, leaveScreen, openScreen]);

  const openCommunity = useCallback((nextTab?: BrowseTab) => openOn({ tab: nextTab }), [openOn]);
  const openListing = useCallback((listing: ListingRef, options?: { before?: () => void }) => openOn({
    listing, keepTab: true, before: options?.before,
  }), [openOn]);
  const findAssociatedWorld = useCallback((listingId: string) => openOn({
    listing: { id: listingId, kind: 'world' }, keepTab: true,
  }), [openOn]);

  const listingOpened = useCallback(() => setPendingListing(null), []);

  /** What every way out of the browser does: drop the tab request and re-read what downloads wrote. */
  const leaving = useCallback(() => {
    setTab(undefined);
    refreshLibrary();
  }, [refreshLibrary]);

  const close = useCallback(() => {
    closeScreen('community');
    leaving();
  }, [closeScreen, leaving]);

  // Another screen's request closes the browser through its leave step.
  const leaveRef = useScreenLeaveRef('community');
  useEffect(() => {
    leaveRef.current = (then) => { leaving(); then(); };
    return () => { leaveRef.current = null; };
  }, [leaveRef, leaving]);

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
    tab, requestKey, pendingListing, listingOpened, openCommunity, openListing, findAssociatedWorld, openedFrom, close,
  }), [tab, requestKey, pendingListing, listingOpened, openCommunity, openListing, findAssociatedWorld, openedFrom, close]);

  return <CommunityEntryContext.Provider value={value}>{children}</CommunityEntryContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export function useCommunityEntry(): CommunityEntry {
  const entry = useContext(CommunityEntryContext);
  if (!entry) throw new Error('useCommunityEntry needs a CommunityEntryProvider');
  return entry;
}
