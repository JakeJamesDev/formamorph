import type { CommunityFilterPreferences } from '@/lib/useCommunityBrowserFilters';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import CommunityCreationsBrowser, { type BrowserPresentation, type BrowserScreen, type CommunityListing } from './CommunityCreationsBrowser';
import { APP_COMMUNITY_CAPABILITIES, type CommunityBrowserCapabilities } from '@/lib/communityBrowserCapabilities';
import { ImageZoomViewer } from '@/components/ImageZoomViewer';
import { useActiveEvents } from '@/lib/useActiveEvents';
import { isContestEvent } from '@/lib/serverEvents';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import WorldStorageService from '@/services/WorldStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import AuthService from '@/services/AuthService';
import { i18n } from '@/i18n/instance';
import type { BrowseTab } from '@/lib/browseTabs';
import type { WorldRecord } from '@/components/WorldDetails';
import type { EntityMetadata, DictionaryMetadata, ModelMetadata, ServerEvent } from '@/types';
import type { PromptLibrary } from '@/lib/promptDownload';
import type { MascotLibrary } from '@/lib/mascotDownload';

export interface CommunityBrowserHostProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Which shell the browser is raised in. Defaults to the app's full-screen modal. */
  presentation?: BrowserPresentation;
  /** The screen presentation's zoom. */
  screen?: BrowserScreen;
  /** Actions this host may expose. Defaults to the complete in-app surface. */
  capabilities?: CommunityBrowserCapabilities;
  /** Preference scope and first-visit sort for this surface. */
  filterPreferences?: CommunityFilterPreferences;
  /** The tab to open on — the dev-router's, or the one an event banner asked for. */
  initialTab?: BrowseTab;
  /** Changes with each outside request, so a repeat request selects its tab again. */
  requestKey?: string;
  /** A listing to open the details for, arriving from somewhere else — a notification feed row. */
  openListing?: { id: string; kind: string } | null;
  /** Fired once that listing has been opened, or found to be gone, so the caller can clear its request. */
  onListingOpened?: () => void;
  /** A website-controlled destination; an explicit null closes the visible selection. */
  listing?: CommunityListing | null;
  /** Reports a card, direct destination, or details close to a website router. */
  onListingChange?: (listing: CommunityListing | null) => void;
  /** Reports a destination only after the catalog has resolved without it. */
  onListingUnavailable?: (listing: CommunityListing) => void;
  /** A read-only action shown in this surface's selected listing details. */
  detailsAction?: ReactNode;
  /** Starts an authentication flow when a guest chooses to Like a listing. */
  onGuestLike?: (world: WorldRecord) => void;
  /** The preset store prompt listings download into. Absent offers no prompt download. */
  promptLibrary?: PromptLibrary;
  /** The preset store Mascot listings download into. Absent offers no Mascot download. */
  mascotLibrary?: MascotLibrary;
  /** DEV only: open the first listing's details and raise its likers list, for the dev route. */
  openLikersOnMount?: boolean;
  /** DEV only: raise the add-on review over the first world listing, for the dev route. */
  openManageAddonsOnMount?: boolean;
}

/**
 * Everything the Community Creations browser needs to run, sourced from the services rather than from
 * whoever mounts it.
 *
 * The browser is the presentational half: it takes the four local libraries, the signed-in account, the
 * running events and an image viewer, and knows nothing about where they came from. This host is the
 * other half, and it is what makes the browser mountable anywhere — the app opens it as a screen over
 * the main menu, and a page that is nothing but the browser opens the same component with `presentation="page"`.
 *
 * Its interface is intent, not data: open it, point it at a tab or a listing, choose a shell. Everything
 * a caller used to assemble is read here instead, so a second surface cannot drift from the first.
 *
 * The libraries are read when the browser opens rather than at mount, so a host sitting closed behind the
 * main menu costs nothing. Downloads keep the copy current from there: worlds through the download
 * coordinator's own optimistic writes, entities, dictionaries, and models through the refreshers below.
 */
