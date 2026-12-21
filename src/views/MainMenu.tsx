import { fixedEnglish } from '@/lib/fixedEnglish';
import { i18n } from '@/i18n/instance';
import type { TFunction } from 'i18next';
import { Trans, useTranslation } from 'react-i18next';
import { randomUUID } from "@/lib/uuid";
import { newBlankWorld } from "@/lib/blankWorld";
import { filledScripts, SCRIPT_TIMING_LABEL, type ScriptHome } from "@/lib/scripts";
import { isDefaultWorldId, isUnchangedDefaultWorld } from "@/lib/defaultWorlds";
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useGameData, useGameDataActions } from '../contexts/GameDataContext';
import { useResolvedAuthoredWorld } from '@/lib/useResolvedWorld';
import { useDevRoute, useFirstSightOfRoute } from '../lib/devRouter';
import { useSurfaceTab } from '@/components/ui/surface';
import { CollapsingToggleGroup } from '@/components/ui/collapsing-toggle-group';
import type { SegmentFold } from '@/lib/collapsingSegments';
import { useHeaderFold } from '@/lib/useHeaderFold';
import { leaveWindowFullScreen, useWindowFullScreen } from '@/lib/windowChrome';
import { MEASURE_LAYER } from '@/lib/measureLayer';
import { MAIN_MENU_CARD_OPTIONS, MAIN_MENU_CARD_TABS, type MainMenuCardTab } from './mainMenuTabs';
import { clearLibraryModelPicks, deleteModelDescription, findModelUsage, type ModelUsage } from '@/lib/libraryVrmDelete';
import { clearUserDefaultAvatar, readUserDefaultAvatar, setUserDefaultAvatar } from '@/lib/defaultAvatar';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import { needsVersionText, offerContentUpdate, offerNewerContentUpdate } from '@/lib/needsVersion';
import { NeedsVersion } from '@/components/NeedsVersion';
import { withImportedWorldTools } from '@/lib/tools/worldTools';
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
import { useSurfaceNav } from '@/lib/surface/useSurfaceOpenRequest';
import { stepTab, type SurfaceSteps } from '@/lib/surface/surfaceRoute';
import { targetAttribute, type TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useSettings } from "@/contexts/SettingsContext";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useDialogHost, useDialogHostState, useViewRequests } from '@/contexts/DialogHostContext';
import { useScreens } from '@/contexts/ScreensContext';
import { LoadGameDialog } from '../components/modals/LoadGameDialog';
import { LibraryTileGrid } from '@/components/library/LibraryTileGrid';
import { DELETE_ENTITY_CONFIRM } from '@/components/library/LibraryTileContextMenu';
import { EntityPlaceholderArt } from '@/components/EntityPlaceholderArt';
import { AvatarEmptyState } from '@/components/AvatarEmptyState';
import { useLibraryTiles } from '@/lib/useLibraryTiles';
import { isWorldOptimizing, useOptimizingWorldIds } from '@/lib/worldOptimizeProgress';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useComponentUpdates } from '@/lib/useComponentUpdates';
import { CreditsDialog } from '@/components/modals/CreditsDialog';
import { UpdateAvailableDialog } from '@/components/modals/UpdateAvailableDialog';
import { WorldUpdateReviewDialog } from '@/components/modals/WorldUpdateReviewDialog';
import type { WorldUpdateReview } from '@/lib/useDownloadCoordinator';
import type { LiveWorld } from '@/lib/componentUpdateRun';
import type { UpdateRow } from '@/lib/componentUpdates';
import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import { useWorldEntry } from '@/contexts/WorldEntryContext';
import { useCommunityEntry } from '@/contexts/CommunityEntryContext';
import WorldStorageService, { assertWorldFields } from '../services/WorldStorageService';
import DictionaryStorageService from '../services/DictionaryStorageService';
import EntityStorageService from '../services/EntityStorageService';
import { libraryCopy } from '@/lib/libraryCopy';
import ModelStorageService from '../services/ModelStorageService';
import ConnectReferencesModal from '@/components/modals/ConnectReferencesModal';
import type { ReferenceChoices, ReferenceRow } from '@/lib/worldReferences';
import type { World, Dictionary, Entity, ModelMetadata, ServerEvent, WorldOverview } from '@/types';
import { parseWorldFile } from '@/lib/jsonFileWorkerUtils';
import { updateBridge } from '@/lib/updates/updateBridge';
import { useIsMobile } from '@/lib/useIsMobile';
import { WhatsNewVersionButton } from '@/components/whatsNew/WhatsNewVersionButton';
import { parseDictionaryImport, readDictionaryImportRaw } from '@/lib/dictionaryFile';
import { readLibraryDetails } from '@/lib/contentAuthor';
import { adoptCardVrm, importCharacterFile } from '@/lib/entityFile';
import { hasGeneratedArt } from '@/lib/arrivalContent';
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
import { ENTITY_EDITOR_SUBTABS, ENTITY_EDITOR_TABS } from "@/views/entityPanelTabs";
import { DICTIONARY_EDITOR_TABS } from '@/views/dictionaryEditorTabs';
import { DICTIONARY_PANEL_TABS } from '@/views/dictionaryPanelTabs';
import { TutorialPopover } from "@/components/TutorialPopover";
import { HELP_TAB_TUTORIAL_ID, useTutorial } from "@/lib/tutorials";
import { setMenuCornerSlot } from "@/lib/menuCornerSlot";
import { useHelpLauncher } from "@/lib/formaquestion/helpLauncher";
import { DownloadsCircle } from "@/components/downloads/DownloadsCircle";
import { UserAvatar } from "@/components/UserAvatar";
import { UserName } from "@/components/UserName";
import { badgeKind, UNREAD_MARK_STYLES } from "@/lib/unreadSeverity";
import { type AdminPanelTab } from "@/components/menu/adminPanelTabs";
import { type PoliciesTab as PoliciesSubTab } from "@/components/menu/policiesTabs";
import { type FeedbackTab as FeedbackSubTab } from "@/components/menu/feedbackTabs";
import { type ModerationTab as ModerationSubTab } from "@/components/menu/moderationTabs";
import { isContestEvent } from "@/lib/serverEvents";
import { placementsBy } from "@/lib/contests";
import { EventBanner, EventBannerChips, EventBannerCount } from "@/components/events/EventBanner";
import { useEventBanners } from "@/components/events/useEventBanners";
import { useSession } from "@/contexts/SessionContext";
import { useCommunityCounts } from "@/contexts/CommunityCountsContext";
import { PublishModal } from "@/components/menu/PublishModal";
import { creditLine, entityPublishPayload, dictionaryPublishPayload, type PublishPayload } from "@/lib/publishPayload";
import { buildAvatarPublish } from "@/lib/avatarPublish";
import { buildWorldPublish, type WorldPublishTarget } from "@/lib/worldPublish";
import { UnreadableWorldsDialog } from "@/components/menu/UnreadableWorldsDialog";
import { COMMUNITY_ENABLED } from "@/lib/featureFlags";
import { isStaff } from "@/lib/roles";
import { Checkbox } from "@/components/ui/checkbox";
import { BundledContentChoice } from "@/components/BundledContentChoice";
import { hasComponentLinks, readComponentFileLinks, type ComponentFileLinks } from "@/lib/componentFileLinks";
import { useComponentFileImport } from "@/lib/useComponentFileImport";
import { resolveImportedWorld } from "@/lib/worldBundleRun";
import {
  customizedPromptKinds, promptKindsPhrase, worldPrompt, useWorldPromptOptOut, WORLD_PROMPT_KIND_LABELS,
  type WorldPromptKind,
} from "@/lib/worldPrompt";
import { PromptDiff, PromptDiffModeToggle, type PromptDiffMode } from "@/components/game/PromptDiff";
import { allPlaceholders, placeholderOwners } from "@/lib/placeholderHomes";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useWorldPromptPresets, GLOBAL_PRESET_VALUE } from "@/lib/worldPromptPreset";
import PatreonIcon from "@/components/PatreonIcon";
import GithubIcon from "@/components/GithubIcon";
import { describePlaceholders } from '@/lib/placeholders';
import { coverData } from '@/lib/mediaImages';

