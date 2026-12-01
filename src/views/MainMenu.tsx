import { randomUUID } from "@/lib/uuid";
import { newBlankWorld } from "@/lib/blankWorld";
import { filledScripts, SCRIPT_TIMING_LABEL, type ScriptHome } from "@/lib/scripts";
import { DEFAULT_WORLDS, isDefaultWorldId, readDeletedDefaultWorlds, seedWorldData } from "@/lib/defaultWorlds";
import { firstRunStepDue, whatsNewDue } from "@/lib/firstTimeFlow";
import { isFirstRunStepSeen, markFirstRunStepSeen, markWhatsNewSeen, whatsNewSeenVersion } from "@/lib/firstTimeFlowStore";
import { APP_VERSION } from "@/lib/version";
import { releaseBodies } from "@/services/UpdateService";
import { FirstRunStep } from "@/components/FirstRunStep";
import { bundledWorlds } from "@/lib/bundledWorldText";
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useGameData, useGameDataActions } from '../contexts/GameDataContext';
import { useResolvedAuthoredWorld } from '@/lib/useResolvedWorld';
import { useUserProfile } from '../contexts/userProfileStore';
import { useDevRoute, registerDevHook } from '../lib/devRouter';
import { useSurfaceTab } from '@/components/ui/surface';
import { CollapsingToggleGroup } from '@/components/ui/collapsing-toggle-group';
import type { SegmentFold } from '@/lib/collapsingSegments';
import { useHeaderFold } from '@/lib/useHeaderFold';
import { leaveWindowFullScreen, useWindowFullScreen } from '@/lib/windowChrome';
import { MEASURE_LAYER } from '@/lib/measureLayer';
import { KIND_BY_CARD_TYPE, KIND_LABELS } from '@/lib/catalogKinds';
import { MAIN_MENU_CARD_OPTIONS, MAIN_MENU_CARD_TABS, type MainMenuCardTab } from './mainMenuTabs';
import { clearLibraryModelPicks, deleteModelDescription, findModelUsage, type ModelUsage } from '@/lib/libraryVrmDelete';
import { clearUserDefaultAvatar, readUserDefaultAvatar, setUserDefaultAvatar } from '@/lib/defaultAvatar';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import { needsVersionText, offerContentUpdate, offerNewerContentUpdate } from '@/lib/needsVersion';
import { NeedsVersion } from '@/components/NeedsVersion';
import { withImportedWorldTools } from '@/lib/tools/worldTools';
import { ThemedToastContainer } from '@/components/ThemedToastContainer';
import 'react-toastify/dist/ReactToastify.css';
import { Button } from "@/components/ui/button";
import { PersonaIcon } from '@/lib/elementIcons';
import { Hint, Meta } from "@/components/ui/typography";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tip, Tooltip, TooltipTrigger, TooltipPortal, TooltipPositioner, TooltipPopup } from "@/components/ui/tooltip";
import {ConfirmDialog} from "@/components/ConfirmDialog";
import {FilePlus2, DoorOpen, Pencil, AlertTriangle, Code, User, Shield, Globe, LayoutGrid, GalleryThumbnails, Columns2, RectangleVertical, BookOpen, ChevronLast, Menu, MoreHorizontal, MessageSquarePlus, FolderOpen, Settings, ScrollText, Minimize2, type LucideIcon } from "lucide-react";
import { DefaultAvatarMenuItem, DefaultBadge, DefaultPersonaMenuItem } from '@/components/library/LibraryDefault';
import { AvatarThumbnailMenuItems } from '@/components/library/AvatarThumbnail';
import { useAvatarThumbnails } from '@/lib/useAvatarThumbnails';
import { ActionIcon } from '@/lib/actionIcons';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ImageZoomViewer } from "@/components/ImageZoomViewer";
import { cn } from "@/lib/utils";
import { THUMB_FRAME, thumbFit } from "@/lib/thumbAspect";
import { usePersistentState, boolCodec } from "@/lib/usePersistentState";
import {
  ENTITY_LIBRARY_FILTER_KEY, entityLibraryFilterCodec, entityLibraryPredicate, type EntityLibraryFilter,
} from "@/lib/entityLibraryFilter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  dialogTitleRow,
} from "@/components/ui/dialog";
import { SettingsModal } from '../components/modals/SettingsModal';
import { asSettingsTab, type SettingsTabId } from '../components/modals/settingsTabs';
import { useSettingsOpenRequest } from '@/lib/useSettingsOpenRequest';
import { landsOnPage, settingsLanding, useSurfaceNav, useSurfaceOpenRequest } from '@/lib/surface/useSurfaceOpenRequest';
import { stepTab, type SurfaceSteps } from '@/lib/surface/surfaceRoute';
import { targetAttribute, type TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useSettings } from "@/contexts/SettingsContext";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { AiSetupGate, type GateReason } from '../components/AiSetupGate';
import { useAiReachable } from '@/lib/useAiReachable';
import { LoadGameDialog } from '../components/modals/LoadGameDialog';
import WorldEditor from './WorldEditor';
import { LibraryTileGrid } from '@/components/library/LibraryTileGrid';
import { DELETE_ENTITY_CONFIRM } from '@/components/library/LibraryTileContextMenu';
import { EntityPlaceholderArt } from '@/components/EntityPlaceholderArt';
import { AvatarEmptyState } from '@/components/AvatarEmptyState';
import { useLibraryTiles } from '@/lib/useLibraryTiles';
import { isWorldOptimizing, useOptimizingWorldIds } from '@/lib/worldOptimizeProgress';
import { onWorldSavedHere } from '@/lib/worldChangeSignal';
import { useComponentUpdates } from '@/lib/useComponentUpdates';
import { CreditsDialog } from '@/components/modals/CreditsDialog';
import { UpdateAvailableDialog } from '@/components/modals/UpdateAvailableDialog';
import { WorldUpdateReviewDialog } from '@/components/modals/WorldUpdateReviewDialog';
import type { WorldUpdateReview } from '@/lib/useDownloadCoordinator';
import type { LiveWorld } from '@/lib/componentUpdateRun';
import type { UpdateRow } from '@/lib/componentUpdates';
import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import EnterWorldFlow, { type EnterWorldFlowHandle, type StartGame } from './EnterWorldFlow';
import { clearDefaultPersona, readDefaultPersona, setDefaultPersona } from '@/lib/personaPick';
import WorldStorageService, { assertWorldFields } from '../services/WorldStorageService';
import DictionaryStorageService from '../services/DictionaryStorageService';
import EntityStorageService from '../services/EntityStorageService';
import { libraryCopy } from '@/lib/libraryCopy';
import ModelStorageService from '../services/ModelStorageService';
import AuthService from '../services/AuthService';
import ConnectReferencesModal from '@/components/modals/ConnectReferencesModal';
import type { ReferenceChoices, ReferenceRow } from '@/lib/worldReferences';
import type { World, Dictionary, DictionaryMetadata, Entity, EntityMetadata, ModelMetadata, ServerEvent, WorldOverview } from '@/types';
import { parseWorldFile } from '@/lib/jsonFileWorkerUtils';
import { updateBridge } from '@/lib/updates/updateBridge';
import { useIsMobile } from '@/lib/useIsMobile';
import { WhatsNewHost } from '@/components/whatsNew/WhatsNewHost';
import { WhatsNewVersionButton } from '@/components/whatsNew/WhatsNewVersionButton';
import { parseDictionaryImport, readDictionaryImportRaw } from '@/lib/dictionaryFile';
import { readLibraryDetails } from '@/lib/contentAuthor';
import { importCharacterFile } from '@/lib/entityFile';
import { withCarriedVrm } from '@/lib/entityVrmCarry';
import { importedDefaultPersona, isJsonFile, isStPersonaBackupFile, readStPersonaFiles, stPersonaReport } from '@/lib/stPersonaImport';
import { useDownscalePrompt } from '@/lib/useDownscalePrompt';
import { useWorldExport } from '@/lib/useWorldExport';
import { IMAGE_CAPS, applyWorldOptimize, applyEntityImagesOptimize, countWorldImages } from '@/lib/imageOptim';
import { embeddedImageFiles } from '@/lib/entityImages';
import { entityPicture } from '@/lib/entityLook';
import { withOptimizeProgress } from '@/lib/optimizeProgress';
import { remoteWorldImages } from '@/lib/embedRemoteImages';
import { warmCachedImages } from '@/lib/remoteImageCache';
import { filesFrom, importReportToast, storageCause, worldFileCause, type SkippedImport, type StoredImport } from '@/lib/importFiles';
import { mergeImportReports, type ImportReport } from '@/lib/importReport';
import { dictionaryFileCause, writtenCause } from '@/lib/writtenImportError';
import CommunityBrowserHost from './CommunityBrowserHost';
import { WorldDetailsColumn, DateTimeText, type WorldRecord } from "@/components/WorldDetails";
import SortableWorldCard from "@/components/SortableWorldCard";
import { PlaceBadges } from "@/components/PlaceBadges";
import { LibraryWorldCard } from "@/components/LibraryWorldCard";
import { WorldActionButton } from "@/components/WorldActionButton";
import { BlockedActionTip } from "@/components/BlockedActionTip";
import { supporterCopyBlock } from "@/lib/supporterCopy";
import { GradientButton } from "@/components/GradientButton";
import DictionaryEditorModal from "@/components/modals/DictionaryEditorModal";
import EntityEditorModal from "@/components/modals/EntityEditorModal";
import { ModelDetailsModal } from "@/components/modals/ModelDetailsModal";
import { AdminPanelDialog } from "@/components/menu/AdminPanelDialog";
import { type ProfileTab } from "@/components/menu/profileTabs";
import { ENTITY_EDITOR_SUBTABS, ENTITY_EDITOR_TABS } from "@/views/entityPanelTabs";
import { DICTIONARY_EDITOR_TABS } from '@/views/dictionaryEditorTabs';
import { TutorialPopover } from "@/components/TutorialPopover";
import { HELP_TAB_TUTORIAL_ID, useTutorial } from "@/lib/tutorials";
import { useHelpLauncher } from "@/lib/formaquestion/helpLauncher";
import { UserAvatar } from "@/components/UserAvatar";
import { UserName } from "@/components/UserName";
import { badgeKind, UNREAD_MARK_STYLES } from "@/lib/unreadSeverity";
import UserService from "@/services/UserService";
import ReportService from "@/services/ReportService";
import ReviewService from "@/services/ReviewService";
import { useListingReviewMeta } from "@/lib/useListingReviewMeta";
import { type FeedbackTab as MyFeedbackTabKey } from "@/components/menu/feedbackTabs";
import { type AdminPanelTab } from "@/components/menu/adminPanelTabs";
import { type PoliciesTab as PoliciesSubTab } from "@/components/menu/policiesTabs";
import { type FeedbackTab as FeedbackSubTab } from "@/components/menu/feedbackTabs";
import { type ModerationTab as ModerationSubTab } from "@/components/menu/moderationTabs";
import MessageService from "@/services/MessageService";
import { useActiveEvents } from "@/lib/useActiveEvents";
import { asBrowseTab, type BrowseTab } from "@/lib/browseTabs";
import { isContestEvent } from "@/lib/serverEvents";
import { placementsBy, judgingContestsOf } from "@/lib/contests";
import { useContests } from "@/lib/useContests";
import { EventBanner, EventBannerChips, EventBannerCount } from "@/components/events/EventBanner";
import { useEventBanners } from "@/components/events/useEventBanners";
import { CudaNoticeHost } from "@/components/menu/CudaNotice";
import { EventAckModal } from "@/components/events/EventAckModal";
import FeedbackService from "@/services/FeedbackService";
import { FeedbackHubDialog } from "@/components/menu/FeedbackHubDialog";
import { toastFeedbackNotify } from "@/lib/feedbackToast";
import { AuthModals } from "@/components/menu/AuthModals";
import { onSignInSucceeded, requestSignIn } from "@/lib/signInStore";
import { PublishModal } from "@/components/menu/PublishModal";
import { creditLine, entityPublishPayload, dictionaryPublishPayload, type PublishPayload } from "@/lib/publishPayload";
import { linkedSourceCopies, sourceBlockReason } from "@/lib/sourceChecks";
import { readSourceCheck } from "@/lib/sourceCheckStore";
import { buildAvatarPublish } from "@/lib/avatarPublish";
import { buildWorldPublish, type WorldPublishTarget } from "@/lib/worldPublish";
import { BackupRestoreDialog, type BackupStart } from "@/components/menu/BackupRestoreDialog";
import { ProfileMergeDialog } from "@/components/menu/ProfileMergeDialog";
import type { ProfileMergeView } from "@/components/menu/profileMergeView";
import { useProfileMerge } from "@/components/menu/useProfileMerge";
import { profileMergeBridge } from "@/lib/profileMerge/bridge";
import { mergeCategories } from "@/lib/profileMerge/categories";
import { UnreadableWorldsDialog } from "@/components/menu/UnreadableWorldsDialog";
import { COMMUNITY_ENABLED } from "@/lib/featureFlags";
import { useAgeGate } from "@/contexts/AgeGateContext";
import { useAccountDeletion } from "@/contexts/AccountDeletionContext";
import { isAgeAttested } from "@/lib/ageGate";
import {
  consumeCommunityListingHandoff,
  readCommunityListingHandoff,
} from '@/lib/communityListingHandoff';
import { clearCommunityListingRequest, useCommunityListingRequest } from '@/lib/communityListingRequest';
import { isStaff } from "@/lib/roles";
import { Checkbox } from "@/components/ui/checkbox";
import { BundledContentChoice } from "@/components/BundledContentChoice";
import { hasComponentLinks, readComponentFileLinks, type ComponentFileLinks } from "@/lib/componentFileLinks";
import { useComponentFileImport } from "@/lib/useComponentFileImport";
import { resolveImportedWorld } from "@/lib/worldBundleRun";
import { useReadmeVisibility } from "@/lib/useReadmeVisibility";
import {
  customizedPromptKinds, promptKindsPhrase, worldPrompt, useWorldPromptOptOut, WORLD_PROMPT_KIND_LABELS,
  type WorldPromptKind,
} from "@/lib/worldPrompt";
import { PromptDiff, PromptDiffModeToggle, type PromptDiffMode } from "@/components/game/PromptDiff";
import { allPlaceholders, placeholderOwners } from "@/lib/placeholderHomes";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useWorldPromptPresets, GLOBAL_PRESET_VALUE } from "@/lib/worldPromptPreset";
import { promptLibraryTarget } from "@/lib/promptDownload";
import { mascotLibraryTarget } from "@/lib/mascotDownload";
import { currentHelpSettings, useHelpSettings } from "@/components/formaquestion/useHelpSettings";
import PatreonIcon from "@/components/PatreonIcon";
import GithubIcon from "@/components/GithubIcon";
import { describePlaceholders } from '@/lib/placeholders';
import { coverData } from '@/lib/mediaImages';

interface MainMenuProps {
  onStartGame: StartGame;
  /** Cold-load a save from the menu: its world is loaded into GameData here, then App enters the game. */
  onLoadSaveGame: (saveId: string) => void;
  /** Easter-egg: replay the first-run welcome intro (snappy). Wired to the footer version click. */
  onReplayIntro?: () => void;
  /** True while the welcome intro is playing, so the AI setup gate waits its turn instead of racing it. */
  introActive?: boolean;
  /** The intro-seen record as the app launched with it; the intro writes it when it ends, so a live read can't tell. */
  introSeenAtLaunch?: boolean;
  /** Called once the bundled worlds are seeded and the world list has loaded, so the intro can wait for it. */
  onLibraryReady?: () => void;
}

/** Set once the first-run AI setup prompt has been offered, so it never nags again. The play gate still fires. */
const AI_SETUP_SEEN_KEY = 'FORMAMORPH_aiSetupSeen';
const TOP_BAR_ROUND_BUTTON = 'flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground shadow-lg transition-colors hover:bg-secondary/80';
/** The menu a folded top bar opens: the action buttons, then Load Game and Settings. */
const FOLDED_MENU = 'flex flex-col gap-2 w-72 [&>button]:w-full [&_svg]:shrink-0';

const aiSetupSeen = (): boolean => {
  try { return localStorage.getItem(AI_SETUP_SEEN_KEY) !== null; } catch { return false; }
};

/** What `WorldStorageService.getWorldData` rejects with for an id it holds no record of. */
const WORLD_NOT_FOUND = 'World not found';

/** The bundled world the first-run step starts. */
const FIRST_RUN_WORLD_ID = 'emberwatch';
/** How long the What's New load-time fetch waits; the dialog still applies its own wait on open. */
const WHATS_NEW_PREFETCH_MS = 4000;
/** The import toasts' noun for a dictionary, a bare file or a card's lorebook. */
const DICTIONARY_NOUN = { one: 'dictionary', many: 'dictionaries' };

/** A library tile this app cannot read: the needs-version line and Update over the empty art, and no select. */
const lockedTileProps = (kind: 'entity' | 'dictionary', format: number, compact?: boolean) => ({
  placeholder: <NeedsVersion kind={kind} format={format} compact={compact} className="h-full w-full" />,
  omitEmptyDescription: true,
  omitEmptyTags: true,
});


/** The library's card-type tabs, with their icon + label, so the top switcher and the mobile bottom bar
 *  render from one source and can't drift. */
const CARD_TABS = MAIN_MENU_CARD_OPTIONS;

/** The Import button's Take Me There target on each tab. */
const IMPORT_TARGET: Record<MainMenuCardTab, TargetAttribute> = {
  worlds: targetAttribute('mainMenu.worlds', 'import-world'),
  entities: targetAttribute('mainMenu.entities', 'import-entity'),
  dictionaries: targetAttribute('mainMenu.dictionaries', 'import-dictionary'),
  models: targetAttribute('mainMenu.models', 'import-avatar'),
};


// The card grids fit as many columns as the width allows, from a per-tab minimum tile width. The
// landscape minimum matches a medium world tile in a 640px window. Portrait entity tiles are half a
// world tile less half a gutter.
const WORLD_MIN_TILE = 296;
const ENTITY_MIN_TILE = (WORLD_MIN_TILE - 16) / 2;
/** Columns for the detailed (community-card) layout — pure CSS, since it keeps no cell arrangement.
 *  The minimum matches the narrowest card the old four-across breakpoint produced. */
const DETAILED_GRID_CLASS = 'grid-cols-[repeat(auto-fill,minmax(236px,1fr))]';
// Split cards put portrait art beside the text, so each needs about twice the width. The min() keeps a
// phone to one full-width column.
const DETAILED_SPLIT_GRID_CLASS = 'grid-cols-[repeat(auto-fill,minmax(min(100%,400px),1fr))]';
const LAYOUT_MODE_KEY = 'FORMAMORPH_layoutMode';
// Persisted preference to force the local world modal's single-column (portrait) layout at any width.
const WORLD_MODAL_COLLAPSED_KEY = 'FORMAMORPH_worldModalCollapsed';


/**
 * One line of the world modal's notice strip: what the player should know about this world before
 * entering, with the affordance that inspects it. Sits below the detail panels so a notice never
 * steals height from them. `tone` picks trust-relevant amber vs neutral disclosure.
 */
const WorldNotice = ({ tone, icon: Icon, children, actionLabel, actionIcon: ActionIcon, onAction }: {
  tone: 'warning' | 'info';
  icon: LucideIcon;
  children: React.ReactNode;
  actionLabel: string;
  actionIcon: LucideIcon;
  onAction: () => void;
}) => (
  <div
    className={cn(
      'flex items-center gap-2 rounded-md border px-2 py-1.5 text-label',
      tone === 'warning' ? 'border-warning/30 bg-warning/10 text-warning' : 'border-border bg-muted/50 text-muted-foreground',
    )}
  >
    <Icon className="h-4 w-4 shrink-0" />
    <span className="min-w-0 flex-1">{children}</span>
    <Button
      variant="outline"
      size="sm"
      className={cn(
        'h-7 shrink-0 px-2',
        tone === 'warning' && 'border-warning/30 bg-warning/20 text-warning hover:bg-warning/30',
      )}
      onClick={(e) => { e.stopPropagation(); onAction(); }}
    >
      <ActionIcon className="mr-1 h-4 w-4" />
      {actionLabel}
    </Button>
  </div>
);

// A home's scripts that hold code, each named by its timing.
const statCodeBoxes = (home: ScriptHome) => filledScripts(home).map((script) => [SCRIPT_TIMING_LABEL[script.timing], script.code] as const);

