import React, { useState, useCallback, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { useRequestKey } from '@/lib/surface/useRequestKey';
import { ScreenShell } from '@/components/ScreenShell';
import type { ScreenPhase } from '@/contexts/ScreensContext';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import { describeError } from '@/lib/errorDetails';
import { useMountedRef } from '@/lib/useMountedRef';
import { isSupporterOnly } from '@/lib/supporterListingAction';
import { listingNeed, offeredState } from '@/lib/listingFormat';
import { formatSupporterDate } from '@/lib/supporterEndDate';
import { SupporterScheduleDialog } from '@/components/community/SupporterScheduleDialog';
import type { SupporterScheduleSave } from '@/lib/supporterScheduleEdit';
import { responseError } from '@/services/responseError';
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  RotateCcw, ArrowDownWideNarrow, ArrowUpNarrowWide, X, SlidersHorizontal, ChevronDown,
  ShieldAlert, Trophy, Flag,
  type LucideIcon,
} from "lucide-react";
import { LikersDialog } from "@/components/community/LikersDialog";
import { isLikesMarked } from "@/lib/likesMarker";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Tip } from "@/components/ui/tooltip";
import { CATALOG_KINDS, KIND_TAB_ICONS, KIND_LABELS, kindOf, kindHasThumbnail, showsMorphArt, type CatalogKind } from "@/lib/catalogKinds";
import { BROWSE_TABS, BROWSE_TAB_LABELS, COMMUNITY_NAV_RAIL_KEY, type BrowseTab } from "@/lib/browseTabs";
import { NavRail, type NavRailGroup } from "@/components/NavRail";
import { listingId, listingRef, type ListingRef } from "@/lib/worldDependencies";
import { contestPhase, placementsBy, entriesOf, orderContestEntries, type ContestPlacement } from "@/lib/contests";
import { isContestEvent } from "@/lib/serverEvents";
import { useContests } from "@/lib/useContests";
import { ContestBar, ContestPodium } from "@/components/community/ContestBar";
import { Select, SelectContent, SelectItem, SelectSizedValue, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pager } from "@/components/ui/pagination";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TokenAutocomplete } from "@/components/TokenAutocomplete";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Meta } from "@/components/ui/typography";
import { usePersistentState, boolCodec } from "@/lib/usePersistentState";
import { CHIP_BASE } from "@/components/Chip";
import { useCatalogSync } from "@/lib/useCatalogSync";
import { useStableCallback } from "@/lib/useStableCallback";
import { replaceCatalog, type CatalogWorld } from "@/lib/worldCatalog";
import { useThumbnailPreload } from "@/lib/useCachedThumbnail";
import { useContestWithdrawal } from "@/lib/useContestWithdrawal";
import { useDownloadCoordinator, type DownloadPlan } from "@/lib/useDownloadCoordinator";
import { useLibraryDownload, type LibraryTarget } from "@/lib/useLibraryDownload";
import type { PromptLibrary, PromptListingContent } from "@/lib/promptDownload";
import type { MascotLibrary, MascotListingContent } from "@/lib/mascotDownload";
import { useDeviceDownload } from "@/lib/useDeviceDownload";
import { useDownscalePrompt } from "@/lib/useDownscalePrompt";
import EntityStorageService from "@/services/EntityStorageService";
import DictionaryStorageService from "@/services/DictionaryStorageService";
import ModelStorageService from "@/services/ModelStorageService";
import { avatarListingToVrmData } from "@/lib/avatarDownload";
import type {
  Entity, Dictionary, EntityMetadata, DictionaryMetadata, ModelMetadata, AvatarListingContent, ServerEvent,
} from "@/types";
import { EventBanner, EventBannerChips } from "@/components/events/EventBanner";
import { useEventBanners } from "@/components/events/useEventBanners";
import { useClosingSnapshot } from "@/lib/useClosingSnapshot";
import { useCommunityBrowserFilters, type CommunityFilterPreferences, type ReviewPinning } from "@/lib/useCommunityBrowserFilters";
import { useDevReviewViewer, useDevModerationOpen } from "@/lib/dev/devReviewViewer";
import { ModerationMenu, type ModerationChoice, type ModerationView } from "@/components/community/ModerationMenu";
import { PinnedReviewGroup } from "@/components/community/PinnedReviewGroup";
import { useReviewDecision } from "@/components/community/useReviewDecision";
import { decidedRow, listingIdOf, reviewSubjectOf } from "@/lib/reviewRows";
import type { ReviewOutcome, ReviewRejection, ReviewSubject } from "@/services/ReviewService";
import { MessageComposerDialog } from "@/components/menu/MessageComposerDialog";
import { takedownTargetFor, takedownTemplate, type TakedownTarget } from "@/lib/takedownNotice";
import {
  isQuarantined, quarantineTargetFor, quarantineTemplate, type QuarantineTarget,
} from "@/lib/quarantine";
import { isStaff } from "@/lib/roles";
import { isPinned } from "@/lib/pinning";
import { ManageAddonsDialog } from "@/components/community/ManageAddonsDialog";
import { WorldUpdateReviewDialog } from "@/components/modals/WorldUpdateReviewDialog";
import { QuarantineDialog } from "@/components/community/QuarantineDialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { WorldCardShell } from "@/components/WorldCardShell";
import { cardLayoutFor, thumbAspectFor, type CardLayout } from "@/lib/thumbAspect";
import { SearchField } from "@/components/ui/search-field";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useIsMobile } from "@/lib/useIsMobile";
import { useBackStop } from "@/hooks/useBackStop";
import { SurfaceLayer } from "@/components/ui/surface";
import { APP_COMMUNITY_CAPABILITIES, type CommunityBrowserCapabilities } from '@/lib/communityBrowserCapabilities';
import { API_BASE_URL } from '@/lib/apiBase';
import WorldStorageService, { AnonymousLikeRefused } from '../services/WorldStorageService';
import { addressCapReached, readerKey, refusalAnswer, setShellOffersGuestLikes } from '@/lib/anonymousLikes';
import AuthService from '../services/AuthService';
import { getDownloadState, type DownloadState } from '@/lib/downloadState';
import { type WorldRecord } from "@/components/WorldDetails";
import { RemoteWorldDetailsModal } from "@/components/community/RemoteWorldDetailsModal";
import { RemoteWorldCard } from "@/components/community/RemoteWorldCard";
import { CommunityFilterBar } from "@/components/community/CommunityFilterBar";
import { TutorialPopover } from "@/components/TutorialPopover";
import { BackButton } from "@/components/BackButton";
import { EditorSectionsBar } from "@/components/editor/EditorSectionsBar";
import { badgeVariants } from "@/components/ui/badge";
import { useTutorial } from "@/lib/tutorials";
import { likeStateOf, optimisticLikeState, type LikeState } from "@/lib/likeCount";
import type { LikesMarkerReason } from "@/types";
import { formatDate, DATE_AND_TIME } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { Trans, useTranslation } from 'react-i18next';

// Persisted preference to force the single-column (portrait) layout of the details modal at any width.
// Key string kept as-is so an existing user's saved preference survives the rename.
// eslint-disable-next-line no-restricted-syntax -- storage key
const COMMUNITY_BROWSER_MODAL_COLLAPSED_KEY = 'FORMAMORPH_discoverModalCollapsed';
// eslint-disable-next-line no-restricted-syntax -- storage key
const SHOW_PENDING_KEY = 'FORMAMORPH_communityShowPending';

/** One shared empty list, so a closed browser hands the grid the same identity every render. */
const NO_ROWS: WorldRecord[] = [];

/** The prompt target for a host without the preset store. `downloadFor` never hands it a listing. */
const NO_PROMPT_LIBRARY: LibraryTarget<PromptListingContent> = {
  kind: 'prompt', records: [], store: async () => {}, refresh: () => {},
};

/** The Mascot target for a host without the preset store. `downloadFor` never hands it a listing. */
const NO_MASCOT_LIBRARY: LibraryTarget<MascotListingContent> = {
  kind: 'mascot', records: [], store: async () => {}, refresh: () => {},
};

/** The sentences that name what a tab holds, one set per tab. */
function tabCopy(tab: BrowseTab) {
  switch (tab) {
    case 'world': return {
      get search() { return i18n.t(($) => $.shared.community.browser.tab.world.search); },
      get searchPrefixes() { return i18n.t(($) => $.shared.community.browser.tab.world.searchPrefixes); },
      get noneQuarantined() { return i18n.t(($) => $.shared.community.browser.tab.world.noneQuarantined); },
      get noneFlagged() { return i18n.t(($) => $.shared.community.browser.tab.world.noneFlagged); },
      get noMatch() { return i18n.t(($) => $.shared.community.browser.tab.world.noMatch); },
      get noneYet() { return i18n.t(($) => $.shared.community.browser.tab.world.noneYet); },
      get deleteTitle() { return i18n.t(($) => $.shared.community.browser.tab.world.deleteTitle); },
      get deleteDescription() { return i18n.t(($) => $.shared.community.browser.tab.world.deleteDescription); },
    };
    case 'entity': return {
      get search() { return i18n.t(($) => $.shared.community.browser.tab.entity.search); },
      get searchPrefixes() { return i18n.t(($) => $.shared.community.browser.tab.entity.searchPrefixes); },
      get noneQuarantined() { return i18n.t(($) => $.shared.community.browser.tab.entity.noneQuarantined); },
      get noneFlagged() { return i18n.t(($) => $.shared.community.browser.tab.entity.noneFlagged); },
      get noMatch() { return i18n.t(($) => $.shared.community.browser.tab.entity.noMatch); },
      get noneYet() { return i18n.t(($) => $.shared.community.browser.tab.entity.noneYet); },
      get deleteTitle() { return i18n.t(($) => $.shared.community.browser.tab.entity.deleteTitle); },
      get deleteDescription() { return i18n.t(($) => $.shared.community.browser.tab.entity.deleteDescription); },
    };
    case 'dictionary': return {
      get search() { return i18n.t(($) => $.shared.community.browser.tab.dictionary.search); },
      get searchPrefixes() { return i18n.t(($) => $.shared.community.browser.tab.dictionary.searchPrefixes); },
      get noneQuarantined() { return i18n.t(($) => $.shared.community.browser.tab.dictionary.noneQuarantined); },
      get noneFlagged() { return i18n.t(($) => $.shared.community.browser.tab.dictionary.noneFlagged); },
      get noMatch() { return i18n.t(($) => $.shared.community.browser.tab.dictionary.noMatch); },
      get noneYet() { return i18n.t(($) => $.shared.community.browser.tab.dictionary.noneYet); },
      get deleteTitle() { return i18n.t(($) => $.shared.community.browser.tab.dictionary.deleteTitle); },
      get deleteDescription() { return i18n.t(($) => $.shared.community.browser.tab.dictionary.deleteDescription); },
    };
    case 'model': return {
      get search() { return i18n.t(($) => $.shared.community.browser.tab.model.search); },
      get searchPrefixes() { return i18n.t(($) => $.shared.community.browser.tab.model.searchPrefixes); },
      get noneQuarantined() { return i18n.t(($) => $.shared.community.browser.tab.model.noneQuarantined); },
      get noneFlagged() { return i18n.t(($) => $.shared.community.browser.tab.model.noneFlagged); },
      get noMatch() { return i18n.t(($) => $.shared.community.browser.tab.model.noMatch); },
      get noneYet() { return i18n.t(($) => $.shared.community.browser.tab.model.noneYet); },
      get deleteTitle() { return i18n.t(($) => $.shared.community.browser.tab.model.deleteTitle); },
      get deleteDescription() { return i18n.t(($) => $.shared.community.browser.tab.model.deleteDescription); },
    };
    case 'prompt': return {
      get search() { return i18n.t(($) => $.shared.community.browser.tab.prompt.search); },
      get searchPrefixes() { return i18n.t(($) => $.shared.community.browser.tab.prompt.searchPrefixes); },
      get noneQuarantined() { return i18n.t(($) => $.shared.community.browser.tab.prompt.noneQuarantined); },
      get noneFlagged() { return i18n.t(($) => $.shared.community.browser.tab.prompt.noneFlagged); },
      get noMatch() { return i18n.t(($) => $.shared.community.browser.tab.prompt.noMatch); },
      get noneYet() { return i18n.t(($) => $.shared.community.browser.tab.prompt.noneYet); },
      get deleteTitle() { return i18n.t(($) => $.shared.community.browser.tab.prompt.deleteTitle); },
      get deleteDescription() { return i18n.t(($) => $.shared.community.browser.tab.prompt.deleteDescription); },
    };
    case 'mascot': return {
      get search() { return i18n.t(($) => $.shared.community.browser.tab.mascot.search); },
      get searchPrefixes() { return i18n.t(($) => $.shared.community.browser.tab.mascot.searchPrefixes); },
      get noneQuarantined() { return i18n.t(($) => $.shared.community.browser.tab.mascot.noneQuarantined); },
      get noneFlagged() { return i18n.t(($) => $.shared.community.browser.tab.mascot.noneFlagged); },
      get noMatch() { return i18n.t(($) => $.shared.community.browser.tab.mascot.noMatch); },
      get noneYet() { return i18n.t(($) => $.shared.community.browser.tab.mascot.noneYet); },
      get deleteTitle() { return i18n.t(($) => $.shared.community.browser.tab.mascot.deleteTitle); },
      get deleteDescription() { return i18n.t(($) => $.shared.community.browser.tab.mascot.deleteDescription); },
    };
    case 'contest': return {
      get search() { return i18n.t(($) => $.shared.community.browser.tab.contest.search); },
      get searchPrefixes() { return i18n.t(($) => $.shared.community.browser.tab.contest.searchPrefixes); },
      get noneQuarantined() { return i18n.t(($) => $.shared.community.browser.tab.contest.noneQuarantined); },
      get noneFlagged() { return i18n.t(($) => $.shared.community.browser.tab.contest.noneFlagged); },
      get noMatch() { return i18n.t(($) => $.shared.community.browser.tab.contest.noMatch); },
      get noneYet() { return i18n.t(($) => $.shared.community.browser.tab.contest.noneYet); },
      get deleteTitle() { return i18n.t(($) => $.shared.community.browser.tab.contest.deleteTitle); },
      get deleteDescription() { return i18n.t(($) => $.shared.community.browser.tab.contest.deleteDescription); },
    };
  }
}