interface MainMenuProps {
  /** Cold-load a save from the menu: its world is loaded into GameData here, then App enters the game. */
  onLoadSaveGame: (saveId: string) => void;
  /** Easter-egg: replay the first-run welcome intro (snappy). Wired to the footer version click. */
  onReplayIntro?: () => void;
}

const TOP_BAR_ROUND_BUTTON = 'flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground shadow-lg transition-colors hover:bg-secondary/80';
/** The menu a folded top bar opens: the action buttons, then Load Game and Settings. */
const FOLDED_MENU = 'flex flex-col gap-2 w-72 [&>button]:w-full [&_svg]:shrink-0';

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
// eslint-disable-next-line no-restricted-syntax -- a storage key
const LAYOUT_MODE_KEY = 'FORMAMORPH_layoutMode';
// Persisted preference to force the local world modal's single-column (portrait) layout at any width.
// eslint-disable-next-line no-restricted-syntax -- a storage key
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
  const { t } = useTranslation('game');
  const { worldScripts, placeholders } = useGameData();
  // Unpinned: the code notice reads stat names outside any entry draft.
  const { stats } = useResolvedAuthoredWorld();
  const hasCode = statCodeBoxes({ scripts: worldScripts }).length > 0 || stats.some((stat) => statCodeBoxes(stat).length > 0);
  const text = () => [
    ...statCodeBoxes({ scripts: worldScripts }).map(([timing, code]) => [t(($) => $.game.mainMenu.codeWorldHeader, { timing }), code].join('\n')),
    ...stats.flatMap((stat) => statCodeBoxes(stat).map(([timing, code]) => {
      const name = describePlaceholders(stat.name, placeholders);
      const header = name
        ? t(($) => $.game.mainMenu.codeStatHeader, { stat: name, timing })
        : t(($) => $.game.mainMenu.codeStatHeaderUnnamed, { timing });
      return [header, code].join('\n');
    })),
  ].join('\n\n----\n\n');
  return { hasCode, text };
}

/** The warning that the loaded world runs scripts, unless the caller trusts it. */
const WorldCodeNotice = ({ trusted, onExamine }: { trusted: boolean; onExamine: () => void }) => {
  const { t } = useTranslation('game');
  const { hasCode } = useWorldCode();
  if (!hasCode || trusted) return null;
  return (
    <WorldNotice tone="warning" icon={AlertTriangle} actionLabel={t(($) => $.game.mainMenu.examineCode)} actionIcon={Code} onAction={onExamine}>
      {t(($) => $.game.mainMenu.runsScripts)}
    </WorldNotice>
  );
};

/** Every script in the loaded world, or the dev route's sample when the world holds none. */
const WorldCodeText = ({ devSample }: { devSample: string | null }) => {
  const { hasCode, text } = useWorldCode();
  return <>{devSample && !hasCode ? devSample : text()}</>;
};

/** The New button's label on each library tab. */
function newLabel(t: TFunction<'game'>, tab: MainMenuCardTab): string {
  switch (tab) {
    case 'worlds': return t(($) => $.game.mainMenu.newWorld);
    case 'entities': return t(($) => $.game.mainMenu.newEntity);
    case 'dictionaries': return t(($) => $.game.mainMenu.newDictionary);
    // Avatars are import-only, so their tab shows no New button.
    case 'models': return '';
  }
}

/** The Import button's label on each library tab. */
function importLabel(t: TFunction<'game'>, tab: MainMenuCardTab): string {
  switch (tab) {
    case 'worlds': return t(($) => $.game.mainMenu.importWorld);
    case 'entities': return t(($) => $.game.mainMenu.importEntity);
    case 'dictionaries': return t(($) => $.game.mainMenu.importDictionary);
    case 'models': return t(($) => $.game.mainMenu.importAvatar);
  }
}

/** The Help tab's note sits on the screen side of the tab, whichever edge the tab is on. */
// eslint-disable-next-line no-restricted-syntax -- side names
const HELP_NOTE_SIDE = { right: 'left', left: 'right', top: 'bottom', bottom: 'top' } as const;