/** The loaded world's scripts with code: the world's first, then each stat's. Its own hook so only its readers re-render on an edit. */
function useWorldCode() {
  const { worldScripts, placeholders } = useGameData();
  // Unpinned: the code notice reads stat names outside any entry draft.
  const { stats } = useResolvedAuthoredWorld();
  const hasCode = statCodeBoxes({ scripts: worldScripts }).length > 0 || stats.some((stat) => statCodeBoxes(stat).length > 0);
  const text = () => [
    ...statCodeBoxes({ scripts: worldScripts }).map(([timing, code]) => `# World — ${timing}\n${code}`),
    ...stats.flatMap((stat) => statCodeBoxes(stat).map(([timing, code]) => (
      `# ${describePlaceholders(stat.name, placeholders) || 'Unnamed Stat'} — ${timing}\n${code}`
    ))),
  ].join('\n\n----\n\n');
  return { hasCode, text };
}

/** The warning that the loaded world runs scripts, unless the caller trusts it. */
const WorldCodeNotice = ({ trusted, onExamine }: { trusted: boolean; onExamine: () => void }) => {
  const { hasCode } = useWorldCode();
  if (!hasCode || trusted) return null;
  return (
    <WorldNotice tone="warning" icon={AlertTriangle} actionLabel="Examine Code" actionIcon={Code} onAction={onExamine}>
      This world runs scripts. Play it only if you trust where it came from.
    </WorldNotice>
  );
};

/** Every script in the loaded world, or the dev route's sample when the world holds none. */
const WorldCodeText = ({ devSample }: { devSample: string | null }) => {
  const { hasCode, text } = useWorldCode();
  return <>{devSample && !hasCode ? devSample : text()}</>;
};

/** The Help tab's note sits on the screen side of the tab, whichever edge the tab is on. */
const HELP_NOTE_SIDE = { right: 'left', left: 'right', top: 'bottom', bottom: 'top' } as const;