/** The sentences that name a listing's kind, one set per kind. */
function kindCopy(kind: CatalogKind) {
  switch (kind) {
    case 'world': return {
      get deleted() { return i18n.t(($) => $.shared.community.browser.kind.world.deleted); },
      get deleteFailed() { return i18n.t(($) => $.shared.community.browser.kind.world.deleteFailed); },
    };
    case 'entity': return {
      get deleted() { return i18n.t(($) => $.shared.community.browser.kind.entity.deleted); },
      get deleteFailed() { return i18n.t(($) => $.shared.community.browser.kind.entity.deleteFailed); },
    };
    case 'dictionary': return {
      get deleted() { return i18n.t(($) => $.shared.community.browser.kind.dictionary.deleted); },
      get deleteFailed() { return i18n.t(($) => $.shared.community.browser.kind.dictionary.deleteFailed); },
    };
    case 'model': return {
      get deleted() { return i18n.t(($) => $.shared.community.browser.kind.model.deleted); },
      get deleteFailed() { return i18n.t(($) => $.shared.community.browser.kind.model.deleteFailed); },
    };
    case 'prompt': return {
      get deleted() { return i18n.t(($) => $.shared.community.browser.kind.prompt.deleted); },
      get deleteFailed() { return i18n.t(($) => $.shared.community.browser.kind.prompt.deleteFailed); },
    };
    case 'mascot': return {
      get deleted() { return i18n.t(($) => $.shared.community.browser.kind.mascot.deleted); },
      get deleteFailed() { return i18n.t(($) => $.shared.community.browser.kind.mascot.deleteFailed); },
    };
  }
}

/** A row in the section switcher: one per catalog kind, plus Contest while a contest exists. */
type SwitcherSection = { key: BrowseTab; label: string; icon: LucideIcon };

/** How the browser is presented: a modal, the app's screen, or a page that is the whole surface. */
export type BrowserPresentation = 'dialog' | 'screen' | 'page' | 'embedded';

/** The screen presentation's zoom. */
export interface BrowserScreen {
  phase: ScreenPhase;
  onZoomEnd: () => void;
  onBack: () => void;
  /** The control that asked for the browser. */
  openedFrom?: HTMLElement | null;
}

/** A published creation controlled by an external caller such as the website router. */
export interface CommunityListing {
  id: string;
  kind: CatalogKind;
}

/** One comparable value for a controlled listing, which separates no listing from an uncontrolled one. */
const controlledKey = (listing: CommunityListing | null | undefined): string =>
  (listing ? `${listing.kind}:${listing.id}` : String(listing));

/**
 * Controls the actions a shell may expose without forking the shared browser.
 *
 * The app keeps every action; the website begins as a read-only catalog while its download and
 * account interaction slices land separately.
 */

/**
 * The browser's outer shell.
 *
 * Both shells are the same full-screen flex column; only what holds it differs. The dialog is what the
 * app has always raised, animation and Esc-to-close included. The page has no overlay and no dismissal
 * of its own, for a surface where the browser is the only thing on screen.
 *
 * A module-level component rather than one built during render: a fresh identity per render would
 * remount the whole browser and lose its state on every keystroke.
 */
const BrowserShell = ({ presentation, open, onOpenChange, screen, children }: {
  presentation: BrowserPresentation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  screen?: BrowserScreen;
  children: React.ReactNode;
}) => {
  // The other presentations are not Radix layers, so the Android back button cannot see them and closes them here.
  const closing = screen?.phase === 'closing';
  useBackStop(presentation !== 'dialog' && open && !closing ? () => onOpenChange(false) : undefined);
  const { t } = useTranslation('shared');
  if (presentation === 'screen') {
    if (!screen) return null;
    return (
      <ScreenShell id="community" label={t(($) => $.shared.community.browser.title)} phase={screen.phase} onZoomEnd={screen.onZoomEnd} onBack={screen.onBack} openedFrom={screen.openedFrom}>
        {children}
      </ScreenShell>
    );
  }
  if (presentation === 'page') {
    if (!open) return null;
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <SurfaceLayer id="community">{children}</SurfaceLayer>
      </div>
    );
  }
  if (presentation === 'embedded') {
    if (!open) return null;
    return <div className="flex min-h-0 flex-1 flex-col bg-background"><SurfaceLayer id="community">{children}</SurfaceLayer></div>;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent surface="community" placement="own" aria-describedby={undefined}
        hideClose
        className="max-w-none w-screen h-dvh sm:max-w-none left-0 top-0 translate-x-0 translate-y-0 rounded-none sm:rounded-none p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] gap-0 flex flex-col data-[state=open]:!slide-in-from-top-0 data-[state=open]:!slide-in-from-left-0 data-[state=closed]:!slide-out-to-top-0 data-[state=closed]:!slide-out-to-left-0"
      >
        {children}
      </DialogContent>
    </Dialog>
  );
};

/** The page shell's title: Radix's `DialogTitle` only resolves inside a dialog, so the page brings its own. */
const PageHeading = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <h1 className={className}>{children}</h1>
);

interface CommunityCreationsBrowserProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Which shell to raise. Defaults to the app's modal; `page` is for a surface that is only this. */
  presentation?: BrowserPresentation;
  /** The screen presentation's zoom; `open` stays true through the close zoom. */
  screen?: BrowserScreen;
  /** The actions the shell is allowed to expose. */
  capabilities?: CommunityBrowserCapabilities;
  /** Preference scope and first-visit sort for this surface. */
  filterPreferences?: CommunityFilterPreferences;
  // Local world list (drives download-state) + setter (download/overwrite add or update local copies).
  worlds: WorldRecord[];
  setWorlds: React.Dispatch<React.SetStateAction<WorldRecord[]>>;
  // The entity/dictionary/model libraries drive their tabs' download-state; refreshing re-reads them after
  // a download lands (unlike worlds, these are stored by their own service rather than set here).
  entities: EntityMetadata[];
  dictionaries: DictionaryMetadata[];
  models: ModelMetadata[];
  refreshEntities: () => void;
  refreshDictionaries: () => void;
  refreshModels: () => void;
  isAuthenticated: boolean;
  currentUser: WorldRecord | null;
  /** Starts authentication instead of mutating when a guest presses Like. */
  onGuestLike?: (world: WorldRecord) => void;
  openImageViewer: (src: string | undefined, alt: string | undefined) => void;
  /** The tab to open on — the dev-router's (`#dev?modal=community&tab=entity`), or Contest when an
   *  event banner sent the player here. */
  initialTab?: BrowseTab;
  /** Changes with each outside request, so a repeat request selects its tab again. */
  requestKey?: string;
  /** A listing to open the details for, arriving from somewhere else — a notification feed row. */
  openListing?: { id: string; kind: string } | null;
  /** Fired once that listing has been opened, or found to be gone, so the host can clear its request. */
  onListingOpened?: () => void;
  /** A website-controlled destination; an explicit null closes the visible selection. */
  listing?: CommunityListing | null;
  /** Reports a card, direct destination, or details close to a website router. */
  onListingChange?: (listing: CommunityListing | null) => void;
  /** Reports a destination only after the catalog has resolved without it. */
  onListingUnavailable?: (listing: CommunityListing) => void;
  /** A read-only action shown in this surface's selected listing details. */
  detailsAction?: React.ReactNode;
  /** The preset store prompt listings download into. Absent offers no prompt download. */
  promptLibrary?: PromptLibrary;
  /** The preset store Mascot listings download into. Absent offers no Mascot download. */
  mascotLibrary?: MascotLibrary;
  /** Running community events, announced in the header the same way the main menu announces them. */
  events?: ServerEvent[];
  /** Open the place an event's content lives — the contest tab, for a contest. */
  onOpenEvent?: (event: ServerEvent) => void;
  /** DEV only: open the first listing's details and raise its likers list, for the dev route. */
  openLikersOnMount?: boolean;
  /** DEV only: raise the add-on review over the first world listing, for the dev route. */
  openManageAddonsOnMount?: boolean;
}