export const CommunityBrowserHost = ({
  // eslint-disable-next-line no-restricted-syntax -- presentation id, not text
  open, onOpenChange, presentation = 'dialog', screen, capabilities = APP_COMMUNITY_CAPABILITIES, filterPreferences, initialTab, requestKey, openListing, onListingOpened,
  listing, onListingChange, onListingUnavailable, onGuestLike,
  detailsAction, promptLibrary, mascotLibrary,
  openLikersOnMount = false, openManageAddonsOnMount = false,
}: CommunityBrowserHostProps) => {
  // The four local libraries, each driving its tab's download state.
  const [worlds, setWorlds] = useState<WorldRecord[]>([]);
  const [entities, setEntities] = useState<EntityMetadata[]>([]);
  const [dictionaries, setDictionaries] = useState<DictionaryMetadata[]>([]);
  const [models, setModels] = useState<ModelMetadata[]>([]);

  // The signed-in account, which likes, comments, publishing and the moderation controls all read.
  const [isAuthenticated, setIsAuthenticated] = useState(() => AuthService.isAuthenticated());
  const [currentUser, setCurrentUser] = useState<WorldRecord | null>(
    () => AuthService.getCurrentUser() as WorldRecord | null,
  );
  const authIdentity = useRef(`${AuthService.token ?? ''}:${AuthService.getCurrentUser()?.id ?? ''}`);

  // The shared pan/zoom viewer the details modal's thumbnails open into.
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [viewerImage, setViewerImage] = useState<{ src: string; alt: string }>({ src: '', alt: '' });

  // A tab the browser itself asked for, which wins over the one the caller opened on. Cleared as the
  // browser closes, so the next plain visit lands on the catalog again.
  const [eventTab, setEventTab] = useState<BrowseTab | undefined>(undefined);

  const refreshWorlds = useCallback(async () => {
    try {
      await WorldStorageService.initialize();
      const metadata = await WorldStorageService.getWorldMetadata();
      setWorlds(metadata.map((world) => ({ ...world, isLoading: false })));
    } catch (error) {
      console.error('Error loading worlds:', error);
    }
  }, []);

  const refreshEntities = useCallback(async () => {
    try {
      await EntityStorageService.initialize();
      setEntities(await EntityStorageService.getEntityMetadata());
    } catch (error) {
      console.error('Error loading characters:', error);
    }
  }, []);

  const refreshDictionaries = useCallback(async () => {
    try {
      await DictionaryStorageService.initialize();
      setDictionaries(await DictionaryStorageService.getDictionaryMetadata());
    } catch (error) {
      console.error('Error loading dictionaries:', error);
    }
  }, []);

  const refreshModels = useCallback(async () => {
    try {
      await ModelStorageService.initialize();
      setModels(await ModelStorageService.getModelMetadata());
    } catch (error) {
      console.error('Error loading models:', error);
    }
  }, []);

  /**
   * Re-read who is signed in.
   *
   * The held user answers first so the browser never renders a frame as a stranger, then the server's
   * copy replaces it — a role granted or revoked since the token was stored decides which moderation
   * controls appear. A 401 clears both; any other failure leaves the held user standing.
   */
  const refreshAuth = useCallback(async () => {
    if (!COMMUNITY_ENABLED) return;
    const signedIn = AuthService.isAuthenticated();
    setIsAuthenticated(signedIn);
    if (!signedIn) {
      setCurrentUser(null);
      return;
    }

    const held = AuthService.getCurrentUser();
    setCurrentUser(held as WorldRecord | null);
    try {
      const refreshed = await AuthService.fetchUserProfile();
      if (refreshed) {
        setCurrentUser(refreshed as WorldRecord);
      } else {
        setIsAuthenticated(false);
        setCurrentUser(null);
      }
    } catch (error) {
      console.error('Error refreshing user profile:', error);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (capabilities.localLibrary) {
      void refreshWorlds();
      void refreshEntities();
      void refreshDictionaries();
      void refreshModels();
    }
    void refreshAuth();
  }, [open, capabilities.localLibrary, refreshWorlds, refreshEntities, refreshDictionaries, refreshModels, refreshAuth]);

  // The website and game share one origin but are separate documents. A profile refresh also announces
  // itself, so only a changed credential or account starts another profile read.
  useEffect(() => {
    if (!open) return;
    return AuthService.onSessionChanged(() => {
      const nextIdentity = `${AuthService.token ?? ''}:${AuthService.getCurrentUser()?.id ?? ''}`;
      if (nextIdentity === authIdentity.current) {
        setCurrentUser(AuthService.getCurrentUser() as WorldRecord | null);
        return;
      }
      authIdentity.current = nextIdentity;
      void refreshAuth();
    });
  }, [open, refreshAuth]);

  // Dropped on close so a tab an event asked for doesn't outlive the visit it was asked for in.
  useEffect(() => {
    if (!open) setEventTab(undefined);
  }, [open]);

  const openImageViewer = useCallback((src: string | undefined, alt: string | undefined) => {
    if (!src) return;
    setViewerImage({ src, alt: alt || i18n.t(($) => $.shared.community.browser.worldImage) });
    setImageViewerOpen(true);
  }, []);

  // Where an event's content lives. A contest is the browser's own tab; anything else is already here,
  // so the request falls back to whatever tab the caller opened on.
  const openEvent = useCallback((event: ServerEvent) => {
    setEventTab(isContestEvent(event) ? 'contest' : undefined);
  }, []);

  // Only while it is on screen: the app already runs one events poll, and a second permanent one would
  // double the only interval it has.
  const events = useActiveEvents({ enabled: open });

  return (
    <>
      <CommunityCreationsBrowser
        open={open}
        onOpenChange={onOpenChange}
        presentation={presentation}
        screen={screen}
        capabilities={capabilities}
        filterPreferences={filterPreferences}
        worlds={worlds}
        setWorlds={setWorlds}
        entities={entities}
        dictionaries={dictionaries}
        models={models}
        refreshEntities={refreshEntities}
        refreshDictionaries={refreshDictionaries}
        refreshModels={refreshModels}
        isAuthenticated={isAuthenticated}
        currentUser={currentUser}
        onGuestLike={onGuestLike}
        openImageViewer={openImageViewer}
        initialTab={eventTab ?? initialTab}
        requestKey={requestKey}
        openListing={openListing}
        onListingOpened={onListingOpened}
        listing={listing}
        onListingChange={onListingChange}
        onListingUnavailable={onListingUnavailable}
        detailsAction={detailsAction}
        promptLibrary={promptLibrary}
        mascotLibrary={mascotLibrary}
        openLikersOnMount={openLikersOnMount}
        openManageAddonsOnMount={openManageAddonsOnMount}
        events={events}
        onOpenEvent={openEvent}
      />

      {/* The viewer the details modal's thumbnails open into. Portaled, so it sits above either shell. */}
      <ImageZoomViewer
        open={imageViewerOpen}
        onOpenChange={setImageViewerOpen}
        alt={viewerImage.alt}
        src={viewerImage.src}
      />
    </>
  );
};

export default CommunityBrowserHost;