const MainMenu = ({ onStartGame, onLoadSaveGame, onReplayIntro, introActive = false, introSeenAtLaunch = true, onLibraryReady }: MainMenuProps) => {
  const isMountedRef = useRef(true);
  const onLibraryReadyRef = useRef(onLibraryReady);
  onLibraryReadyRef.current = onLibraryReady;
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);
  // Actions only: the menu stays mounted behind the World Editor, so a world read here re-renders it on every edit.
  const { loadWorldData, readWorldData } = useGameDataActions();
  const { showReadme, setShowReadme } = useReadmeVisibility();
  const { applyWorldPrompt, setApplyWorldPrompt } = useWorldPromptOptOut();
  const { worldPreset, setWorldPreset } = useWorldPromptPresets();
  // The preset list, and the store prompt listings download into; the pin is applied by GameViewer.
  const { builtinPresets, promptPresets, userPromptPresets, storeDownloadedPreset, activePresetId, selectPreset, requestSurface } = useSettings();
  const promptTarget = useMemo(
    () => promptLibraryTarget({ presets: userPromptPresets, store: storeDownloadedPreset }),
    [userPromptPresets, storeDownloadedPreset],
  );
  // The Mascot presets live in the Formaquestion settings, which every user of the hook shares.
  const [helpSettings, changeHelpSettings] = useHelpSettings();
  const mascotTarget = useMemo(
    () => mascotLibraryTarget(helpSettings.mascotPresets.mascots, {
      read: () => currentHelpSettings().mascotPresets,
      write: (mascotPresets) => changeHelpSettings({ mascotPresets }),
    }),
    [helpSettings.mascotPresets.mascots, changeHelpSettings],
  );
  /** A preset id as the player knows it, or undefined when nothing names that id any more. */
  const presetName = useCallback(
    (id: string | undefined) =>
      [...builtinPresets, ...promptPresets].find((preset) => preset.id === id)?.name,
    [builtinPresets, promptPresets],
  );
  const { promptWorld, promptWorldsBatch, promptImagesBatch, promptEntity, dialog: downscaleDialog } = useDownscalePrompt();
  const { exportWorld, dialog: worldExportDialog } = useWorldExport(promptWorld);
  const [selectedWorld, setSelectedWorld] = useState<WorldRecord | null>(null);
  const [showCredits, setShowCredits] = useState(false);
  // DEV only: a canned override the prompt viewer falls back to, so its dev route is reachable on a
  // library holding no world that rewrites a prompt. Never set in prod.
  const [devPromptSample, setDevPromptSample] = useState<WorldOverview | null>(null);
  const promptOverview = selectedWorld?.data?.worldOverview ?? devPromptSample ?? undefined;
  // DEV only: canned stat code the Custom Code Execution dialog falls back to on a world with none. Never set in prod.
  const [devCodeSample, setDevCodeSample] = useState<string | null>(null);
  // DEV only: canned rows for the Connect World References step, which in the app only opens mid-add inside
  // the World Editor. Never set in prod.
  const [devReferences, setDevReferences] = useState<ReferenceRow[] | null>(null);
  // DEV only: a canned world update review. Never set in prod.
  const [devWorldUpdate, setDevWorldUpdate] = useState<WorldUpdateReview | null>(null);
  // DEV only: a canned component update review. Never set in prod.
  const [devUpdates, setDevUpdates] = useState<{
    source: LibrarySource; sourceData: LinkableContent; rows: UpdateRow[];
    copies: Record<string, LinkableContent>;
  } | null>(null);
  const [devReferenceAnswers, setDevReferenceAnswers] = useState<ReferenceChoices>({});
  // Which passes the selected world rewrites — what the details notice names, what the viewer tabs, and
  // what the single opt-out declines. A world that stores a prompt but switched it off customizes nothing.
  const customPromptKinds = useMemo(() => customizedPromptKinds(promptOverview), [promptOverview]);
  // What the viewer names the prompts' placeholder chips by.
  const promptWorldData = selectedWorld?.data;
  const promptPlaceholders = useMemo(() => (promptWorldData ? allPlaceholders(promptWorldData) : undefined), [promptWorldData]);
  const promptPlaceholderOwners = useMemo(() => (promptWorldData ? placeholderOwners(promptWorldData) : undefined), [promptWorldData]);
  // Falls back to whichever kind the world does customize, so the viewer never opens on an empty tab.
  const [promptTab, setPromptTab] = useState<string>('narration');
  const shownPromptTab = customPromptKinds.includes(promptTab as WorldPromptKind)
    ? promptTab
    : customPromptKinds[0] ?? 'narration';
  // Changes vs Raw, reset every time the viewer opens: which one you last read is a reading preference for
  // that sitting, not a setting, and the diff is the view that answers "what did this world change".
  const [promptView, setPromptView] = useState<PromptDiffMode>('changes');
  // Library grid layout: "grid" (compact cards) or "detailed" (community-browser-style card + info
  // beneath). Kept per tab and persisted: the four libraries hold different-shaped things, and wanting
  // worlds as big cards says nothing about wanting the same of a hundred characters. Worlds keep the
  // original key, so an existing preference carries over rather than resetting to the default.
  const layoutCodec = { parse: (r: string) => (r === 'detailed' ? 'detailed' as const : 'grid' as const), serialize: (v: 'grid' | 'detailed') => v };
  const [worldsLayout, setWorldsLayout] = usePersistentState<'grid' | 'detailed'>(LAYOUT_MODE_KEY, 'grid', layoutCodec);
  const [entitiesLayout, setEntitiesLayout] = usePersistentState<'grid' | 'detailed'>(`${LAYOUT_MODE_KEY}_entities`, 'grid', layoutCodec);
  const [dictionariesLayout, setDictionariesLayout] = usePersistentState<'grid' | 'detailed'>(`${LAYOUT_MODE_KEY}_dictionaries`, 'grid', layoutCodec);
  const [modelsLayout, setModelsLayout] = usePersistentState<'grid' | 'detailed'>(`${LAYOUT_MODE_KEY}_models`, 'grid', layoutCodec);
  const [entityFilter, setEntityFilter] = usePersistentState<EntityLibraryFilter>(
    ENTITY_LIBRARY_FILTER_KEY, 'all', entityLibraryFilterCodec,
  );
  const entityPredicate = useMemo(() => entityLibraryPredicate(entityFilter), [entityFilter]);
  // Per-modal "collapse to single column" preference, persisted across sessions.
  const [worldModalCollapsed, setWorldModalCollapsed] = usePersistentState(
    WORLD_MODAL_COLLAPSED_KEY, false, boolCodec,
  );
  // Which content library the menu shows. Only "worlds" is populated for now; the rest swap to an empty view.
  const [cardType, setCardType] = useState<MainMenuCardTab>('worlds');
  useSurfaceTab('mainMenu', cardType);
  // The toggle drives whichever library is on screen; the other three keep theirs.
  const layoutMode = cardType === 'entities' ? entitiesLayout
    : cardType === 'dictionaries' ? dictionariesLayout
    : cardType === 'models' ? modelsLayout
    : worldsLayout;
  const setLayoutMode = cardType === 'entities' ? setEntitiesLayout
    : cardType === 'dictionaries' ? setDictionariesLayout
    : cardType === 'models' ? setModelsLayout
    : setWorldsLayout;
  const toggleWorldModalCollapsed = () => setWorldModalCollapsed((prev) => !prev);
  const [showWorldModal, setShowWorldModal] = useState(false);
  // World Editor as an in-place modal (keeps MainMenu mounted so it animates and only the world grid
  // refreshes on close). The editor's own back arrow + unsaved-changes prompt handle the dirty guard.
  const [showWorldEditor, setShowWorldEditor] = useState(false);
  // The open editor holds a world New World just made, not one from the library.
  const [editorOnNewWorld, setEditorOnNewWorld] = useState(false);
  // The Authoring Tour starts on that new world as soon as the editor opens.
  const [editorStartsTour, setEditorStartsTour] = useState(false);
  // A required source the world's last check found removed. Read from that recorded answer alone: a check
  // runs only when the author asks for one in the World Editor, so opening this menu makes no request and
  // an installed world stays playable offline. Editing and loading a save are never gated — repair lives in
  // the editor, and a game already under way keeps the content it started with.
  // Re-read on the editor closing as well as on the world changing: a check run in there writes the record
  // without touching the world, so keying on the world alone would hold a stale answer.
  const sourceBlock = useMemo(() => {
    if (!selectedWorld || showWorldEditor) return null;
    const record = readSourceCheck(selectedWorld.id);
    return sourceBlockReason(linkedSourceCopies(selectedWorld.data, record.required), record.results);
  }, [selectedWorld, showWorldEditor]);
  const duplicateBlock = supporterCopyBlock(selectedWorld, 'duplicate');
  const exportBlock = supporterCopyBlock(selectedWorld, 'exportWorld');
  const publishBlock = supporterCopyBlock(selectedWorld, 'publish');
  const [worldToDelete, setWorldToDelete] = useState<string | null>(null);
  const [warmingOffline, setWarmingOffline] = useState(false);
  const [showCharacterCustomization, setShowCharacterCustomization] = useState(false);
  const [showIntroReadme, setShowIntroReadme] = useState(false);
  // The global default persona: a library entity id, device-local.
  const [defaultPersona, setDefaultPersonaId] = useState(readDefaultPersona);
  const [defaultAvatar, setDefaultAvatarId] = useState(readUserDefaultAvatar);
  const entryFlow = useRef<EnterWorldFlowHandle>(null);

  const [showCodeModal, setShowCodeModal] = useState(false);
  const [showWorldPrompts, setShowWorldPrompts] = useState(false);
  // Every opening shows Changes, whichever view the last one was left on.
  useEffect(() => { if (showWorldPrompts) setPromptView('changes'); }, [showWorldPrompts]);
  const [showSettings, setShowSettings] = useState(false);
  // Forces Settings to a specific tab when something deep-links into it (the AI setup gate → Endpoint).
  // Cleared on close so the next deep-link re-triggers the modal's initialTab effect.
  const [settingsTab, setSettingsTab] = useState<SettingsTabId | undefined>(undefined);
  const [settingsEndpointTab, setSettingsEndpointTab] = useState<string | undefined>(undefined);
  const [showLoadDialog, setShowLoadDialog] = useState(false);
  useSettingsOpenRequest((tab, endpointTab) => {
    setSettingsTab(tab);
    setSettingsEndpointTab(endpointTab);
    setShowSettings(true);
  });
  // DEV dev-router: open Settings (or the Load menu) when the hash asks. Tree-shaken in prod.
  const devRoute = useDevRoute();
  // DEV: a faked VRAM read or class shows the AI setup gate's local walk.
  const devLocalGate = import.meta.env.DEV && !!(devRoute?.vram || devRoute?.vramClass);
  const isMobile = useIsMobile();
  // Whether this build can install an update. The Android app is always "mobile", so its version line has
  // to stay in the footer rather than collapsing into the ⋯ menu — an update offer nobody opens is no offer.
  const canUpdate = updateBridge() !== null;
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  // The age attestation every community surface waits on (see AgeGateContext).
  const { attested, gateOpen, requireAttestation } = useAgeGate();

  /**
   * Open Community Creations, asking for the age attestation first.
   *
   * Every way in comes through here — the menu button, a contest poster's View Entries, a notification
   * jumping to a listing, the dev router — so there is no side door past the gate. Declining simply
   * leaves it shut, and the next attempt asks again.
   */
  const openCommunityBrowser = useCallback((tab?: BrowseTab) => {
    requireAttestation({
      onAccept: () => {
        setCommunityTab(tab);
        setShowCommunityBrowser(true);
      },
    });
  }, [requireAttestation]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (devRoute?.modal === 'settings' || devRoute?.modal === 'settingsCompare' || devRoute?.modal === 'chipOptions') setShowSettings(true);
    if (devRoute?.modal === 'menu') setShowLoadDialog(true);
    if (devRoute?.modal === 'backup') { setSettingsTab('data'); setShowSettings(true); setBackupAfterSettings(true); }
    if (devRoute?.modal === 'community') openCommunityBrowser();
    // The likers list opens from a listing's details, so this route opens the catalog.
    if (devRoute?.modal === 'likers') openCommunityBrowser();
    // The add-on review opens from a published world, so this route opens the catalog too.
    if (devRoute?.modal === 'manageAddons') openCommunityBrowser();
    if (devRoute?.modal === 'profile') setShowProfileDialog(true);
    if (devRoute?.modal === 'feedbackHub') setShowFeedback(true);
    if (devRoute?.modal === 'adminPanel') setShowAdminPanel(true);
    if (['worldEditor', 'replaceSource', 'imageReplace', 'codeRename', 'replaceAll', 'savedElsewhere', 'deletedElsewhere', 'deleteWorldAvatar', 'deleteMediaEntry', 'weatherMaskEditor', 'appearancePreview', 'statAppearancePreview'].includes(devRoute?.modal ?? '')) setShowWorldEditor(true);
    if (devRoute?.modal === 'avatar') setShowCharacterCustomization(true);
    if (devRoute?.modal === 'aiSetup') setGate({ reason: 'firstRun' });
    if (devRoute?.modal === 'firstRun') setDevFirstRun(true);
    if (devRoute?.modal === 'credits') setShowCredits(true);
    // The prompt viewer reads a world's overrides, so it opens on a canned one rather than on whatever the
    // library happens to hold — a world really selected from a card still wins over it.
    if (devRoute?.modal === 'worldPrompts') {
      setShowWorldPrompts(true);
      void import('@/lib/devWorldPromptSample')
        .then(({ devWorldPromptOverview }) => setDevPromptSample(devWorldPromptOverview()));
    }
    if (devRoute?.modal === 'customCode') {
      setShowCodeModal(true);
      void import('@/lib/devPaneSamples').then(({ devCustomCodeSample }) => setDevCodeSample(devCustomCodeSample()));
    }
    // Library editors open on a blank draft — nothing is stored, so these are reachable on a fresh profile.
    // `fixture=gallery` opens it on an entity whose images carry Visibility rules.
    if (devRoute?.modal === 'entityEditor') {
      if (devRoute.fixture === 'gallery') {
        void import('@/lib/devPaneSamples').then(({ devGalleryEntity }) => setDraftEntity(devGalleryEntity(randomUUID())));
      } else setDraftEntity({ id: randomUUID(), name: 'New Entity' });
    }
    if (devRoute?.modal === 'dictionaryEditor') setDraftDictionary({ id: randomUUID(), name: 'New Dictionary', enabled: true, entries: [] });
    // The publish dialog names itself from a payload, so it opens on a canned world rather than on
    // whatever the library happens to hold — it is reachable on an empty profile that way.
    if (devRoute?.modal === 'publish') {
      void import('@/lib/devPublishSample').then(({ devPublishPayload }) => openPublish(devPublishPayload(devRoute.tab)));
    }
    // The connection step only opens partway through an add in the World Editor, so its dev route builds the
    // rows rather than the library item and the world that would raise them.
    if (devRoute?.modal === 'connectReferences') {
      void import('@/lib/devConnectReferencesSample').then(({ devReferenceRows, devReferenceChoices }) => {
        const rows = devReferenceRows();
        setDevReferences(rows);
        setDevReferenceAnswers(devReferenceChoices(rows));
      });
    }
    // The update review only opens behind a real library item and the worlds following it, so its dev
    // route builds the source, the copies, and the rows instead.
    if (devRoute?.modal === 'componentUpdates') {
      void import('@/lib/devComponentUpdateSample').then((sample) => setDevUpdates({
        source: sample.devUpdateSource(),
        sourceData: sample.devUpdateSourceData(),
        rows: sample.devUpdateRows(),
        copies: sample.devUpdateCopies(),
      }));
    }
    // The world update review only opens partway through updating an installed copy, so its dev route
    // builds the rows instead.
    if (devRoute?.modal === 'worldUpdate') {
      void import('@/lib/devWorldUpdateSample').then((sample) => setDevWorldUpdate(sample.devWorldUpdateReview()));
    }
    // Unlike the editors above, a model preview needs a real model — open the first one, if the library has any.
    if (devRoute?.modal === 'modelDetails') {
      setCardType('models');
      ModelStorageService.getModelMetadata().then(([first]) => first && setPreviewModelId(first.id));
    }
    // With no modal named, `tab` selects the library's card type — set here rather than by clicking the
    // switcher, so landing on a grid doesn't depend on that control's markup.
    if (!devRoute?.modal && devRoute?.tab && (MAIN_MENU_CARD_TABS as readonly string[]).includes(devRoute.tab)) {
      setCardType(devRoute.tab as typeof cardType);
    }
  }, [devRoute?.modal, devRoute?.tab, devRoute?.fixture, openCommunityBrowser]);

  // DEV: the Authoring Tour always runs on a world of its own, so its route opens a new blank one.
  useEffect(() => {
    if (devRoute?.modal === 'worldEditor' && devRoute.tour) loadWorldData(newBlankWorld(), true);
  }, [devRoute?.modal, devRoute?.tour, loadWorldData]);

  // DEV: the Layered Image editor opens on a new world that holds a rig.
  useEffect(() => {
    if (devRoute?.modal !== 'layeredEditor') return;
    setShowWorldEditor(true);
    let live = true;
    // `fixture=layeredPerf` opens the eight-Layer full-size rig the mobile probe measures.
    const world = devRoute.fixture === 'layeredPerf'
      ? import('@/lib/devLayeredPerf').then(({ devLayeredPerfWorld }) => devLayeredPerfWorld(newBlankWorld()))
      : import('@/lib/devFixtures').then(({ devLayeredWorld }) => devLayeredWorld(newBlankWorld()));
    void world.then((w) => { if (live) loadWorldData(w, true); });
    return () => { live = false; };
  }, [devRoute?.modal, devRoute?.fixture, loadWorldData]);

  // DEV: open the World Editor on a *stored* world. The `worldEditor` modal route opens a blank draft, so
  // authoring an existing world otherwise means clicking through the library grid.
  useEffect(() => registerDevHook('editWorld', async (id: string) => {
    const world = await WorldStorageService.getWorldData(id) as World;
    loadWorldData(world, false, { stored: true });
    setShowWorldEditor(true);
  }), [loadWorldData]);

  // --- AI setup gate -------------------------------------------------------------------------------
  // Only the first-run nudge lives here. Launching is never blocked: the unreachable-AI warning is raised in
  // the game view instead, so a broken endpoint doesn't strand the player on the menu.
  const { reachable, mode, blocker, recheck } = useAiReachable();
  const [gate, setGate] = useState<{ reason: GateReason } | null>(null);

  // The player took the gate's Start Playing action once setup finished — nothing is queued behind the
  // nudge, so just dismiss it.
  const handleGateReady = useCallback(() => setGate(null), []);

  // First-run nudge: once the intro is done and we know the bundled engine has nothing to run, offer the
  // download up front rather than letting them discover it by hitting a dead turn. Skippable, and only
  // ever shown once — the in-game gate is what catches it later.
  useEffect(() => {
    if (introActive || gate || reachable !== false || mode !== 'local') return;
    if (localStorage.getItem(AI_SETUP_SEEN_KEY)) return;
    localStorage.setItem(AI_SETUP_SEEN_KEY, '1');
    setGate({ reason: 'firstRun' });
  }, [introActive, gate, reachable, mode]);

  // First-run step: it follows the intro and the AI setup gate, which comes first on a desktop with no working
  // AI. The gate is still possible while the engine's state is unknown or the nudge is unseen.
  const [firstRunStepSeen, setFirstRunStepSeen] = useState(isFirstRunStepSeen);
  const [devFirstRun, setDevFirstRun] = useState(false);
  const aiGatePending = mode === 'local' && (reachable === null || (reachable === false && !aiSetupSeen()));
  const firstRunDue = devFirstRun || firstRunStepDue({ introSeenAtLaunch, firstRunStepSeen });
  const firstRunOpen = !introActive && !gate && !gateOpen && !aiGatePending && firstRunDue;
  const closeFirstRun = () => {
    markFirstRunStepSeen();
    setFirstRunStepSeen(true);
    setDevFirstRun(false);
  };

  // What's New opens once per version, after the startup steps; a fresh install records the version instead.
  const [whatsNewSeen, setWhatsNewSeen] = useState(whatsNewSeenVersion);
  useEffect(() => {
    if (!introSeenAtLaunch) markWhatsNewSeen(APP_VERSION);
  }, [introSeenAtLaunch]);
  const whatsNewIsDue = whatsNewDue({
    introSeenAtLaunch, seenVersion: whatsNewSeen, installedVersion: APP_VERSION, devBuild: import.meta.env.DEV,
  });
  // Starts the release fetch on load, so the summary is ready when the startup steps end.
  useEffect(() => {
    if (whatsNewIsDue) void releaseBodies(APP_VERSION, WHATS_NEW_PREFETCH_MS);
  }, [whatsNewIsDue]);
  const startupStepsWaiting = introActive || gate !== null || gateOpen || aiGatePending || firstRunDue;
  const changeWhatsNewOpen = useCallback((open: boolean) => {
    if (open) {
      markWhatsNewSeen(APP_VERSION);
      setWhatsNewSeen(APP_VERSION);
    }
    setWhatsNewOpen(open);
  }, []);
  useEffect(() => {
    if (whatsNewIsDue && !startupStepsWaiting) changeWhatsNewOpen(true);
  }, [whatsNewIsDue, startupStepsWaiting, changeWhatsNewOpen]);
  // The event poster, the CUDA notice and the menu tutorial stay held while What's New is due or open.
  const whatsNewHolds = whatsNewIsDue || whatsNewOpen;

  // Cold-load: fetch the save's world into GameData, then hand the save id to App to enter the game.
  // Orphaned saves are blocked inside the dialog, so `worldId` is always an installed world here.
  const handleColdLoad = async (saveId: string, worldId?: string) => {
    if (!worldId) return;
    try {
      const world = await WorldStorageService.getWorldData(worldId) as World;
      loadWorldData(world, false, { stored: true });
      setShowLoadDialog(false);
      onLoadSaveGame(saveId);
    } catch (error) {
      console.error('Cold-load failed:', error);
      if (!offerNewerContentUpdate(error)) toastError(error, { headline: "Couldn't load that save's world." });
    }
  };
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dictionaryImportRef = useRef<HTMLInputElement | null>(null);
  const entityImportRef = useRef<HTMLInputElement | null>(null);
  const modelImportRef = useRef<HTMLInputElement | null>(null);
  const [worlds, setWorlds] = useState<WorldRecord[]>([]);
  const [isLoadingWorlds, setIsLoadingWorlds] = useState(true);
  // One blank record per stored world, built from the id read that beats the metadata read to the screen.
  // The ids and their order are the same ones the metadata arrives in, so the grid the player waits in
  // front of is the grid they end up with: same tiles, same sizes, same folders, filled in where each tile is.
  const [skeletonWorlds, setSkeletonWorlds] = useState<WorldRecord[]>([]);
  // Local dictionary library (metadata only) shown on the Dictionaries tab.
  const [dictionaries, setDictionaries] = useState<DictionaryMetadata[]>([]);
  const [isLoadingDictionaries, setIsLoadingDictionaries] = useState(true);
  const [dictionaryToDelete, setDictionaryToDelete] = useState<string | null>(null);
  const [editingDictionaryId, setEditingDictionaryId] = useState<string | null>(null);
  // A blank dictionary being authored but not yet saved (New Dictionary → editor, persisted only on Save).
  const [draftDictionary, setDraftDictionary] = useState<Dictionary | null>(null);
  // Local character library (metadata only) shown on the Entities tab.
  const [entities, setEntities] = useState<EntityMetadata[]>([]);
  const [isLoadingEntities, setIsLoadingEntities] = useState(true);
  const [entityToDelete, setEntityToDelete] = useState<string | null>(null);
  // Local VRM library (metadata only) shown on the Models tab.
  const [models, setModels] = useState<ModelMetadata[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(true);
  const [modelToDelete, setModelToDelete] = useState<string | null>(null);
  const [previewModelId, setPreviewModelId] = useState<string | null>(null);
  // The saves and library entities that use the model queued for deletion; null while the scan runs.
  const [modelUsage, setModelUsage] = useState<ModelUsage | null>(null);
  const [editingEntityId, setEditingEntityId] = useState<string | null>(null);
  // A blank character being authored but not yet saved (New Entity → editor, persisted only on Save).
  const [draftEntity, setDraftEntity] = useState<Entity | null>(null);

  // Shared auth identity (header, publish gating, community browser). The profile forms live in AuthModals.
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<WorldRecord | null>(null);
  const [showProfileDialog, setShowProfileDialog] = useState(false);
  // Bumped when another tab signs in, so the identity below is re-read rather than left as this tab
  // found it. Signing in on formamorph.ai writes the same storage keys this build reads.
  const [adoptedSessionNonce, setAdoptedSessionNonce] = useState(0);

  // The two footer circles explain themselves, and only ever one of them is on screen: the profile circle
  // offers an account while signed out, the feedback circle appears once there is one.
  const helpLauncher = useHelpLauncher();
  const heldMenuTutorials = [
    ...(helpLauncher ? [] : [HELP_TAB_TUTORIAL_ID]),
    ...(!COMMUNITY_ENABLED || isAuthenticated ? ['main-menu-sign-in'] : []),
    ...(!COMMUNITY_ENABLED || !isAuthenticated ? ['main-menu-feedback'] : []),
  ];
  const { active: menuTutorial, nav: menuTutorialNav, dismiss: dismissMenuTutorial } = useTutorial('mainMenu', {
    active: !introActive && !firstRunDue && !whatsNewHolds,
    held: heldMenuTutorials,
  });
  // Opening the window, by the tab or by F1, reads the Help tab's note.
  useEffect(() => {
    if (helpLauncher?.open) dismissMenuTutorial(HELP_TAB_TUTORIAL_ID);
  }, [helpLauncher?.open, dismissMenuTutorial]);

  // Publish modal open state; the publish form/handlers live in the PublishModal component.
  const [showPublishModal, setShowPublishModal] = useState(false);
  // What the publish modal is publishing. Deliberately not cleared on close: the modal names itself from
  // the payload's kind, so dropping it would flash the title back to "World" during the fade-out.
  const [publishPayload, setPublishPayload] = useState<PublishPayload | null>(null);
  // Which local record the open payload came from. A world uses it to link itself to the listing it
  // becomes; a character or a dictionary uses it to name the library item its Compatible Worlds are
  // derived from. An Avatar has neither and passes none.
  const [publishLocalId, setPublishLocalId] = useState<string | undefined>(undefined);
  // The listing that record is linked to, which the modal preselects as the update target.
  const [publishLinkedId, setPublishLinkedId] = useState<string | undefined>(undefined);
  const openPublish = (payload: PublishPayload, localId?: string, linkedListingId?: string) => {
    setPublishPayload(payload);
    setPublishLocalId(localId);
    setPublishLinkedId(linkedListingId);
    setShowPublishModal(true);
  };

  /**
   * Publish a character, offering to shrink an oversized portrait first.
   *
   * Without this the upload reaches the server and is rejected with "Thumbnail exceeds maximum size of
   * 5MB" — a dead end in a dialog that never mentions thumbnails, and no way to act on it. The download
   * side already offers this choice; the publish side is where the big image actually comes from.
   */
  const publishEntity = async (entity: Entity, libraryDetails?: { author?: string }) => {
    if (supporterCopyBlock(entities.find((record) => record.id === entity.id), 'publish')) return;
    openPublish(
      await entityPublishPayload(await withCarriedVrm(await promptEntity(entity)), libraryDetails),
      entity.id,
      entities.find((record) => record.id === entity.id)?.sourceId,
    );
  };

  /**
   * Publish an Avatar, once its own file has been read and found to grant every right the catalog needs.
   *
   * A file that does not is refused here rather than by the server: the dialog would otherwise open on a
   * payload that could only be rejected, and the reason would arrive after the upload instead of before it.
   */
  const publishModel = async (model: { id: string; name: string }) => {
    if (supporterCopyBlock(models.find((record) => record.id === model.id), 'publish')) return;
    const attempt = await buildAvatarPublish(model);
    if (!attempt.allowed) {
      toast.error(attempt.message);
      return;
    }
    openPublish(attempt.payload, undefined, models.find((record) => record.id === model.id)?.sourceId);
  };

  /** Publish the selected world, unless it is a bundled world the player never edited. */
  const publishWorld = (world: WorldRecord) => {
    if (supporterCopyBlock(world, 'publish')) return;
    // A selected world always holds its migrated data (handleWorldSelection); WorldRecord is loose.
    const attempt = buildWorldPublish(world as WorldPublishTarget);
    if (!attempt.allowed) {
      toast.error(attempt.message);
      return;
    }
    openPublish(attempt.payload, world.id, typeof world.sourceId === 'string' ? world.sourceId : undefined);
  };
  const [showBackup, setShowBackup] = useState(false);
  const [backupStart, setBackupStart] = useState<BackupStart>({ kind: 'backup' });
  const openBackup = (start: BackupStart) => { setBackupStart(start); setShowBackup(true); };
  // The dev route opens Backup with Settings closed. It waits a task, so Settings hides the page before it
  // opens and never hides Backup & Restore itself.
  const [backupAfterSettings, setBackupAfterSettings] = useState(false);
  useEffect(() => {
    if (!backupAfterSettings) return;
    const timer = setTimeout(() => { setBackupAfterSettings(false); setBackupStart({ kind: 'backup' }); setShowBackup(true); }, 0);
    return () => clearTimeout(timer);
  }, [backupAfterSettings]);

  // A listing the reader asked for from somewhere else — a notification feed row. Held here because the
  // jump crosses two dialogs: the profile closes, the browser opens, and the browser opens the details.
  const [pendingListing, setPendingListing] = useState<{ id: string; kind: string } | null>(null);

  // Community Creations browser open state (the browser itself lives in <CommunityCreationsBrowser>).
  const [showCommunityBrowser, setShowCommunityBrowser] = useState(false);

  // Shared pan/zoom image viewer, opened by the local world modal and the community details modal.
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  // Source for the shared pan/zoom viewer, set by whichever modal's thumbnail was clicked.
  const [viewerImage, setViewerImage] = useState<{ src: string; alt: string }>({ src: '', alt: '' });
  const handleListingOpened = useCallback(() => setPendingListing(null), []);
  // Stable identities: each of these is handed to a tab that fetches, and an inline arrow would give a
  // new one on every render. The tabs guard themselves too, but a caller should not be the hazard.
  const handleNotificationsRead = useCallback(() => setFollowCountNonce((n) => n + 1), []);
  const handleBugsChange = useCallback(() => setBugCountNonce((n) => n + 1), []);
  const handleOpenListing = useCallback((listing: { id: string; kind: string }) => {
    requireAttestation({
      onAccept: () => {
        setShowProfileDialog(false);
        // A listing link in a feedback thread steps the Feedback window aside.
        setShowFeedback(false);
        setPendingListing(listing);
        // A no-op when the request came from a profile opened inside the browser: it is already open, and
        // the listing it was handed is what it reacts to either way.
        setShowCommunityBrowser(true);
      },
    });
  }, [requireAttestation]);

  // Lend the same jump to the profile dialog, which lives at the app root and cannot reach any of this.
  const { setListingOpener } = useUserProfile();
  useEffect(() => {
    setListingOpener(handleOpenListing);

    return () => setListingOpener(null);
  }, [setListingOpener, handleOpenListing]);

  // The same lending for Feedback: a suspended account is told to ask there, and the deletion flow that
  // tells it renders above this screen. Withdrawn on unmount, so the step offers no button it cannot honor.
  const { setFeedbackOpener } = useAccountDeletion();
  useEffect(() => {
    setFeedbackOpener(() => setShowFeedback(true));

    return () => setFeedbackOpener(null);
  }, [setFeedbackOpener]);

  const openImageViewer = (src: string | undefined, alt: string | undefined) => {
    if (!src) return;
    setViewerImage({ src, alt: alt || 'World image' });
    setImageViewerOpen(true);
  };

  // Admin "Manage Users" dialog: open state here; its list/paging/fetch live in the dialog component.
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  // Targets with an open report on them, for the badge on the Admin Panel button. Staff only, and zero
  // against a server without the feature — the button simply wears no badge there.
  const [openReports, setOpenReports] = useState(0);
  const [waitingReviews, setWaitingReviews] = useState(0);
  const listingReview = useListingReviewMeta(COMMUNITY_ENABLED && isAuthenticated && isStaff(currentUser));
  // Open reports plus waiting reviews: the work the Admin Panel button badges.
  const staffWork = openReports + waitingReviews;
  // Bumped after a resolution, so the badge follows the queue rather than the session.
  const [reportCountNonce, setReportCountNonce] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  // The loudest unread message, which is what colors the badge. Null when the inbox holds nothing new.
  const [messageSeverity, setMessageSeverity] = useState<string | null>(null);
  // Feedback threads — bugs and suggestions both — with a reply the user hasn't seen. Badged on the
  // Feedback button rather than the profile circle: that is where the threads are now, and a count is
  // easiest to act on sitting on the thing it is about.
  const [unreadBugs, setUnreadBugs] = useState(0);
  const feedbackLabel = unreadBugs > 0 ? `Feedback (${unreadBugs} unread)` : 'Feedback';
  // Bumped to re-read the bug count after a thread is opened or replied to.
  const [bugCountNonce, setBugCountNonce] = useState(0);
  const [showFeedback, setShowFeedback] = useState(false);
  // New work from the accounts this reader follows. Re-read on demand like the feedback half, since
  // opening the feed is what clears it.
  const [unreadFollows, setUnreadFollows] = useState(0);
  const [followCountNonce, setFollowCountNonce] = useState(0);
  // What the profile circle counts: the two channels that live behind it. Feedback replies are not in
  // it — they are behind their own button, wearing their own count.
  const unreadWaiting = unreadMessages + unreadFollows;
  // ...and it takes the color of the loudest thing in it, so a suspension notice does not arrive looking
  // like a bug reply. Only channels with something waiting are offered; the rest are simply absent.
  const unreadKind = badgeKind({
    messages: unreadMessages,
    messageSeverity,
    follows: unreadFollows,
  });
  // One announcement per session: the count is refetched whenever auth changes, and re-toasting the
  // same backlog on every refresh would be noise.
  const announcedUnreadRef = useRef(false);

  // Check authentication status on component mount (skipped when community features are disabled — the
  // hosted build never contacts the auth server).
  //
  // It also waits on the age attestation, which is what makes a held token harmless until the player has
  // answered: nothing here runs, so the badge reads below it stay off, and a decline — which signs the
  // token out — is never overtaken by a session this adopted first.
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !attested) return;
    const checkAuth = async () => {
      const isLoggedIn = AuthService.isAuthenticated();
      setIsAuthenticated(isLoggedIn);

      if (isLoggedIn) {
        const user = AuthService.getCurrentUser();
        setCurrentUser(user);

        // Refresh user profile
        try {
          const refreshedUser = await AuthService.fetchUserProfile();

          if (refreshedUser) {
            // Ensure we have a username
            if (!refreshedUser.username && user && user.username) {
              refreshedUser.username = user.username;
            }

            setCurrentUser(refreshedUser);
          } else {
            // Token expired or invalid
            setIsAuthenticated(false);
            setCurrentUser(null);
          }
        } catch (error) {
          console.error('Error refreshing user profile:', error);

          // If we failed to refresh but have a user with username, keep using it (no action needed).
        }
      }
    };

    checkAuth();
  }, [attested, adoptedSessionNonce]);

  // Reload the world grid from storage. Reused on mount and after the World Editor modal closes so the
  // grid reflects renames/edits/deletes without remounting MainMenu (mirrors refreshDictionaries/Entities).
  const refreshWorlds = useCallback(async (): Promise<WorldRecord[]> => {
    try {
      await WorldStorageService.initialize();
      const worldMetadata = await WorldStorageService.getWorldMetadata();
      const mapped = worldMetadata.map(world => ({
        ...world,
        isLoading: false,
        defaultName: DEFAULT_WORLDS.find(dw => dw.id === world.id)?.defaultName || world.name
      }));
      if (isMountedRef.current) setWorlds(mapped);
      // Returned as well as set: a caller that has to re-derive something from the fresh list can't read it
      // back out of state in the same tick.
      return mapped;
    } catch (error) {
      console.error('Error loading worlds:', error);
      return [];
    } finally {
      if (isMountedRef.current) setIsLoadingWorlds(false);
    }
  }, []);

  // A world stored behind the menu, such as a download that finishes after Community Creations closes, joins
  // the grid. Saves of worlds the grid already holds are edits, which their own surfaces resync.
  const worldIdsRef = useRef(new Set<string>());
  worldIdsRef.current = new Set(worlds.map((world) => world.id as string));
  useEffect(() => onWorldSavedHere((worldId) => {
    if (!worldIdsRef.current.has(worldId)) void refreshWorlds();
  }), [refreshWorlds]);

  /**
   * Bring the open world's card up to date with the edits just made to it.
   *
   * The card stays mounted behind the World Editor, so it is the first thing seen on the way back out —
   * and held as the state it was opened in, it went on showing the pre-edit name, description and
   * thumbnail until it was closed and clicked again.
   *
   * The record's own fields come from the metadata the grid refresh just fetched — that read carries no
   * world payload, so it is cheap and it keeps `editedAt` and friends honest. Only `data` is taken from
   * the editor's store instead of read back: on a world carrying real images that read is a `JSON.parse`
   * over megabytes of base64, long enough to paint the stale card first and correct it a moment later,
   * which is the flicker this exists to avoid. Same composition `handleWorldSelection` makes; the disk
   * round-trip for the payload is the only part swapped out.
   *
   * **The invariant this rests on:** at the moment the editor closes, the store equals what is on disk —
   * Save persists it, and Exit Without Saving has already run `discardChanges` to roll it back. An autosave
   * moves the baseline it rolls back to, and Exit waits for a running one, so both still end on disk's copy.
   * A future exit path that leaves the two apart (a recovery flow) has to read the payload back here.
   */
  const resyncSelectedWorld = useCallback((list: WorldRecord[], worldId: string) => {
    const record = list.find(w => w.id === worldId);
    if (!record) return;
    // Read at call time: on the Exit Without Saving path `discardChanges` rolls the store back in the same
    // handler that calls `onClose`, so a reader captured earlier would put the abandoned edits on the card.
    setSelectedWorld({ ...record, data: readWorldData() });
  }, [readWorldData]);

  // Seed missing default worlds and auto-update unedited ones to the newest bundled version. Runs every
  // launch (cheap when nothing changed); only a first-run seed toasts success/failure, while an in-place
  // update of an unedited default is announced so a shifted in-progress save isn't a surprise.
  useEffect(() => {
    const initializeWorlds = async () => {
      try {
        await WorldStorageService.initialize();
        // Ids alone: this read only ever answered "is the library empty", and asking for the metadata
        // deserialized every stored world to count them. It also arrives early enough to draw the grid.
        const existingIds = await WorldStorageService.getWorldIds();
        if (!isMountedRef.current) return;
        setSkeletonWorlds(existingIds.map((id) => ({ id, isLoading: true })));
        const firstRun = existingIds.length === 0;
        const libraryHasEntity = await EntityStorageService.hasEntities();
        const { failed, errors, updated } = await WorldStorageService.loadDefaultWorlds(DEFAULT_WORLDS, bundledWorlds, { libraryHasEntity });
        if (!isMountedRef.current) return;
        if (firstRun) {
          if (failed.length === 0) toast.success("Loaded default worlds");
          else toastError(new AggregateError(errors, "Default worlds failed to load"), {
            headline: failed.length < DEFAULT_WORLDS.length
              ? `Some default worlds failed to load: ${failed.join(", ")}`
              : "Failed to load default worlds",
          });
        }
        if (updated.length > 0) {
          toast.info(`Updated ${updated.length} default world${updated.length > 1 ? "s" : ""}: ${updated.join(", ")}`);
        }
      } catch (error) {
        console.error('Error seeding default worlds:', error);
      }
      await refreshWorlds();
      if (isMountedRef.current) onLibraryReadyRef.current?.();
    };

    initializeWorlds();
  }, [refreshWorlds]);

  // The first entity stored in the library seeds the worlds that wait for one.
  useEffect(() => EntityStorageService.subscribe(() => {
    void (async () => {
      const deleted = readDeletedDefaultWorlds();
      const stored = new Set(await WorldStorageService.getWorldIds());
      const waiting = DEFAULT_WORLDS.filter((w) => w.needsLibraryEntity && !stored.has(w.id) && !deleted.has(w.id));
      if (waiting.length === 0 || !(await EntityStorageService.hasEntities())) return;
      await WorldStorageService.loadDefaultWorlds(waiting, bundledWorlds);
      if (isMountedRef.current) await refreshWorlds();
    })().catch((error: unknown) => console.error('Error seeding default worlds:', error));
  }), [refreshWorlds]);

  // Load the local dictionary library metadata (no defaults to seed). Reused on mount and after the editor
  // modal closes so the grid reflects renames/edits.
  const refreshDictionaries = useCallback(async () => {
    try {
      await DictionaryStorageService.initialize();
      const metadata = await DictionaryStorageService.getDictionaryMetadata();
      setDictionaries(metadata);
    } catch (error) {
      console.error('Error loading dictionaries:', error);
    } finally {
      setIsLoadingDictionaries(false);
    }
  }, []);

  useEffect(() => { refreshDictionaries(); }, [refreshDictionaries]);

  // Load the local model library metadata, seeding the bundled model on the very first run. Seeding is a
  // no-op after that (a localStorage flag short-circuits it before the model is fetched).
  const refreshModels = useCallback(async () => {
    try {
      await ModelStorageService.initialize();
      await ModelStorageService.seedBundledAvatars();
      const metadata = await ModelStorageService.getModelMetadata();
      setModels(metadata);
    } catch (error) {
      console.error('Error loading models:', error);
    } finally {
      setIsLoadingModels(false);
    }
  }, []);

  useEffect(() => { refreshModels(); }, [refreshModels]);

  // Work out what a pending model deletion would affect, so the prompt can name the saves rather than warn
  // in the abstract. Runs when the dialog opens; the scan reads every save, so it isn't done up front.
  useEffect(() => {
    if (!modelToDelete) { setModelUsage(null); return; }
    let cancelled = false;
    findModelUsage(modelToDelete).then((usage) => { if (!cancelled) setModelUsage(usage); });
    return () => { cancelled = true; };
  }, [modelToDelete]);

  const setModelThumbnailSource = useAvatarThumbnails(models, setModels, cardType === 'models');

  // Load the local character library metadata. Reused on mount and after the editor modal closes.
  const refreshEntities = useCallback(async () => {
    try {
      await EntityStorageService.initialize();
      const metadata = await EntityStorageService.getEntityMetadata();
      setEntities(metadata);
    } catch (error) {
      console.error('Error loading characters:', error);
    } finally {
      setIsLoadingEntities(false);
    }
  }, []);

  useEffect(() => { refreshEntities(); }, [refreshEntities]);

  // A download writes to the browser's copy of the library, not this one, so the grids re-read on the way
  // out — the same handoff the World Editor modal has. Nothing here updates mid-browse, and nothing needs
  // to: the grids are behind a full-screen surface until this fires.
  const handleCommunityBrowserOpenChange = useCallback((next: boolean) => {
    setShowCommunityBrowser(next);
    if (next) return;
    setCommunityTab(undefined);
    void refreshWorlds();
    void refreshEntities();
    void refreshDictionaries();
  }, [refreshWorlds, refreshEntities, refreshDictionaries]);

  // A launcher start offers to merge the AppData profile's data. The dev route shows a canned step instead.
  const reloadMergedLists = useCallback(() => {
    void refreshWorlds();
    void refreshEntities();
    void refreshDictionaries();
    void refreshModels();
  }, [refreshWorlds, refreshEntities, refreshDictionaries, refreshModels]);
  const devMergeStep = import.meta.env.DEV && devRoute?.modal === 'profileMerge' ? devRoute.tab ?? 'offer' : null;
  const profileMerge = useProfileMerge({
    bridge: devMergeStep ? null : profileMergeBridge(),
    categoriesOf: mergeCategories,
    onMerged: reloadMergedLists,
  });
  const [devMergeView, setDevMergeView] = useState<ProfileMergeView | null>(null);
  const closeDevMerge = useCallback(() => setDevMergeView(null), []);
  useEffect(() => {
    if (!devMergeStep) return;
    let live = true;
    void import('@/lib/devProfileMergeSample').then(({ devProfileMergeView }) => {
      if (live) setDevMergeView(devProfileMergeView(devMergeStep));
    });
    return () => { live = false; };
  }, [devMergeStep]);

  // Importing a component file: the worlds it says it suits, and the update review a file whose source is
  // already in the library opens instead.
  const findAssociatedWorld = useCallback((listingId: string) => {
    setPendingListing({ id: listingId, kind: 'world' });
    setShowCommunityBrowser(true);
  }, []);
  const componentImported = useCallback((kind: 'entity' | 'dictionary') => {
    void (kind === 'dictionary' ? refreshDictionaries() : refreshEntities());
  }, [refreshDictionaries, refreshEntities]);
  const {
    reviewFile: reviewComponentFile, storeFile: storeComponentFile, dialogs: componentImportDialogs,
  } = useComponentFileImport({
    onFindWorld: findAssociatedWorld,
    onImported: componentImported,
  });

  // DEV: the import review only opens for a chosen file that names worlds, so its dev route supplies one.
  // Its own effect rather than the main dev-route one, which runs before this hook is declared.
  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.modal !== 'importComponent') return;
    void import('@/lib/devImportComponentSample').then(async (sample) => {
      await reviewComponentFile('entity', sample.devImportContent(), await sample.devImportLinks());
    });
  }, [devRoute?.modal, reviewComponentFile]);

  const handleWorldSelection = async (worldId: string) => {
    // Its stored copy is about to be rewritten with the re-encoded images.
    if (isWorldOptimizing(worldId)) return;
    try {
      const worldData = await WorldStorageService.getWorldData(worldId);
      const selectedWorld = worlds.find(w => w.id === worldId);

      if (worldData && selectedWorld) {
        // Cache the migrated world (not the raw one) so downstream reuse — duplicate, Avatar checks —
        // sees the current shape instead of the legacy input.
        const { world: migrated } = loadWorldData(worldData as World, true, { stored: true });
        setSelectedWorld({
          ...selectedWorld,
          data: migrated
        });
        setShowWorldModal(true);
      }
    } catch (error) {
      if (!offerNewerContentUpdate(error)) console.error('Error loading world data:', error);
    }
  };

  // The one store step for an imported book, from a bare dictionary file or a character card.
  const storeImportedDictionary = async (book: Dictionary, links: ComponentFileLinks, libraryDetails?: { author?: string }) => {
    // A file naming a listing refreshes the copy the player already holds, rather than adding a second row.
    if (links.source?.sourceId) {
      await storeComponentFile('dictionary', book, links, libraryDetails);
      return;
    }
    const now = new Date().toISOString();
    await DictionaryStorageService.storeDictionary({ id: book.id, name: book.name, createdAt: now, lastAccessed: now, data: book, libraryDetails });
    setDictionaries(prev => [...prev, { id: book.id, name: book.name, entryCount: book.entries.length, createdAt: now, lastAccessed: now, author: libraryDetails?.author, libraryDetails }]);
  };

  // Import one or more world `.json` files into the library. Bad files are skipped; a single combined
  // Optimize/Downscale prompt covers all of them. A single-file import still opens the world's details.
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = filesFrom(event);
    if (!files.length) return;

    const worldNoun = { one: 'world', many: 'worlds' };
    const parsed: { world: World; id: string; fileName: string }[] = [];
    const skipped: SkippedImport[] = [];
    let stored = 0;
    for (const file of files) {
      try {
        // Sanitize at the import boundary: the worker reads, parses and migrates the file to the current
        // version (off-thread: an image-heavy world is tens of MB), then we settle what its bundled content follows.
        const migrated = await parseWorldFile(file);
        assertWorldFields(migrated);
        const { world, warning } = withImportedWorldTools(await resolveImportedWorld(migrated));
        if (warning) toast.warning(warning);
        const id = `uploaded-${randomUUID()}`;
        world.id = id;
        parsed.push({ world, id, fileName: file.name });
      } catch (error) {
        console.error('Error parsing world file:', file.name, error);
        skipped.push({ fileName: file.name, cause: worldFileCause(error), error });
      }
    }

    if (parsed.length) {
      const mode = await promptWorldsBatch(parsed.map((p) => p.world));
      const now = new Date().toISOString();
      // Progress is counted in images across the whole batch, ticked as each world's slots encode.
      const totals = parsed.map((p) => (mode === 'off' ? 0 : countWorldImages(p.world)));
      const grandTotal = totals.reduce((a, b) => a + b, 0);
      const storeAll = async (tick: (done: number) => void) => {
        let last: { id: string; data: World } | null = null;
        let base = 0;
        for (const [i, { world, id, fileName }] of parsed.entries()) {
          // Storing is guarded per world: one failed store must not abort the rest of the batch.
          try {
            const data = mode === 'off' ? world : await applyWorldOptimize(world, mode, (done) => tick(base + done));
            data.id = id;
            const name = data.worldOverview?.name || 'Uploaded World';
            const description = data.worldOverview?.description || 'Custom uploaded world';
            await WorldStorageService.storeWorld({ id, name, description, thumbnail: coverData(data.worldOverview), data });
            setWorlds(prev => [...prev, { id, name, description, thumbnail: coverData(data.worldOverview), tags: data.worldOverview?.tags || [], createdAt: now, lastAccessed: now, isLoading: false }]);
            stored++;
            last = { id, data };
          } catch (error) {
            console.error('Error storing world:', world.worldOverview?.name, error);
            skipped.push({ fileName, cause: storageCause(error, worldNoun), error });
          }
          base += totals[i];
        }
        return last;
      };
      const last = grandTotal ? await withOptimizeProgress(grandTotal, storeAll) : await storeAll(() => {});
      // A lone import opens the world's details; a batch only adds the cards.
      if (files.length === 1 && last) {
        const d = last.data;
        loadWorldData(d, true, { stored: true });
        setSelectedWorld({ id: last.id, name: d.worldOverview?.name || 'Uploaded World', description: d.worldOverview?.description || 'Custom uploaded world', thumbnail: coverData(d.worldOverview), createdAt: now, lastAccessed: now, data: d });
        setShowWorldModal(true);
      }
    }
    // A lone success needs no toast — the details modal above already shows what landed.
    if (files.length > 1 || skipped.length) importReportToast(stored, skipped, worldNoun);
  };

  // Import one or more dictionary files: `.json`, or a NovelAI lorebook `.png`. Bad files are skipped. `parseDictionaryImport`
  // regenerates the book + entry ids, so re-imports never collide.
  const importDictionaryFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = filesFrom(event);
    if (!files.length) return;
    const parsed: { book: Dictionary; report: ImportReport; links: ComponentFileLinks; libraryDetails?: { author?: string }; fileName: string }[] = [];
    let ok = 0;
    const skipped: SkippedImport[] = [];
    const reports: StoredImport[] = [];
    for (const file of files) {
      try {
        // Foreign lorebooks (ST / character cards) carry no internal name — fall back to the filename.
        const fallbackName = file.name.replace(/\.[^.]+$/, '');
        const raw = await readDictionaryImportRaw(file);
        parsed.push({ ...parseDictionaryImport(raw, fallbackName), links: readComponentFileLinks(raw), libraryDetails: readLibraryDetails(raw), fileName: file.name });
      } catch (error) {
        console.error('Error importing dictionary:', file.name, error);
        skipped.push({ fileName: file.name, cause: dictionaryFileCause(error), error });
      }
    }

    // A lone file that carries relationships is reviewed; everything else goes straight to the library.
    if (parsed.length === 1 && !skipped.length && hasComponentLinks(parsed[0].links)) {
      await reviewComponentFile('dictionary', parsed[0].book, parsed[0].links, parsed[0].libraryDetails);
      return;
    }

    for (const { book, report, links, libraryDetails, fileName } of parsed) {
      try {
        await storeImportedDictionary(book, links, libraryDetails);
        ok++;
        reports.push({ fileName, report });
      } catch (error) {
        console.error('Error importing dictionary:', book.name, error);
        skipped.push({ fileName, cause: storageCause(error, DICTIONARY_NOUN), error });
      }
    }
    await refreshDictionaries();
    if (ok || skipped.length) importReportToast(ok, skipped, DICTIONARY_NOUN, '', reports);
  };

  // Import one or more character images (our WebP cards or SillyTavern PNGs) into the library. One combined
  // Optimize/Downscale prompt covers every portrait; any lorebooks embedded in the cards are added too.
  const importEntityFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    let files = filesFrom(event);
    if (!files.length) return;
    const backupFlags = await Promise.all(files.map(isStPersonaBackupFile));
    const backups = files.filter((_, index) => backupFlags[index]);
    if (backups.length) {
      await importStPersonas(backups, files.filter((file) => !isJsonFile(file)));
      files = files.filter((file) => isJsonFile(file) && !backups.includes(file));
      if (!files.length) return;
    }

    const entityNoun = { one: 'entity', many: 'entities' };
    const parsed: (Awaited<ReturnType<typeof importCharacterFile>> & { fileName: string })[] = [];
    const skipped: SkippedImport[] = [];
    const reports: StoredImport[] = [];
    let lorebooks = 0;
    for (const file of files) {
      try { parsed.push({ ...(await importCharacterFile(file)), fileName: file.name }); }
      catch (error) {
        console.error('Error importing character:', file.name, error);
        skipped.push({ fileName: file.name, cause: writtenCause(error, 'Formamorph cannot read this file.'), error });
      }
    }

    // A lone card that carries relationships is reviewed. Its portrait still goes through the downscale
    // offer first, so the review stores the same picture an ordinary import would.
    if (parsed.length === 1 && !skipped.length && hasComponentLinks(parsed[0].links)) {
      const mode = await promptImagesBatch(embeddedImageFiles(parsed[0].entity), IMAGE_CAPS.entity);
      const record = await applyEntityImagesOptimize(parsed[0].entity, mode, () => {});
      await reviewComponentFile('entity', record, parsed[0].links, parsed[0].libraryDetails);
      return;
    }

    if (parsed.length) {
      const mode = await promptImagesBatch(parsed.flatMap((p) => embeddedImageFiles(p.entity)), IMAGE_CAPS.entity);
      const now = new Date().toISOString();
      let stored = 0;
      const total = mode === 'off' ? 0 : parsed.reduce((n, p) => n + embeddedImageFiles(p.entity).length, 0);
      const storeAll = async (tick: (done: number) => void) => {
        let done = 0;
        for (const { entity, book, links, libraryDetails, fileName, report, bookReport } of parsed) {
          let cardReport = report;
          // Guarded per card: a portrait can blow the storage quota mid-batch, and that must not drop the rest.
          try {
            const record = await applyEntityImagesOptimize(entity, mode, () => tick(++done));
            // A card naming a listing goes through the same store a reviewed one does, so a batch import
            // refreshes the copy the player already holds rather than adding a second row of one name.
            if (links.source?.sourceId) {
              await storeComponentFile('entity', record, links, libraryDetails);
              await refreshEntities();
            } else {
              await EntityStorageService.storeEntity({ id: record.id, name: record.name, createdAt: now, lastAccessed: now, data: record, libraryDetails });
              setEntities(prev => [...prev, { id: record.id, name: record.name, image: entityPicture(record), createdAt: now, lastAccessed: now, tags: libraryDetails?.tags ?? record.tags, author: libraryDetails?.author, libraryDetails }]);
            }
            stored++;
          } catch (error) {
            console.error('Error storing character:', entity.name, error);
            skipped.push({ fileName, cause: storageCause(error, entityNoun), error });
            continue; // the card never landed, so its lorebook has nothing to attach to
          }
          if (book) {
            // The card's creator is its book's author too. A failed book is skipped; the card still landed.
            try {
              await storeImportedDictionary(book, {}, libraryDetails?.author ? { author: libraryDetails.author } : undefined);
              lorebooks++;
              cardReport = mergeImportReports(cardReport, bookReport);
            } catch (error) {
              console.error('Error adding lorebook for:', entity.name, error);
              skipped.push({ fileName: `the lorebook in ${fileName}`, cause: storageCause(error, DICTIONARY_NOUN), error });
            }
          }
          reports.push({ fileName, report: cardReport });
        }
      };
      if (total) await withOptimizeProgress(total, storeAll);
      else await storeAll(() => {});
      importReportToast(stored, skipped, entityNoun, lorebooks ? `, ${lorebooks} lorebook${lorebooks === 1 ? '' : 's'}` : '', reports);
    } else if (skipped.length) {
      importReportToast(0, skipped, entityNoun);
    }
  };

  // Import a SillyTavern persona backup. The other picked files are its avatars, matched by filename.
  const importStPersonas = async (backups: File[], images: File[]) => {
    if (backups.length > 1) {
      toast.error('Pick one persona backup at a time.');
      return;
    }
    let backup: Awaited<ReturnType<typeof readStPersonaFiles>>;
    try {
      backup = await readStPersonaFiles(backups[0], images);
    } catch (err) {
      toastError(err, 'Could not read that persona backup.');
      return;
    }
    const mode = await promptImagesBatch(backup.personas.flatMap((p) => embeddedImageFiles(p.entity)), IMAGE_CAPS.entity);
    const now = new Date().toISOString();
    const failed = new Set<string>();
    const total = mode === 'off' ? 0 : backup.personas.filter((p) => p.entity.images?.length).length;
    const storeAll = async (tick: (done: number) => void) => {
      let done = 0;
      for (const { entity } of backup.personas) {
        try {
          const record = await applyEntityImagesOptimize(entity, mode, () => tick(++done));
          await EntityStorageService.storeEntity({ id: record.id, name: record.name, createdAt: now, lastAccessed: now, data: record });
        } catch (err) {
          console.error('Error storing persona:', entity.name, err);
          failed.add(entity.id);
        }
      }
    };
    if (total) await withOptimizeProgress(total, storeAll);
    else await storeAll(() => {});
    await refreshEntities();

    const storedDefault = backup.defaultId && !failed.has(backup.defaultId) ? backup.defaultId : undefined;
    const libraryPersonas = new Set(entities.filter((entity) => entity.persona).map((entity) => entity.id));
    const nextDefault = importedDefaultPersona(defaultPersona, libraryPersonas, storedDefault);
    if (nextDefault) {
      setDefaultPersona(nextDefault);
      setDefaultPersonaId(nextDefault);
    }

    const stored = backup.personas.length - failed.size;
    const summary = `Imported ${stored} persona${stored === 1 ? '' : 's'}${nextDefault ? ', and set the default persona' : ''}.`;
    const report = stPersonaReport(backup, failed);
    if (!report.length) {
      toast.success(summary);
      return;
    }
    toast.warning(
      <div>
        <p>{summary} Check these:</p>
        <ul className="mt-1 list-disc pl-4">
          {report.map((line, i) => <li key={i}>{line}</li>)}
        </ul>
      </div>,
      { autoClose: false },
    );
  };

  // Import one or more .vrm/.glb files into the model library. A file whose bytes are already stored asks
  // before adding a second copy — these run to tens of megabytes, so a silent duplicate is expensive.
  const importModelFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = filesFrom(event);
    if (!files.length) return;

    const avatarNoun = { one: 'player avatar', many: 'player avatars' };
    const skipped: SkippedImport[] = [];
    let stored = 0;
    for (const file of files) {
      try {
        const duplicate = await ModelStorageService.findDuplicate(file);
        // Declining a duplicate is the player's choice: the file is neither imported nor skipped.
        if (duplicate && !window.confirm(`"${duplicate.name}" is already in your library, and this file is identical.\n\nAdd it again anyway?`)) continue;
        await ModelStorageService.addModel(file);
        stored++;
      } catch (error) {
        console.error('Error importing model:', file.name, error);
        skipped.push({ fileName: file.name, cause: storageCause(error, avatarNoun), error });
      }
    }
    await refreshModels();
    if (stored || skipped.length) importReportToast(stored, skipped, avatarNoun);
  };

  // Open the editor on a blank character DRAFT — nothing is stored until the user hits Save in the editor.
  const handleCreateNewEntity = () => {
    setDraftEntity({ id: randomUUID(), name: 'New Entity' });
  };

  // Open the editor on a blank dictionary DRAFT — nothing is stored until the user hits Save in the editor.
  const handleCreateNewDictionary = () => {
    setDraftDictionary({ id: randomUUID(), name: 'New Dictionary', enabled: true, entries: [] });
  };

  /** The signed-in account, for the author line that tells two same-named library items apart. */
  const signedInId = String(currentUser?.id ?? '') || undefined;

  // Enter World, the tour's Play and the dev route all start here, so they share these checks.
  const startEntry = () => {
    // The world modal carries the block's message and its repair.
    if (sourceBlock) {
      setShowWorldModal(true);
      return;
    }
    setShowWorldModal(false);
    entryFlow.current?.start();
  };

  const devEntryActions = useRef({ select: handleWorldSelection, start: startEntry });
  useEffect(() => { devEntryActions.current = { select: handleWorldSelection, start: startEntry }; });
  const [devEntryPending, setDevEntryPending] = useState(false);
  const devEntryRoute = useRef<typeof devRoute>(null);
  const [devEntryWorld, setDevEntryWorld] = useState<string | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.modal !== 'enterWorld' || !worlds.length) return;
    if (devEntryRoute.current === devRoute) return;
    devEntryRoute.current = devRoute;
    const fixture = devRoute.fixture;
    if (!fixture) { setDevEntryWorld(devRoute.tab ?? worlds[0].id); return; }
    // A fixture's world is stored first, so entry runs on a library world.
    void (async () => {
      const { loadDevFixture } = await import('@/lib/devFixtures');
      const fx = await loadDevFixture(fixture);
      if (!fx) return;
      const { world } = fx;
      await WorldStorageService.storeWorld({ id: world.id, name: world.worldOverview.name, description: world.worldOverview.description, thumbnail: coverData(world.worldOverview), data: world });
      await refreshWorlds();
      setDevEntryWorld(world.id);
    })();
  }, [devRoute, worlds, refreshWorlds]);
  useEffect(() => {
    if (!import.meta.env.DEV || !devEntryWorld || !worlds.some((w) => w.id === devEntryWorld)) return;
    setDevEntryWorld(null);
    void devEntryActions.current.select(devEntryWorld).then(() => setDevEntryPending(true));
  }, [devEntryWorld, worlds]);
  useEffect(() => {
    if (!import.meta.env.DEV || !devEntryPending || !selectedWorld) return;
    setDevEntryPending(false);
    devEntryActions.current.start();
  }, [devEntryPending, selectedWorld]);

  // The Authoring Tour's Play: once the saved world is the selected one, enter it as Enter World does.
  const [playAfterTour, setPlayAfterTour] = useState<string | null>(null);
  const startEntryRef = useRef(startEntry);
  useEffect(() => { startEntryRef.current = startEntry; });
  useEffect(() => {
    if (!playAfterTour || selectedWorld?.id !== playAfterTour) return;
    setPlayAfterTour(null);
    startEntryRef.current();
  }, [playAfterTour, selectedWorld]);
  // Starts a bundled world on Quick Start's defaults. A world the seeder hasn't stored yet loads from the bundled
  // copy under the same id, so a save of that game belongs to the world the seeder stores next.
  const [quickStartAfterLoad, setQuickStartAfterLoad] = useState<string | null>(null);
  const quickStartWorld = async (worldId: string) => {
    const seed = DEFAULT_WORLDS.find((w) => w.id === worldId);
    if (!seed) return;
    try {
      let stored = true;
      let data: World;
      try {
        data = await WorldStorageService.getWorldData(worldId) as World;
      } catch (error) {
        // Only an absent world falls back; a stored copy that won't read is a real failure.
        if (error !== WORLD_NOT_FOUND) throw error;
        stored = false;
        data = seedWorldData(JSON.parse(await bundledWorlds.read(worldId)), seed);
      }
      if (!isMountedRef.current) return;
      const { world: migrated } = loadWorldData(data, true, { stored });
      const now = new Date().toISOString();
      setSelectedWorld({
        id: worldId,
        name: migrated.worldOverview?.name || seed.defaultName,
        description: migrated.worldOverview?.description || '',
        thumbnail: coverData(migrated.worldOverview),
        createdAt: now,
        lastAccessed: now,
        data: migrated,
      });
      setQuickStartAfterLoad(worldId);
    } catch (error) {
      console.error('Could not start the world:', error);
      toastError(error, { headline: "Couldn't start that world. Try again." });
    }
  };
  useEffect(() => {
    if (!quickStartAfterLoad || selectedWorld?.id !== quickStartAfterLoad) return;
    setQuickStartAfterLoad(null);
    entryFlow.current?.quickStart();
  }, [quickStartAfterLoad, selectedWorld]);

  /** Closes the World Editor and reloads the world grid, which the caller reads back. */
  const closeWorldEditor = () => {
    setShowWorldEditor(false);
    setEditorOnNewWorld(false);
    setEditorStartsTour(false);
    return refreshWorlds();
  };
  const playFromEditor = (worldId: string) => {
    void closeWorldEditor().then((list) => {
      if (!list.some((w) => w.id === worldId)) {
        toast.error('Your world is saved. Open it from the library to play.');
        return;
      }
      resyncSelectedWorld(list, worldId);
      setPlayAfterTour(worldId);
    });
  };
  /** The editor's own exit: close it and follow the open world into the reloaded grid. */
  const exitWorldEditor = () => {
    const openId = selectedWorld?.id;
    void closeWorldEditor().then((list) => (openId ? resyncSelectedWorld(list, openId) : undefined));
  };

  // --- Surface requests ------------------------------------------------------------------------------
  const surfaceNav = useSurfaceNav();
  // The World Editor's leave step, which asks about unsaved edits before it lets go.
  const editorLeaveRef = useRef<((then: () => void) => void) | null>(null);
  const openSurfaceHere = (steps: SurfaceSteps) => {
    surfaceNav.land(steps);
    // No game is running, so a game surface opens the saves that lead into one.
    if (steps.view === 'gameViewer') { setShowLoadDialog(true); return; }
    const cardTab = stepTab(steps, 'mainMenu');
    if (cardTab) setCardType(cardTab);
    switch (steps.dialog) {
      case 'settings': {
        const landing = settingsLanding(steps);
        if (landing.tab) setSettingsTab(landing.tab);
        if (landing.endpointTab) setSettingsEndpointTab(landing.endpointTab);
        setShowSettings(true);
        break;
      }
      // The editor edits the open world. With none open, the library is where one is picked.
      case 'worldEditor':
        if (selectedWorld || showWorldEditor) setShowWorldEditor(true);
        else setCardType('worlds');
        break;
      // Held as the browser's own tab request, so it outlasts the landing and an age gate's answer.
      case 'community': {
        const tab = stepTab(steps, 'community');
        if (!showCommunityBrowser) openCommunityBrowser(tab);
        else if (tab) setCommunityTab(tab);
        break;
      }
      case 'profile':
        if (isAuthenticated) setShowProfileDialog(true);
        else requestSignIn();
        break;
      case 'auth': if (!isAuthenticated) requestSignIn(); break;
      case 'feedbackHub': setShowFeedback(true); break;
      case 'menu': setShowLoadDialog(true); break;
      // Backup and Restore start from the Data tab's buttons.
      case 'backup': setSettingsTab('data'); setShowSettings(true); break;
      case 'avatar': setShowCharacterCustomization(true); break;
      case 'aiSetup': setGate({ reason: 'firstRun' }); break;
      case 'intro': onReplayIntro?.(); break;
    }
  };
  useSurfaceOpenRequest((steps, clear) => {
    clear();
    const leave = editorLeaveRef.current;
    // Settings and the World Editor open over the editor; a surface the page opens closes it.
    if (!showWorldEditor || !landsOnPage(steps) || !leave) {
      openSurfaceHere(steps);
      return;
    }
    leave(() => { exitWorldEditor(); openSurfaceHere(steps); });
  });

  /**
   * Download this world's linked pictures into the on-device cache so it stays viewable without a connection.
   * Nothing is written back into the world — the cache is keyed by URL and read only when rendering.
   */
  const handleMakeAvailableOffline = async () => {
    if (!selectedWorld) return;
    const urls = remoteWorldImages(selectedWorld.data);
    setWarmingOffline(true);
    try {
      const { cached, failed } = await withOptimizeProgress(
        urls.length,
        (tick) => warmCachedImages(urls, (done) => tick(done)),
        'Saving images for offline',
      );
      if (failed) {
        // Named as the host's choice rather than a fault of the world: the images still show online.
        toast.warning(`${cached} of ${urls.length} images saved. ${failed} couldn't be downloaded and still need a connection.`);
      } else {
        toast.success(`This world's ${cached} linked image${cached === 1 ? '' : 's'} are available offline.`);
      }
    } catch (error) {
      toastError(error, { headline: 'Could not save the images for offline use' });
    } finally {
      setWarmingOffline(false);
    }
  };

  const handleDuplicateWorld = async () => {
    try {
      if (!selectedWorld) {
        toast.error('No world selected to duplicate');
        return;
      }
      if (supporterCopyBlock(selectedWorld, 'duplicate')) return;

      // Get the current world data
      const worldToDuplicate = selectedWorld!.data;
      const folder = worldTiles.groupOfItem(selectedWorld.id);

      // Generate a unique ID for the duplicated world
      const worldId = `duplicate-${randomUUID()}`;

      // Create a copy of the world with a new ID and modified name
      const duplicatedWorld = {
        ...worldToDuplicate,
        id: worldId,
        worldOverview: {
          ...worldToDuplicate.worldOverview,
          name: `${worldToDuplicate.worldOverview.name || 'World'} (Copy)`,
        }
      };

      // Store the duplicated world
      await WorldStorageService.storeWorld({
        id: worldId,
        name: duplicatedWorld.worldOverview.name,
        description: duplicatedWorld.worldOverview.description || 'Duplicated world',
        thumbnail: coverData(duplicatedWorld.worldOverview),
        data: duplicatedWorld
      });

      // Add the duplicated world to the local list
      setWorlds(prev => [...prev, {
        id: worldId,
        name: duplicatedWorld.worldOverview.name,
        description: duplicatedWorld.worldOverview.description || 'Duplicated world',
        thumbnail: coverData(duplicatedWorld.worldOverview),
        tags: duplicatedWorld.worldOverview.tags || [],
        isLoading: false
      }]);
      if (folder) worldTiles.addTo(worldId, folder.id);

      // Close the world modal
      setShowWorldModal(false);

      toast.success('World duplicated');
    } catch (error) {
      console.error('Error duplicating world:', error);
      toastError(error, { headline: 'Failed to duplicate world' });
    }
  };

  // The copy joins the original's folder, if it has one.
  const handleDuplicateEntity = async (id: string) => {
    if (supporterCopyBlock(entities.find((entity) => entity.id === id), 'duplicate')) return;
    try {
      const folder = entityTiles.groupOfItem(id);
      const details = entities.find((entity) => entity.id === id)?.libraryDetails;
      const now = new Date().toISOString();
      const copy = libraryCopy(await EntityStorageService.getEntityData(id), details);
      await EntityStorageService.storeEntity({ ...copy, createdAt: now, lastAccessed: now });
      await refreshEntities();
      if (folder) entityTiles.addTo(copy.id, folder.id);
      toast.success('Entity duplicated');
    } catch (error) {
      toastError(error, { headline: 'Failed to duplicate entity' });
    }
  };

  const handleDuplicateDictionary = async (id: string) => {
    if (supporterCopyBlock(dictionaries.find((dictionary) => dictionary.id === id), 'duplicate')) return;
    try {
      const folder = dictionaryTiles.groupOfItem(id);
      const details = dictionaries.find((dictionary) => dictionary.id === id)?.libraryDetails;
      const now = new Date().toISOString();
      const copy = libraryCopy(await DictionaryStorageService.getDictionaryData(id), details);
      await DictionaryStorageService.storeDictionary({ ...copy, createdAt: now, lastAccessed: now });
      await refreshDictionaries();
      if (folder) dictionaryTiles.addTo(copy.id, folder.id);
      toast.success('Dictionary duplicated');
    } catch (error) {
      toastError(error, { headline: 'Failed to duplicate dictionary' });
    }
  };

  const handleCreateNewWorld = async ({ tour = false }: { tour?: boolean } = {}) => {
    try {
      // Load the blank world into context for editing; it is NOT persisted until the user hits Save World
      // (so backing out without saving leaves no stray blank world behind).
      loadWorldData(newBlankWorld(), true);

      // Open the world editor on it, which offers the Authoring Tour there.
      setEditorOnNewWorld(true);
      setEditorStartsTour(tour);
      setShowWorldEditor(true);
    } catch (error) {
      console.error('Error creating new world:', error);
      toastError(error, { headline: 'Failed to create new world' });
    }
  };

  // Re-read the admin-message badge. The first count of a session also raises a toast, so a message
  // sent while the player was away is noticed without opening the profile dialog.
  //
  // Counted rather than fire-and-forget: the auth effect and the events poll both call this, so two
  // reads can be in flight at once, and a signing-out-and-back-in-as-someone-else round trip would
  // otherwise let the previous account's count arrive last.
  const unreadReadId = useRef(0);
  const refreshUnreadCount = useCallback(() => {
    // Read straight from the flag rather than from the context: the events poll holds this callback, and a
    // new identity every time the attestation changed would restart the poll.
    if (!COMMUNITY_ENABLED || !isAgeAttested() || !AuthService.isAuthenticated()) return;
    const read = (unreadReadId.current += 1);

    MessageService.fetchUnreadCount()
      .then(({ unread, topSeverity }) => {
        if (read !== unreadReadId.current) return;
        setUnreadMessages(unread);
        setMessageSeverity(topSeverity);

        if (unread > 0 && !announcedUnreadRef.current) {
          announcedUnreadRef.current = true;
          toast.info(unread === 1 ? 'You have a new message' : `You have ${unread} unread messages`);
        }
      })
      // The badge is not worth a toast of its own when the community server is unreachable.
      .catch((error) => console.error('Failed to load unread message count:', error));
  }, []);

  // Whenever the session changes: on mount for an already-signed-in user, and again right after a login.
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !isAuthenticated) {
      setUnreadMessages(0);
      setMessageSeverity(null);
      announcedUnreadRef.current = false;
      // Retires any read still in flight from the session that just ended.
      unreadReadId.current += 1;
      return;
    }

    refreshUnreadCount();
  }, [isAuthenticated, refreshUnreadCount]);

  // Running community events, polled. The poll nudges the badge along with itself: the server pushes
  // nothing, so this is the only thing that notices a broadcast sent mid-session.
  const activeEvents = useActiveEvents({ onPoll: refreshUnreadCount });

  // The contests feed, read once at launch. The events poll carries only what is running, so a contest
  // that closed while nobody was looking is invisible to it — and the poster saying judging has begun
  // would only ever reach whoever happened to be online at the deadline.
  const { contests } = useContests(COMMUNITY_ENABLED);

  // What the acknowledge poster may show: what is running, plus contests waiting on results. An announce or
  // a cancellation drops one out of the second list, so no stale "judging has begun" survives the news.
  const announceable = useMemo(
    () => [...activeEvents, ...judgingContestsOf(contests)],
    [activeEvents, contests],
  );

  // Which Community Creations tab to open on. Set when an event banner sends the player to its content;
  // cleared as the browser closes, so the next plain visit opens on the catalog again.
  const [communityTab, setCommunityTab] = useState<BrowseTab | undefined>(undefined);
  // Read once: after an accepted deep link has opened, ordinary browser visits must not replay it.
  const [externalListing, setExternalListing] = useState(() => readCommunityListingHandoff(window.location.search));

  useEffect(() => {
    if (!externalListing) return;

    requireAttestation({
      onAccept: () => {
        setCommunityTab(externalListing.kind);
        setPendingListing(externalListing);
        setShowCommunityBrowser(true);
        setExternalListing(null);
        consumeCommunityListingHandoff();
      },
      // The address remains shareable after a decline, while this visit returns to the ordinary menu.
      onDecline: () => setExternalListing(null),
    });
  }, [externalListing, requireAttestation]);

  // A listing another part of the app asks for, such as the Mascot tab's locked Supporter Mascot.
  const requestedListing = useCommunityListingRequest();
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !requestedListing) return;
    clearCommunityListingRequest(requestedListing.nonce);
    const { id, kind } = requestedListing;
    requireAttestation({
      onAccept: () => {
        setCommunityTab(kind);
        setPendingListing({ id, kind });
        setShowCommunityBrowser(true);
      },
    });
  }, [requestedListing, requireAttestation]);

  /** Take the player to where an event's content lives — the contest tab, for a contest. */
  const openEvent = useCallback((event: ServerEvent) => {
    openCommunityBrowser(isContestEvent(event) ? 'contest' : undefined);
  }, [openCommunityBrowser]);

  const banners = useEventBanners(activeEvents);

  // The top bar folds its parts in order by whether they fit side by side; see `headerFold`.
  const topBarRef = useRef<HTMLDivElement>(null);
  const [tabSteps, setTabSteps] = useState<Record<SegmentFold, number> | null>(null);
  const windowFullScreen = useWindowFullScreen();
  const [moreOpen, setMoreOpen] = useState(false);
  const topBarFold = useHeaderFold(topBarRef, tabSteps, `${COMMUNITY_ENABLED && banners.chips.length > 0}:${isAuthenticated && isStaff(currentUser)}`);

  // The staff half of the badge story. Its own channel because it counts work rather than news: it is
  // the same number for every staff member, and it clears when somebody — anybody — resolves a group.
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !isAuthenticated || !isStaff(currentUser)) {
      setOpenReports(0);
      return;
    }

    let current = true;

    ReportService.fetchOpenCount()
      .then((open) => { if (current) setOpenReports(open); })
      .catch((error) => console.error('Failed to load the open report count:', error));

    return () => { current = false; };
  }, [isAuthenticated, currentUser, reportCountNonce]);

  // The review queue is the same kind of shared work, so it joins the same badge.
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !isAuthenticated || !isStaff(currentUser) || !listingReview.supported) {
      setWaitingReviews(0);
      return;
    }

    let current = true;

    void ReviewService.fetchCount().then((count) => { if (current) setWaitingReviews(count); });

    return () => { current = false; };
  }, [isAuthenticated, currentUser, reportCountNonce, listingReview.supported]);

  // The feedback half of the badge. Separate from messages because reading a thread changes it, so it is
  // re-read on demand rather than only when auth changes.
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !isAuthenticated) {
      setUnreadBugs(0);
      return;
    }

    let current = true;

    FeedbackService.fetchUnreadCount()
      .then((unread) => { if (current) setUnreadBugs(unread); })
      .catch((error) => console.error('Failed to load unread feedback count:', error));

    return () => { current = false; };
  }, [isAuthenticated, bugCountNonce]);

  // The follow half of the badge. Same shape as the feedback one: reading the feed changes it.
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !isAuthenticated) {
      setUnreadFollows(0);
      return;
    }

    let current = true;

    UserService.fetchNotificationCount()
      .then((unread) => { if (current) setUnreadFollows(unread); })
      .catch((error) => console.error('Failed to load unread notification count:', error));

    return () => { current = false; };
  }, [isAuthenticated, followCountNonce]);

  // Signing out is raised from more than this screen's button — the privacy prompt ends the session
  // too, and so does a 401 answering any request — so the identity follows the service rather than one
  // handler.
  useEffect(() => AuthService.onSessionEnded(() => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setShowProfileDialog(false);
    setUnreadMessages(0);
  }), []);

  // A held account rewritten elsewhere (a rename, an email change) shows its new fields in the header.
  useEffect(() => AuthService.onSessionChanged(() => {
    setCurrentUser((held) => (held && AuthService.isAuthenticated() ? AuthService.getCurrentUser() : held));
  }), []);

  // The sign-in dialog is shared by every view, so a sign-in raised from Error Details arrives here too.
  useEffect(() => onSignInSucceeded(() => {
    setIsAuthenticated(true);
    setCurrentUser(AuthService.getCurrentUser());
  }), []);

  // Signing in is raised from more than this screen's dialog too: /login on the site writes the same
  // session, and this tab has to show it without a reload. The check above does the adopting — it is
  // already the one path that waits on the age attestation and refreshes the profile.
  useEffect(() => AuthService.onSessionAdopted(() => {
    setAdoptedSessionNonce((nonce) => nonce + 1);
  }), []);

  // Handle logout
  const handleLogout = () => {
    AuthService.logout();
    toast.success('Logged out');
  };

  // Every library grid's tile arrangement — folders, sizes, and the order the two sit in. Device-local,
  // one record per tab, seeded from the flat card order the library kept before tiles.
  // The blanks show only until the metadata arrives; `isLoadingWorlds` is what says which list is real,
  // rather than the length, so a genuinely empty library still reaches its empty state.
  const shownWorlds = isLoadingWorlds ? skeletonWorlds : worlds;
  const worldIds = useMemo(() => shownWorlds.map((world) => world.id as string), [shownWorlds]);
  const entityIds = useMemo(() => entities.map((entity) => entity.id), [entities]);
  // A locked row shows only in its own grid (Q52), opens nothing, and offers Update in place of Check for Updates.
  const checkUnlessLocked = (kind: 'entity' | 'dictionary', id: string, lockedFormat: number | undefined) => {
    if (lockedFormat === undefined) void checkForUpdates(kind, id);
    else offerContentUpdate(kind, lockedFormat);
  };
  const readableEntities = useMemo(() => entities.filter((entity) => entity.lockedFormat === undefined), [entities]);
  const readableDictionaries = useMemo(() => dictionaries.filter((book) => book.lockedFormat === undefined), [dictionaries]);
  const dictionaryIds = useMemo(() => dictionaries.map((dictionary) => dictionary.id), [dictionaries]);
  const modelIds = useMemo(() => models.map((model) => model.id), [models]);
  const worldTiles = useLibraryTiles('worlds', worldIds, !isLoadingWorlds);
  // Read here, not at the menu, so a run that ends re-renders the tile menus that disable Delete.
  const optimizingWorldIds = useOptimizingWorldIds();
  const entityTiles = useLibraryTiles('entities', entityIds, !isLoadingEntities);
  const dictionaryTiles = useLibraryTiles('dictionaries', dictionaryIds, !isLoadingDictionaries);
  const modelTiles = useLibraryTiles('models', modelIds, !isLoadingModels);

  // Check for Updates on an entity or dictionary tile. No world is open here, so every copy the review
  // touches is read and written in storage.
  const { checkForUpdates, updateDialog } = useComponentUpdates();

  // DEV only: the sample review's worlds, held in memory so its rows read their canned copies. Writing is
  // a no-op — there is no world behind them to write to.
  const devUpdateWorlds: LiveWorld[] | undefined = devUpdates?.rows.map((row) => ({
    id: row.worldId,
    name: row.worldName,
    entities: [],
    dictionaries: [devUpdates.copies[row.itemId] as Dictionary],
    placeholders: [],
    locations: [],
    writeItem: () => {},
    addPlaceholder: () => {},
  }));

  // A world in a folder can take the folder's preset. The details popup names it, because the dropdown
  // there shows the world's own pin and an unpinned world would otherwise read as following the global
  // selection. A setting naming a deleted preset resolves to nothing, exactly as a stale world pin does.
  const selectedGroupPreset = useMemo(() => {
    if (!selectedWorld) return null;
    const group = worldTiles.groupOfItem(selectedWorld.id);
    const name = presetName(group?.settings.promptPreset);
    return group && name ? { group, name } : null;
  }, [selectedWorld, worldTiles, presetName]);
  const effectivePresetNote = selectedWorld
    && !presetName(worldPreset(selectedWorld.id))
    && selectedGroupPreset
    ? `From group “${selectedGroupPreset.group.name}”: ${selectedGroupPreset.name}`
    : null;

  // The menu's action buttons, shared between the full row and the right-side menu.
  // New/Import are contextual to the card type. A `measuring` copy is inert and carries no landing target.
  const renderActionButtons = (tab: MainMenuCardTab, measuring = false) => {
    const cardNoun = KIND_LABELS[KIND_BY_CARD_TYPE[tab]].one;
    return (
    <>
      {COMMUNITY_ENABLED && (
        <GradientButton
          tone="indigo"
          onClick={measuring ? undefined : () => openCommunityBrowser()}
        >
          <Globe className="mr-2 h-4 w-4" /> Community Creations
        </GradientButton>
      )}

      {/* Models are import-only: a VRM is authored in modelling software, so there's nothing to create here. */}
      {tab !== 'models' && (
        <GradientButton
          tone="amber"
          onClick={measuring ? undefined : () => {
            if (cardType === 'worlds') handleCreateNewWorld();
            else if (cardType === 'entities') handleCreateNewEntity();
            else if (cardType === 'dictionaries') handleCreateNewDictionary();
          }}
        >
          <FilePlus2 className="mr-2 h-4 w-4" /> New {cardNoun}
        </GradientButton>
      )}

      <GradientButton
        tone="green"
        {...(measuring ? {} : IMPORT_TARGET[tab])}
        onClick={measuring ? undefined : () => {
          if (cardType === 'worlds') fileInputRef.current?.click();
          else if (cardType === 'dictionaries') dictionaryImportRef.current?.click();
          else if (cardType === 'entities') entityImportRef.current?.click();
          else if (cardType === 'models') modelImportRef.current?.click();
        }}
      >
        <ActionIcon.import className="mr-2 h-4 w-4" /> Import {cardNoun}
      </GradientButton>

      {isAuthenticated && isStaff(currentUser) && (
        <GradientButton
          tone="purple"
          onClick={measuring ? undefined : () => setShowAdminPanel(true)}
        >
          <Shield className="mr-2 h-4 w-4" /> Admin Panel
          {/* Reports and the review queue are the things in this panel that wait on somebody. The count
              rides the button rather than the profile circle: that badge is what is waiting for *you*, and
              these queues wait for whichever of the team gets to them. */}
          {staffWork > 0 && (
            <span className="ml-2 rounded-full bg-destructive px-1.5 text-meta font-semibold text-destructive-foreground">
              {staffWork > 9 ? '9+' : staffWork}
            </span>
          )}
        </GradientButton>
      )}
    </>
    );
  };
  const actionButtons = renderActionButtons(cardType);
  const foldedMenuItems = (
    <>
      {actionButtons}
      <div className="h-hairline bg-border my-1" />
      <Button variant="ghost" className="justify-start" onClick={() => setShowLoadDialog(true)}>
        <FolderOpen className="mr-2 h-4 w-4" /> Load Game
      </Button>
      <Button variant="ghost" className="justify-start" onClick={() => setShowSettings(true)}>
        <Settings className="mr-2 h-4 w-4" /> Settings
      </Button>
    </>
  );

  // One place in the tree, so the entry draft survives the Avatar step taking the whole screen.
  const flow = (
    <EnterWorldFlow
      ref={entryFlow}
      world={selectedWorld}
      libraryEntities={readableEntities}
      libraryDictionaries={readableDictionaries}
      signedInId={signedInId}
      defaultPersona={defaultPersona}
      showReadme={showReadme}
      setShowReadme={setShowReadme}
      introOpen={showIntroReadme}
      setIntroOpen={setShowIntroReadme}
      avatarOpen={showCharacterCustomization}
      setAvatarOpen={setShowCharacterCustomization}
      onStartGame={onStartGame}
    />
  );
  const menu = (
    <div className="pt-[calc(5rem+env(safe-area-inset-top))] md:pt-[calc(4.5rem+env(safe-area-inset-top))] relative flex flex-col app-viewport overflow-hidden">
      {downscaleDialog}
      {updateDialog}
      {worldExportDialog}
      <ThemedToastContainer />

      {/* Running-event banner. In-flow and shrink-0 like the mobile nav and footer, so it compresses the
          scroll frame rather than covering anything; the root's top padding already clears the fixed bar. */}
      {COMMUNITY_ENABLED && <EventBanner banners={banners} onOpenEvent={openEvent} />}

      {/* Top control bar: card-type switcher (left) + action buttons (center) + view toggle, Load Game &
          Settings (right). items-center keeps every control on the header line. The side cells are equal flex-1 so the center section sits at true viewport-center when
          there's room, and drifts off center before anything folds. `useHeaderFold` folds the parts in order
          once the cells no longer fit side by side: library tabs, then action buttons, then event badges. */}
      <div ref={topBarRef} className="fixed z-10 flex items-center gap-2 top-[calc(1rem+env(safe-area-inset-top))] md:top-[env(safe-area-inset-top)] md:h-[var(--header-line)] left-[calc(1rem+env(safe-area-inset-left))] right-[calc(1rem+env(safe-area-inset-right))]">
        {/* Card-type switcher, at the step the bar picks. Hidden on mobile, where the bottom tab bar takes
            over. No min-w-0: the cell keeps the switcher's width, which pushes the center off center. */}
        <div data-fold-left="" className="flex-1 hidden md:flex items-center justify-start">
          <CollapsingToggleGroup options={CARD_TABS} value={cardType} onValueChange={setCardType} aria-label="Library" fold={topBarFold.tabs} onStepWidths={setTabSteps} />
        </div>

        {/* Action buttons: a row, until the bar folds them into a menu. */}
        <div className={topBarFold.center === 'full' ? 'flex items-center gap-4 justify-center' : 'hidden'}>
          {actionButtons}
        </div>
        {/* Mobile folds them into a hamburger at the left; wider windows use the right-side menu. */}
        <div className={topBarFold.center === 'menu' ? 'flex md:hidden' : 'hidden'}>
          <Popover>
            <PopoverTrigger asChild pressOpen>
              <GradientButton tone="purple" aria-label="Menu">
                <Menu className="h-5 w-5" />
              </GradientButton>
            </PopoverTrigger>
            <PopoverContent align="start" className={FOLDED_MENU}>{foldedMenuItems}</PopoverContent>
          </Popover>
        </div>

        {/* Event badges + grid/detailed view toggle + direct buttons or menu. No min-w-0: every part keeps its
            width, and the bar folds a step instead of squeezing one. */}
        <div data-fold-right="" className="flex-1 flex items-center justify-end gap-2">
          {/* Dismissed banners, centered in the slack this cell was already holding rather than pushed
              against the buttons beside it; one count chip once the bar folds them. */}
          {COMMUNITY_ENABLED && (topBarFold.badges === 'full'
            ? <EventBannerChips banners={banners} onOpenEvent={openEvent} className="grow justify-center min-w-max" />
            : <EventBannerCount banners={banners} onOpenEvent={openEvent} />)}
          <ToggleGroup
            type="single"
            value={layoutMode}
            data-fold-live="toggle"
            className="shrink-0"
            // Clicking the active item again would otherwise clear the layout mode, which has no empty state.
            onValueChange={(v) => { if (v) setLayoutMode(v as 'grid' | 'detailed'); }}
          >
            <Tip tip="Grid view">
              <ToggleGroupItem value="grid">
                <LayoutGrid className="h-5 w-5" />
              </ToggleGroupItem>
            </Tip>
            <Tip tip="Detailed view">
              <ToggleGroupItem value="detailed">
                <GalleryThumbnails className="h-5 w-5" />
              </ToggleGroupItem>
            </Tip>
          </ToggleGroup>
          <div className={topBarFold.center === 'full' ? 'flex shrink-0 gap-2' : 'hidden'}>
            <Tip tip="Load Game">
              <button className={TOP_BAR_ROUND_BUTTON} onClick={() => setShowLoadDialog(true)}>
                <FolderOpen className="h-5 w-5" />
              </button>
            </Tip>
            <Tip tip="Settings">
              <button className={TOP_BAR_ROUND_BUTTON} onClick={() => setShowSettings(true)}>
                <Settings className="h-5 w-5" />
              </button>
            </Tip>
          </div>
          {/* Full screen hides the window buttons, so the menu shows at every width to hold Exit Full Screen. */}
          <div className={windowFullScreen ? 'block shrink-0' : topBarFold.center === 'menu' ? 'hidden md:block shrink-0' : 'hidden'}>
            <Popover open={moreOpen} onOpenChange={setMoreOpen}>
              <Tip tip="More Actions">
                <PopoverTrigger asChild pressOpen>
                  <button className={TOP_BAR_ROUND_BUTTON}>
                    <MoreHorizontal className="h-5 w-5" />
                  </button>
                </PopoverTrigger>
              </Tip>
              <PopoverContent align="end" className={FOLDED_MENU}>
                {topBarFold.center === 'menu' && foldedMenuItems}
                {windowFullScreen && (
                  <Button variant="ghost" className="justify-start" onClick={() => { setMoreOpen(false); leaveWindowFullScreen(); }}>
                    <Minimize2 className="mr-2 h-4 w-4" /> Exit Full Screen
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          </div>
          {/* A spacer, because flex grows from padding, which would stop the side cells matching. */}
          <div aria-hidden data-fold-window-buttons="" className="-ml-2 w-[max(0px,calc(var(--window-buttons-width)-0.5rem))] shrink-0" />
        </div>

        {/* Hidden copies of every step the bar can fold to, for `useHeaderFold` to measure. The action
            buttons come once per library tab, so a new pick never changes the fold. */}
        <div aria-hidden data-fold-measure-layer="" className={MEASURE_LAYER}>
          {MAIN_MENU_CARD_TABS.map((tab) => (
            <div key={tab} data-fold-measure="center" className="flex w-max items-center gap-4">{renderActionButtons(tab, true)}</div>
          ))}
          <div data-fold-measure="right-direct" className="flex w-max gap-2">
            <span className={TOP_BAR_ROUND_BUTTON} /><span className={TOP_BAR_ROUND_BUTTON} />
            {windowFullScreen && <span className={TOP_BAR_ROUND_BUTTON} />}
          </div>
          <span data-fold-measure="right-more" className={TOP_BAR_ROUND_BUTTON} />
          {COMMUNITY_ENABLED && banners.chips.length > 0 && (
            <>
              <div data-fold-measure="badges-full" className="w-max"><EventBannerChips banners={banners} /></div>
              <div data-fold-measure="badges-count" className="w-max"><EventBannerCount banners={banners} /></div>
            </>
          )}
        </div>
      </div>

      <SettingsModal
        isOpen={showSettings}
        onOpenChange={(v) => { setShowSettings(v); if (!v) { setSettingsTab(undefined); setSettingsEndpointTab(undefined); } }}
        initialTab={settingsTab ?? asSettingsTab(devRoute?.tab)}
        initialEndpointTab={settingsEndpointTab}
        initialPromptTab={surfaceNav.settings?.promptTab ?? devRoute?.subtab}
        initialPromptSurface={surfaceNav.settings?.promptSurface ?? devRoute?.surface}
        initialTarget={surfaceNav.target}
        requestKey={surfaceNav.key}
        onWorldsRestored={refreshWorlds}
        onStartAuthoringTour={() => { setShowSettings(false); void handleCreateNewWorld({ tour: true }); }}
        onOpenBackup={openBackup}
      />
      <AiSetupGate
        open={gate !== null}
        reason={gate?.reason ?? 'firstRun'}
        mode={devLocalGate ? 'local' : mode}
        blocker={devLocalGate ? 'noModel' : blocker}
        reachable={reachable}
        recheck={recheck}
        onOpenChange={(v) => { if (!v) setGate(null); }}
        onOpenSettings={() => { setGate(null); setSettingsTab('endpoints'); setShowSettings(true); }}
        onReady={handleGateReady}
      />
      <BackupRestoreDialog open={showBackup} start={backupStart} onOpenChange={setShowBackup} />
      <ProfileMergeDialog
        view={devMergeStep ? devMergeView : profileMerge.view}
        onMerge={devMergeStep ? closeDevMerge : () => void profileMerge.merge()}
        onNotNow={devMergeStep ? closeDevMerge : profileMerge.notNow}
        onDecline={devMergeStep ? closeDevMerge : profileMerge.decline}
        onDone={devMergeStep ? closeDevMerge : profileMerge.done}
        onRestart={devMergeStep ? closeDevMerge : profileMerge.restart}
      />

      {/* The component-file import review, and the update review a file of a source you already hold
          opens in its place. */}
      {componentImportDialogs}

      {/* Main-menu Load Game: no current world (root view), cold-loads the chosen save into its own world. */}
      <LoadGameDialog open={showLoadDialog} onOpenChange={setShowLoadDialog} onLoad={handleColdLoad} />

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept=".json"
        multiple
        className="hidden"
      />
      <input
        type="file"
        ref={dictionaryImportRef}
        onChange={importDictionaryFile}
        accept=".json,application/json,.png,image/png"
        multiple
        className="hidden"
      />
      <input
        type="file"
        ref={entityImportRef}
        onChange={importEntityFile}
        accept="image/webp,image/png,image/jpeg,.webp,.png,.jpg,.jpeg,.json,application/json"
        multiple
        className="hidden"
      />
      <input
        type="file"
        ref={modelImportRef}
        onChange={importModelFile}
        accept=".vrm,.glb"
        multiple
        className="hidden"
      />

      {/* Worlds, Entities, Dictionaries, and Models are card grids of sizable, groupable tiles. */}
      {cardType === 'models' ? (
        <LibraryTileGrid
          items={models}
          idOf={(model) => model.id}
          nameOf={(model) => model.name}
          tiles={modelTiles}
          layout={layoutMode}
          aspect="portrait"
          minMediumWidth={ENTITY_MIN_TILE}
          detailedColumnsClass={DETAILED_SPLIT_GRID_CLASS}
          thumbnailOf={(model) => model.thumbnail}
          placeholderOf={(model) => <EntityPlaceholderArt id={model.id} name={model.name} />}
          emptyState={!isLoadingModels ? (
            <AvatarEmptyState className="py-16" onAdd={() => modelImportRef.current?.click()} />
          ) : undefined}
          renderCard={(model, { layout, fill, compact }) => {
            // A plain .glb carries no VRM metadata, so it has no license and its morph targets
            // aren't guaranteed — say so on the card rather than letting it pass as a full VRM.
            const glb = model.license?.metaVersion === null ? (
              <Tip tip="Plain glTF file. It has no license information, and its morph targets might not work.">
                <span
                  tabIndex={0}
                  className="self-start rounded bg-overlay/70 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                >
                  GLB
                </span>
              </Tip>
            ) : undefined;
            const isDefault = model.id === defaultAvatar;
            const badge = isDefault || glb ? <div className="flex gap-1">{isDefault && <DefaultBadge />}{glb}</div> : undefined;
            const note = isDefault || glb ? <span className="flex items-center gap-1">{isDefault && 'Default Avatar'}{glb}</span> : undefined;
            return (
              <SortableWorldCard
                world={{ id: model.id, name: model.name, description: creditLine(model.license?.authors), thumbnail: model.thumbnail }}
                layout={layout}
                aspect="portrait"
                fill={fill}
                compact={compact}
                placeholder={<EntityPlaceholderArt id={model.id} name={model.name} />}
                omitEmptyDescription
                omitEmptyTags
                badge={badge}
                note={note}
                onSelect={setPreviewModelId}
              />
            );
          }}
          onPublish={isAuthenticated ? (id) => {
            const target = models.find((m) => m.id === id);
            if (target) void publishModel(target);
          } : undefined}
          blockOf={(id, action) => supporterCopyBlock(models.find((m) => m.id === id), action)}
          itemActions={(id) => {
            const model = models.find((m) => m.id === id);
            return model ? (
              <>
                <DefaultAvatarMenuItem
                  isDefault={id === defaultAvatar}
                  onSet={() => { setUserDefaultAvatar(id); setDefaultAvatarId(id); }}
                  onClear={() => { clearUserDefaultAvatar(); setDefaultAvatarId(undefined); }}
                />
                <AvatarThumbnailMenuItems model={model} onChange={(source) => { void setModelThumbnailSource(id, source); }} />
              </>
            ) : null;
          }}
          onDelete={setModelToDelete}
        />
      ) : cardType === 'entities' ? (
        <LibraryTileGrid
          items={entities}
          idOf={(entity) => entity.id}
          nameOf={(entity) => entity.name}
          tiles={entityTiles}
          layout={layoutMode}
          aspect="portrait"
          minMediumWidth={ENTITY_MIN_TILE}
          detailedColumnsClass={DETAILED_SPLIT_GRID_CLASS}
          thumbnailOf={(entity) => entity.image}
          placeholderOf={(entity) => <EntityPlaceholderArt id={entity.id} sourceId={entity.sourceId} name={entity.name} />}
          filter={entityPredicate}
          toolbar={(
            <Button
              variant={entityFilter === 'personas' ? 'default' : 'outline'}
              size="sm"
              aria-pressed={entityFilter === 'personas'}
              onClick={() => setEntityFilter(entityFilter === 'personas' ? 'all' : 'personas')}
            >
              <PersonaIcon className="h-4 w-4 mr-2" /> Personas
            </Button>
          )}
          emptyState={isLoadingEntities ? undefined : entityPredicate ? (
            <div className="flex items-center justify-center py-16 px-4 select-none">
              <Hint className="max-w-md text-center">
                No personas yet. Open an entity and select the <span className="font-semibold">Persona</span> checkbox on its <span className="font-semibold">Profile</span> tab.
              </Hint>
            </div>
          ) : (
            <div className="flex items-center justify-center py-16 px-4 select-none">
              <Hint className="max-w-md text-center">
                No entities yet. Use <span className="font-semibold">New Entity</span> or <span className="font-semibold">Import Entity</span> to add one.
              </Hint>
            </div>
          )}
          renderCard={(entity, { layout, fill, compact }) => (
            <SortableWorldCard
              world={{ id: entity.id, name: entity.name, description: entity.description, thumbnail: entity.image, tags: entity.tags, author: entity.author }}
              layout={layout}
              aspect="portrait"
              fill={fill}
              compact={compact}
              {...(entity.lockedFormat === undefined
                ? { placeholder: <EntityPlaceholderArt id={entity.id} sourceId={entity.sourceId} name={entity.name} />, onSelect: setEditingEntityId }
                : lockedTileProps('entity', entity.lockedFormat, compact))}
              badge={entity.id === defaultPersona && entity.persona ? <DefaultBadge /> : undefined}
              note={entity.id === defaultPersona && entity.persona ? 'Default persona' : undefined}
            />
          )}
          onCheckUpdates={(id) => { checkUnlessLocked('entity', id, entities.find((e) => e.id === id)?.lockedFormat); }}
          onDuplicate={(id) => { void handleDuplicateEntity(id); }}
          blockOf={(id, action) => {
            const entity = entities.find((e) => e.id === id);
            return entity?.lockedFormat !== undefined ? needsVersionText('entity', entity.lockedFormat) : supporterCopyBlock(entity, action);
          }}
          itemActions={(id) => {
            if (!entities.some((entity) => entity.id === id && entity.persona)) return null;
            return (
              <DefaultPersonaMenuItem
                isDefault={id === defaultPersona}
                onSet={() => { setDefaultPersona(id); setDefaultPersonaId(id); }}
                onClear={() => { clearDefaultPersona(); setDefaultPersonaId(undefined); }}
              />
            );
          }}
          onDelete={setEntityToDelete}
        />
      ) : cardType === 'dictionaries' ? (
        <LibraryTileGrid
          items={dictionaries}
          idOf={(dictionary) => dictionary.id}
          nameOf={(dictionary) => dictionary.name}
          tiles={dictionaryTiles}
          layout={layoutMode}
          aspect="landscape"
          minMediumWidth={WORLD_MIN_TILE}
          detailedColumnsClass={DETAILED_GRID_CLASS}
          thumbnailOf={(dictionary) => dictionary.thumbnail}
          emptyState={!isLoadingDictionaries ? (
            <div className="flex items-center justify-center py-16 px-4 select-none">
              <Hint className="max-w-md text-center">
                No dictionaries yet. Use <span className="font-semibold">New Dictionary</span> or <span className="font-semibold">Import Dictionary</span> to add one.
              </Hint>
            </div>
          ) : undefined}
          renderCard={(dictionary, { layout, fill, compact }) => (
            <SortableWorldCard
              world={dictionary}
              layout={layout}
              fill={fill}
              compact={compact}
              {...(dictionary.lockedFormat === undefined
                ? { onSelect: setEditingDictionaryId }
                : lockedTileProps('dictionary', dictionary.lockedFormat, compact))}
            />
          )}
          onCheckUpdates={(id) => { checkUnlessLocked('dictionary', id, dictionaries.find((d) => d.id === id)?.lockedFormat); }}
          onDuplicate={(id) => { void handleDuplicateDictionary(id); }}
          blockOf={(id, action) => {
            const book = dictionaries.find((d) => d.id === id);
            return book?.lockedFormat !== undefined ? needsVersionText('dictionary', book.lockedFormat) : supporterCopyBlock(book, action);
          }}
          onDelete={setDictionaryToDelete}
        />
      ) : (
        // One grid for both stages. A separate loading grid had to guess a layout, and guessed a fixed
        // count at a fixed size — so it drifted the moment tiles could be resized or foldered. This one
        // reads the same arrangement the loaded grid does, so there is nothing left to keep in step.
        <LibraryTileGrid
          items={shownWorlds}
          idOf={(world) => world.id as string}
          nameOf={(world) => String(world.name ?? '')}
          tiles={worldTiles}
          layout={layoutMode}
          aspect="landscape"
          minMediumWidth={WORLD_MIN_TILE}
          detailedColumnsClass={DETAILED_GRID_CLASS}
          thumbnailOf={(world) => world.thumbnail}
          groupPresetName={(groupId) => presetName(worldTiles.group(groupId)?.settings.promptPreset)}
          groupSettings={(groupId) => (
            <div className="flex items-center gap-2">
              <label htmlFor="group-preset" className="text-helper text-muted-foreground">Prompts</label>
              <Select
                value={worldTiles.group(groupId)?.settings.promptPreset || GLOBAL_PRESET_VALUE}
                onValueChange={(v) =>
                  worldTiles.setPromptPreset(groupId, v === GLOBAL_PRESET_VALUE ? null : v)
                }
              >
                <SelectTrigger id="group-preset" className="h-8 w-[210px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={GLOBAL_PRESET_VALUE}>No group preset</SelectItem>
                  {[...builtinPresets, ...promptPresets].map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          renderCard={(world, { layout, fill, compact }) => (
            <LibraryWorldCard
              world={world}
              contests={contests}
              layout={layout}
              fill={fill}
              compact={compact}
              onSelect={handleWorldSelection}
            />
          )}
          // Withheld while the tiles are blank: the menu entry is the one that can't be taken back, and
          // it would be aimed at a card with no name on it. The rest of the menu writes ids, which are real.
          onDelete={isLoadingWorlds ? undefined : setWorldToDelete}
          canDelete={(id) => !optimizingWorldIds.has(id)}
        />
      )}

      {/* Mobile card-type switch: an in-flow bottom tab bar (one-tap, always visible) that frees the cramped
          top row. In-flow rather than fixed so it stacks above the footer instead of covering it; it caps the
          scroll frame the same way the footer does. Hidden at md+, where the top switcher returns. */}
      <nav className="md:hidden shrink-0 flex border-t bg-background">
        {CARD_TABS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            onClick={() => setCardType(value)}
            aria-label={label}
            aria-current={cardType === value ? 'page' : undefined}
            className={cn(
              'flex-1 flex flex-col items-center gap-0.5 py-2 text-[11px] transition-colors',
              cardType === value ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="h-5 w-5" />
            {label}
          </button>
        ))}
      </nav>

      {/* Real footer: profile + version (left), copyright (center), social links (right). In-flow and
          shrink-0 so it caps the flex-1 scroll frame above — the card grid ends at the footer instead of
          scrolling under floating buttons. Full-width (the root is no longer the max-width container — that
          moved to the grid scroll areas), so the profile/social sit at the viewport edges. Equal flex-1
          side cells keep the copyright truly centered. */}
      <WhatsNewHost open={whatsNewOpen} onOpenChange={changeWhatsNewOpen}>
      <footer className="shrink-0 flex items-center gap-2 py-3 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))]">
        {/* Left: user profile circle + app version (the version moves into the ⋯ menu on mobile). */}
        <div className="flex-1 flex items-center justify-start gap-2">
          <TutorialPopover
            entry={menuTutorial?.id === HELP_TAB_TUTORIAL_ID ? menuTutorial : null}
            nav={menuTutorialNav}
            anchor={helpLauncher?.element ?? null}
            side={HELP_NOTE_SIDE[helpLauncher?.edge ?? 'right']}
            align="center"
          />
          {COMMUNITY_ENABLED && (
            <TutorialPopover
              entry={menuTutorial?.id === 'main-menu-sign-in' ? menuTutorial : null}
              nav={menuTutorialNav}
              side="top"
              align="start"
            >
            <button
              // A picture fills the circle edge to edge; an icon needs the padding around it. Both come
              // out 48px, so the footer doesn't shift when somebody signs in.
              className={cn(
                'relative bg-secondary text-secondary-foreground rounded-full shadow-lg hover:bg-secondary/80 transition-colors',
                isAuthenticated ? 'p-0' : 'p-3'
              )}
              onClick={() => {
                dismissMenuTutorial('main-menu-sign-in');
                // An account is what unlocks profiles and comments, so signing up sits behind the same
                // attestation the browser does. A player who already attested is not asked twice.
                if (isAuthenticated) setShowProfileDialog(true);
                else requestSignIn();
              }}
              aria-label={
                isAuthenticated
                  ? unreadWaiting > 0 ? `User Profile (${unreadWaiting} unread)` : "User Profile"
                  : "Login"
              }
            >
              {isAuthenticated ? (
                <UserAvatar
                  username={(currentUser?.username as string | undefined) ?? (currentUser?.name as string | undefined)}
                  avatarUrl={currentUser?.avatarUrl as string | null | undefined}
                  size="lg"
                  className="h-12 w-12 text-title"
                />
              ) : (
                <User className="h-6 w-6" />
              )}

              {/* Unread badge: messages and bug replies together. Capped at 9+ so a long backlog can't
                  stretch the circle. */}
              {isAuthenticated && unreadWaiting > 0 && (
                <span className={cn(
                  'absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 flex items-center justify-center rounded-full text-[10px] font-bold',
                  UNREAD_MARK_STYLES[unreadKind ?? 'feedback'].badge
                )}>
                  {unreadWaiting > 9 ? '9+' : unreadWaiting}
                </span>
              )}
            </button>
            </TutorialPopover>
          )}
          {/* Reading the queue needs an account as much as filing does, so this only appears once signed
              in — the server refuses either way. */}
          {COMMUNITY_ENABLED && isAuthenticated && (
            // The tutorial hands its child the anchor ref, so the tip is built from the parts here: the
            // trigger has to be the element the popover anchors to, which `Tip` cannot be.
            <Tooltip>
              <TutorialPopover
                entry={menuTutorial?.id === 'main-menu-feedback' ? menuTutorial : null}
                nav={menuTutorialNav}
                side="top"
                align="start"
              >
                <TooltipTrigger
                  aria-label={feedbackLabel}
                  render={(
                    <button
                      className="relative p-3 bg-secondary text-secondary-foreground rounded-full shadow-lg hover:bg-secondary/80 transition-colors"
                      onClick={() => { dismissMenuTutorial('main-menu-feedback'); setShowFeedback(true); }}
                    >
                      <MessageSquarePlus className="h-6 w-6" />
                      {unreadBugs > 0 && (
                        <span className={cn(
                          'absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 flex items-center justify-center rounded-full text-[10px] font-bold',
                          UNREAD_MARK_STYLES.feedback.badge
                        )}>
                          {unreadBugs > 9 ? '9+' : unreadBugs}
                        </span>
                      )}
                    </button>
                  )}
                />
              </TutorialPopover>
              <TooltipPortal>
                <TooltipPositioner side="top">
                  <TooltipPopup>{feedbackLabel}</TooltipPopup>
                </TooltipPositioner>
              </TooltipPortal>
            </Tooltip>
          )}
          {(canUpdate || !isMobile) && <WhatsNewVersionButton />}
        </div>

        {/* Center: copyright + origin and the Credits line (original is MIT — see THIRD-PARTY-NOTICES / legal/). The
            credit lines collapse into the ⋯ menu on mobile; the © stays (it replays the intro). */}
        <div className="min-w-0 text-center text-meta text-muted-foreground/60 whitespace-nowrap leading-tight">
          <Tip tip="Replay intro">
            <button
              type="button"
              onClick={() => onReplayIntro?.()}
              className="cursor-pointer hover:text-muted-foreground transition-colors"
            >
              © 2026 Jake James
            </button>
          </Tip>
          {!isMobile && (
            <div>
              Based on{' '}
              <a
                href="https://github.com/FieryLionite/formamorph"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Formamorph by FieryLionite
              </a>
              <div>
                <button type="button" onClick={() => setShowCredits(true)} className="whitespace-normal hover:underline">Credits</button>
              </div>
            </div>
          )}
        </div>

        {/* Right: social links inline on desktop; an overflow menu (version + socials + credit) on mobile. */}
        <div className="flex-1 flex items-center justify-end gap-3">
          {isMobile ? (
            <Popover>
              <PopoverTrigger asChild pressOpen>
                <button
                  className="p-3 bg-secondary text-secondary-foreground rounded-full shadow-lg hover:bg-secondary/80 transition-colors"
                  aria-label="More"
                >
                  <MoreHorizontal className="h-6 w-6" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" side="top" className="w-56 flex flex-col gap-1">
                {!canUpdate && <WhatsNewVersionButton />}
                <a
                  href="https://www.patreon.com/JakeJamesNSFW"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded px-2 py-1.5 text-label hover:bg-accent"
                >
                  <PatreonIcon className="h-4 w-4" /> Patreon
                </a>
                <a
                  href="https://github.com/JakeJamesDev/formamorph"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded px-2 py-1.5 text-label hover:bg-accent"
                >
                  <GithubIcon className="h-4 w-4" /> GitHub
                </a>
                <a
                  href="https://github.com/FieryLionite/formamorph"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded px-2 py-1.5 text-meta text-muted-foreground hover:bg-accent"
                >
                  Based on Formamorph by FieryLionite
                </a>
                <button
                  type="button"
                  onClick={() => setShowCredits(true)}
                  className="rounded px-2 py-1.5 text-left text-meta text-muted-foreground hover:bg-accent"
                >
                  Credits
                </button>
              </PopoverContent>
            </Popover>
          ) : (
            <>
              <a
                href="https://www.patreon.com/JakeJamesNSFW"
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 bg-secondary text-secondary-foreground rounded-full shadow-lg hover:bg-secondary/80 transition-colors"
                aria-label="Patreon"
              >
                <PatreonIcon className="h-6 w-6" />
              </a>
              <a
                href="https://github.com/JakeJamesDev/formamorph"
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 bg-secondary text-secondary-foreground rounded-full shadow-lg hover:bg-secondary/80 transition-colors"
                aria-label="GitHub Repository"
              >
                <GithubIcon className="h-6 w-6" />
              </a>
            </>
          )}
        </div>
      </footer>
      </WhatsNewHost>

      <Dialog open={showWorldModal} onOpenChange={setShowWorldModal}>
        <DialogContent aria-describedby={undefined} className={cn("h-[85dvh] flex flex-col overflow-x-hidden", worldModalCollapsed ? "sm:max-w-[600px]" : "sm:max-w-[1200px]")}>
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2">
              {/* `truncate` clips to the line box, and DialogTitle's `leading-none` leaves it exactly one
                  em tall — descenders fall outside and crop. Fits within the row's existing height. */}
              <span className="truncate leading-normal">{selectedWorld?.name}</span>
              <Tip tip={worldModalCollapsed ? "Expand to two columns" : "Collapse to single column"}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto mr-8 h-8 w-8 shrink-0 hidden md:inline-flex"
                  onClick={toggleWorldModalCollapsed}
                >
                  {worldModalCollapsed ? <Columns2 className="h-4 w-4" /> : <RectangleVertical className="h-4 w-4" />}
                </Button>
              </Tip>
            </DialogTitle>
            {/* Under the title, as on the card it was opened from — the library agrees with itself. */}
            {selectedWorld && <PlaceBadges placements={placementsBy(selectedWorld, contests)} className="mr-8" />}
          </DialogHeader>

          <div className="flex-1 min-h-0 flex flex-col">
            <WorldDetailsColumn
              split
              collapsed={worldModalCollapsed}
              description={selectedWorld?.description || ""}
              tags={selectedWorld?.data?.worldOverview?.tags}
              meta={
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <h3 className="text-helper font-semibold text-muted-foreground">Author</h3>
                    <p>
                      <UserName
                        userId={selectedWorld?.sourceAuthorId}
                        username={selectedWorld?.data?.worldOverview?.author as string | undefined}
                      />
                    </p>
                  </div>

                  {/* Origin date, dynamic by how the world arrived: downloaded > imported > created.
                      Default worlds were none of these, so they show a dash. */}
                  {(() => {
                    const id: string = selectedWorld?.id ?? '';
                    const isDefault = isDefaultWorldId(id);
                    const isImported = id.startsWith('uploaded-');
                    const label = selectedWorld?.downloadedAt ? "Downloaded" : isImported ? "Imported" : "Created";
                    const value = isDefault ? undefined : (selectedWorld?.downloadedAt ?? selectedWorld?.createdAt);
                    return (
                      <div>
                        <h3 className="text-helper font-semibold text-muted-foreground">{label}</h3>
                        <p><DateTimeText value={value} /></p>
                      </div>
                    );
                  })()}

                  <div>
                    <h3 className="text-helper font-semibold text-muted-foreground">Edited</h3>
                    <p><DateTimeText value={selectedWorld?.editedAt} /></p>
                  </div>
                </div>
              }
              thumbnail={
                <Tip tip="Click to enlarge" labelsChild={false}>
                  <div
                    className={cn('hidden sm:block relative w-full cursor-zoom-in', THUMB_FRAME.landscape)}
                    onClick={() => openImageViewer(selectedWorld?.thumbnail, selectedWorld?.name)}
                  >
                    <img
                      src={selectedWorld?.thumbnail}
                      alt={selectedWorld?.name}
                      className={cn('absolute top-0 left-0 w-full h-full rounded-lg', thumbFit('landscape'))}
                    />
                  </div>
                </Tip>
              }
              actions={
                <div className="space-y-2">
                  {/* The blocked action's own way to the repair, which lives in the editor's issue list. */}
                  {sourceBlock && (
                    <div role="alert" className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 p-2">
                      <p className="text-meta text-destructive">{sourceBlock}</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-meta"
                        onClick={() => setShowWorldEditor(true)}
                      >
                        Repair Sources
                      </Button>
                    </div>
                  )}
                  <div className="flex">
                    <WorldActionButton
                      tone="sky"
                      className="w-2/3 rounded-r-none"
                      disabled={!!sourceBlock}
                      onClick={startEntry}
                    >
                      <DoorOpen className="mr-2 h-4 w-4" /> Enter World
                    </WorldActionButton>

                    <WorldActionButton
                      tone="amberSoft"
                      className="w-1/3 rounded-l-none"
                      disabled={!!sourceBlock}
                      onClick={() => entryFlow.current?.quickStart()}
                    >
                      <ChevronLast className="h-4 w-4 landscape:mr-2" />
                      <span className="hidden landscape:inline">Quick Start</span>
                    </WorldActionButton>
                  </div>

                  <WorldActionButton
                    tone="orangeSoft"
                    onClick={() => setShowWorldEditor(true)}
                  >
                    <Pencil className="mr-2 h-4 w-4" /> Edit World
                  </WorldActionButton>

                  <BlockedActionTip reason={duplicateBlock}>
                    <WorldActionButton
                      tone="purpleSoft"
                      disabled={!!duplicateBlock}
                      onClick={() => handleDuplicateWorld()}
                    >
                      <ActionIcon.copy className="mr-2 h-4 w-4" /> Duplicate World
                    </WorldActionButton>
                  </BlockedActionTip>

                  <BlockedActionTip reason={exportBlock}>
                    <WorldActionButton
                      tone="emeraldSoft"
                      disabled={!!exportBlock}
                      onClick={() => { if (selectedWorld) void exportWorld(selectedWorld.data); }}
                    >
                      <ActionIcon.export className="mr-2 h-4 w-4" /> Export World
                    </WorldActionButton>
                  </BlockedActionTip>

                  {/* Only worth offering for a world that links its pictures — one storing its own has nothing
                      to download. */}
                  {selectedWorld && remoteWorldImages(selectedWorld.data).length > 0 && (
                    <WorldActionButton
                      tone="skySoft"
                      disabled={warmingOffline}
                      onClick={() => handleMakeAvailableOffline()}
                    >
                      <ActionIcon.availableOffline className="mr-2 h-4 w-4" /> Make Available Offline
                    </WorldActionButton>
                  )}

                  {isAuthenticated && (
                    <BlockedActionTip reason={publishBlock}>
                      <WorldActionButton
                        tone="redSoft"
                        disabled={!!sourceBlock || !!publishBlock}
                        onClick={() => { if (selectedWorld) publishWorld(selectedWorld); }}
                      >
                        <ActionIcon.publish className="mr-2 h-4 w-4" /> Publish World
                      </WorldActionButton>
                    </BlockedActionTip>
                  )}
                </div>
              }
            />
          </div>

          {/* Notices about this world, below the panels so they never squeeze the detail columns. */}
          <div className="shrink-0 space-y-1.5 pt-3 empty:pt-0">
            {/* Trust a pristine bundled default (id is unspoofable — imports/downloads always re-mint ids),
                so our own example worlds don't warn. An edited default (`dirty`) forfeits that trust. */}
            <WorldCodeNotice
              trusted={isDefaultWorldId(selectedWorld?.id ?? '') && !selectedWorld?.dirty}
              onExamine={() => setShowCodeModal(true)}
            />

            {/* A downloaded world rewriting how the story is told should say so rather than only showing
                up as different prose, so which passes it rewrites is named here, the text is readable, and
                the player can decline the lot. */}
            {customPromptKinds.length > 0 && (
              <WorldNotice
                tone="info"
                icon={ScrollText}
                actionLabel="View"
                actionIcon={BookOpen}
                onAction={() => setShowWorldPrompts(true)}
              >
                This world uses {promptKindsPhrase(customPromptKinds)}.
              </WorldNotice>
            )}
          </div>

          {/* Per-world local preferences, below the panels. None of these is ever exported or published:
              the preset pin picks which prompts this world runs on, the checkboxes are entry options. */}
          <div className="shrink-0 flex flex-wrap items-center gap-x-6 gap-y-2 pt-2">
            <div className="flex items-center gap-2">
              <label htmlFor="world-preset" className="text-helper text-muted-foreground">Prompts</label>
              <Select
                value={(selectedWorld && worldPreset(selectedWorld.id)) || GLOBAL_PRESET_VALUE}
                onValueChange={(v) =>
                  setWorldPreset(selectedWorld?.id, v === GLOBAL_PRESET_VALUE ? null : v)
                }
              >
                <SelectTrigger id="world-preset" className="h-8 w-[210px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={GLOBAL_PRESET_VALUE}>
                    {selectedGroupPreset ? 'Use group preset' : 'Use global preset'}
                  </SelectItem>
                  {[...builtinPresets, ...promptPresets].map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {/* Three levels can decide the preset, so the one that wins is named rather than left to
                  be inferred from an unpinned dropdown. */}
              {effectivePresetNote && (
                <Meta>{effectivePresetNote}</Meta>
              )}
            </div>

            {/* Entry options sit opposite the pin so the two kinds of control stay visually separate. */}
            <div className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2">
              {/* Unlike its neighbors this one rewrites the stored world, so it draws only for an
                  imported world that still has bundled content to decide about. */}
              {selectedWorld && (
                <BundledContentChoice
                  worldId={selectedWorld.id}
                  data={selectedWorld.data}
                  onApplied={(data) => {
                    setSelectedWorld((held) => (held ? { ...held, data } : held));
                    // The editor opens on the store, so it has to hold what was just written.
                    loadWorldData(data, true, { stored: true });
                  }}
                />
              )}

              {customPromptKinds.length > 0 && selectedWorld && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="use-world-prompts"
                    checked={applyWorldPrompt(selectedWorld.id)}
                    onCheckedChange={(c) => setApplyWorldPrompt(selectedWorld.id, c === true)}
                  />
                  <label htmlFor="use-world-prompts" className="text-label cursor-pointer">
                    Use this world&apos;s {customPromptKinds.length > 1 ? 'prompts' : 'prompt'}
                  </label>
                </div>
              )}

              {/* One flag over both readmes — the same one either modal's "Don't Show This Again" writes
                  (inverse) — so it shows for a world carrying either. */}
              {(selectedWorld?.data?.worldOverview?.readme?.trim()
                || selectedWorld?.data?.worldOverview?.introReadme?.trim()) && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="show-readme"
                    checked={showReadme(selectedWorld.id)}
                    onCheckedChange={(c) => setShowReadme(selectedWorld.id, c === true)}
                  />
                  <label htmlFor="show-readme" className="text-label cursor-pointer">Show Readme on entry</label>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!worldToDelete}
        onOpenChange={(open) => !open && setWorldToDelete(null)}
        title="Delete World"
        description="This world is deleted. You can't undo this."
        onConfirm={async () => {
          // A run that finishes would write the world straight back.
          if (isWorldOptimizing(worldToDelete!)) return;
          try {
            await WorldStorageService.deleteWorld(worldToDelete!);
            setWorlds(prev => prev.filter(w => w.id !== worldToDelete));
            setWorldToDelete(null);
          } catch (error) {
            console.error('Error deleting world:', error);
          }
        }}
      />

      <ConfirmDialog
        open={!!dictionaryToDelete}
        onOpenChange={(open) => !open && setDictionaryToDelete(null)}
        title="Delete Dictionary"
        description="This dictionary is deleted from your library. You can't undo this."
        onConfirm={async () => {
          try {
            await DictionaryStorageService.deleteDictionary(dictionaryToDelete!);
            setDictionaries(prev => prev.filter(d => d.id !== dictionaryToDelete));
            setDictionaryToDelete(null);
          } catch (error) {
            console.error('Error deleting dictionary:', error);
          }
        }}
      />

      <DictionaryEditorModal
        dictionaryId={editingDictionaryId}
        initialTab={devRoute?.modal === 'dictionaryEditor' ? DICTIONARY_EDITOR_TABS.find((t) => t.value === devRoute.tab)?.value : undefined}
        draft={draftDictionary}
        onClose={() => { setEditingDictionaryId(null); setDraftDictionary(null); refreshDictionaries(); }}
        onPublish={isAuthenticated ? (book, details) => {
          if (supporterCopyBlock(dictionaries.find((record) => record.id === book.id), 'publish')) return;
          openPublish(dictionaryPublishPayload(book, details), book.id, dictionaries.find((record) => record.id === book.id)?.sourceId);
        } : undefined}
      />

      <ConfirmDialog
        open={!!entityToDelete}
        onOpenChange={(open) => !open && setEntityToDelete(null)}
        title={DELETE_ENTITY_CONFIRM.title}
        description={DELETE_ENTITY_CONFIRM.description}
        onConfirm={async () => {
          try {
            await EntityStorageService.deleteEntity(entityToDelete!);
            setEntities(prev => prev.filter(e => e.id !== entityToDelete));
            setEntityToDelete(null);
          } catch (error) {
            console.error('Error deleting character:', error);
          }
        }}
      />

      <ConfirmDialog
        open={!!modelToDelete}
        onOpenChange={(open) => !open && setModelToDelete(null)}
        title="Delete Avatar"
        description={deleteModelDescription(modelUsage)}
        onConfirm={async () => {
          try {
            await ModelStorageService.deleteModel(modelToDelete!);
            setModels(prev => prev.filter(m => m.id !== modelToDelete));
            await clearLibraryModelPicks(modelToDelete!)
              .catch((error: unknown) => toastError(error, 'Could not clear the Avatar from your library entities.'));
          } catch (error) {
            toastError(error, "Couldn't delete that Avatar.");
          } finally {
            setModelToDelete(null);
          }
        }}
      />

      <ModelDetailsModal
        model={models.find((m) => m.id === previewModelId) ?? null}
        onPublish={isAuthenticated ? publishModel : undefined}
        onClose={() => setPreviewModelId(null)}
      />

      <EntityEditorModal
        entityId={editingEntityId}
        draft={draftEntity}
        onClose={() => { setEditingEntityId(null); setDraftEntity(null); refreshEntities(); }}
        onPublish={isAuthenticated ? publishEntity : undefined}
        initialTab={devRoute?.modal === 'entityEditor' ? ENTITY_EDITOR_TABS.find((t) => t.value === devRoute.tab)?.value : undefined}
        initialSubTab={devRoute?.modal === 'entityEditor' ? ENTITY_EDITOR_SUBTABS.find((t) => t.value === devRoute.subtab)?.value : undefined}
      />

      <Dialog open={showCodeModal} onOpenChange={setShowCodeModal}>
        <DialogContent className="sm:max-w-[500px] h-[85dvh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Custom Code Execution</DialogTitle>
          </DialogHeader>

          <DialogDescription>
            Scripts on this world and its stats
          </DialogDescription>

          <ScrollArea className="flex-1 min-h-0 bg-muted rounded-md" focusable>
            <pre className="p-4 text-label font-mono whitespace-pre-wrap">
              <WorldCodeText devSample={devCodeSample} />
            </pre>
          </ScrollArea>

          <div className="flex justify-end">
            <Button onClick={() => setShowCodeModal(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CreditsDialog open={showCredits} onOpenChange={setShowCredits} />

      <UnreadableWorldsDialog onChanged={() => void refreshWorlds()} onOpenListing={handleOpenListing} />

      {/* DEV only: the component update review on canned worlds. Its worlds are in memory, so Apply writes
          nothing; `devUpdates` is never set in prod. */}
      <UpdateAvailableDialog
        source={devUpdates?.source ?? null}
        sourceData={devUpdates?.sourceData ?? null}
        rows={devUpdates?.rows ?? []}
        live={devUpdateWorlds}
        onClose={() => setDevUpdates(null)}
      />

      {/* DEV only: the world update review on canned rows. Apply closes it and writes nothing;
          `devWorldUpdate` is never set in prod. */}
      <WorldUpdateReviewDialog
        open={!!devWorldUpdate}
        review={devWorldUpdate}
        onApply={() => setDevWorldUpdate(null)}
        onCancel={() => setDevWorldUpdate(null)}
      />

      {/* DEV only: the Connect World References step on canned rows. `devReferences` is never set in prod. */}
      <ConnectReferencesModal
        rows={devReferences}
        choices={devReferenceAnswers}
        confirmLabel="Connect & Add"
        onChoose={(key, value) => setDevReferenceAnswers((prev) => ({ ...prev, [key]: value }))}
        onBack={() => setDevReferences(null)}
        onCancel={() => setDevReferences(null)}
        onConfirm={() => setDevReferences(null)}
      />

      {/* Read-only view of the world's authored prompts, one tab per pass it rewrites, opening on what the
          author changed against the prompt Formamorph ships for that pass — the whole text says little about
          which parts are this world's doing. Chips are shown as their raw tokens: this is the text as
          authored, not a per-turn render, and the AI-context viewer already shows the filled one. */}
      <Dialog open={showWorldPrompts} onOpenChange={setShowWorldPrompts}>
        <DialogContent surface="worldPrompts" className="sm:max-w-[700px] h-[85dvh] flex flex-col">
          <DialogHeader className="shrink-0">
            {/* The mode switch shares the title row, and the description
                doubles as the legend — its "added"/"removed" carry the diff's actual colors — so the
                chrome costs no row of its own. */}
            <div className={cn(dialogTitleRow, 'justify-between gap-3')}>
              <DialogTitle>Custom Prompts</DialogTitle>
              <PromptDiffModeToggle mode={promptView} onModeChange={setPromptView} />
            </div>
          </DialogHeader>

          <DialogDescription className="shrink-0">
            This world rewrites the {customPromptKinds.length > 1 ? 'prompts' : 'prompt'} below. Text
            it <span className="bg-emerald-500/25 rounded-[2px] px-0.5 text-foreground">added</span> to the
            default prompt is tinted, and text it{' '}
            <span className="bg-red-500/10 text-red-600 dark:text-red-400 line-through decoration-red-500/70 rounded-[2px] px-0.5">removed</span>{' '}
            is struck through. To use your own, clear <strong>Use this
            world&apos;s{customPromptKinds.length > 1 ? ' prompts' : ' prompt'}</strong> in the world&apos;s
            window.
          </DialogDescription>

          <Tabs
            value={shownPromptTab}
            onValueChange={setPromptTab}
            className="flex-1 min-h-0 flex flex-col gap-2"
          >
            {customPromptKinds.length > 1 && (
              <TabsList className="self-start shrink-0">
                {customPromptKinds.map((kind) => (
                  <TabsTrigger key={kind} value={kind}>{WORLD_PROMPT_KIND_LABELS[kind]}</TabsTrigger>
                ))}
              </TabsList>
            )}
            {/* Keyed by tab, so each prompt tab opens at its top; the panel sits in the viewport, so arrow keys scroll it. */}
            <ScrollArea key={shownPromptTab} className="flex-1 min-h-0 rounded-md bg-muted">
              {customPromptKinds.map((kind) => (
                <TabsContent key={kind} value={kind} className="mt-0 p-4">
                  <PromptDiff
                    kind={kind}
                    text={worldPrompt(promptOverview, kind) ?? ''}
                    mode={promptView}
                    placeholders={promptPlaceholders}
                    owners={promptPlaceholderOwners}
                  />
                </TabsContent>
              ))}
            </ScrollArea>
          </Tabs>

          <div className="shrink-0 flex justify-end">
            <Button onClick={() => setShowWorldPrompts(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Community-server dialogs (auth, publish, world browser) — omitted entirely in the hosted build. */}
      {COMMUNITY_ENABLED && (
        <>
          {/* Profile dialogs (change password/logout). Sign-in is the app-wide SignInHost. */}
          <AuthModals
            showProfileDialog={showProfileDialog}
            setShowProfileDialog={setShowProfileDialog}
            currentUser={currentUser}
            onAvatarChanged={() => setCurrentUser(AuthService.getCurrentUser())}
            onLogout={handleLogout}
            onUnreadChange={setUnreadMessages}
            onNotificationsRead={handleNotificationsRead}
            onOpenListing={handleOpenListing}
            onOpenFeedback={() => requestSurface({ id: 'feedbackHub.questions' })}
            initialTab={surfaceNav.tab('profile') ?? (devRoute?.modal === 'profile' ? (devRoute.tab as ProfileTab | undefined) : undefined)}
            requestKey={surfaceNav.key}
          />

          {/* Publish Modal — form/handlers live in the component */}
          <PublishModal
            open={showPublishModal}
            onOpenChange={setShowPublishModal}
            isAuthenticated={isAuthenticated}
            payload={publishPayload}
            localId={publishLocalId}
            linkedListingId={publishLinkedId}
            onLinked={() => { void refreshWorlds(); }}
            events={activeEvents}
          />

          <FirstRunStep
            open={firstRunOpen}
            canPlay={!readDeletedDefaultWorlds().has(FIRST_RUN_WORLD_ID)}
            onPlay={() => { closeFirstRun(); void quickStartWorld(FIRST_RUN_WORLD_ID); }}
            onBrowse={closeFirstRun}
          />

          {/* One-time acknowledge poster for an event that has just started or just ended. It waits for
              the welcome intro, the first-run step and What's New to finish, so a first-run player meets the
              menu before the poster. */}
          <EventAckModal
            events={announceable}
            isAuthenticated={isAuthenticated}
            onOpenEvent={openEvent}
            held={introActive || gateOpen || firstRunDue || whatsNewHolds}
          />

          {/* One-time CUDA engine offer; waits for the intro, the AI setup gate, the first-run step, What's New and any open modal dialog. */}
          <CudaNoticeHost held={startupStepsWaiting || whatsNewHolds} />

          {/* Community Creations. The host reads its own libraries, account and events from the services,
              so all the menu hands it is where to open — see CommunityBrowserHost.tsx. */}
          <CommunityBrowserHost
            open={showCommunityBrowser}
            onOpenChange={handleCommunityBrowserOpenChange}
            presentation={devRoute?.modal === 'community' && devRoute.mode === 'page' ? 'page' : 'dialog'}
            initialTab={communityTab ?? (devRoute?.modal === 'community' ? asBrowseTab(devRoute.tab) : undefined)}
            requestKey={surfaceNav.key}
            openListing={pendingListing}
            onListingOpened={handleListingOpened}
            // Only on a press, and only where a guest's like is refused: a server with the feature
            // switched off, and the cap toast's own Sign in. Closing it leaves them on the listing.
            onGuestLike={() => requestSignIn()}
            promptLibrary={{ target: promptTarget, activeId: activePresetId, select: selectPreset }}
            mascotLibrary={{ target: mascotTarget }}
            openLikersOnMount={devRoute?.modal === 'likers'}
            openManageAddonsOnMount={devRoute?.modal === 'manageAddons'}
          />
        </>
      )}

      {/* World Editor as a full-screen in-place modal — visually identical to the old top-level view (its own
          back arrow + unsaved-changes guard), but MainMenu stays mounted so it animates open/closed (zoom from
          center, like Community Creations) and only the world grid refreshes on close. `hideClose` + no back
          arrow means the editor's guarded back arrow is the sole exit; Esc/overlay are blocked so they can't
          bypass the dirty prompt. */}
      <Dialog open={showWorldEditor} onOpenChange={(open) => { if (open) setShowWorldEditor(true); }}>
        <DialogContent surface="worldEditor" placement="own" aria-describedby={undefined}
          hideClose
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="max-w-none w-screen h-dvh sm:max-w-none left-0 top-0 translate-x-0 translate-y-0 rounded-none sm:rounded-none p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] gap-0 flex flex-col data-[state=open]:!slide-in-from-top-0 data-[state=open]:!slide-in-from-left-0 data-[state=closed]:!slide-out-to-top-0 data-[state=closed]:!slide-out-to-left-0"
        >
          <DialogTitle className="sr-only">World Editor</DialogTitle>
          <WorldEditor
            embedded
            backButton
            newWorld={editorOnNewWorld}
            startTour={editorStartsTour}
            onPlay={playFromEditor}
            onClose={exitWorldEditor}
            initialTab={surfaceNav.tab('worldEditor')}
            initialOverviewTab={surfaceNav.tab('worldEditorOverview')}
            initialBenchTab={surfaceNav.tab('worldEditorBench')}
            initialTarget={surfaceNav.target}
            requestKey={surfaceNav.key}
            leaveRef={editorLeaveRef}
          />
        </DialogContent>
      </Dialog>

      {/* Full-size pan/zoom image viewer for the selected world */}
      <ImageZoomViewer
        open={imageViewerOpen}
        onOpenChange={setImageViewerOpen}
        alt={viewerImage.alt}
        src={viewerImage.src}
      />

      {/* Admin Panel — user management and broadcasts; each tab owns its own fetching */}
      <FeedbackHubDialog
        open={showFeedback}
        onOpenChange={setShowFeedback}
        initialTab={surfaceNav.tab('feedbackHub') ?? (devRoute?.modal === 'feedbackHub' ? (devRoute.tab as MyFeedbackTabKey | undefined) : undefined)}
        requestKey={surfaceNav.key}
        onChanged={handleBugsChange}
        notify={toastFeedbackNotify}
      />

      <AdminPanelDialog
        open={showAdminPanel}
        onOpenChange={setShowAdminPanel}
        initialTab={devRoute?.modal === 'adminPanel' ? (devRoute.tab as AdminPanelTab | undefined) : undefined}
        initialPoliciesTab={devRoute?.modal === 'adminPanel' ? (devRoute.subtab as PoliciesSubTab | undefined) : undefined}
        initialFeedbackTab={devRoute?.modal === 'adminPanel' ? (devRoute.subtab as FeedbackSubTab | undefined) : undefined}
        initialModerationTab={devRoute?.modal === 'adminPanel' ? (devRoute.subtab as ModerationSubTab | undefined) : undefined}
        initialReviewItemId={devRoute?.modal === 'adminPanel' ? devRoute.pick : undefined}
        onOpenListing={(listingId) => {
          // The panel stays open behind the browser: judging a listing is a step inside working the
          // queue, not a departure from it.
          handleOpenListing({ id: listingId, kind: 'world' });
        }}
        onQueuesChanged={() => setReportCountNonce((n) => n + 1)}
      />
    </div>
  );

  return (
    <>
      {flow}
      {!(showCharacterCustomization && !showIntroReadme) && menu}
    </>
  );
};

export default MainMenu;