// The Community Creations browser: browse/search/filter/sort the published catalog, view world details
// and comments, and download/refresh/update copies to the local library.
const CommunityCreationsBrowser = ({
  // eslint-disable-next-line no-restricted-syntax -- presentation id, not text
  open, onOpenChange, presentation = 'dialog', screen, capabilities = APP_COMMUNITY_CAPABILITIES, filterPreferences, worlds, setWorlds, entities, dictionaries, models,
  refreshEntities, refreshDictionaries, refreshModels,
  isAuthenticated, currentUser: signedInUser, onGuestLike, openImageViewer, initialTab, requestKey: landingKey, openListing, onListingOpened, listing: controlledListing,
  onListingChange, onListingUnavailable, detailsAction, promptLibrary, mascotLibrary,
  events = [], onOpenEvent, openLikersOnMount = false, openManageAddonsOnMount = false,
}: CommunityCreationsBrowserProps) => {
  const { t } = useTranslation('shared');
  const currentUser = useDevReviewViewer(signedInUser);
  const devModerationOpen = useDevModerationOpen();
  const requestKey = useRequestKey(landingKey);
  // Stated here rather than in an effect, because the catalog request below goes out in an effect of
  // its own: a shell that sends its guests to sign-in is not an Install and must name none.
  setShellOffersGuestLikes(capabilities.guestLikes);

  // The header's title element, which differs per shell (see PageHeading).
  const Heading = presentation === 'dialog' ? DialogTitle : PageHeading;
  // Catalog fetch/cache/sync (loads on open, refreshes in the background).
  // The same identity the catalog cache tag is stored under: a guest's hearts are their Install's.
  const catalogReader = readerKey(isAuthenticated, currentUser?.id ?? AuthService.token);
  const {
    remoteWorlds, setRemoteWorlds, isLoadingRemoteWorlds, isSyncingCatalog, catalogSettled, loadCatalog,
    resyncCatalog, anonymousLikes, setAnonymousLikes,
  } = useCatalogSync(open, catalogReader);
  const [remoteWorldToDelete, setRemoteWorldToDelete] = useState<string | null>(null);
  // Set once someone else's item has been deleted, offering to tell its author why. The takedown itself
  // has already landed — declining leaves it removed and simply unexplained, as suspending does.
  const [takedown, setTakedown] = useState<TakedownTarget | null>(null);
  const [notifyAuthor, setNotifyAuthor] = useState<TakedownTarget | null>(null);
  // The listing an admin is about to quarantine, and the one whose author is about to be written to.
  const [quarantining, setQuarantining] = useState<WorldRecord | null>(null);
  const [isQuarantiningNow, setIsQuarantiningNow] = useState(false);
  const [quarantineNotice, setQuarantineNotice] = useState<QuarantineTarget | null>(null);
  // The staff Show choice: all listings, only quarantined ones, or only ones with a Likes Marker. The whole
  // catalog is already in memory, so each is a filter over it rather than another request.
  const [moderationView, setModerationView] = useState<ModerationView>('all');
  // The listing whose likes audit a Likes Marker opened.
  const [auditing, setAuditing] = useState<WorldRecord | null>(null);
  // Staff only: off shows the browser as players see it.
  const [showPending, setShowPending] = usePersistentState(SHOW_PENDING_KEY, true, boolCodec);
  // The published world whose add-on offers the author is reviewing.
  const [managingAddons, setManagingAddons] = useState<ListingRef | null>(null);
  const [selectedRemoteWorld, setSelectedRemoteWorld] = useState<WorldRecord | null>(null);
  const [showRemoteWorldDetailsModal, setShowRemoteWorldDetailsModal] = useState(false);
  // Offer to downscale oversized images right after a world is downloaded/overwritten.
  const { promptWorld, promptEntity, dialog: downscaleDialog } = useDownscalePrompt();
  // Download flow: per-world progress, the copy-vs-overwrite decision state, and the fetch/store handlers.
  const {
    downloadProgress, contextualAction, setContextualAction,
    overwriteSelectedId, setOverwriteSelectedId, showOverwriteSelect, setShowOverwriteSelect,
    localCopiesBySource, overwriteCopiesForWorld, downloadStateForWorld,
    handleContextualDownload, handleChooseOverwrite, handleConfirmOverwrite, handleDownloadWorld,
    pendingDownload, retryDownload, dismissPendingDownload,
    worldUpdateReview, applyWorldUpdate, cancelWorldUpdate,
  } = useDownloadCoordinator(worlds, setWorlds, (_id, data, onProgress) =>
    promptWorld(data, (done, total) => onProgress(total > 0 ? done / total : 0)));

  // Hold the failure report through the dialog's fade-out, as the copy-vs-overwrite decision does.
  const shownPending = useClosingSnapshot(!!pendingDownload, pendingDownload);

  // Same, for the update review: its rows and the copy's name outlive the state that closes it.
  const shownUpdateReview = useClosingSnapshot(!!worldUpdateReview, worldUpdateReview);

  // Hold the copy-vs-overwrite decision's content while its dialogs fade out (contextualAction nulls on close,
  // which would otherwise flip the title/description to the other mode's text for a frame or two).
  const shownAction = useClosingSnapshot(!!contextualAction, contextualAction);

  const [communityBrowserModalCollapsed, setCommunityBrowserModalCollapsed] = usePersistentState(
    COMMUNITY_BROWSER_MODAL_COLLAPSED_KEY, false, boolCodec,
  );
  const toggleCommunityBrowserModalCollapsed = () => setCommunityBrowserModalCollapsed((prev) => !prev);

  // Which tab is being browsed. The catalog holds every kind; the pipeline below scopes to this one.
  // Contest is a fourth tab rather than a fourth kind — a narrowing of the worlds already in hand.
  const [browseTab, setBrowseTab] = useState<BrowseTab>(initialTab ?? 'world');

  // Entities, dictionaries, and models download into their own libraries, one copy per listing. Worlds
  // keep the coordinator's multi-copy flow (see useLibraryDownload for why the two differ).
  const entityDownload = useLibraryDownload<Entity>({
    kind: 'entity',
    records: entities,
    store: async (id, entity, link) => {
      await EntityStorageService.storeEntity({ id, name: entity.name, data: entity, ...link });
    },
    refresh: refreshEntities,
    // Offer to shrink oversized portraits before they land, as worlds do for their images.
    onFetched: (entity) => promptEntity(entity),
  });

  const dictionaryDownload = useLibraryDownload<Dictionary>({
    kind: 'dictionary',
    records: dictionaries,
    store: async (id, book, link) => {
      await DictionaryStorageService.storeDictionary({ id, name: book.name, data: book, ...link });
    },
    refresh: refreshDictionaries,
  });

  const modelDownload = useLibraryDownload<AvatarListingContent>({
    kind: 'model',
    records: models,
    // The content carries no name of its own (just `{ vrm, license, hash }`); the file's own embedded
    // title wins, as it does for an uploaded model, else the listing's name stands in for it. No
    // thumbnail is stored either — `ensureThumbnail` backfills one lazily on first view, from these
    // same bytes, exactly as it does for any other legacy or freshly-migrated record.
    store: async (id, content, link, listingName) => {
      const data = await avatarListingToVrmData(content);
      await ModelStorageService.storeModel({ id, name: content.license?.title?.trim() || listingName, data, ...link });
    },
    refresh: refreshModels,
  });
  // Prompt listings download into the preset store, which only the app host can reach.
  const promptDownload = useLibraryDownload<PromptListingContent>(promptLibrary?.target ?? NO_PROMPT_LIBRARY);
  const mascotDownload = useLibraryDownload<MascotListingContent>(mascotLibrary?.target ?? NO_MASCOT_LIBRARY);
  const deviceDownload = useDeviceDownload();

  /**
   * The library that stores a downloaded listing of this kind, or null for a kind with none yet.
   *
   * Named per kind rather than defaulted, so a kind the catalog gains before its library does offers no
   * download at all — falling through to another kind's library would hand a listing's content to an
   * importer written for a different shape.
   */
  const downloadFor = (kind: CatalogKind) => (
    kind === 'entity' ? entityDownload : kind === 'dictionary' ? dictionaryDownload : kind === 'model' ? modelDownload
      : kind === 'prompt' && promptLibrary ? promptDownload : kind === 'mascot' && mascotLibrary ? mascotDownload : null
  );

  /**
   * The none/refresh/update state for any listing, from whichever library holds that kind.
   *
   * Memoized on the three copy maps: the browse pipeline sorts by it, so an identity that changed every
   * render would re-sort the whole catalog every time.
   */
  const downloadStateForRecord = useCallback((record: WorldRecord): DownloadState => {
    const kind = kindOf(record);
    if (kind === 'world') return downloadStateForWorld(record);
    // A kind with no library holds no copy, so it is never downloaded and never out of date.
    return downloadFor(kind)?.downloadStateFor(record) ?? 'none';
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the copy maps are what downloadFor reads
  }, [localCopiesBySource, entityDownload.copyBySource, dictionaryDownload.copyBySource, modelDownload.copyBySource, promptDownload.copyBySource, mascotDownload.copyBySource]);

  // Every in-flight bar, keyed by listing id — unique across kinds, so the four sources merge cleanly.
  const allDownloadProgress = {
    ...downloadProgress,
    ...entityDownload.downloadProgress,
    ...dictionaryDownload.downloadProgress,
    ...modelDownload.downloadProgress,
    ...promptDownload.downloadProgress,
    ...mascotDownload.downloadProgress,
    ...deviceDownload.downloadProgress,
  };

  // `plan` carries the add-on selection the details window made. A card has no review on it, so its
  // download takes the world and everything it requires and nothing else.
  const handleCardDownload = (record: WorldRecord, state: DownloadState, plan?: DownloadPlan) => {
    const kind = kindOf(record);
    if (kind === 'world') {
      handleContextualDownload(record, state, plan ?? { addons: [] });
      return;
    }
    downloadFor(kind)?.startDownload(record);
  };

  // Filters and sort count only the updates this app can take. The website takes files, so it counts all.
  const offeredStateForRecord = useCallback((record: WorldRecord): DownloadState => offeredState(
    downloadStateForRecord(record), capabilities.localLibrary ? listingNeed(record) : undefined,
  ), [downloadStateForRecord, capabilities.localLibrary]);

  /** Use This Preset for a prompt listing whose preset is downloaded; null for anything else. */
  const presetUseFor = (record: WorldRecord | null) => {
    const copy = record && promptLibrary && kindOf(record) === 'prompt' ? promptDownload.copyFor(record) : undefined;
    if (!copy || !promptLibrary) return null;
    return { active: promptLibrary.activeId === copy.id, onUse: () => promptLibrary.select(copy.id) };
  };

  /** Whether a listing of this kind can be saved into a local library at all. */
  const savesLocally = (record: WorldRecord) => kindOf(record) === 'world' || downloadFor(kindOf(record)) !== null;

  // Browse pipeline: search/author/tag/sort filters, hide preferences, and responsive pagination.
  // Moderation controls are offered to any staff account; the server narrows it per listing.
  const viewerIsStaff = isStaff(currentUser);

  // Narrowed before paging, not after: filtering the page in hand would leave the pager counting pages
  // that are mostly empty. The catalog is one request that already carries every quarantined listing this
  // account may see, so this is a filter over it rather than another fetch — the same as search and tags.
  // One view at a time. The contest tab has no Quarantined view, so it reads the stored pick as All Listings.
  const staffView: ModerationView = browseTab === 'contest' && moderationView === 'quarantined' ? 'all' : moderationView;
  const quarantinedOnly = staffView === 'quarantined';
  const flaggedOnly = staffView === 'flaggedLikes';
  const catalogForKinds = quarantinedOnly ? remoteWorlds.filter(isQuarantined)
    : flaggedOnly ? remoteWorlds.filter(isLikesMarked)
    : remoteWorlds;
  const quarantinedCount = remoteWorlds.filter(isQuarantined).length;

  // Contests: the one running now and the archives behind it. The tab appears while there is either.
  const { contests, loaded: contestsLoaded } = useContests(open);
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null);
  // The newest contest is the default — the running one when there is one, since that is how they sort.
  const shownContest = contests.find((c) => c.id === selectedContestId) ?? contests[0] ?? null;

  // On the contest's own tab its banner card is the one card with nowhere to send anyone: its action goes
  // where the reader already is. Announcements are untouched — they are unrelated news, and hiding the
  // contest must not take them down with it.
  const bannerEvents = useMemo(
    () => (browseTab === 'contest' ? events.filter((event) => !isContestEvent(event)) : events),
    [browseTab, events],
  );

  const banners = useEventBanners(bannerEvents);

  // The banner here drives this browser's own tab rather than asking the host to re-open it: the host's
  // request is already set to the contest by the time the second click lands, so re-sending it is a
  // no-op React bails on and the button dies. Anything that isn't a contest still goes back to the host.
  const openEventFromBanner = useCallback((event: ServerEvent) => {
    if (isContestEvent(event)) setBrowseTab('contest');
    else onOpenEvent?.(event);
  }, [onOpenEvent]);

  const closeDetails = useCallback(() => {
    setShowRemoteWorldDetailsModal(false);
    if (controlledListing !== undefined) {
      setSelectedRemoteWorld(null);
      onListingChange?.(null);
    }
  }, [controlledListing, onListingChange]);

  // A place chip opens the contest it names, on the card or over the details view.
  const openContest = useCallback((contestId: string) => {
    setSelectedContestId(contestId);
    setBrowseTab('contest');
    closeDetails();
  }, [closeDetails]);

  // A fresh shuffle seed each time the browser opens, so contest entries are re-ordered per visit until
  // results are announced, but hold still while the reader is looking at them. The archive picked last time is dropped at the same moment:
  // the running contest is what a visit opens on, not whichever old one was last read.
  const [shuffleSeed, setShuffleSeed] = useState(() => Math.random());
  useEffect(() => {
    if (!open) return;
    setShuffleSeed(Math.random());
    setSelectedContestId(null);
  }, [open]);

  // The browser is mounted for the app's lifetime, so the tab it was asked to open on is applied each
  // time it opens rather than only at mount — otherwise the second click on an event banner lands on
  // whichever tab the last visit was left on.
  useEffect(() => {
    if (open && initialTab) setBrowseTab(initialTab);
  }, [open, initialTab, requestKey]);

  // A contest that ends up not being browsable — the read failed, or the router aimed here on a server
  // with no contests — leaves the reader on a tab with no trigger. Send them back to the catalog.
  useEffect(() => {
    if (browseTab === 'contest' && open && contestsLoaded && contests.length === 0) setBrowseTab('world');
  }, [browseTab, open, contestsLoaded, contests.length]);

  const contestOrder = useCallback(
    (list: WorldRecord[]) => orderContestEntries(list, shownContest, shuffleSeed),
    [shownContest, shuffleSeed],
  );

  // Withdrawing clears the flag on the server; the catalog in hand and its cache are corrected to match,
  // so the entry leaves the grid at once and stays gone across a reopen. Re-fetching instead would seed
  // the grid from the stale cache first, flashing the entry back in before the reply landed.
  // Read through a ref rather than captured: a like or a download can land while the withdrawal is in
  // flight, and a snapshot taken when the button was pressed would undo it.
  const remoteWorldsRef = useRef(remoteWorlds);
  remoteWorldsRef.current = remoteWorlds;

  const withdrawal = useContestWithdrawal(useCallback((listingId: string) => {
    const released = remoteWorldsRef.current.map((record) => (
      String(record._id || record.id) === listingId
        ? { ...record, contest_event_id: null, contestEventId: null, likesPrivate: undefined }
        : record
    ));
    setRemoteWorlds(released);
    void replaceCatalog(released as CatalogWorld[]);
  }, [setRemoteWorlds]));

  // Contest entries are worlds, so the contest tab keeps the stacked grid.
  const gridLayout: CardLayout = browseTab === 'contest' ? 'stacked' : cardLayoutFor(thumbAspectFor(browseTab));

  const contestEntries = browseTab === 'contest' ? entriesOf(remoteWorlds, shownContest?.id) : [];
  const catalogInView = browseTab === 'contest'
    ? flaggedOnly ? contestEntries.filter(isLikesMarked) : contestEntries
    : catalogForKinds;

  // Staff review from the catalog tabs only; the contest tab and the Quarantined view keep every row in place.
  const reviewsHere = capabilities.moderation && viewerIsStaff && browseTab !== 'contest' && !quarantinedOnly;
  const reviewPinning: ReviewPinning = !reviewsHere ? 'none' : showPending ? 'pin' : 'playerView';

  const {
    searchQuery, applySearchInput, authorFilter, setAuthorFilter, tagFilter, setTagFilter,
    tagMode, setTagMode, modelFilter, setModelFilter, statusFilter, toggleStatus, clearFilters, activeFilterCount,
    sortField, setSortField, sortOrder, setSortOrder,
    sortUpdatesFirst, setSortUpdatesFirst, showHiddenGems, setShowHiddenGems, currentPage, setCurrentPage, pageSize,
    hiddenWorldIds, hiddenTags, hiddenAuthors,
    hideRemoteWorld, hideRemoteTag, hideRemoteAuthor,
    setHiddenTagsList, setHiddenAuthorsList,
    resetHiddenWorlds, unhideWorld, hiddenWorldName,
    allAuthors, allTags, allModels, filteredRemoteWorlds, totalPages, pagedRemoteWorlds, pinnedRemoteWorlds, hiddenGemIds,
  } = useCommunityBrowserFilters(
    catalogInView, offeredStateForRecord, open, {
      tab: browseTab,
      viewerId: currentUser?.id ? String(currentUser.id) : undefined,
      order: browseTab === 'contest' ? contestOrder : undefined,
      preferences: filterPreferences,
      review: reviewPinning,
    },
  );

  // One read for the whole page's stored thumbnails, so a page of seen cards paints together rather
  // than opening a database read per card.
  useThumbnailPreload([...pinnedRemoteWorlds, ...pagedRemoteWorlds].filter((w) => kindHasThumbnail(kindOf(w)) && !showsMorphArt(w)).map((w) => ({
    file: w.thumbnail_file as string | null | undefined,
    updatedAt: w.updated_at as string | null | undefined,
  })));

  // The first cards of an open render in a transition, so the window paints first and scroll, search,
  // and close stay responsive. Closed reads as no rows: a reopen then commits the shell before the
  // grid. Once cards are up, updates such as a like press render at once.
  const gridRows = open ? pagedRemoteWorlds : NO_ROWS;
  const lagRows = useDeferredValue(gridRows);
  const gridSettled = useRef(false);
  const deferredRows = gridSettled.current ? gridRows : lagRows;
  const gridPending = deferredRows !== gridRows;
  // Skeleton cards stand in until the first rows have rendered; the pager waits with them.
  const gridLoading = isLoadingRemoteWorlds || (gridPending && deferredRows.length === 0);
  useEffect(() => {
    if (!open) gridSettled.current = false;
    else if (!gridPending && gridRows.length > 0) gridSettled.current = true;
  }, [open, gridPending, gridRows]);

  /** Whether anything is narrowing the grid — what tells an empty result from an empty catalog. */
  const anyFilterApplied = Boolean(searchQuery) || activeFilterCount > 0;

  // One popover for the staff view options. A zero count disables an option (unless it is on, so it can be
  // switched off); a tab it does not suit hides it.
  const moderationHere = capabilities.moderation && viewerIsStaff;
  const staffHere = moderationHere && browseTab !== 'contest';
  // Counted over what the tab shows: the contest's entries there, the whole catalog elsewhere.
  const flaggedCount = (browseTab === 'contest' ? contestEntries : remoteWorlds).filter(isLikesMarked).length;
  const moderationChoices: ModerationChoice[] = [
    {
      value: 'all',
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): moderation view
      label: 'All Listings',
      applies: moderationHere,
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): moderation view
      help: 'Show every listing',
    },
    {
      value: 'quarantined',
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): moderation view
      label: 'Quarantined',
      icon: ShieldAlert,
      count: quarantinedCount,
      applies: staffHere,
      disabled: quarantinedCount === 0 && !quarantinedOnly,
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): moderation view
      help: 'Show only quarantined listings',
    },
    {
      value: 'flaggedLikes',
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): moderation view
      label: 'Flagged Likes',
      icon: Flag,
      count: flaggedCount,
      applies: moderationHere,
      disabled: flaggedCount === 0 && !flaggedOnly,
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): moderation view
      help: 'Show only listings marked for a burst or many flagged likes',
    },
  ];
  const moderationControl = (
    <ModerationMenu
      choices={moderationChoices}
      view={staffView}
      onViewChange={(next) => { setModerationView(next); setCurrentPage(1); }}
      pin={{
        applies: staffHere,
        checked: showPending,
        disabled: quarantinedOnly,
        // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): review pin option
        help: 'Show listings that wait for review above the other results',
        onChange: setShowPending,
      }}
      defaultOpen={devModerationOpen}
    />
  );

  // On mobile the sort/filter controls collapse behind a "Filters" toggle; on desktop they stay inline.
  const isMobile = useIsMobile();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState(false);

  // The card that anchors the like tutorial: the first one on the page whose heart is a control rather
  // than a count. Your own listings can't be liked, and a signed-out reader can't like anything.
  const likeAnchor = isAuthenticated
    ? pagedRemoteWorlds.find((w) => !(
      w.author && currentUser && (w.author.id === currentUser.id || w.author.username === currentUser.username)
    ))
    : undefined;
  const likeAnchorId = likeAnchor ? likeAnchor._id || likeAnchor.id : undefined;

  // Explanations wait for the thing they explain: the like heart until a likeable card is on screen.
  const { active: tutorial, nav: tutorialNav, dismiss } = useTutorial('community', {
    active: open,
    held: likeAnchorId ? undefined : ['community-like'],
  });
  /** Using a control counts as reading its explanation, exactly as the button does. */
  const dismissIfShowing = (id: string) => { if (tutorial?.id === id) dismiss(id); };

  // On mobile the filter bar and the Hidden panel both live behind the Filters toggle, so that button
  // anchors both of their explanations.
  const filtersToggleTutorial = isMobile
    && (tutorial?.id === 'community-filters' || tutorial?.id === 'community-hidden') ? tutorial : null;
  const filterBarTutorial = !isMobile && tutorial?.id === 'community-filters' ? tutorial : null;
  const hiddenTutorial = !isMobile && tutorial?.id === 'community-hidden' ? tutorial : null;

  // Numbered page links with first/last anchors + ellipsis (matches the in-game transcript pager).

  const handleRemoteWorldDelete = async (worldId: string) => {
    // Every kind is served by the /worlds route; only the wording differs, so name it from the record.
    const record = remoteWorlds.find((w) => (w._id || w.id) === worldId) ?? {};
    const copy = kindCopy(kindOf(record));
    try {
      const response = await fetch(`${API_BASE_URL}/worlds/${worldId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${AuthService.token}`
        }
      });

      if (!response.ok) throw await responseError(response, copy.deleteFailed, ['message']);

      setRemoteWorlds(prev => prev.filter(w => (w._id || w.id) !== worldId));
      setRemoteWorldToDelete(null);
      toast.success(copy.deleted);

      // Someone else's work: offer to tell them why it went. Their own needs no explanation.
      setTakedown(takedownTargetFor(record, currentUser?.id));
    } catch (error) {
      console.error('Error deleting remote item:', error);
      toastError(error, copy.deleteFailed);
    }
  };

  const handleQuarantine = async (days: number) => {
    if (!quarantining) return;
    const worldId = String(quarantining._id || quarantining.id);
    const noun = KIND_LABELS[kindOf(quarantining)].one;

    setIsQuarantiningNow(true);
    try {
      const state = await WorldStorageService.quarantineRemoteWorld(worldId, days);
      // Patched in place rather than re-synced: the catalog is one big request, and re-fetching it to
      // learn one field would blank the grid the admin is working in.
      const updated = {
        ...quarantining,
        quarantined_at: state.quarantinedAt,
        quarantine_expires_at: state.quarantineExpiresAt,
        quarantine_extended: state.quarantineExtended ? 1 : 0,
      };
      setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId ? updated : w)));
      setQuarantining(null);
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): quarantine toast
      toast.success(`${noun} quarantined`);

      // Someone else's work: they are owed an explanation of what to fix, and by when.
      setQuarantineNotice(quarantineTargetFor(updated, currentUser?.id));
    } catch (error) {
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): quarantine toast
      toastError(error, `Failed to quarantine the ${noun.toLowerCase()}`);
    } finally {
      setIsQuarantiningNow(false);
    }
  };

  /**
   * Show one listing's like state on every copy of its record.
   *
   * The grid and the open details window each hold their own, so both are patched or the two contradict
   * each other about the same heart. Patched in place rather than re-synced, like a quarantine: the
   * catalog arrives as one big request, and refetching it to learn one number would blank the grid — and
   * re-sort it under the pointer when the reader is sorting by likes.
   */
  const showLikeState = (worldId: string, state: LikeState) => {
    // Every field is written, absent ones included, so a flag the new state drops does not linger.
    const patch = likeStateOf(state);
    setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId ? { ...w, ...patch } : w)));
    setSelectedRemoteWorld((prev) => (prev && (prev._id || prev.id) === worldId ? { ...prev, ...patch } : prev));
  };

  /**
   * Record a like, from an account or from this copy of the app.
   *
   * The session picks the route: an account has one of its own, and a guest's like is addressed by the
   * Install instead. The heart moves first and the count follows the server's answer, so the press reads
   * as done while the request is still in the air. A hidden count gets no guessed number.
   *
   * A refusal puts the heart back. What is said about it depends on the code — see `refusalAnswer`.
   */
  const handleLike = async (world: WorldRecord, liked: boolean) => {
    dismissIfShowing('community-like');
    const worldId = String(world._id || world.id);
    const before = likeStateOf(world);

    showLikeState(worldId, optimisticLikeState(world, liked));

    try {
      const state = isAuthenticated
        ? await WorldStorageService.setRemoteWorldLiked(worldId, liked)
        : await WorldStorageService.setAnonymousWorldLiked(worldId, liked);
      showLikeState(worldId, state);
    } catch (error) {
      showLikeState(worldId, before);
      if (!(error instanceof AnonymousLikeRefused)) throw error;

      switch (refusalAnswer(error.code)) {
        case 'signIn':
          // The operator switched the feature off since this catalog was read. The heart goes back to
          // sending a guest to sign-in, and the next read of the setting agrees.
          setAnonymousLikes(false);
          onGuestLike?.(world);
          return;
        case 'cap':
          toast.info(
            <div className="flex flex-col items-start gap-2">
              <span>{addressCapReached()} {i18n.t(($) => $.shared.community.browser.logInToAddYours)}</span>
              {onGuestLike && (
                <Button size="sm" variant="secondary" onClick={() => onGuestLike(world)}>
                  {i18n.t(($) => $.shared.community.browser.login)}
                </Button>
              )}
            </div>,
          );
          return;
        case 'silent':
          return;
        default:
          throw error;
      }
    }
  };

  /**
   * Take a corrected like count from a staff removal.
   *
   * The same two patches a like makes, minus the reader's own state: removing somebody else's like says
   * nothing about whether this reader liked it.
   */
  const handleLikesChanged = (world: WorldRecord, likes: number) => {
    const worldId = String(world._id || world.id);

    setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId ? { ...w, likes } : w)));
    setSelectedRemoteWorld((prev) => (prev && (prev._id || prev.id) === worldId ? { ...prev, likes } : prev));
  };

  /**
   * Take a Likes Marker read fresh after a staff removal.
   *
   * Patched in place like the count, so the card, the details window and the Flagged Likes count agree
   * without a catalog reload. The reasons come from the server's read, never from arithmetic here.
   */
  const handleMarkerChanged = (world: WorldRecord, reasons: LikesMarkerReason[]) => {
    const worldId = String(world._id || world.id);

    setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId ? { ...w, likes_marker: reasons } : w)));
    setSelectedRemoteWorld((prev) => (prev && (prev._id || prev.id) === worldId ? { ...prev, likes_marker: reasons } : prev));
  };

  const handlePendingUpdateChange = (world: WorldRecord, pending: boolean) => {
    const worldId = String(world._id || world.id);
    const patch = (w: WorldRecord) => ({ ...w, has_pending_update: pending, ...(pending ? {} : { pending_update: null }) });

    setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId ? patch(w) : w)));
    setSelectedRemoteWorld((prev) => (prev && (prev._id || prev.id) === worldId ? patch(prev) : prev));
  };

  const handleRelease = async (world: WorldRecord) => {
    const worldId = String(world._id || world.id);
    const noun = KIND_LABELS[kindOf(world)].one;

    try {
      await WorldStorageService.releaseRemoteWorld(worldId);
      setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId
        ? { ...w, quarantined_at: null, quarantine_expires_at: null, quarantine_extended: 0 }
        : w)));
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): release toast
      toast.success(`${noun} released`);
    } catch (error) {
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): release toast
      toastError(error, `Failed to release the ${noun.toLowerCase()}`);
    }
  };

  // Patched in place on both copies, like a quarantine: the grid re-sorts from the patched row, so the
  // order changes at once without re-fetching the catalog.
  const pinning = useRef(new Set<string>());
  const handleTogglePin = async (world: WorldRecord) => {
    const worldId = String(world._id || world.id);
    const noun = KIND_LABELS[kindOf(world)].one;
    const pin = !isPinned(world);
    if (pinning.current.has(worldId)) return; // a second press waits for the first answer
    pinning.current.add(worldId);

    try {
      const pinnedAt = await WorldStorageService.setRemoteWorldPinned(worldId, pin);
      const patch = (w: WorldRecord) => ({ ...w, pinned_at: pinnedAt });
      setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId ? patch(w) : w)));
      setSelectedRemoteWorld((prev) => (prev && (prev._id || prev.id) === worldId ? patch(prev) : prev));
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): pin toast
      toast.success(`${noun} ${pin ? 'pinned' : 'unpinned'}`);
    } catch (error) {
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): pin toast
      toastError(error, `Failed to ${pin ? 'pin' : 'unpin'} the ${noun.toLowerCase()}`);
    } finally {
      pinning.current.delete(worldId);
    }
  };

  const mounted = useMountedRef();
  const markingSupporterOnly = useRef(new Set<string>());
  // Opening a listing to all makes its clean files public, and a copy taken then can't be taken back.
  const [openingToAll, setOpeningToAll] = useState<WorldRecord | null>(null);
  // The listing whose end date an admin is editing, and whether the change is on its way.
  const [editingEnd, setEditingEnd] = useState<WorldRecord | null>(null);
  const [savingEnd, setSavingEnd] = useState(false);
  // Resolves to the server's refusal, which the dialog shows, or null once the schedule is saved.
  const saveSupporterSchedule = async (world: WorldRecord, schedule: SupporterScheduleSave): Promise<string | null> => {
    const worldId = String(world._id || world.id);
    const noun = KIND_LABELS[kindOf(world)].one;
    setSavingEnd(true);
    try {
      const held = await WorldStorageService.setRemoteWorldSupporterSchedule(worldId, schedule);
      if (!mounted.current) return null;
      const patch = (w: WorldRecord) => ({ ...w, supporter_until: held.until ?? undefined, supporterSchedule: held.schedule });
      setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId ? patch(w) : w)));
      setSelectedRemoteWorld((prev) => (prev && (prev._id || prev.id) === worldId ? patch(prev) : prev));
      setEditingEnd(null);
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter schedule toast
      toast.success(held.until ? `${noun} opens to everyone on ${formatSupporterDate(new Date(held.until))}` : `${noun} has no end date`);

      return null;
    } catch (error) {
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter schedule error
      return describeError(error, `Failed to change the schedule of the ${noun.toLowerCase()}`).message;
    } finally {
      if (mounted.current) setSavingEnd(false);
    }
  };
  const handleToggleSupporterOnly = (world: WorldRecord) => {
    if (isSupporterOnly(world)) setOpeningToAll(world);
    else void applySupporterOnly(world);
  };
  const applySupporterOnly = async (world: WorldRecord) => {
    const worldId = String(world._id || world.id);
    const noun = KIND_LABELS[kindOf(world)].one;
    if (markingSupporterOnly.current.has(worldId)) return;
    markingSupporterOnly.current.add(worldId);

    try {
      const held = await WorldStorageService.setRemoteWorldSupporterOnly(worldId, !isSupporterOnly(world));
      const patch = (w: WorldRecord) => ({ ...w, supporter_only: held });
      setRemoteWorlds((prev) => prev.map((w) => ((w._id || w.id) === worldId ? patch(w) : w)));
      setSelectedRemoteWorld((prev) => (prev && (prev._id || prev.id) === worldId ? patch(prev) : prev));
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only toast
      toast.success(`${noun} ${held ? 'limited to Supporters' : 'open to everyone'}`);
    } catch (error) {
      // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only toast
      toastError(error, `Failed to change who can download the ${noun.toLowerCase()}`);
    } finally {
      markingSupporterOnly.current.delete(worldId);
    }
  };

  // A decision patches the row at once, so the card moves now; the re-sync then takes the server's rows.
  // Stable, so a decision that settles after a close reads the current `open`.
  const onReviewOutcome = useStableCallback((subject: ReviewSubject, outcome: ReviewOutcome, rejection?: ReviewRejection) => {
    const isSubject = (w: WorldRecord) => listingIdOf(w) === subject.id;
    if (outcome === 'dropped') {
      // Its real state is unknown here; the re-sync brings it back where it belongs.
      setRemoteWorlds((prev) => prev.filter((w) => !isSubject(w)));
    } else if (outcome !== 'kept') {
      const patch = (w: WorldRecord) => decidedRow(w, subject, outcome, rejection);
      setRemoteWorlds((prev) => prev.map((w) => (isSubject(w) ? patch(w) : w)));
      setSelectedRemoteWorld((prev) => (prev && isSubject(prev) ? patch(prev) : prev));
    }
    // Closed, the next open asks anyway, and it must settle for itself.
    if (open) void resyncCatalog();
  });
  const review = useReviewDecision({ viewer: currentUser, onOutcome: onReviewOutcome });
  const approveCard = useStableCallback((world: WorldRecord) => { void review.approve(reviewSubjectOf(world)); });
  const rejectCard = useStableCallback((world: WorldRecord) => review.startReject(reviewSubjectOf(world)));

  // Handle viewing remote world details
  const handleViewRemoteWorldDetails = (world: WorldRecord) => {
    setSelectedRemoteWorld(world);
    setShowRemoteWorldDetailsModal(true);
    onListingChange?.({ id: String(world._id || world.id), kind: kindOf(world) });
  };

  /**
   * Follow a listing named by the one on screen — the worlds a component is offered for.
   *
   * Resolved out of the catalog in hand, like every other way into the details window. A listing that is
   * not there is said so rather than swapped in blank: the section that named it was drawn from the
   * server's answer, which can be older than this catalog.
   */
  const handleOpenNamedListing = (named: CommunityListing) => {
    const found = remoteWorlds.find((w) => listingId(w) === named.id && kindOf(w) === named.kind);
    if (!found) {
      toast.info(i18n.t(($) => $.shared.community.browser.noLongerListed));
      return;
    }
    setBrowseTab(kindOf(found));
    handleViewRemoteWorldDetails(found);
  };

  // What a controlled surface last pointed at, so the effect below can tell a move apart from a repeat.
  const lastControlledKey = useRef(controlledKey(controlledListing));

  // A listing named from outside — a notification feed row. The catalog is one request for every kind, so
  // there is nothing to fetch: switch to its tab and open it once the catalog is in hand. The list at
  // arrival may be last visit's snapshot (or still empty), so a lookup miss only counts once a refresh
  // has settled during this open; until then the request is held rather than misreported as deleted.
  useEffect(() => {
    if (!open) {
      // Closed while still waiting: drop the request rather than popping its modal on a later visit.
      if (openListing) onListingOpened?.();
      return;
    }
    const requestedListing = controlledListing === undefined ? openListing : controlledListing;
    // Only a move to no-listing closes the details. A controller that is still on none says so on every
    // render, and a card click opens the details a render before its router reports the new path — so
    // reading the value rather than the move would close what the click just opened.
    const controlledMoved = controlledKey(controlledListing) !== lastControlledKey.current;
    lastControlledKey.current = controlledKey(controlledListing);
    if (!requestedListing) {
      if (controlledListing === null && controlledMoved) {
        setSelectedRemoteWorld(null);
        setShowRemoteWorldDetailsModal(false);
      }
      return;
    }

    const found = remoteWorlds.find((w) =>
      (w._id || w.id) === requestedListing.id && kindOf(w) === requestedListing.kind);
    if (found) {
      setBrowseTab(kindOf(found));
      // Set directly rather than through the click handler, which is rebuilt every render and would
      // make this effect chase its own identity.
      setSelectedRemoteWorld(found);
      setShowRemoteWorldDetailsModal(true);
      onListingChange?.({ id: String(found._id || found.id), kind: kindOf(found) });
    } else if (!catalogSettled) {
      return;
    } else {
      // Deleted or quarantined between the feed being read and the row being clicked.
      toast.info(i18n.t(($) => $.shared.community.browser.noLongerListed));
      if (controlledListing) onListingUnavailable?.(controlledListing);
    }

    onListingOpened?.();
  }, [open, openListing, controlledListing, catalogSettled, remoteWorlds, onListingOpened, onListingChange, onListingUnavailable]);

  // DEV: `#dev?modal=likers` lands on the likers list of whichever listing the catalog puts first, the
  // same way `modal=modelDetails` opens the library's first model. Does nothing on an empty catalog.
  useEffect(() => {
    if (!import.meta.env.DEV || !open || !openLikersOnMount) return;
    const first = remoteWorlds[0];
    if (!first || selectedRemoteWorld) return;

    setSelectedRemoteWorld(first);
    setShowRemoteWorldDetailsModal(true);
  }, [open, openLikersOnMount, remoteWorlds, selectedRemoteWorld]);

  // DEV: `#dev?modal=manageAddons` raises the review over the first world the catalog holds. The dialog
  // reads a real listing's offers, so it has nothing to draw without one.
  useEffect(() => {
    if (!import.meta.env.DEV || !open || !openManageAddonsOnMount || managingAddons) return;
    const first = remoteWorlds.find((row) => kindOf(row) === 'world');
    if (!first) return;

    setManagingAddons(listingRef(first));
  }, [open, openManageAddonsOnMount, remoteWorlds, managingAddons]);

  // Section switcher: a rail on landscape, the Sections bar on portrait. Rows come from the kinds list; Contest
  // is appended rather than generated (see browseTabs.ts), only while one exists to browse.
  const kindSections: SwitcherSection[] = CATALOG_KINDS.map((kind) => ({
    key: kind,
    label: BROWSE_TAB_LABELS[kind].many,
    icon: KIND_TAB_ICONS[kind],
  }));
  const sections: SwitcherSection[] = contests.length > 0
    ? [...kindSections, { key: 'contest', label: t(($) => $.shared.community.browser.contestSection), icon: Trophy }]
    : kindSections;

  // Landscape: the Nav Rail beside the results, below the header.
  const sectionTabs = (includes: (key: BrowseTab) => boolean) =>
    sections.filter((s) => includes(s.key)).map(({ key, label, icon }) => ({ value: key, label, icon }));
  const railGroups: NavRailGroup[] = [
    { id: 'kinds', tabs: sectionTabs((key) => key !== 'prompt' && key !== 'contest') },
    { id: 'presets', tabs: sectionTabs((key) => key === 'prompt') },
    { id: 'contest', tabs: sectionTabs((key) => key === 'contest') },
  ];
  // The explanation points at the tab list, not the rail: the rail is as tall as the results, and an arrow
  // can't aim at the middle of a column that is mostly empty.
  const [railTabs, setRailTabs] = useState<HTMLElement | null>(null);
  const findRailTabs = useCallback((column: HTMLDivElement | null) => {
    setRailTabs(column?.querySelector<HTMLElement>('[role="tablist"]') ?? null);
  }, []);
  const landscapeRail = (
    <div ref={findRailTabs}className="flex shrink-0" onPointerDownCapture={() => dismissIfShowing('community-kind-tabs')}>
      <NavRail label={t(($) => $.shared.community.browser.sections)} groups={railGroups} value={browseTab} storageKey={COMMUNITY_NAV_RAIL_KEY} />
      <TutorialPopover
        entry={tutorial?.id === 'community-kind-tabs' && railTabs ? tutorial : null}
        nav={tutorialNav}
        anchor={railTabs}
        side="right"
        align="start"
      />
    </div>
  );

  // Portrait: the Sections bar under the header, fed the rail's groups so both draw the same splits.
  const portraitSections = (
    <TutorialPopover
      entry={tutorial?.id === 'community-kind-tabs' ? tutorial : null}
      nav={tutorialNav}
      align="start"
    >
    <div className="shrink-0" onPointerDownCapture={() => dismissIfShowing('community-kind-tabs')}>
      <EditorSectionsBar
        groups={railGroups}
        label={t(($) => $.shared.community.browser.sections)}
        bodyId="community-sections"
        value={browseTab}
        open={sectionsOpen}
        onOpenChange={setSectionsOpen}
      />
    </div>
    </TutorialPopover>
  );

  const searchControl = (
    <TutorialPopover
      entry={tutorial?.id === 'community-search-prefixes' ? tutorial : null}
      nav={tutorialNav}
      align="start"
    >
    {/* `author:`/`tag:`/`status:`/`model:` typed here become filter chips — see the hook's applySearchInput.
        Enter finishes the token under the cursor, a space finishes it as you keep typing. The X clears the
        typed text only; the chips stay. */}
    <SearchField
      // The prefix hint is desktop-only: on mobile it outruns the field and hides the word "Search".
      placeholder={isMobile ? tabCopy(browseTab).search : tabCopy(browseTab).searchPrefixes}
      className="flex-grow min-w-[200px]"
      value={searchQuery}
      onChange={(next) => { dismissIfShowing('community-search-prefixes'); applySearchInput(next); }}
      onClear={() => applySearchInput('')}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          applySearchInput(e.currentTarget.value, true);
        }
      }}
    />
    </TutorialPopover>
  );

  const refreshControl = (
    <Tip tip={t(($) => $.shared.community.browser.refresh)}>
      <Button
        variant="outline"
        size="icon"
        className="h-9 w-9 shrink-0"
        disabled={isSyncingCatalog}
        onClick={() => loadCatalog(true)}
      >
        {/* Reversed spin: animate-spin turns clockwise, but this glyph's arrow points counterclockwise. */}
        <RotateCcw className={`h-4 w-4 ${isSyncingCatalog ? 'animate-spin [animation-direction:reverse]' : ''}`} />
      </Button>
    </Tip>
  );

  // Dismissed banners ride the filter row rather than a row of their own — a full-width row reserved for
  // a chip is most of a row of nothing. They center in the space the filter controls leave. Mobile drops
  // them: that row is already the tabs, the Filters toggle and the quarantine control on a narrow screen.
  const eventChips = isMobile ? null : (
    <EventBannerChips banners={banners} onOpenEvent={openEventFromBanner} />
  );

  // A contest's entries are ordered by the contest, not by the reader: shuffled until results are announced,
  // then by likes. Offering a sort that the grid then overrides would be a control that lies.
  /* eslint-disable i18next/no-literal-string -- sort field ids */
  const sortOptions = [
    { value: 'updated_at', label: t(($) => $.shared.community.browser.sort.updated) },
    { value: 'created_at', label: t(($) => $.shared.community.browser.sort.created) },
    { value: 'downloads', label: t(($) => $.shared.community.browser.sort.downloads) },
    { value: 'likes', label: t(($) => $.shared.community.browser.sort.likes) },
  ];
  /* eslint-enable i18next/no-literal-string */
  const sortControl = browseTab === 'contest' ? null : (
    <div className={cn('flex items-center gap-1', isMobile && 'min-w-0 flex-1')}>
      <Select value={sortField} onValueChange={(v) => { setSortField(v); setCurrentPage(1); }}>
        {/* Mobile shares the row with the tabs, so its trigger takes the space left instead of its widest label. */}
        <SelectTrigger className={cn('h-9', isMobile ? 'min-w-0 flex-1' : 'w-auto min-w-[160px]')}>
          {isMobile ? <SelectValue /> : <SelectSizedValue labels={sortOptions.map((o) => o.label)} />}
        </SelectTrigger>
        <SelectContent>
          {sortOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Tip tip={sortOrder === 'desc' ? t(($) => $.shared.community.browser.sort.descending) : t(($) => $.shared.community.browser.sort.ascending)}>
        <Button
          variant="outline"
          size="icon"
          className="h-9 w-9 shrink-0"
          // eslint-disable-next-line i18next/no-literal-string -- sort order ids
          onClick={() => { setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc')); setCurrentPage(1); }}
        >
          {sortOrder === 'desc' ? <ArrowDownWideNarrow className="h-4 w-4" /> : <ArrowUpNarrowWide className="h-4 w-4" />}
        </Button>
      </Tip>
    </div>
  );

  const hiddenGemsControl = browseTab !== 'world' ? null : (
    <Tip tip={t(($) => $.shared.community.browser.hiddenGemsTip)} labelsChild={false}>
      <label className="flex items-center gap-2 shrink-0 cursor-pointer text-label leading-4 select-none">
        <Checkbox
          checked={showHiddenGems}
          onCheckedChange={(c) => setShowHiddenGems(c === true)}
        />
        {t(($) => $.shared.community.browser.hiddenGems)}
      </label>
    </Tip>
  );

  const hiddenCount = hiddenWorldIds.length + hiddenTags.length + hiddenAuthors.length;
  const hiddenControl = capabilities.hiddenFilters ? (
    // The tutorial wraps the Hidden popover rather than sitting inside it: its own Popover would otherwise
    // become the context the trigger below binds to.
    <TutorialPopover entry={hiddenTutorial} nav={tutorialNav} align="start">
    <span className="inline-flex shrink-0">
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          onPointerDownCapture={() => dismissIfShowing('community-hidden')}
        >
          {hiddenCount > 0 ? t(($) => $.shared.community.browser.hiddenCount, { hidden: hiddenCount }) : t(($) => $.shared.community.browser.hidden)}
        </Button>
      </PopoverTrigger>
      {/* Radix focuses the first thing it finds on open, which here is a field that opens its suggestion
          list on focus — so the panel arrived with its own contents covered. Opening it is a request to
          see what is hidden, not to start typing; focus stays on the trigger and Tab reaches the fields. */}
      <PopoverContent
        portal={false}
        align="start"
        side="bottom"
        className="w-80 space-y-3"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {/* Type to hide tags/authors (autocompletes over the catalog); chips are the hidden items. */}
        <div className="space-y-1">
          <span className="text-meta font-medium text-muted-foreground">{t(($) => $.shared.community.browser.hiddenTags)}</span>
          <TokenAutocomplete values={hiddenTags} onChange={setHiddenTagsList} options={allTags} placeholder={t(($) => $.shared.community.browser.hideTag)} openOnFocus />
        </div>
        <div className="space-y-1">
          <span className="text-meta font-medium text-muted-foreground">{t(($) => $.shared.community.browser.hiddenAuthors)}</span>
          <TokenAutocomplete values={hiddenAuthors} onChange={setHiddenAuthorsList} options={allAuthors} placeholder={t(($) => $.shared.community.browser.hideAuthor)} openOnFocus />
        </div>
        {hiddenWorldIds.length > 0 && (
          <div className="space-y-1">
            <span className="text-meta font-medium text-muted-foreground">{t(($) => $.shared.community.browser.hiddenListings)}</span>
            <ScrollArea className="max-h-48">
              <div className="flex flex-wrap gap-1">
                {hiddenWorldIds.map((id) => (
                  <span key={`w-${id}`} className={cn(CHIP_BASE, "bg-secondary text-secondary-foreground")}>
                    {hiddenWorldName(id)}
                    <button onClick={() => unhideWorld(id)} className="hover:text-destructive" aria-label={t(($) => $.shared.community.browser.unhide, { name: hiddenWorldName(id) })}><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}
        {hiddenCount > 0 && (
          <Button variant="ghost" size="sm" className="h-7 px-2 text-meta" onClick={resetHiddenWorlds}>
            <RotateCcw className="h-3 w-3 mr-1" /> {t(($) => $.shared.community.browser.resetAll)}
          </Button>
        )}
      </PopoverContent>
    </Popover>
    </span>
    </TutorialPopover>
  ) : null;

  const updatesControl = !capabilities.localLibrary || browseTab === 'contest' ? null : (
    <label className="flex items-center gap-2 shrink-0 cursor-pointer text-label leading-4 select-none">
      <Checkbox
        checked={sortUpdatesFirst}
        onCheckedChange={(c) => { setSortUpdatesFirst(c === true); setCurrentPage(1); }}
      />
      {t(($) => $.shared.community.browser.updatesFirst)}
    </label>
  );

  // Stacked so two checkboxes take one control's width at the end of the filter row.
  const trailingToggles = updatesControl || hiddenGemsControl ? (
    <div className="flex flex-col items-start gap-1">
      {updatesControl}
      {hiddenGemsControl}
    </div>
  ) : null;

  // Hidden and updates-first ride along inside the bar: they narrow or reorder the same grid, and a second
  // row for two controls reads as a second, unrelated set of filters.
  // The explanation anchors to the Add Filter control inside the bar, not the bar: the bar spans the
  // row, and a popover can't aim its arrow at the middle of something wider than itself.
  // The same event banner the main menu carries — the two surfaces share no shell, so this is a second
  // instance rather than a moved one. The header's own spacing places it, so the card's margins are dropped.
  const eventBanner = <EventBanner banners={banners} onOpenEvent={openEventFromBanner} className="mx-0 mb-0" />;
  const filterBar = (
    <div onPointerDownCapture={() => dismissIfShowing('community-filters')}>
    <CommunityFilterBar
      addFilterTutorial={filterBarTutorial}
      tutorialNav={tutorialNav}
      authorFilter={authorFilter}
      setAuthorFilter={setAuthorFilter}
      tagFilter={tagFilter}
      setTagFilter={setTagFilter}
      tagMode={tagMode}
      setTagMode={setTagMode}
      statusFilter={statusFilter}
      toggleStatus={toggleStatus}
      clearFilters={clearFilters}
      allAuthors={allAuthors}
      allTags={allTags}
      models={browseTab === 'prompt' ? { filter: modelFilter, setFilter: setModelFilter, options: allModels } : undefined}
      signedIn={isAuthenticated}
      centered={eventChips}
      trailing={trailingToggles}
    >
      {hiddenControl}
    </CommunityFilterBar>
    </div>
  );

  // Cards are memoized, so what they are handed keeps its identity across renders.
  const viewCard = useStableCallback(handleViewRemoteWorldDetails);
  const hideCardWorld = useStableCallback(hideRemoteWorld);
  const hideCardAuthor = useStableCallback(hideRemoteAuthor);
  const hideCardTag = useStableCallback(hideRemoteTag);
  const downloadCard = useStableCallback(handleCardDownload);
  const likeCard = useStableCallback(handleLike);
  const guestLikeCard = useStableCallback((world: WorldRecord) => onGuestLike?.(world));
  const releaseCard = useStableCallback(handleRelease);
  const pinCard = useStableCallback(handleTogglePin);
  const supporterOnlyCard = useStableCallback(handleToggleSupporterOnly);
  const supporterEndCard = useStableCallback((world: WorldRecord) => setEditingEnd(world));
  const withdrawCard = useStableCallback((entry: WorldRecord) => withdrawal.ask({
    id: String(entry._id || entry.id),
    name: String(entry.name ?? t(($) => $.shared.community.browser.thatWorld)),
  }));
  const manageCardAddons = useStableCallback((own: WorldRecord) => setManagingAddons(listingRef(own)));
  // Kept per row object, so an unchanged row keeps its placements too.
  const placementsOf = useMemo(() => {
    const byRow = new WeakMap<WorldRecord, ContestPlacement[]>();
    return (world: WorldRecord) => {
      let placements = byRow.get(world);
      if (!placements) {
        placements = placementsBy(world, contests);
        byRow.set(world, placements);
      }
      return placements;
    };
  }, [contests]);

  const gemIds = useMemo(() => new Set(hiddenGemIds), [hiddenGemIds]);

  // One card for both the pinned group and the grid.
  const renderCard = (world: WorldRecord, inReviewGroup = false) => {
    const worldId = world._id || world.id;
    const likeTutorial = tutorial?.id === 'community-like' && worldId === likeAnchorId ? tutorial : null;
    // Decided from the pinned group only.
    const decides = inReviewGroup && review.mayDecide(reviewSubjectOf(world));
    return (
      <RemoteWorldCard
        key={worldId}
        world={world}
        downloadState={downloadStateForRecord(world)}
        downloadProgress={allDownloadProgress[worldId]}
        isAuthenticated={isAuthenticated}
        currentUser={currentUser}
        onView={viewCard}
        onHideWorld={capabilities.hiddenFilters ? hideCardWorld : undefined}
        onHideAuthor={capabilities.hiddenFilters ? hideCardAuthor : undefined}
        onHideTag={capabilities.hiddenFilters ? hideCardTag : undefined}
        onContextualDownload={capabilities.localLibrary && savesLocally(world) ? downloadCard : undefined}
        onDeviceDownload={capabilities.deviceDownloads ? deviceDownload.download : undefined}
        onDelete={capabilities.authorManagement ? setRemoteWorldToDelete : undefined}
        onLike={capabilities.likes ? likeCard : undefined}
        onGuestLike={capabilities.likes && onGuestLike ? guestLikeCard : undefined}
        guestLikes={capabilities.likes && capabilities.guestLikes}
        serverTakesLikes={anonymousLikes}
        onQuarantine={capabilities.moderation ? setQuarantining : undefined}
        onRelease={capabilities.moderation ? releaseCard : undefined}
        onTogglePin={capabilities.moderation ? pinCard : undefined}
        onToggleSupporterOnly={capabilities.moderation ? supporterOnlyCard : undefined}
        onEditSupporterEnd={capabilities.moderation ? supporterEndCard : undefined}
        placements={placementsOf(world)}
        onOpenContest={openContest}
        // Only where the entry is the subject, and only while it is still an entry: a
        // decided contest keeps its podium, and the server refuses to release a placed world.
        onWithdraw={capabilities.contestParticipation && browseTab === 'contest' && shownContest && contestPhase(shownContest) !== 'decided'
          ? withdrawCard
          : undefined}
        onManageAddons={capabilities.authorManagement ? manageCardAddons : undefined}
        likeTutorial={likeTutorial}
        likeTutorialNav={likeTutorial ? tutorialNav : undefined}
        inReviewGroup={inReviewGroup}
        onApprove={decides ? approveCard : undefined}
        onReject={decides ? rejectCard : undefined}
        reviewBusy={decides && review.busyId !== null}
        onOpenLikes={moderationHere ? setAuditing : undefined}
        hiddenGem={!inReviewGroup && gemIds.has(String(worldId))}
      />
    );
  };

  const gridClassName = cn(
    'grid grid-cols-1 gap-4 px-6 py-4',
    // Split cards are about twice as wide, so they take fewer columns.
    gridLayout === 'split' ? 'lg:grid-cols-2 xl:grid-cols-3' : 'sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
  );
  // Known review items keep their cards while the grid loads, so the grid below never moves when its cards arrive.
  const showPinned = open && pinnedRemoteWorlds.length > 0;
  const skeletonTile = (key: number) => (
    // The counts and tag rows a listing card draws under its description.
    <WorldCardShell key={key} layout={gridLayout} loading name="" frameClassName="bg-card">
      <div className="mb-2 flex h-4 items-center justify-between"><Skeleton className="h-3 w-8" /><Skeleton className="h-3 w-8" /><Skeleton className="h-3 w-8" /></div>
      <div className="mb-2 flex gap-1"><Skeleton className="h-5 w-14 rounded" /><Skeleton className="h-5 w-12 rounded" /><Skeleton className="h-5 w-16 rounded" /></div>
    </WorldCardShell>
  );
  const skeletons = (count: number) => Array.from({ length: count }, (_, index) => skeletonTile(index));

  return (
    <>
      {downscaleDialog}
      {review.dialogs}

      {/* Updating an entity, dictionary or preset replaces the single local copy, so an edited one asks first —
          there's no second copy for the edits to survive in (unlike worlds). ConfirmDialog holds its text
          while fading out, so the name doesn't vanish mid-animation. */}
      <ConfirmDialog
        open={!!entityDownload.dirtyConfirm}
        onOpenChange={(v) => { if (!v) entityDownload.setDirtyConfirm(null); }}
        title={t(($) => $.shared.community.browser.replaceEntityTitle)}
        description={t(($) => $.shared.community.browser.replaceEditedDescription, { name: entityDownload.dirtyConfirm?.name ?? '' })}
        onConfirm={entityDownload.confirmDirtyDownload}
      />

      <ConfirmDialog
        open={!!dictionaryDownload.dirtyConfirm}
        onOpenChange={(v) => { if (!v) dictionaryDownload.setDirtyConfirm(null); }}
        title={t(($) => $.shared.community.browser.replaceDictionaryTitle)}
        description={t(($) => $.shared.community.browser.replaceEditedDescription, { name: dictionaryDownload.dirtyConfirm?.name ?? '' })}
        onConfirm={dictionaryDownload.confirmDirtyDownload}
      />

      <ConfirmDialog
        open={!!promptDownload.dirtyConfirm}
        onOpenChange={(v) => { if (!v) promptDownload.setDirtyConfirm(null); }}
        title={t(($) => $.shared.community.browser.replacePresetTitle)}
        description={t(($) => $.shared.community.browser.replaceEditedDescription, { name: promptDownload.dirtyConfirm?.name ?? '' })}
        onConfirm={promptDownload.confirmDirtyDownload}
      />

      <ConfirmDialog
        open={!!mascotDownload.dirtyConfirm}
        onOpenChange={(v) => { if (!v) mascotDownload.setDirtyConfirm(null); }}
        title={t(($) => $.shared.community.browser.replaceMascotTitle)}
        description={t(($) => $.shared.community.browser.replaceEditedDescription, { name: mascotDownload.dirtyConfirm?.name ?? '' })}
        onConfirm={mascotDownload.confirmDirtyDownload}
      />

      <SupporterScheduleDialog world={editingEnd} busy={savingEnd} onClose={() => setEditingEnd(null)} onSave={saveSupporterSchedule} />

      <ConfirmDialog
        open={!!openingToAll}
        onOpenChange={(v) => { if (!v) setOpeningToAll(null); }}
        // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): open to all
        title="Open to everyone?"
        // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): open to all
        description={`Anyone can download "${openingToAll?.name ?? ''}", without a watermark. You can't take back a copy someone downloads.`}
        // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): open to all
        confirmLabel="Open to All"
        destructive
        onConfirm={() => {
          const world = openingToAll;
          setOpeningToAll(null);
          if (world) void applySupporterOnly(world);
        }}
      />
      {/* Community Creations browser, in whichever shell the host asked for */}
      <BrowserShell presentation={presentation} open={open} onOpenChange={onOpenChange} screen={screen}>
          {/* The kind switcher lives in the header and its results below it, so one root spans both.
              `contents` on the root and each panel leaves the dialog's own flex column untouched. */}
          <Tabs
            surfaceTabs="community"
            value={browseTab}
            onValueChange={(v) => setBrowseTab(v as BrowseTab)}
            orientation="vertical"
            // Arrows browse the open Sections bar without switching; the rail switches as it moves.
            activationMode={isMobile ? 'manual' : 'automatic'}
            className="contents"
          >
          {/* Header: back · title · search always visible. On mobile sort, refresh and the filters collapse
              behind the Filters toggle; on desktop they stay inline and the whole block spans the window
              above the rail. */}
          <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen} className="shrink-0 border-b">
            <header className={isMobile ? 'px-3 py-2 space-y-2' : 'px-3 pb-3 space-y-3'}>
              {isMobile ? (
                // One row on mobile. The title goes screen-reader-only the way the World Editor's does — the
                // header it names is the only thing on screen — which frees its row for the search box.
                <>
                  <div className="flex items-center gap-2">
                    <BackButton onClick={() => onOpenChange(false)} />
                    <Heading className="sr-only">{t(($) => $.shared.community.browser.title)}</Heading>
                    {searchControl}
                    <TutorialPopover entry={filtersToggleTutorial} nav={tutorialNav} align="end">
                    <CollapsibleTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="relative h-9 shrink-0 gap-1 px-2"
                        aria-label={activeFilterCount > 0 ? t(($) => $.shared.community.browser.filtersOn, { active: activeFilterCount }) : t(($) => $.shared.community.browser.filters)}
                        onPointerDownCapture={() => {
                          dismissIfShowing('community-filters');
                          dismissIfShowing('community-hidden');
                        }}
                      >
                        <SlidersHorizontal className="h-4 w-4" />
                        <ChevronDown className={cn('h-4 w-4 transition-transform', filtersOpen && 'rotate-180')} />
                        {activeFilterCount > 0 && (
                          <span aria-hidden className={cn(badgeVariants(), 'absolute -right-2 -top-2 h-5 min-w-5 justify-center px-1.5')}>
                            {activeFilterCount}
                          </span>
                        )}
                      </Button>
                    </CollapsibleTrigger>
                    </TutorialPopover>
                  </div>
                  {moderationHere && <div className="flex flex-wrap items-center gap-2">{moderationControl}</div>}
                </>
              ) : (
                // The title row fills its header, so the search box grows into the free space. Refresh ends
                // the row, after the sort select and the order toggle.
                <div className="flex min-h-[var(--header-line)] items-center py-2 pr-[var(--window-buttons-width)]">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-4">
                    <div className="flex items-center gap-1">
                      <BackButton onClick={() => onOpenChange(false)} />
                      <Heading className="ml-1 whitespace-nowrap text-title font-semibold">{t(($) => $.shared.community.browser.title)}</Heading>
                    </div>
                    {searchControl}
                    {moderationControl}
                    <div className="flex items-center gap-1">
                      {sortControl}
                      {refreshControl}
                    </div>
                  </div>
                </div>
              )}

              {isMobile ? (
                <CollapsibleContent className="space-y-3">
                  <div className="flex items-center justify-end gap-1">
                    {sortControl}
                    {refreshControl}
                  </div>
                  {filterBar}
                </CollapsibleContent>
              ) : (
                filterBar
              )}

              {eventBanner}
            </header>
          </Collapsible>
          {isMobile && portraitSections}

          {/* The rail sits beside the results; the pager stays with them in the same column. */}
          <div className={cn("flex min-h-0 flex-1", !isMobile ? "flex-row" : "flex-col")}>
          {!isMobile && landscapeRail}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* The contest's own header: which contest, where it stands, its rules, and — once several have
              been run — which archive is being read. Above the grid rather than inside it, so it stays put
              while the entries scroll. */}
          {browseTab === 'contest' && shownContest && (
            <>
              <ContestBar
                contest={shownContest}
                contests={contests}
                onSelect={setSelectedContestId}
                entryCount={contestEntries.length}
              />
              {contestPhase(shownContest) === 'decided' && <ContestPodium contest={shownContest} />}
            </>
          )}

          {/* A panel per tab so every trigger's `aria-controls` resolves; one grid serves whichever tab is
              showing, so the others render empty. */}
          {BROWSE_TABS.filter((k) => k !== browseTab).map((k) => (
            <TabsContent key={k} value={k} className="contents" />
          ))}

          {/* Scrollable results */}
          <TabsContent value={browseTab} className="contents">
          <ScrollArea className="flex-1 min-h-0">
            {showPinned && (
              <PinnedReviewGroup gridClassName={gridClassName}>{pinnedRemoteWorlds.map((world) => renderCard(world, true))}</PinnedReviewGroup>
            )}
            <div className={gridClassName} data-results-grid="">
              {gridLoading ? skeletons(pageSize) : deferredRows.length === 0 ? (showPinned ? null : (
                <div className="col-span-full text-center py-12 text-muted-foreground">
                  {/* Filters now outlive the session, so an empty grid names them rather than reading as an
                      empty catalog. */}
                  {browseTab === 'contest' && !anyFilterApplied && !flaggedOnly ?
                    (shownContest && contestPhase(shownContest) === 'live'
                      ? (
                        <Trans
                          t={t}
                          i18nKey={($) => $.shared.community.browser.contestNoEntries}
                          components={{ strong: <strong />, contest: <>{shownContest.title}</> }}
                        />
                      )
                      : t(($) => $.shared.community.browser.contestEndedEmpty)) :
                    quarantinedOnly ? tabCopy(browseTab).noneQuarantined :
                    flaggedOnly ? tabCopy(browseTab).noneFlagged :
                    anyFilterApplied ? tabCopy(browseTab).noMatch :
                    tabCopy(browseTab).noneYet}
                </div>
              )) : (
                deferredRows.map((world) => renderCard(world))
              )}
            </div>
          </ScrollArea>
          </TabsContent>

          {/* Frozen footer: pagination */}
          <div data-results-footer="" className="shrink-0 border-t px-6 py-3">
            {/* Kept in the layout while hidden, so the results never resize when it appears. */}
            <div className={gridLoading || filteredRemoteWorlds.length === 0 ? 'invisible' : undefined} inert={gridLoading || filteredRemoteWorlds.length === 0}>
              <Pager page={currentPage} pageCount={totalPages} onPageChange={setCurrentPage} />
            </div>
          </div>
          </div>
          </div>
          </Tabs>
      </BrowserShell>

      {/* Remote World Details Modal — details + comments live in the component */}
      {/* The author's answer to what other authors offer for their world. */}
      <ManageAddonsDialog
        open={managingAddons !== null}
        onOpenChange={(isOpen) => { if (!isOpen) setManagingAddons(null); }}
        world={managingAddons}
      />

      <RemoteWorldDetailsModal
        open={showRemoteWorldDetailsModal}
        onOpenChange={(detailsOpen) => { if (detailsOpen) setShowRemoteWorldDetailsModal(true); else closeDetails(); }}
        onOpenContest={openContest}
        world={selectedRemoteWorld}
        collapsed={communityBrowserModalCollapsed}
        onToggleCollapsed={toggleCommunityBrowserModalCollapsed}
        isAuthenticated={isAuthenticated}
        openImageViewer={openImageViewer}
        downloadStateForWorld={downloadStateForRecord}
        downloadProgress={allDownloadProgress}
        // Withheld for a kind whose library instance has not landed yet, on the same rule as the card's.
        onContextualDownload={
          capabilities.localLibrary && selectedRemoteWorld && savesLocally(selectedRemoteWorld)
            ? handleCardDownload
            : undefined
        }
        onDeviceDownload={capabilities.deviceDownloads ? deviceDownload.download : undefined}
        presetUse={presetUseFor(selectedRemoteWorld)}
        currentUser={currentUser}
        onLike={handleLike}
        onGuestLike={capabilities.likes ? onGuestLike : undefined}
        guestLikes={capabilities.guestLikes}
        serverTakesLikes={anonymousLikes}
        onAnonymousLikes={setAnonymousLikes}
        onLikesChanged={handleLikesChanged}
        onMarkerChanged={handleMarkerChanged}
        onPendingUpdateChange={handlePendingUpdateChange}
        onTogglePin={handleTogglePin}
        onToggleSupporterOnly={handleToggleSupporterOnly}
        onEditSupporterEnd={setEditingEnd}
        openLikersOnMount={openLikersOnMount}
        contests={contests}
        capabilities={capabilities}
        detailsAction={detailsAction}
        onOpenListing={handleOpenNamedListing}
      />

      {/* What a download could not finish. A required failure leaves the world pending; a failed add-on
          leaves it installed. Either way, what already landed is kept and Retry finishes the rest. */}
      <Dialog open={!!pendingDownload} onOpenChange={(o) => { if (!o) dismissPendingDownload(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {shownPending?.worldReady ? t(($) => $.shared.community.browser.pending.partialTitle) : t(($) => $.shared.community.browser.pending.unfinishedTitle)}
            </DialogTitle>
            <DialogDescription>
              {shownPending?.worldReady
                ? t(($) => $.shared.community.browser.pending.partialDescription, { world: shownPending?.worldName ?? '' })
                : t(($) => $.shared.community.browser.pending.unfinishedDescription, { world: shownPending?.worldName ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <ul className="py-2 space-y-2">
            {(shownPending?.failures ?? []).map((failure) => (
              // Keyed by the listing rather than the name: two listings may share a name.
              <li key={failure.id} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-label font-medium">{failure.name}</p>
                  <Meta as="p">{failure.message}</Meta>
                </div>
                {/* One row's own Retry, which only an add-on gets: a world still waiting on a required
                    source cannot be installed until every one of them is in. */}
                {shownPending?.worldReady && (
                  <Button size="sm" variant="secondary" onClick={() => retryDownload(failure.id)}>
                    {t(($) => $.shared.community.browser.pending.retry)}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={dismissPendingDownload}>{t(($) => $.shared.buttons.close)}</Button>
            <Button onClick={() => retryDownload()}>
              {shownPending?.worldReady ? t(($) => $.shared.community.browser.pending.retryAll) : t(($) => $.shared.community.browser.pending.retry)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* What updating an existing copy in place does to its linked content. Nothing is written until
          Apply Updates; downloading a separate copy never reaches this. */}
      <WorldUpdateReviewDialog
        open={!!worldUpdateReview}
        review={shownUpdateReview}
        onApply={applyWorldUpdate}
        onCancel={cancelWorldUpdate}
      />

      {/* Refresh/Update decision: download a separate copy vs overwrite an existing local copy */}
      <Dialog
        open={!!contextualAction && !showOverwriteSelect}
        onOpenChange={(o) => { if (!o) setContextualAction(null); }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{shownAction?.mode === 'update' ? t(($) => $.shared.community.browser.redownload.updateTitle) : t(($) => $.shared.community.browser.redownload.redownloadTitle)}</DialogTitle>
            <DialogDescription>
              {shownAction?.mode === 'update'
                ? t(($) => $.shared.community.browser.redownload.updateDescription)
                : t(($) => $.shared.community.browser.redownload.redownloadDescription)}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setContextualAction(null)}>{t(($) => $.shared.buttons.cancel)}</Button>
            <Button
              variant="secondary"
              onClick={() => { if (contextualAction) handleDownloadWorld(contextualAction.world); setContextualAction(null); }}
            >
              {t(($) => $.shared.community.browser.redownload.downloadCopy)}
            </Button>
            <Button onClick={handleChooseOverwrite}>
              {shownAction?.mode === 'update' ? t(($) => $.shared.community.browser.redownload.updateExisting) : t(($) => $.shared.community.browser.redownload.overwriteExisting)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pick which local copy to overwrite/update when several match the same community catalog entry */}
      <Dialog
        open={showOverwriteSelect}
        onOpenChange={(o) => { if (!o) { setShowOverwriteSelect(false); setContextualAction(null); setOverwriteSelectedId(null); } }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{shownAction?.mode === 'update' ? t(($) => $.shared.community.browser.overwrite.updateTitle) : t(($) => $.shared.community.browser.overwrite.overwriteTitle)}</DialogTitle>
            <DialogDescription>
              {t(($) => $.shared.community.browser.overwrite.description)}
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <RadioGroup value={overwriteSelectedId ?? undefined} onValueChange={setOverwriteSelectedId}>
              {(shownAction ? overwriteCopiesForWorld(shownAction.world) : []).map((copy) => {
                const radioId = `overwrite-${copy.id}`;
                const edited = copy.lastAccessed ? formatDate(new Date(copy.lastAccessed), DATE_AND_TIME) : t(($) => $.shared.community.browser.overwrite.unknown);
                // In the update flow only, flag copies that already hold the current source version
                // (not out of date vs the server). Irrelevant when re-downloading a current world.
                const upToDate = shownAction?.mode === 'update'
                  && getDownloadState(shownAction.world.updated_at, [copy]) === 'refresh';
                return (
                  <div key={copy.id} className="flex items-start space-x-2 p-2 rounded-md hover:bg-accent">
                    <RadioGroupItem value={copy.id} id={radioId} />
                    <Label htmlFor={radioId} className="flex-1 grid gap-1 cursor-pointer font-normal">
                      <span className="font-medium">
                        {copy.name}
                        {upToDate && <span className="ml-2 font-normal text-success">{t(($) => $.shared.community.browser.overwrite.upToDate)}</span>}
                        {copy.dirty && <span className="ml-2 font-normal text-warning">{t(($) => $.shared.community.browser.overwrite.edited)}</span>}
                      </span>
                      <Meta>{t(($) => $.shared.community.browser.overwrite.lastEdited, { date: edited })}</Meta>
                    </Label>
                  </div>
                );
              })}
            </RadioGroup>
          </div>
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => { setShowOverwriteSelect(false); setContextualAction(null); setOverwriteSelectedId(null); }}
            >
              {t(($) => $.shared.buttons.cancel)}
            </Button>
            <Button onClick={handleConfirmOverwrite} disabled={!overwriteSelectedId}>
              {shownAction?.mode === 'update' ? t(($) => $.shared.buttons.update) : t(($) => $.shared.community.browser.overwrite.overwrite)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Remote World Dialog */}
      <ConfirmDialog
        open={!!remoteWorldToDelete}
        onOpenChange={(o) => !o && setRemoteWorldToDelete(null)}
        title={tabCopy(browseTab).deleteTitle}
        description={tabCopy(browseTab).deleteDescription}
        confirmLabel={t(($) => $.shared.buttons.delete)}
        onConfirm={() => handleRemoteWorldDelete(remoteWorldToDelete!)}
      />

      {/* The takedown has already landed; the notice is an optional follow-up so the author learns why.
          Declining leaves the item removed and simply unexplained, exactly as suspending does. */}
      <ConfirmDialog
        open={takedown !== null}
        onOpenChange={(o) => { if (!o) setTakedown(null); }}
        // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): takedown notice
        title="Send a takedown notice?"
        description={takedown
          // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): takedown notice
          ? `${takedown.author.username}'s ${KIND_LABELS[takedown.kind].one.toLowerCase()} "${takedown.name}" has been removed. Send them a message explaining why?`
          : ''}
        // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): takedown notice
        confirmLabel="Write Message"
        onConfirm={() => { setNotifyAuthor(takedown); setTakedown(null); }}
        onCancel={() => setTakedown(null)}
      />

      {moderationHere && (
        <LikersDialog
          open={auditing !== null}
          onOpenChange={(o) => { if (!o) setAuditing(null); }}
          listingId={auditing ? String(auditing._id || auditing.id) : null}
          listingName={auditing?.name}
          currentUser={currentUser}
          onLikesChanged={(likes) => { if (auditing) handleLikesChanged(auditing, likes); }}
          onMarkerChanged={(reasons) => { if (auditing) handleMarkerChanged(auditing, reasons); }}
          auditOnOpen
        />
      )}

      <QuarantineDialog
        open={quarantining !== null}
        onOpenChange={(o) => { if (!o) setQuarantining(null); }}
        what={quarantining
          // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): quarantine dialog
          ? `The ${KIND_LABELS[kindOf(quarantining)].one.toLowerCase()} “${quarantining.name}”`
          : ''}
        willNotifyAuthor={Boolean(quarantining && quarantining.author?.id !== currentUser?.id)}
        busy={isQuarantiningNow}
        onConfirm={handleQuarantine}
      />

      {/* Unlike a takedown there is something the author can still do, so the notice leads with the
          deadline. Opened straight away rather than behind a "send one?" prompt: a quarantine nobody
          explained is a listing that quietly dies. */}
      {quarantineNotice && (
        <MessageComposerDialog
          open
          onOpenChange={(o) => { if (!o) setQuarantineNotice(null); }}
          target={{ broadcast: false, recipients: [quarantineNotice.author] }}
          // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): admin message sender
          adminUsername={String(currentUser?.username || 'Admin')}
          initialSubject={quarantineTemplate(quarantineNotice).subject}
          initialBody={quarantineTemplate(quarantineNotice).body}
          initialSeverity="warning"
          initialScope="existing"
        />
      )}

      {notifyAuthor && (
        <MessageComposerDialog
          open
          onOpenChange={(o) => { if (!o) setNotifyAuthor(null); }}
          target={{ broadcast: false, recipients: [notifyAuthor.author] }}
          // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): admin message sender
          adminUsername={String(currentUser?.username || 'Admin')}
          initialSubject={takedownTemplate(notifyAuthor).subject}
          initialBody={takedownTemplate(notifyAuthor).body}
          // A one-off moderation event, not a standing rule: they read it and clear it.
          initialSeverity="warning"
          initialScope="existing"
        />
      )}

      {withdrawal.dialog}
    </>
  );
};

export default CommunityCreationsBrowser;
