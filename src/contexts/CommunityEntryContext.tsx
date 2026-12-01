import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAgeGate } from '@/contexts/AgeGateContext';
import { useAccountDeletion } from '@/contexts/AccountDeletionContext';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useUserProfile } from '@/contexts/userProfileStore';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import type { BrowseTab } from '@/lib/browseTabs';
import { consumeCommunityListingHandoff, readCommunityListingHandoff } from '@/lib/communityListingHandoff';
import { clearCommunityListingRequest, useCommunityListingRequest } from '@/lib/communityListingRequest';

export interface ListingRef {
  id: string;
  kind: string;
}

/** The menu's dialogs a community jump touches. */
export interface MenuDialogBridge {
  /** Step the menu's dialogs aside before a listing opens. */
  closeForListing: () => void;
  openFeedback: () => void;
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
  openListing: (listing: ListingRef) => void;
  /** An imported component's associated world. */
  findAssociatedWorld: (listingId: string) => void;
  /** The browser's own open change; closing re-reads the libraries a download wrote to. */
  onOpenChange: (open: boolean) => void;
  registerMenuDialogs: (bridge: MenuDialogBridge) => () => void;
}

const CommunityEntryContext = createContext<CommunityEntry | null>(null);

/** `held` while a game shows: requests wait for the menu, and nothing is lent. */
export function CommunityEntryProvider({ held, children }: { held: boolean; children: ReactNode }) {
  const { requireAttestation } = useAgeGate();
  const { refresh: refreshLibrary } = useLibraryStore();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<BrowseTab | undefined>(undefined);
  const [pendingListing, setPendingListing] = useState<ListingRef | null>(null);
  const bridge = useRef<MenuDialogBridge | null>(null);
  const [bridged, setBridged] = useState(false);

  const registerMenuDialogs = useCallback((next: MenuDialogBridge) => {
    bridge.current = next;
    setBridged(true);
    return () => {
      if (bridge.current !== next) return;
      bridge.current = null;
      setBridged(false);
    };
  }, []);

  /** Open the browser once the age gate is answered: on `listing` when given, and on `tab` unless `keepTab`. */
  const openOn = useCallback((request: {
    listing?: ListingRef; tab?: BrowseTab; keepTab?: boolean; before?: () => void; onDecline?: () => void;
  }) => {
    requireAttestation({
      onAccept: () => {
        request.before?.();
        if (!request.keepTab) setTab(request.tab);
        if (request.listing) setPendingListing(request.listing);
        // A no-op when the browser is open already, as for a profile opened inside it.
        setOpen(true);
      },
      onDecline: request.onDecline,
    });
  }, [requireAttestation]);

  const openCommunity = useCallback((nextTab?: BrowseTab) => openOn({ tab: nextTab }), [openOn]);
  const openListing = useCallback((listing: ListingRef) => openOn({
    listing, keepTab: true, before: () => bridge.current?.closeForListing(),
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

  // Lent to the App-level profile and deletion dialogs.
  const { setListingOpener } = useUserProfile();
  useEffect(() => {
    if (held) return;
    setListingOpener(openListing);
    return () => setListingOpener(null);
  }, [held, setListingOpener, openListing]);
  const { setFeedbackOpener } = useAccountDeletion();
  useEffect(() => {
    if (held || !bridged) return;
    setFeedbackOpener(() => bridge.current?.openFeedback());
    return () => setFeedbackOpener(null);
  }, [held, bridged, setFeedbackOpener]);

  const value = useMemo<CommunityEntry>(() => ({
    open, tab, setTab, pendingListing, listingOpened, openCommunity, openListing, findAssociatedWorld, onOpenChange,
    registerMenuDialogs,
  }), [open, tab, pendingListing, listingOpened, openCommunity, openListing, findAssociatedWorld, onOpenChange, registerMenuDialogs]);

  return <CommunityEntryContext.Provider value={value}>{children}</CommunityEntryContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCommunityEntry(): CommunityEntry {
  const entry = useContext(CommunityEntryContext);
  if (!entry) throw new Error('useCommunityEntry needs a CommunityEntryProvider');
  return entry;
}