const MainMenu = ({ onLoadSaveGame, onReplayIntro }: MainMenuProps) => {
  const { t } = useTranslation(['game', 'shared']);
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);
  // Actions only: the menu stays mounted behind the World Editor, so a world read here re-renders it on every edit.
  const { loadWorldData } = useGameDataActions();
  const { applyWorldPrompt, setApplyWorldPrompt } = useWorldPromptOptOut();
  const { worldPreset, setWorldPreset } = useWorldPromptPresets();
  // The preset list; the pin is applied by GameViewer.
  const { builtinPresets, promptPresets } = useSettings();
  /** A preset id as the player knows it, or undefined when nothing names that id any more. */
  const presetName = useCallback(
    (id: string | undefined) =>
      [...builtinPresets, ...promptPresets].find((preset) => preset.id === id)?.name,
    [builtinPresets, promptPresets],
  );
  const { promptWorld, promptWorldsBatch, promptImagesBatch, promptEntity, dialog: downscaleDialog } = useDownscalePrompt();
  const { exportWorld, dialog: worldExportDialog } = useWorldExport(promptWorld);
  const {
    selectedWorld, setSelectedWorld, sourceBlock, detailsOpen, setDetailsOpen, selectWorld, startEntry, quickStart,
    showReadme, setShowReadme, defaultPersona, chooseDefaultPersona,
    requestAvatar,
  } = useWorldEntry();
  const community = useCommunityEntry();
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
  // eslint-disable-next-line i18next/no-literal-string -- a prompt kind id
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
  // eslint-disable-next-line i18next/no-literal-string -- layout ids
  const layoutCodec = { parse: (r: string) => (r === 'detailed' ? 'detailed' as const : 'grid' as const), serialize: (v: 'grid' | 'detailed') => v };
  const [worldsLayout, setWorldsLayout] = usePersistentState<'grid' | 'detailed'>(LAYOUT_MODE_KEY, 'grid', layoutCodec);
  const [entitiesLayout, setEntitiesLayout] = usePersistentState<'grid' | 'detailed'>(
    // eslint-disable-next-line i18next/no-literal-string -- a layout id
    `${LAYOUT_MODE_KEY}_entities`, 'grid', layoutCodec,
  );
  const [dictionariesLayout, setDictionariesLayout] = usePersistentState<'grid' | 'detailed'>(
    // eslint-disable-next-line i18next/no-literal-string -- a layout id
    `${LAYOUT_MODE_KEY}_dictionaries`, 'grid', layoutCodec,
  );
  const [modelsLayout, setModelsLayout] = usePersistentState<'grid' | 'detailed'>(
    // eslint-disable-next-line i18next/no-literal-string -- a layout id
    `${LAYOUT_MODE_KEY}_models`, 'grid', layoutCodec,
  );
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
  // The World Editor is a screen over the menu.
  const { openWorldEditor, landAboveMenu } = useScreens();
  const duplicateBlock = supporterCopyBlock(selectedWorld, 'duplicate');
  const exportBlock = supporterCopyBlock(selectedWorld, 'exportWorld');
  const publishBlock = supporterCopyBlock(selectedWorld, 'publish');
  const [worldToDelete, setWorldToDelete] = useState<string | null>(null);
  const [warmingOffline, setWarmingOffline] = useState(false);
  const [defaultAvatar, setDefaultAvatarId] = useState(readUserDefaultAvatar);
  // Character Customization can set it while the menu is hidden, and this runs again on show.
  useEffect(() => { setDefaultAvatarId(readUserDefaultAvatar()); }, []);

  const [showCodeModal, setShowCodeModal] = useState(false);
  const [showWorldPrompts, setShowWorldPrompts] = useState(false);
  // Every opening shows Changes, whichever view the last one was left on.
  useEffect(() => { if (showWorldPrompts) setPromptView('changes'); }, [showWorldPrompts]);
  // The shared dialogs and the startup steps live in the dialog host.
  const { openSettings, openProfile, openFeedbackHub } = useDialogHost();
  const { tutorialHeld, merges } = useDialogHostState();
  const [showLoadDialog, setShowLoadDialog] = useState(false);
  // DEV dev-router: open the Load menu and the menu's own dialogs when the hash asks. Tree-shaken in prod.
  const devRoute = useDevRoute();
  const isMobile = useIsMobile();
  // Whether this build can install an update. The Android app is always "mobile", so its version line has
  // to stay in the footer rather than collapsing into the ⋯ menu — an update offer nobody opens is no offer.
  const canUpdate = updateBridge() !== null;
  const { openCommunity, openListing } = community;

  // A route opens its dialogs once per route change, not again each time the menu shows.
  const firstSight = useFirstSightOfRoute();
  useEffect(() => {
    if (!import.meta.env.DEV || !firstSight(devRoute)) return;
    if (devRoute?.modal === 'menu') setShowLoadDialog(true);
    if (devRoute?.modal === 'community') openCommunity();
    // The likers list opens from a listing's details, so this route opens the catalog.
    if (devRoute?.modal === 'likers') openCommunity();
    // The add-on review opens from a published world, so this route opens the catalog too.
    if (devRoute?.modal === 'manageAddons') openCommunity();
    if (devRoute?.modal === 'adminPanel') setShowAdminPanel(true);
    if (devRoute?.modal === 'avatar') requestAvatar();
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
      } else setDraftEntity({ id: randomUUID(), name: i18n.t(($) => $.game.mainMenu.newEntityName) });
    }
    if (devRoute?.modal === 'dictionaryEditor') {
      // A `subtab=…` lands on the entry panel, so the draft gets one entry to select.
      const entries = devRoute.subtab ? [{ id: randomUUID(), name: '', key: [], value: '' }] : [];
      setDraftDictionary({ id: randomUUID(), name: i18n.t(($) => $.game.mainMenu.newDictionaryName), enabled: true, entries });
    }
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
  }, [devRoute, firstSight, openCommunity, requestAvatar]);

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
      if (!offerNewerContentUpdate(error)) toastError(error, { headline: t(($) => $.game.mainMenu.coldLoadFailed) });
    }
  };
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dictionaryImportRef = useRef<HTMLInputElement | null>(null);
  const entityImportRef = useRef<HTMLInputElement | null>(null);
  const modelImportRef = useRef<HTMLInputElement | null>(null);
  // The libraries live in the App-level store. The skeleton's ids and order are the ones the metadata
  // arrives in, so the grid the player waits in front of is the grid they end up with.
  const {
    worlds, setWorlds, isLoadingWorlds, skeletonWorlds,
    dictionaries, setDictionaries, isLoadingDictionaries,
    entities, setEntities, isLoadingEntities,
    refreshWorlds, refreshEntities, refreshDictionaries, refresh: refreshLibrary,
  } = useLibraryStore();
  // Each time the menu shows, its lists catch up with what changed behind it (a game, a screen).
  useEffect(() => { refreshLibrary(); }, [refreshLibrary]);
  const [dictionaryToDelete, setDictionaryToDelete] = useState<string | null>(null);
  const [editingDictionaryId, setEditingDictionaryId] = useState<string | null>(null);
  // A blank dictionary being authored but not yet saved (New Dictionary → editor, persisted only on Save).
  const [draftDictionary, setDraftDictionary] = useState<Dictionary | null>(null);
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

  // Shared auth identity (header, publish gating, community browser).
  const { isAuthenticated, currentUser } = useSession();

  // The two footer circles explain themselves, and only ever one of them is on screen: the profile circle
  // offers an account while signed out, the feedback circle appears once there is one.
  const helpLauncher = useHelpLauncher();
  const heldMenuTutorials = [
    ...(helpLauncher ? [] : [HELP_TAB_TUTORIAL_ID]),
    ...(!COMMUNITY_ENABLED || isAuthenticated ? ['main-menu-sign-in'] : []),
    ...(!COMMUNITY_ENABLED || !isAuthenticated ? ['main-menu-feedback'] : []),
  ];
  const { active: menuTutorial, nav: menuTutorialNav, dismiss: dismissMenuTutorial } = useTutorial('mainMenu', {
    active: !tutorialHeld,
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

  /** Publish the selected world, unless it is a bundled world with its bundled content. */
  const publishWorld = (world: WorldRecord) => {
    if (supporterCopyBlock(world, 'publish')) return;
    // A selected world always holds its migrated data (selectWorld); WorldRecord is loose.
    const attempt = buildWorldPublish(world as WorldPublishTarget);
    if (!attempt.allowed) {
      toast.error(attempt.message);
      return;
    }
    openPublish(attempt.payload, world.id, typeof world.sourceId === 'string' ? world.sourceId : undefined);
  };

  // Shared pan/zoom image viewer, opened by the local world modal and the community details modal.
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  // Source for the shared pan/zoom viewer, set by whichever modal's thumbnail was clicked.
  const [viewerImage, setViewerImage] = useState<{ src: string; alt: string }>({ src: '', alt: '' });

  const openImageViewer = (src: string | undefined, alt: string | undefined) => {
    if (!src) return;
    setViewerImage({ src, alt: alt || t(($) => $.game.mainMenu.worldImage) });
    setImageViewerOpen(true);
  };

  // Admin "Manage Users" dialog: open state here; its list/paging/fetch live in the dialog component.
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  // Badge counts and the events poll live at App level (CommunityCountsContext).
  const {
    unreadMessages, messageSeverity, unreadBugs, unreadFollows, staffWork, queuesChanged, activeEvents, contests,
  } = useCommunityCounts();
  const feedbackLabel = unreadBugs > 0 ? t(($) => $.game.mainMenu.feedbackUnread, { count: unreadBugs }) : t(($) => $.game.mainMenu.feedback);
  // What the profile circle counts: the two channels behind it. Feedback replies wear their own badge.
  const unreadWaiting = unreadMessages + unreadFollows;
  // ...colored by the loudest thing in it.
  const unreadKind = badgeKind({
    messages: unreadMessages,
    messageSeverity,
    follows: unreadFollows,
  });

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

  // A profile merge writes models too.
  useEffect(() => { refreshModels(); }, [refreshModels, merges]);

  // Work out what a pending model deletion would affect, so the prompt can name the saves rather than warn
  // in the abstract. Runs when the dialog opens; the scan reads every save, so it isn't done up front.
  useEffect(() => {
    if (!modelToDelete) { setModelUsage(null); return; }
    let cancelled = false;
    findModelUsage(modelToDelete).then((usage) => { if (!cancelled) setModelUsage(usage); });
    return () => { cancelled = true; };
  }, [modelToDelete]);

  const setModelThumbnailSource = useAvatarThumbnails(models, setModels, cardType === 'models');

  // Importing a component file: the worlds it says it suits, and the update review a file whose source is
  // already in the library opens instead.
  const { findAssociatedWorld } = community;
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
  const firstImportSight = useFirstSightOfRoute();
  useEffect(() => {
    if (!import.meta.env.DEV || devRoute?.modal !== 'importComponent' || !firstImportSight(devRoute)) return;
    void import('@/lib/devImportComponentSample').then(async (sample) => {
      // `tab=replace` and `tab=reviewEdited` first put an edited copy in the library for the file to meet.
      const links = devRoute.tab ? await sample.devHoldEditedCopy(devRoute.tab === 'reviewEdited') : await sample.devImportLinks();
      await reviewComponentFile('entity', sample.devImportContent(), links);
    });
  }, [devRoute, firstImportSight, reviewComponentFile]);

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
            const name = data.worldOverview?.name || t(($) => $.game.mainMenu.uploadedWorldName);
            const description = data.worldOverview?.description || t(($) => $.game.mainMenu.uploadedWorldDescription);
            await WorldStorageService.storeWorld({ id, name, description, thumbnail: coverData(data.worldOverview), data });
            setWorlds(prev => [...prev, { id, name, description, thumbnail: coverData(data.worldOverview), tags: data.worldOverview?.tags || [], createdAt: now, lastAccessed: now, isLoading: false }]);
            stored++;
            last = { id, data };
          } catch (error) {
            console.error('Error storing world:', world.worldOverview?.name, error);
            skipped.push({ fileName, cause: storageCause(error, 'world'), error });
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
        setSelectedWorld({ id: last.id, name: d.worldOverview?.name || t(($) => $.game.mainMenu.uploadedWorldName), description: d.worldOverview?.description || t(($) => $.game.mainMenu.uploadedWorldDescription), thumbnail: coverData(d.worldOverview), createdAt: now, lastAccessed: now, data: d });
        setDetailsOpen(true);
      }
    }
    // A lone success needs no toast — the details modal above already shows what landed.
    if (files.length > 1 || skipped.length) importReportToast(stored, skipped, 'world');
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
        skipped.push({ fileName, cause: storageCause(error, 'dictionary'), error });
      }
    }
    await refreshDictionaries();
    if (ok || skipped.length) importReportToast(ok, skipped, 'dictionary', 0, reports);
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

    const parsed: (Awaited<ReturnType<typeof importCharacterFile>> & { fileName: string })[] = [];
    const skipped: SkippedImport[] = [];
    const reports: StoredImport[] = [];
    let lorebooks = 0;
    for (const file of files) {
      // Each card's Avatar is adopted only where the card is stored, so a canceled one leaves none behind.
      try { parsed.push({ ...(await importCharacterFile(file, { deferVrm: true })), fileName: file.name }); }
      catch (error) {
        console.error('Error importing character:', file.name, error);
        skipped.push({ fileName: file.name, cause: writtenCause(error, t(($) => $.game.mainMenu.cannotReadFile)), error });
      }
    }

    // A lone card that carries relationships is reviewed. Its portrait still goes through the downscale
    // offer first, so the review stores the same picture an ordinary import would.
    if (parsed.length === 1 && !skipped.length && hasComponentLinks(parsed[0].links)) {
      // Read before a downscale, which changes the pixels the art is matched by.
      const artPortrait = await hasGeneratedArt(parsed[0].entity, parsed[0].links);
      const mode = await promptImagesBatch(embeddedImageFiles(parsed[0].entity), IMAGE_CAPS.entity);
      const record = await applyEntityImagesOptimize(parsed[0].entity, mode, () => {});
      await reviewComponentFile('entity', { ...record, ...parsed[0].vrm } as typeof record, parsed[0].links, parsed[0].libraryDetails, { openingIds: parsed[0].openingIds, artPortrait });
      return;
    }

    if (parsed.length) {
      const mode = await promptImagesBatch(parsed.flatMap((p) => embeddedImageFiles(p.entity)), IMAGE_CAPS.entity);
      const now = new Date().toISOString();
      let stored = 0;
      const total = mode === 'off' ? 0 : parsed.reduce((n, p) => n + embeddedImageFiles(p.entity).length, 0);
      const storeAll = async (tick: (done: number) => void) => {
        let done = 0;
        for (const { entity, vrm, book, links, libraryDetails, fileName, report, bookReport } of parsed) {
          let cardReport = report;
          // Guarded per card: a portrait can blow the storage quota mid-batch, and that must not drop the rest.
          try {
            const sized = await applyEntityImagesOptimize(entity, mode, () => tick(++done));
            const record = vrm ? await adoptCardVrm(sized, vrm) : sized;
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
            skipped.push({ fileName, cause: storageCause(error, 'entity'), error });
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
              skipped.push({ fileName, lorebook: true, cause: storageCause(error, 'dictionary'), error });
            }
          }
          reports.push({ fileName, report: cardReport });
        }
      };
      if (total) await withOptimizeProgress(total, storeAll);
      else await storeAll(() => {});
      importReportToast(stored, skipped, 'entity', lorebooks, reports);
    } else if (skipped.length) {
      importReportToast(0, skipped, 'entity');
    }
  };

  // Import a SillyTavern persona backup. The other picked files are its avatars, matched by filename.
  const importStPersonas = async (backups: File[], images: File[]) => {
    if (backups.length > 1) {
      toast.error(t(($) => $.game.mainMenu.onePersonaBackup));
      return;
    }
    let backup: Awaited<ReturnType<typeof readStPersonaFiles>>;
    try {
      backup = await readStPersonaFiles(backups[0], images);
    } catch (err) {
      toastError(err, t(($) => $.game.mainMenu.personaBackupUnreadable));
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
      chooseDefaultPersona(nextDefault);
    }

    const stored = backup.personas.length - failed.size;
    const summary = nextDefault
      ? t(($) => $.game.mainMenu.personasImportedDefault, { count: stored })
      : t(($) => $.game.mainMenu.personasImported, { count: stored });
    const report = stPersonaReport(backup, failed);
    if (!report.length) {
      toast.success(summary);
      return;
    }
    toast.warning(
      <div>
        <p>{t(($) => $.game.mainMenu.checkThese, { summary })}</p>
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

    const skipped: SkippedImport[] = [];
    let stored = 0;
    for (const file of files) {
      try {
        const duplicate = await ModelStorageService.findDuplicate(file);
        // Declining a duplicate is the player's choice: the file is neither imported nor skipped.
        if (duplicate && !window.confirm(t(($) => $.game.mainMenu.duplicateModel, { name: duplicate.name }))) continue;
        await ModelStorageService.addModel(file);
        stored++;
      } catch (error) {
        console.error('Error importing model:', file.name, error);
        skipped.push({ fileName: file.name, cause: storageCause(error, 'avatar'), error });
      }
    }
    await refreshModels();
    if (stored || skipped.length) importReportToast(stored, skipped, 'avatar');
  };

  // Open the editor on a blank character DRAFT — nothing is stored until the user hits Save in the editor.
  const handleCreateNewEntity = () => {
    setDraftEntity({ id: randomUUID(), name: t(($) => $.game.mainMenu.newEntityName) });
  };

  // Open the editor on a blank dictionary DRAFT — nothing is stored until the user hits Save in the editor.
  const handleCreateNewDictionary = () => {
    setDraftDictionary({ id: randomUUID(), name: t(($) => $.game.mainMenu.newDictionaryName), enabled: true, entries: [] });
  };

  const devEntryActions = useRef({ select: selectWorld, start: startEntry });
  useEffect(() => { devEntryActions.current = { select: selectWorld, start: startEntry }; });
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

  // --- Surface requests ------------------------------------------------------------------------------
  const surfaceNav = useSurfaceNav();
  const openSurfaceHere = (steps: SurfaceSteps) => {
    // Character Customization hides the menu, which then lands nothing, so its row lands from above.
    if (steps.dialog === 'avatar') {
      landAboveMenu(steps);
      requestAvatar();
      return;
    }
    surfaceNav.land(steps);
    // No game is running, so a game surface opens the saves that lead into one.
    if (steps.view === 'gameViewer') { setShowLoadDialog(true); return; }
    const cardTab = stepTab(steps, 'mainMenu');
    if (cardTab) setCardType(cardTab);
    switch (steps.dialog) {
      // The editor edits the open world. With none open, the library is where one is picked.
      case 'worldEditor':
        if (selectedWorld) openWorldEditor({ steps });
        else setCardType('worlds');
        break;
      case 'menu': setShowLoadDialog(true); break;
      case 'intro': onReplayIntro?.(); break;
    }
  };
  useViewRequests('mainMenu', { open: openSurfaceHere });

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
        t(($) => $.game.mainMenu.savingOffline),
      );
      if (failed) {
        // Named as the host's choice rather than a fault of the world: the images still show online.
        toast.warning(t(($) => $.game.mainMenu.offlinePartial, { cached, total: urls.length, failed }));
      } else {
        toast.success(t(($) => $.game.mainMenu.offlineDone, { count: cached }));
      }
    } catch (error) {
      toastError(error, { headline: t(($) => $.game.mainMenu.offlineFailed) });
    } finally {
      setWarmingOffline(false);
    }
  };

  const handleDuplicateWorld = async () => {
    try {
      if (!selectedWorld) {
        toast.error(t(($) => $.game.mainMenu.noWorldToDuplicate));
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
          name: worldToDuplicate.worldOverview.name
            ? t(($) => $.game.mainMenu.copyName, { name: worldToDuplicate.worldOverview.name })
            : t(($) => $.game.mainMenu.copyNameUnnamed),
        }
      };

      // Store the duplicated world
      await WorldStorageService.storeWorld({
        id: worldId,
        name: duplicatedWorld.worldOverview.name,
        description: duplicatedWorld.worldOverview.description || t(($) => $.game.mainMenu.duplicatedWorldDescription),
        thumbnail: coverData(duplicatedWorld.worldOverview),
        data: duplicatedWorld
      });

      // Add the duplicated world to the local list
      setWorlds(prev => [...prev, {
        id: worldId,
        name: duplicatedWorld.worldOverview.name,
        description: duplicatedWorld.worldOverview.description || t(($) => $.game.mainMenu.duplicatedWorldDescription),
        thumbnail: coverData(duplicatedWorld.worldOverview),
        tags: duplicatedWorld.worldOverview.tags || [],
        isLoading: false
      }]);
      if (folder) worldTiles.addTo(worldId, folder.id);

      // Close the world modal
      setDetailsOpen(false);

      toast.success(t(($) => $.game.mainMenu.worldDuplicated));
    } catch (error) {
      console.error('Error duplicating world:', error);
      toastError(error, { headline: t(($) => $.game.mainMenu.duplicateWorldFailed) });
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
      toast.success(t(($) => $.game.mainMenu.entityDuplicated));
    } catch (error) {
      toastError(error, { headline: t(($) => $.game.mainMenu.duplicateEntityFailed) });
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
      toast.success(t(($) => $.game.mainMenu.dictionaryDuplicated));
    } catch (error) {
      toastError(error, { headline: t(($) => $.game.mainMenu.duplicateDictionaryFailed) });
    }
  };

  const handleCreateNewWorld = async ({ tour = false }: { tour?: boolean } = {}) => {
    try {
      // Load the blank world into context for editing; it is NOT persisted until the user hits Save World
      // (so backing out without saving leaves no stray blank world behind).
      loadWorldData(newBlankWorld(), true);

      // Open a fresh World Editor on it, which offers the Authoring Tour there.
      openWorldEditor({ newWorld: true, tour });
    } catch (error) {
      console.error('Error creating new world:', error);
      toastError(error, { headline: t(($) => $.game.mainMenu.createWorldFailed) });
    }
  };

  /** Take the player to where an event's content lives — the contest tab, for a contest. */
  const openEvent = useCallback((event: ServerEvent) => {
    openCommunity(isContestEvent(event) ? 'contest' : undefined);
  }, [openCommunity]);

  const banners = useEventBanners(activeEvents);

  // The top bar folds its parts in order by whether they fit side by side; see `headerFold`.
  const topBarRef = useRef<HTMLDivElement>(null);
  const [tabSteps, setTabSteps] = useState<Record<SegmentFold, number> | null>(null);
  const windowFullScreen = useWindowFullScreen();
  const [moreOpen, setMoreOpen] = useState(false);
  const topBarFold = useHeaderFold(topBarRef, tabSteps, `${COMMUNITY_ENABLED && banners.chips.length > 0}:${isAuthenticated && isStaff(currentUser)}`);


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
    ? t(($) => $.game.mainMenu.fromGroup, { group: selectedGroupPreset.group.name, preset: selectedGroupPreset.name })
    : null;

  // The menu's action buttons, shared between the full row and the right-side menu.
  // New/Import are contextual to the card type. A `measuring` copy is inert and carries no landing target.
  const renderActionButtons = (tab: MainMenuCardTab, measuring = false) => {
    return (
    <>
      {COMMUNITY_ENABLED && (
        <GradientButton
          tone="indigo"
          onClick={measuring ? undefined : () => openCommunity()}
        >
          <Globe className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.communityCreations)}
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
          <FilePlus2 className="mr-2 h-4 w-4" /> {newLabel(t, tab)}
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
        <ActionIcon.import className="mr-2 h-4 w-4" /> {importLabel(t, tab)}
      </GradientButton>

      {isAuthenticated && isStaff(currentUser) && (
        <GradientButton
          tone="purple"
          onClick={measuring ? undefined : () => setShowAdminPanel(true)}
        >
          {/* eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9) */}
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
        <FolderOpen className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.loadGame)}
      </Button>
      <Button variant="ghost" className="justify-start" onClick={() => openSettings()}>
        <Settings className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.settings)}
      </Button>
    </>
  );

  const menu = (
    <div data-main-menu="" className="pt-[calc(5rem+env(safe-area-inset-top))] md:pt-[calc(4.5rem+env(safe-area-inset-top))] relative flex flex-col app-viewport overflow-hidden">
      {downscaleDialog}
      {updateDialog}
      {worldExportDialog}

      {/* Running-event banner. In-flow and shrink-0 like the mobile nav and footer, so it compresses the
          scroll frame rather than covering anything; the root's top padding already clears the fixed bar. */}
      {COMMUNITY_ENABLED && <EventBanner banners={banners} onOpenEvent={openEvent} seasonCap />}

      {/* Top control bar: card-type switcher (left) + action buttons (center) + view toggle, Load Game &
          Settings (right). items-center keeps every control on the header line. The side cells are equal flex-1 so the center section sits at true viewport-center when
          there's room, and drifts off center before anything folds. `useHeaderFold` folds the parts in order
          once the cells no longer fit side by side: library tabs, then action buttons, then event badges. */}
      <div ref={topBarRef} className="fixed z-10 flex items-center gap-2 top-[calc(1rem+env(safe-area-inset-top))] md:top-[env(safe-area-inset-top)] md:h-[var(--header-line)] left-[calc(1rem+env(safe-area-inset-left))] right-[calc(1rem+env(safe-area-inset-right))]">
        {/* Card-type switcher, at the step the bar picks. Hidden on mobile, where the bottom tab bar takes
            over. No min-w-0: the cell keeps the switcher's width, which pushes the center off center. */}
        <div data-fold-left="" className="flex-1 hidden md:flex items-center justify-start">
          <CollapsingToggleGroup options={CARD_TABS} value={cardType} onValueChange={setCardType} aria-label={t(($) => $.game.mainMenu.library)} fold={topBarFold.tabs} onStepWidths={setTabSteps} />
        </div>

        {/* Action buttons: a row, until the bar folds them into a menu. */}
        <div className={topBarFold.center === 'full' ? 'flex items-center gap-4 justify-center' : 'hidden'}>
          {actionButtons}
        </div>
        {/* Mobile folds them into a hamburger at the left; wider windows use the right-side menu. */}
        <div className={topBarFold.center === 'menu' ? 'flex md:hidden' : 'hidden'}>
          <Popover>
            <PopoverTrigger asChild pressOpen>
              <GradientButton tone="purple" aria-label={t(($) => $.game.mainMenu.menu)}>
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
            <Tip tip={t(($) => $.game.mainMenu.gridView)}>
              <ToggleGroupItem value="grid">
                <LayoutGrid className="h-5 w-5" />
              </ToggleGroupItem>
            </Tip>
            <Tip tip={t(($) => $.game.mainMenu.detailedView)}>
              <ToggleGroupItem value="detailed">
                <GalleryThumbnails className="h-5 w-5" />
              </ToggleGroupItem>
            </Tip>
          </ToggleGroup>
          <div className={topBarFold.center === 'full' ? 'flex shrink-0 gap-2' : 'hidden'}>
            <Tip tip={t(($) => $.game.mainMenu.loadGame)}>
              <button className={TOP_BAR_ROUND_BUTTON} onClick={() => setShowLoadDialog(true)}>
                <FolderOpen className="h-5 w-5" />
              </button>
            </Tip>
            <Tip tip={t(($) => $.game.mainMenu.settings)}>
              <button className={TOP_BAR_ROUND_BUTTON} onClick={() => openSettings()}>
                <Settings className="h-5 w-5" />
              </button>
            </Tip>
          </div>
          {/* Full screen hides the window buttons, so the menu shows at every width to hold Exit Full Screen. */}
          <div className={windowFullScreen ? 'block shrink-0' : topBarFold.center === 'menu' ? 'hidden md:block shrink-0' : 'hidden'}>
            <Popover open={moreOpen} onOpenChange={setMoreOpen}>
              <Tip tip={t(($) => $.game.mainMenu.moreActions)}>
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
                    <Minimize2 className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.exitFullScreen)}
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
              <Tip tip={t(($) => $.game.mainMenu.plainGltf)}>
                <span
                  tabIndex={0}
                  className="self-start rounded bg-overlay/70 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                >
                  {fixedEnglish('GLB')}
                </span>
              </Tip>
            ) : undefined;
            const isDefault = model.id === defaultAvatar;
            const badge = isDefault || glb ? <div className="flex gap-1">{isDefault && <DefaultBadge />}{glb}</div> : undefined;
            const note = isDefault || glb ? <span className="flex items-center gap-1">{isDefault && t(($) => $.game.mainMenu.defaultAvatar)}{glb}</span> : undefined;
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
              <PersonaIcon className="h-4 w-4 mr-2" /> {t(($) => $.game.mainMenu.personas)}
            </Button>
          )}
          emptyState={isLoadingEntities ? undefined : entityPredicate ? (
            <div className="flex items-center justify-center py-16 px-4 select-none">
              <Hint className="max-w-md text-center">
                <Trans t={t} i18nKey={($) => $.game.mainMenu.noPersonas} components={{ b: <span className="font-semibold" /> }} />
              </Hint>
            </div>
          ) : (
            <div className="flex items-center justify-center py-16 px-4 select-none">
              <Hint className="max-w-md text-center">
                <Trans t={t} i18nKey={($) => $.game.mainMenu.noEntities} components={{ b: <span className="font-semibold" /> }} />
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
              note={entity.id === defaultPersona && entity.persona ? t(($) => $.game.mainMenu.defaultPersona) : undefined}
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
                onSet={() => chooseDefaultPersona(id)}
                onClear={() => chooseDefaultPersona(undefined)}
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
                <Trans t={t} i18nKey={($) => $.game.mainMenu.noDictionaries} components={{ b: <span className="font-semibold" /> }} />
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
          seasonCaps
          groupPresetName={(groupId) => presetName(worldTiles.group(groupId)?.settings.promptPreset)}
          groupSettings={(groupId) => (
            <div className="flex items-center gap-2">
              <label htmlFor="group-preset" className="text-helper text-muted-foreground">{t(($) => $.game.mainMenu.prompts)}</label>
              <Select
                value={worldTiles.group(groupId)?.settings.promptPreset || GLOBAL_PRESET_VALUE}
                onValueChange={(v) =>
                  worldTiles.setPromptPreset(groupId, v === GLOBAL_PRESET_VALUE ? null : v)
                }
              >
                <SelectTrigger id="group-preset" className="h-8 w-[210px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={GLOBAL_PRESET_VALUE}>{t(($) => $.game.mainMenu.noGroupPreset)}</SelectItem>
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
              onSelect={selectWorld}
            />
          )}
          // Withheld while the tiles are blank: the menu entry is the one that can't be taken back, and
          // it would be aimed at a card with no name on it. The rest of the menu writes ids, which are real.
          onDelete={isLoadingWorlds ? undefined : setWorldToDelete}
          canDelete={(id) => !optimizingWorldIds.has(id)}
        />
      )}

      {/* Corner cards sit above the bottom controls, over the scroll frame, so they never cover a tab or a footer button. */}
      <div ref={setMenuCornerSlot} className="relative h-0 shrink-0" />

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
                openProfile();
              }}
              aria-label={
                isAuthenticated
                  ? unreadWaiting > 0 ? t(($) => $.game.mainMenu.profileUnread, { count: unreadWaiting }) : t(($) => $.game.mainMenu.userProfile)
                  : t(($) => $.game.mainMenu.login)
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
                      onClick={() => { dismissMenuTutorial('main-menu-feedback'); openFeedbackHub(); }}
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
            credit lines collapse into the ⋯ menu on mobile; the © stays (it replays the intro), at the bottom
            edge so the seasonal sign has the footer's middle. */}
        <div className={cn('min-w-0 text-center text-meta text-muted-foreground/60 whitespace-nowrap leading-tight', isMobile && 'self-end')}>
          <Tip tip={t(($) => $.game.mainMenu.replayIntro)}>
            <button
              type="button"
              onClick={() => onReplayIntro?.()}
              className="cursor-pointer hover:text-muted-foreground transition-colors"
            >
              {t(($) => $.game.mainMenu.copyright, { owner: fixedEnglish('Jake James') })}
            </button>
          </Tip>
          {!isMobile && (
            <div>
              <Trans
                t={t}
                i18nKey={($) => $.game.mainMenu.basedOn}
                values={{ project: fixedEnglish('Formamorph'), author: fixedEnglish('FieryLionite') }}
                components={{ ext: <a href="https://github.com/FieryLionite/formamorph" target="_blank" rel="noopener noreferrer" className="hover:underline" /> }}
              />
              <div>
                <button type="button" onClick={() => setShowCredits(true)} className="whitespace-normal hover:underline">{t(($) => $.game.mainMenu.credits)}</button>
              </div>
            </div>
          )}
        </div>

        {/* Right: social links inline on desktop; an overflow menu (version + socials + credit) on mobile. */}
        <div className="flex-1 flex items-center justify-end">
          <div className="relative flex items-center gap-3">
            <DownloadsCircle place="menu" />
            {isMobile ? (
              <Popover>
                <PopoverTrigger asChild pressOpen>
                  <button
                    className="p-3 bg-secondary text-secondary-foreground rounded-full shadow-lg hover:bg-secondary/80 transition-colors"
                    aria-label={t(($) => $.game.mainMenu.more)}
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
                    <GithubIcon className="h-4 w-4" /> {fixedEnglish('GitHub')}
                  </a>
                  <a
                    href="https://github.com/FieryLionite/formamorph"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded px-2 py-1.5 text-meta text-muted-foreground hover:bg-accent"
                  >
                    {t(($) => $.game.mainMenu.basedOnPlain, { project: fixedEnglish('Formamorph'), author: fixedEnglish('FieryLionite') })}
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowCredits(true)}
                    className="rounded px-2 py-1.5 text-left text-meta text-muted-foreground hover:bg-accent"
                  >
                    {t(($) => $.game.mainMenu.credits)}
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
                  aria-label={t(($) => $.game.mainMenu.githubRepository)}
                >
                  <GithubIcon className="h-6 w-6" />
                </a>
              </>
            )}
          </div>
        </div>
      </footer>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent aria-describedby={undefined} className={cn("h-[85dvh] flex flex-col overflow-x-hidden", worldModalCollapsed ? "sm:max-w-[600px]" : "sm:max-w-[1200px]")}>
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2">
              {/* `truncate` clips to the line box, and DialogTitle's `leading-none` leaves it exactly one
                  em tall — descenders fall outside and crop. Fits within the row's existing height. */}
              <span className="truncate leading-normal">{selectedWorld?.name}</span>
              <Tip tip={worldModalCollapsed ? t(($) => $.game.mainMenu.expandColumns) : t(($) => $.game.mainMenu.collapseColumns)}>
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
                    <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.game.mainMenu.author)}</h3>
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
                    const label = selectedWorld?.downloadedAt ? t(($) => $.game.mainMenu.downloaded) : isImported ? t(($) => $.game.mainMenu.imported) : t(($) => $.game.mainMenu.created);
                    const value = isDefault ? undefined : (selectedWorld?.downloadedAt ?? selectedWorld?.createdAt);
                    return (
                      <div>
                        <h3 className="text-helper font-semibold text-muted-foreground">{label}</h3>
                        <p><DateTimeText value={value} /></p>
                      </div>
                    );
                  })()}

                  <div>
                    <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.game.mainMenu.edited)}</h3>
                    <p><DateTimeText value={selectedWorld?.editedAt} /></p>
                  </div>
                </div>
              }
              thumbnail={
                <Tip tip={t(($) => $.game.mainMenu.clickToEnlarge)} labelsChild={false}>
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
                        onClick={() => openWorldEditor()}
                      >
                        {t(($) => $.game.mainMenu.repairSources)}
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
                      <DoorOpen className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.enterWorld)}
                    </WorldActionButton>

                    <WorldActionButton
                      tone="amberSoft"
                      className="w-1/3 rounded-l-none"
                      disabled={!!sourceBlock}
                      onClick={quickStart}
                    >
                      <ChevronLast className="h-4 w-4 landscape:mr-2" />
                      <span className="hidden landscape:inline">{t(($) => $.game.mainMenu.quickStart)}</span>
                    </WorldActionButton>
                  </div>

                  <WorldActionButton
                    tone="orangeSoft"
                    onClick={() => openWorldEditor()}
                  >
                    <Pencil className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.editWorld)}
                  </WorldActionButton>

                  <BlockedActionTip reason={duplicateBlock}>
                    <WorldActionButton
                      tone="purpleSoft"
                      disabled={!!duplicateBlock}
                      onClick={() => handleDuplicateWorld()}
                    >
                      <ActionIcon.copy className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.duplicateWorld)}
                    </WorldActionButton>
                  </BlockedActionTip>

                  <BlockedActionTip reason={exportBlock}>
                    <WorldActionButton
                      tone="emeraldSoft"
                      disabled={!!exportBlock}
                      onClick={() => { if (selectedWorld) void exportWorld(selectedWorld.data); }}
                    >
                      <ActionIcon.export className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.exportWorld)}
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
                      <ActionIcon.availableOffline className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.makeOffline)}
                    </WorldActionButton>
                  )}

                  {isAuthenticated && (
                    <BlockedActionTip reason={publishBlock}>
                      <WorldActionButton
                        tone="redSoft"
                        disabled={!!sourceBlock || !!publishBlock}
                        onClick={() => { if (selectedWorld) publishWorld(selectedWorld); }}
                      >
                        <ActionIcon.publish className="mr-2 h-4 w-4" /> {t(($) => $.game.mainMenu.publishWorld)}
                      </WorldActionButton>
                    </BlockedActionTip>
                  )}
                </div>
              }
            />
          </div>

          {/* Notices about this world, below the panels so they never squeeze the detail columns. */}
          <div className="shrink-0 space-y-1.5 pt-3 empty:pt-0">
            {/* Our own bundled worlds don't warn. The id alone proves nothing: a download can overwrite a
                bundled world in place, so an edited or replaced one warns like any other world. */}
            <WorldCodeNotice
              trusted={!!selectedWorld && isUnchangedDefaultWorld(selectedWorld)}
              onExamine={() => setShowCodeModal(true)}
            />

            {/* A downloaded world rewriting how the story is told should say so rather than only showing
                up as different prose, so which passes it rewrites is named here, the text is readable, and
                the player can decline the lot. */}
            {customPromptKinds.length > 0 && (
              <WorldNotice
                tone="info"
                icon={ScrollText}
                actionLabel={t(($) => $.game.mainMenu.view)}
                actionIcon={BookOpen}
                onAction={() => setShowWorldPrompts(true)}
              >
                {t(($) => $.game.mainMenu.worldUses, { prompts: promptKindsPhrase(customPromptKinds) })}
              </WorldNotice>
            )}
          </div>

          {/* Per-world local preferences, below the panels. None of these is ever exported or published:
              the preset pin picks which prompts this world runs on, the checkboxes are entry options. */}
          <div className="shrink-0 flex flex-wrap items-center gap-x-6 gap-y-2 pt-2">
            <div className="flex items-center gap-2">
              <label htmlFor="world-preset" className="text-helper text-muted-foreground">{t(($) => $.game.mainMenu.prompts)}</label>
              <Select
                value={(selectedWorld && worldPreset(selectedWorld.id)) || GLOBAL_PRESET_VALUE}
                onValueChange={(v) =>
                  setWorldPreset(selectedWorld?.id, v === GLOBAL_PRESET_VALUE ? null : v)
                }
              >
                <SelectTrigger id="world-preset" className="h-8 w-[210px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={GLOBAL_PRESET_VALUE}>
                    {selectedGroupPreset ? t(($) => $.game.mainMenu.useGroupPreset) : t(($) => $.game.mainMenu.useGlobalPreset)}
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
                    {t(($) => $.game.mainMenu.useWorldPrompts, { count: customPromptKinds.length })}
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
                  <label htmlFor="show-readme" className="text-label cursor-pointer">{t(($) => $.game.mainMenu.showReadme)}</label>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!worldToDelete}
        onOpenChange={(open) => !open && setWorldToDelete(null)}
        title={t(($) => $.game.mainMenu.deleteWorldTitle)}
        description={t(($) => $.game.mainMenu.deleteWorld)}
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
        title={t(($) => $.game.mainMenu.deleteDictionaryTitle)}
        description={t(($) => $.game.mainMenu.deleteDictionary)}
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
        initialEntryTab={devRoute?.modal === 'dictionaryEditor' ? DICTIONARY_PANEL_TABS.find((t) => t.value === devRoute.subtab)?.value : undefined}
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
        title={t(($) => $.game.mainMenu.deleteAvatarTitle)}
        description={deleteModelDescription(modelUsage)}
        onConfirm={async () => {
          try {
            await ModelStorageService.deleteModel(modelToDelete!);
            setModels(prev => prev.filter(m => m.id !== modelToDelete));
            await clearLibraryModelPicks(modelToDelete!)
              .catch((error: unknown) => toastError(error, t(($) => $.game.mainMenu.clearAvatarFailed)));
          } catch (error) {
            toastError(error, t(($) => $.game.mainMenu.deleteAvatarFailed));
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
            <DialogTitle>{t(($) => $.game.mainMenu.customCodeTitle)}</DialogTitle>
          </DialogHeader>

          <DialogDescription>
            {t(($) => $.game.mainMenu.customCodeDescription)}
          </DialogDescription>

          <ScrollArea className="flex-1 min-h-0 bg-muted rounded-md" focusable>
            <pre className="p-4 text-label font-mono whitespace-pre-wrap">
              <WorldCodeText devSample={devCodeSample} />
            </pre>
          </ScrollArea>

          <div className="flex justify-end">
            <Button onClick={() => setShowCodeModal(false)}>
              {t(($) => $.shared.buttons.close)}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CreditsDialog open={showCredits} onOpenChange={setShowCredits} />

      <UnreadableWorldsDialog onChanged={() => void refreshWorlds()} onOpenListing={openListing} />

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
        // eslint-disable-next-line i18next/no-literal-string -- a dev route's sample label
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
              <DialogTitle>{t(($) => $.game.mainMenu.customPromptsTitle)}</DialogTitle>
              <PromptDiffModeToggle mode={promptView} onModeChange={setPromptView} />
            </div>
          </DialogHeader>

          <DialogDescription className="shrink-0">
            <Trans
              t={t}
              i18nKey={($) => $.game.mainMenu.customPromptsDescription}
              count={customPromptKinds.length}
              components={{
                added: <span className="bg-emerald-500/25 rounded-[2px] px-0.5 text-foreground" />,
                removed: <span className="bg-red-500/10 text-red-600 dark:text-red-400 line-through decoration-red-500/70 rounded-[2px] px-0.5" />,
                strong: <strong />,
              }}
            />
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
            <Button onClick={() => setShowWorldPrompts(false)}>{t(($) => $.shared.buttons.close)}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Community-server dialogs (auth, publish, world browser) — omitted entirely in the hosted build. */}
      {COMMUNITY_ENABLED && (
        <>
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

        </>
      )}

      {/* Full-size pan/zoom image viewer for the selected world */}
      <ImageZoomViewer
        open={imageViewerOpen}
        onOpenChange={setImageViewerOpen}
        alt={viewerImage.alt}
        src={viewerImage.src}
      />

      {/* Admin Panel — user management and broadcasts; each tab owns its own fetching */}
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
          openListing({ id: listingId, kind: 'world' });
        }}
        onQueuesChanged={queuesChanged}
      />
    </div>
  );

  return menu;
};

export default MainMenu;
