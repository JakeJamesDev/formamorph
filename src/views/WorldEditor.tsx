import { useState, useEffect, useMemo, useCallback, useRef, type MutableRefObject, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useRequestKey } from '@/lib/surface/useRequestKey';
import { useGameData } from '@/contexts/GameDataContext';
import { useWorldHistoryMoves } from '@/contexts/worldRecorder';
import { useHistoryChords } from '@/components/editor/useHistoryChords';
import { DevEditorPrompts } from '@/components/editor/DevEditorPrompts';
import { HistoryPill } from '@/components/editor/HistoryPill';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { useDevRoute } from '@/lib/devRouter';
import { useSurfaceTab } from '@/components/ui/surface';
import { isSurfaceTarget, routeText, TARGET_ATTRIBUTE, targetAttribute, type TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useRouteLanding } from '@/lib/surface/useLanding';
import { editorTabGroupsFor, editorTabsFor, RAIL_ROOM_PX } from './worldEditorTabs';
import { useHistoryReveal } from './useHistoryReveal';
import { watchFieldInUse } from '@/lib/historyField';
import type { RevealTab } from '@/lib/historyReveal';
import { EditorSectionsBar } from '@/components/editor/EditorSectionsBar';
import { EDITOR_HIDDEN_NOTICE, EDITOR_MODE_DESCRIPTIONS, useEditorMode, type EditorMode } from '@/lib/editorMode';
import { EditorModeProvider } from '@/components/EditorModeProvider';
import { TutorialPopover } from '@/components/TutorialPopover';
import {
  authoringTourFirstVisitBody, AUTHORING_TOUR_OFFER_ID, EDITOR_MODE_TUTORIAL_ID, markTutorialSeen, useTutorial,
  useTutorialSeen,
} from '@/lib/tutorials';
import {
  entityRootCount, newBlankWorld, newEntity,
} from '@/lib/blankWorld';
import { randomUUID } from '@/lib/uuid';
import type { EntityDraft } from '@/lib/formaquestion/entityBlock';
import { chipsFromText } from '@/lib/formaquestion/worldIndex';
import { WORLD_KINDS } from '@/lib/formaquestion/worldKinds';
import {
  TOUR_STEPS, replayTourSteps, tourStepIndex, type TourItems, type TourStep,
} from '@/lib/authoringTour/steps';
import { readTourRecord, useTourRecord } from '@/lib/authoringTour/progress';
import { useAuthoringTour } from '@/lib/authoringTour/useAuthoringTour';
import { focusTourField, useTourAnchor } from '@/lib/authoringTour/useTourAnchor';
import { TourStepNote } from '@/components/authoringTour/TourStepNote';
import { TourSaveNote } from '@/components/authoringTour/TourSaveNote';
import { TourBar } from '@/components/authoringTour/TourBar';
import { TourInPlay } from '@/components/authoringTour/InPlayPane';
import { worldUsesAdvancedFeatures } from '@/lib/editorAdvancedData';
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useListSearch } from '@/components/listToolbarHooks';
import { useListEditor, type ListEditorParts } from '@/components/listEditorHooks';
import { useTreeCollapseStore } from '@/components/treeCollapse';
import { useWorldTraitsAdapter } from '../managers/useWorldTraitsAdapter';
import { useWorldPlaceholdersAdapter } from '../managers/useWorldPlaceholdersAdapter';
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { NavRail } from '@/components/NavRail';
import { useElementSize } from '@/lib/useElementSize';
import { BackButton } from '@/components/BackButton';
import { SurfaceAppBar } from '@/components/SurfaceAppBar';
import { TruncatedText } from '@/components/TruncatedText';
import { Separator } from '@/components/ui/separator';
import { ModeSelect } from '@/components/ui/mode-select';
import { SaveSplitButton } from '@/components/editor/SaveSplitButton';
import { useSaveStatus } from '@/components/editor/useSaveStatus';
import { useAutoSave } from '@/components/editor/useAutoSave';
import { ChangedElsewhereDialog } from '@/components/editor/ChangedElsewhereDialog';
import { useMountedRef } from '@/lib/useMountedRef';
import { useSettings } from '@/contexts/SettingsContext';
import { Search, ChevronRight } from "lucide-react";
import { ActionIcon } from '@/lib/actionIcons';
import { cn } from "@/lib/utils";
import EditorFindBar from '@/components/editor/EditorFindBar';
import { CodeRenameProvider } from '@/components/editor/CodeRenameOffer';
import { TestBench, TestBenchButton } from '@/components/editor/TestBench';
import { LazyNamespaceGate } from '@/i18n/LazyNamespaces';
import type { LazyNamespace } from '@/i18n/instance';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import { BenchPopover } from '@/components/editor/BenchPopover';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { CodeCardNavigationContext, type CodeCardNavigation } from '@/lib/codeCardNavigation';
import type { CodeUse } from '@/lib/codeUses';
import { clearCodeUseReveal, requestCodeUseReveal } from '@/lib/codeUseReveal';
import { scriptEntryKey } from '@/lib/worldScripts';
import type { CodeCardItem } from '@/lib/codeCards';
import { useTestBench } from '@/lib/testBench/useTestBench';
import { OpeningPickProvider } from '@/contexts/OpeningPickContext';
import { collectSearchTargets, type SearchMatch } from '@/lib/worldSearch';
import {
  revealEditorMatch, revealEditorChip, clearEditorMatch, revealSelectedRow, cancelEditorReveals,
} from '@/lib/editorFieldFocus';
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelGroupHandle } from 'react-resizable-panels';
import { ScrollArea } from "@/components/ui/scroll-area";
import { ListDetail } from "@/components/ui/list-detail";
import { DetailFooter, DetailFooterScope } from "@/components/ui/detail-footer";
import { useIsMobile } from "@/lib/useIsMobile";
import { useBackStop } from "@/hooks/useBackStop";
import { useLeavePrompt } from "@/hooks/useLeavePrompt";
import { toastError } from '@/lib/linkToast';
import { useWorldStatsAdapter } from '../managers/useWorldStatsAdapter';
import { useScriptWrites, useWorldScriptsAdapter } from '../managers/useWorldScriptsAdapter';
import { useWorldToolsAdapter } from '../managers/useWorldToolsAdapter';
import { useWorldOptionsAdapter } from '../managers/useWorldOptionsAdapter';
import { CURRENCIES_ID, EQUIPMENT_ID, useWorldItemsAdapter } from '../managers/useWorldItemsAdapter';
import { useWorldEffectsAdapter } from '../managers/useWorldEffectsAdapter';
import { useWorldSkillsAdapter } from '../managers/useWorldSkillsAdapter';
import { ITEM_PANEL_TABS, itemPanelTabsFor, type ItemPanelTab } from './itemPanelTabs';
import { EFFECT_PANEL_TABS, effectPanelTabsFor, type EffectPanelTab } from './effectPanelTabs';
import { SKILL_PANEL_TABS, skillPanelTabsFor, type SkillPanelTab } from './skillPanelTabs';
import { useWorldEntitiesAdapter } from '../managers/useWorldEntitiesAdapter';
import { useWorldLocationsAdapter } from '../managers/useWorldLocationsAdapter';
import { useEntityPick } from '../managers/useEntityPick';
import { presenceLines } from '@/lib/locationPresenceReasons';
import type { ConnectionOpen } from '../managers/LocationConnections';
import { useWorldDictionaryAdapter } from '../managers/useWorldDictionaryAdapter';
import { useWorldMediaEditor } from '../managers/useWorldMediaEditor';
import type { OptimizeControl } from '../managers/MediaHeader';
import { LOCATION_VIEWS, type LocationView } from './locationViews';
import {
  DEFAULT_OVERVIEW_PLACE, OVERVIEW_PANEL_TABS, overviewPanelTabsFor, overviewPlaceFor, overviewPlaceForField, overviewOriginValue,
  type OverviewPanelTab, type OverviewPlace,
} from './overviewPanelTabs';
import { placeholderPanelTabsFor, type PlaceholderPanelTab } from './placeholderPanelTabs';
import { ENTITY_PANEL_TABS, entityPanelTabsFor, type EntityPanelTab } from './entityPanelTabs';
import { LOCATION_PANEL_TABS, locationPanelTabsFor, type LocationPanelTab } from './locationPanelTabs';
import { STAT_PANEL_TABS, statPanelTabsFor, type StatPanelTab } from './statPanelTabs';
import { TRAIT_PANEL_TABS, traitPanelTabsFor, type TraitPanelTab } from './traitPanelTabs';
import { DICTIONARY_PANEL_TABS, dictionaryPanelTabsFor, type DictionaryPanelTab } from './dictionaryPanelTabs';
import {
  DICTIONARY_BOOK_PANEL_TABS, dictionaryBookPanelTabsFor, type DictionaryBookPanelTab,
} from './dictionaryBookPanelTabs';
import WorldOverviewManager from '../managers/WorldOverviewManager';
import WorldDetailsManager from '../managers/WorldDetailsManager';
import { useWorldOpeningsEditor } from '../managers/useWorldOpeningsEditor';
import PlaceholderPaletteBar from '@/components/prompt/PlaceholderPaletteBar';
import { ChipInsertTargetProvider } from '@/components/prompt/ChipInsertTarget';
import { EditorPreviewRollsProvider } from '@/contexts/EditorPreviewRollsContext';
import { exportedComponentLinks } from '@/lib/componentExportLinks';
import { traitWorldOf } from '@/lib/portableTraits';
import { buildDictionaryFile } from '@/lib/dictionaryFile';
import { downloadBlob } from '@/lib/downloadBlob';
import { toastSaveFailure } from '@/lib/saveFailureToast';
import { openWorldBlock } from '@/lib/supporterCopy';
import { OpenWorldIdProvider, SupporterCopyProvider } from '@/lib/useSupporterCopyBlock';
import { useWorldExport } from '@/lib/useWorldExport';
import { terminateWorker as terminateJsonWorker } from '@/lib/jsonFileWorkerUtils';
import AddDictionaryModal from '@/components/modals/AddDictionaryModal';
import AddEntityModal from '@/components/modals/AddEntityModal';
import ReplaceSourceModal from '@/components/modals/ReplaceSourceModal';
import { exportEntityCard } from '@/lib/entityFile';
import { labelPlaceholders } from '@/lib/placementLetters';
import { resolveOwnerKey, WORLD_OWNER_KEY } from '@/lib/openingsTab';
import { UnsavedChangesDialog } from "@/components/UnsavedChangesDialog";
import { APP_VERSION } from '@/lib/version';
import type { Entity, Dictionary, World, FocusFieldHint } from '@/types';
import { mediaHolds, type MediaParent } from '@/lib/mediaIndex';
import { mediaParentSpec } from '@/lib/mediaParents';
import { useDownscalePrompt } from '@/lib/useDownscalePrompt';
import { SelectedContentActions } from '@/components/ContentLinkStatus';
import { useLibraryLinking } from '@/lib/useLibraryLinking';
import { Tip } from '@/components/ui/tooltip';
import { editorToolSnapshot } from '@/lib/tools/editorToolSnapshot';
import { useHelpWorldSource, useWorldIndexWarmup } from '@/lib/formaquestion/helpWorld';
import type { WorldSource } from '@/lib/formaquestion/helpWorldSource';

// The editor also shows the authoring tours and the play panels, so it waits for their text too.
const editorNamespaces: readonly LazyNamespace[] = ['editor', 'help', 'play'];

/** The Take Me There mark for a tab's search and add row. The registry says which tabs have one; Overview has no list. */
function listToolbarTarget(tab: string): TargetAttribute | undefined {
  // eslint-disable-next-line i18next/no-literal-string -- a surface route id, not text
  const surface = `worldEditor.${tab}`;
  return isSurfaceTarget(surface, 'list-toolbar') ? { [TARGET_ATTRIBUTE]: routeText(surface, 'list-toolbar') } : undefined;
}

const RAIL_STORAGE_KEY = 'formamorph.worldEditor.navRail';

/** What a host's own unsaved-changes prompt needs from the editor: a save and a discard that go through autosave. */
export interface EditorExit {
  /** Resolves false on a failure, after the failure toast. */
  save: () => Promise<boolean>;
  /** Waits for a running save, rolls the pending edits back, then runs `then`. */
  discard: (then: () => void) => void;
  /** Runs `then` now when no save runs, or after the render that follows the running saves. */
  afterSavesRender: (then: () => void) => void;
  /** An autosave wrote the open world during this visit, so Exit drops only the changes since then. */
  autoSaved: boolean;
}

const WorldEditorInner = ({
  onClose, embedded = false, backButton, newWorld = false, inGame = false, startTour: startTourOnOpen = false, onPlay,
  initialTab, initialOverviewTab, initialBenchTab, initialBenchLocation, initialTarget, requestKey: landingKey, leaveRef, exitRef,
}: {
  onClose: () => void;
  /** A tab an outside request selects. */
  initialTab?: string;
  /** An Overview right-column tab an outside request selects. */
  initialOverviewTab?: string;
  /** A Test Bench instrument an outside request opens. */
  initialBenchTab?: string;
  /** The location an outside request aims the Test Bench lens at. */
  initialBenchLocation?: string;
  /** The route text of the control a Take Me There request opens. */
  initialTarget?: string;
  /** Changes with each outside request, so a repeat request selects its tab again. */
  requestKey?: string;
  /** Filled with the editor's leave step: it runs `then` now, or after the unsaved-changes prompt. */
  leaveRef?: MutableRefObject<((then: () => void) => void) | null>;
  /** Filled with the save and discard a host's own leave prompt runs. */
  exitRef?: MutableRefObject<EditorExit | null>;
  embedded?: boolean;
  /** The world is one New World just made. The editor offers the Authoring Tour on it. */
  newWorld?: boolean;
  /** The editor is open over a running game. The tour never starts there, so its offer waits. */
  inGame?: boolean;
  /** The host opened a new world for the Authoring Tour. The tour starts on it at once. */
  startTour?: boolean;
  /** Enters the world through the host's normal entry flow. The tour's last step offers it. */
  onPlay?: (worldId: string) => void;
  /** Force the header back arrow on/off independent of `embedded`. Defaults to `!embedded`: a full-screen
   *  host (MainMenu modal) wants the back arrow without the toast/chrome; GameViewer's popup uses the X. */
  backButton?: boolean;
}) => {
  const { t, i18n: { language } } = useTranslation('editor');
  const showBackButton = backButton ?? !embedded;
  const {
    updateWorldOverview, addMedia, worldId, worldOverview,
    loadWorldData, getWorldData,
    stats, statGroups, locations, connections, entities, entityGroups, traits, traitGroups, dictionaries, placeholders, placementLetters,
    worldPlaceholders, placeholderOwners, placeholderGroups, worldTools, worldScripts, items, options: worldOptions, itemGroups, setItems, setBodies, updateItem, updateItemGroup, effects, effectGroups, updateEffect, updateEffectGroup, updateWorldTool,
    skills, skillGroups, updateSkill, updateSkillGroup,
    addStat, addLocation, addEntity, addTrait, addDictionary,
    addPlaceholder,
    updateStat, updateStatGroup, updateEntity, updateEntityGroup, updateLocation, updateTrait, updateTraitGroup,
    addConnection, updateConnection,
    updateDictionary, addDictionaryEntry, updateDictionaryEntry, updatePlaceholder, updatePlaceholderGroup,
    setLocations, setEntities, setDictionaries,
    worldLoad, isLoadPending, isWorldDirty, isWorldStored, saveWorld: saveWorldCtx, discardChanges, setOwnedLibraryIds,
    worldChangedElsewhere, reloadWorld, keepWorldCopy, supporterCopy,
  } = useGameData();
  const exportWorldBlock = openWorldBlock(supporterCopy, 'exportWorld');
  const exportBlocks = useMemo(() => ({
    entity: openWorldBlock(supporterCopy, 'exportEntity'),
    dictionary: openWorldBlock(supporterCopy, 'exportDictionary'),
  }), [supporterCopy]);
  const { editorAutoSave, setEditorAutoSave, editorAutoSaveIdleSeconds } = useSettings();
  const { promptWorld, dialog: downscaleDialog } = useDownscalePrompt();

  // A Formaquestion Tool, a World Tool's Try It and the code test read the world as the editor holds it,
  // unsaved edits included.
  const editorToolWorld = useCallback(() => {
    return editorToolSnapshot(getWorldData());
  }, [getWorldData]);
  useWorldIndexWarmup(getWorldData);

  // Assemble the editor's live world for an image scan/downscale (id/version unused by the scan).
  const buildCurrentWorld = (): World => ({
    id: worldId ?? '', version: APP_VERSION, ...getWorldData(),
  });
  // Apply a downscaled world back to the editor's state (marks dirty for the user to Save).
  const applyDownscaled = (w: World) => {
    updateWorldOverview({
      thumbnail: w.worldOverview.thumbnail,
      ...(w.worldOverview.mediaList ? { mediaList: w.worldOverview.mediaList } : {}),
      ...(w.worldOverview.mapBackground ? { mapBackground: w.worldOverview.mapBackground } : {}),
    });
    setEntities(w.entities);
    setLocations(w.locations);
    setDictionaries(w.dictionaries);
    if (w.items) setItems(w.items);
    if (w.bodies) setBodies(w.bodies);
  };
  const [optimizeProgress, setOptimizeProgress] = useState<OptimizeControl['progress']>(null);
  const { exportWorld, dialog: worldExportDialog } = useWorldExport(promptWorld);
  // Cancels an in-flight optimize when the editor closes: without it the orphaned run keeps the shared encode
  // worker busy for the whole world and then writes its stale click-time snapshot back into GameDataContext,
  // clobbering any edits made after re-entering.
  const optimizeAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => optimizeAbortRef.current?.abort(), []);
  // Drop the import/export JSON worker when the editor unmounts — it's idle outside those two actions.
  useEffect(() => () => terminateJsonWorker(), []);
  const optimizeBlock = openWorldBlock(supporterCopy, 'optimizeImages');
  const optimizeImages = async () => {
    if (optimizeBlock) return;
    const controller = new AbortController();
    optimizeAbortRef.current = controller;
    setOptimizeProgress('scanning');
    try {
      const w = await promptWorld(
        buildCurrentWorld(),
        (done, total) => setOptimizeProgress({ done, total }),
        controller.signal,
      );
      // Never apply after an abort — the editor is gone or the run is stale.
      if (w && !controller.signal.aborted) await historyMoves.batch(t(($) => $.editor.worldEditor.optimizeImages), () => applyDownscaled(w));
    } finally {
      optimizeAbortRef.current = null;
      setOptimizeProgress(null);
    }
  };

  const { mode, advanced, setMode } = useEditorMode();
  // The tour offer shows alone. The mode note waits while the offer or the tour is up, since the tour locks
  // the switch it explains.
  const touring = useTourRecord(worldId) !== null;
  const offerSeen = useTutorialSeen(AUTHORING_TOUR_OFFER_ID);
  // The offer is about the first world the editor shows. A world loaded over it from a file gets none.
  const [openedWorldId, setOpenedWorldId] = useState<string | null>(null);
  // A new world the tour starts on as soon as it is the one on screen.
  const [tourWorldId, setTourWorldId] = useState<string | null>(null);
  useEffect(() => {
    if (!worldId || openedWorldId !== null) return;
    setOpenedWorldId(worldId);
    if (startTourOnOpen) setTourWorldId(worldId);
  }, [worldId, openedWorldId, startTourOnOpen]);
  const offerPending = !inGame && worldId !== null && worldId === openedWorldId && tourWorldId === null
    && !offerSeen && !touring;
  const heldTutorials = useMemo(() => [
    ...(offerPending ? [] : [AUTHORING_TOUR_OFFER_ID]),
    ...(offerPending || touring || tourWorldId !== null ? [EDITOR_MODE_TUTORIAL_ID] : []),
  ], [offerPending, touring, tourWorldId]);
  const { active: tutorial, nav: tutorialNav, dismiss } = useTutorial('worldEditor', { held: heldTutorials });
  const dismissTutorial = useCallback(() => dismiss(EDITOR_MODE_TUTORIAL_ID), [dismiss]);
  const offerAnchor = useTourAnchor(offerPending ? TOUR_STEPS[0].anchor : null);
  // The tab tables hold catalog names, so they follow the UI Language as well as the mode.
  const tabTables = useMemo(
    () => ({
      visibleTabs: editorTabsFor(advanced),
      tabGroups: editorTabGroupsFor(advanced),
      overviewTabs: overviewPanelTabsFor(advanced),
      placeholderTabs: placeholderPanelTabsFor(advanced, true),
      entityTabs: entityPanelTabsFor(advanced),
      itemTabs: itemPanelTabsFor(advanced),
      effectTabs: effectPanelTabsFor(advanced),
      skillTabs: skillPanelTabsFor(advanced),
      locationTabs: locationPanelTabsFor(advanced),
      statTabs: statPanelTabsFor(advanced),
      traitTabs: traitPanelTabsFor(advanced),
      entryTabs: dictionaryPanelTabsFor(advanced),
      bookTabs: dictionaryBookPanelTabsFor(advanced),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the tables read catalog names, so the language renews them
    [advanced, language],
  );
  const visibleTabs = tabTables.visibleTabs;
  const tabGroups = tabTables.tabGroups;
  const requestKey = useRequestKey(landingKey);
  // eslint-disable-next-line i18next/no-literal-string -- a tab id, not text
  const [activeTab, setActiveTab] = useState(initialTab ?? "overview");
  const [sectionsOpen, setSectionsOpen] = useState(false);
  useEffect(() => { if (initialTab) setActiveTab(initialTab); }, [initialTab, requestKey]);
  // The Bench's drawer on mobile and its popover sit outside the editor's own tree, so the lookup is page-wide.
  const landTarget = useRouteLanding();
  useEffect(() => { if (initialTarget) landTarget(initialTarget); }, [initialTarget, requestKey, landTarget]);
  // Switching to Simple while standing on a hidden tab would blank the panel with no way back to it.
  useEffect(() => {
    // eslint-disable-next-line i18next/no-literal-string -- a tab id, not text
    if (!visibleTabs.some((t) => t.value === activeTab)) setActiveTab('overview');
  }, [visibleTabs, activeTab]);
  // Which of the Locations tab's two views is showing — the tree, or the canvas of the same locations.
  const [locationView, setLocationView] = useState<LocationView>('list');
  // The Overview's right-column place and the Placeholders panel's tab, held here so a history reveal can
  // return to the one an edit was made on. Simple mode shows Details; the kept place returns with Advanced.
  const [overviewPlace, setOverviewPlace] = useState<OverviewPlace>(DEFAULT_OVERVIEW_PLACE);
  const overviewTabs = tabTables.overviewTabs;
  const shownOverviewPlace = useMemo<OverviewPlace>(
    () => (overviewTabs.some((t) => t.value === overviewPlace.tab) ? overviewPlace : { ...overviewPlace, tab: 'details' }),
    [overviewTabs, overviewPlace],
  );
  const [placeholderTab, setPlaceholderTab] = useState<PlaceholderPanelTab>('details');
  const placeholderTabs = tabTables.placeholderTabs;
  const shownPlaceholderTab: PlaceholderPanelTab = placeholderTabs.some((t) => t.value === placeholderTab) ? placeholderTab : 'details';
  // Which of the entity panel's tabs is showing. Held here rather than in the panel, which remounts per
  // entity, so an author reviewing every entity's descriptions stays on Descriptions down the list.
  const [entityTab, setEntityTab] = useState<EntityPanelTab>('profile');
  const entityTabs = tabTables.entityTabs;
  // Simple mode has no Openings or Placeholders tab. Derived rather than corrected in an effect, which would
  // draw one frame of a strip with nothing selected over an empty body. The choice itself is kept, so
  // returning to Advanced returns to the tab the author left.
  const shownEntityTab: EntityPanelTab = entityTabs.some((t) => t.value === entityTab) ? entityTab : 'profile';
  // The entity Traits tab's open trait, held here for the same reason. Never reset here: the tab's editor
  // clears a selection the shown entity doesn't hold, and a tab switch away and back keeps it.
  const [entityTraitId, setEntityTraitId] = useState<string | null>(null);
  // The entity Stats tab's open stat, held and cleared the same way.
  const [entityStatId, setEntityStatId] = useState<string | null>(null);
  // The entity and book panels' open placeholder rows, one per panel, held and cleared the same way.
  const [entityPlaceholderId, setEntityPlaceholderId] = useState<string | null>(null);
  const [bookPlaceholderId, setBookPlaceholderId] = useState<string | null>(null);
  // The item panel's tab and open placeholder, held and derived as the entity panel's are.
  const [itemTab, setItemTab] = useState<ItemPanelTab>('profile');
  const itemTabs = tabTables.itemTabs;
  const shownItemTab: ItemPanelTab = itemTabs.some((t) => t.value === itemTab) ? itemTab : 'profile';
  const [itemPlaceholderId, setItemPlaceholderId] = useState<string | null>(null);
  // The Effect panel's tab, held and derived the same way.
  const [effectTab, setEffectTab] = useState<EffectPanelTab>('profile');
  const effectTabs = tabTables.effectTabs;
  const shownEffectTab: EffectPanelTab = effectTabs.some((t) => t.value === effectTab) ? effectTab : 'profile';
  // The Skill panel's tab, held and derived the same way.
  const [skillTab, setSkillTab] = useState<SkillPanelTab>('profile');
  const skillTabs = tabTables.skillTabs;
  const shownSkillTab: SkillPanelTab = skillTabs.some((t) => t.value === skillTab) ? skillTab : 'profile';
  // The location panel's own tabs, held here for the same reason and answered the same way.
  const [locationTab, setLocationTab] = useState<LocationPanelTab>('details');
  const locationTabs = tabTables.locationTabs;
  const shownLocationTab: LocationPanelTab = locationTabs.some((t) => t.value === locationTab) ? locationTab : 'details';
  // The stat panel's own tabs, held here for the same reason. Simple mode leaves Details and Appearance.
  const [statTab, setStatTab] = useState<StatPanelTab>('details');
  const statTabs = tabTables.statTabs;
  const shownStatTab: StatPanelTab = statTabs.some((t) => t.value === statTab) ? statTab : 'details';
  // The trait panel's own tabs, held here for the same reason. Pins is the only Advanced-only one, so Simple
  // mode keeps a strip of two.
  const [traitTab, setTraitTab] = useState<TraitPanelTab>('details');
  const traitTabs = tabTables.traitTabs;
  const shownTraitTab: TraitPanelTab = traitTabs.some((t) => t.value === traitTab) ? traitTab : 'details';
  // The dictionary entry panel's own tabs, held here for the same reason. Matching is Advanced only, so
  // Simple mode leaves one tab and the panel reads that as no strip, as the stat panel does.
  const [entryTab, setEntryTab] = useState<DictionaryPanelTab>('details');
  const entryTabs = tabTables.entryTabs;
  const shownEntryTab: DictionaryPanelTab = entryTabs.some((t) => t.value === entryTab) ? entryTab : 'details';
  useEffect(() => {
    if (entryTabs.length === 1) setEntryTab('details');
  }, [entryTabs]);
  // The dictionary book panel's own tabs, held here for the same reason. Placeholders is Advanced only, so
  // Simple mode leaves one tab and no strip.
  const [bookTab, setBookTab] = useState<DictionaryBookPanelTab>('details');
  const bookTabs = tabTables.bookTabs;
  const shownBookTab: DictionaryBookPanelTab = bookTabs.some((t) => t.value === bookTab) ? bookTab : 'details';
  useEffect(() => {
    if (bookTabs.length === 1) setBookTab('details');
  }, [bookTabs]);

  // DEV dev-router: jump to a specific editor tab via `#dev?modal=worldEditor&tab=…`. Tree-shaken in prod.
  const devRoute = useDevRoute();
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.tab) setActiveTab(devRoute.tab);
  }, [devRoute?.tab]);
  const devSubtab = devRoute?.subtab;
  const [devReplaceDone, setDevReplaceDone] = useState(false);
  useEffect(() => {
    if (import.meta.env.DEV && LOCATION_VIEWS.some((v) => v.value === devSubtab)) {
      setLocationView(devSubtab as LocationView);
    }
  }, [devSubtab]);
  // The same `subtab=…` slot over the Entities tab, where it names one of the entity panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && ENTITY_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setEntityTab(devSubtab as EntityPanelTab);
    }
  }, [devSubtab]);
  // And over the Items tab, where it names one of the item panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && ITEM_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setItemTab(devSubtab as ItemPanelTab);
    }
  }, [devSubtab]);
  // And over the Skills tab, where it names one of the Skill panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && SKILL_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setSkillTab(devSubtab as SkillPanelTab);
    }
  }, [devSubtab, requestKey]);
  // And over the Effects tab, where it names one of the Effect panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && EFFECT_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setEffectTab(devSubtab as EffectPanelTab);
    }
  }, [devSubtab]);
  // And over the Locations tab, where the slot already names a view. The two value sets are disjoint, so
  // one `subtab=…` reaches both the List/Canvas switch and the detail panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && LOCATION_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setLocationTab(devSubtab as LocationPanelTab);
    }
  }, [devSubtab]);
  // And over the Overview tab, where the slot names one of the right column's tabs.
  useEffect(() => {
    if (import.meta.env.DEV && OVERVIEW_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setOverviewPlace((held) => ({ ...held, tab: devSubtab as OverviewPanelTab }));
    }
  }, [devSubtab]);
  // A Take Me There request that names a right-column tab.
  useEffect(() => {
    const tab = OVERVIEW_PANEL_TABS.find((t) => t.value === initialOverviewTab)?.value;
    if (tab) setOverviewPlace((held) => ({ ...held, tab }));
  }, [initialOverviewTab, requestKey]);
  // And over the Stats tab, where the slot names one of the stat panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && STAT_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setStatTab(devSubtab as StatPanelTab);
    }
  }, [devSubtab]);
  // And over the Traits tab, where the slot names one of the trait panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && TRAIT_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setTraitTab(devSubtab as TraitPanelTab);
    }
  }, [devSubtab]);
  // And over the Dictionary tab, where the slot names one of the entry panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && DICTIONARY_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setEntryTab(devSubtab as DictionaryPanelTab);
    }
  }, [devSubtab]);
  // And over the book panel, which shares the Dictionary tab's slot. Only one of the two panels shows at a
  // time, so `details` reaching both is the same request to each.
  useEffect(() => {
    if (import.meta.env.DEV && DICTIONARY_BOOK_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setBookTab(devSubtab as DictionaryBookPanelTab);
    }
  }, [devSubtab]);
  const search = useListSearch();
  const { clear: clearSearch } = search;
  // Each tab's collapsed tree groups, kept for the visit.
  const treeCollapse = useTreeCollapseStore();
  const { requestReveal } = treeCollapse;
  // Each tab keeps its own selection, so leaving a tab and coming back reopens what it showed.
  const [selections, setSelections] = useState<Partial<Record<string, string | null>>>({});
  const selectIn = useCallback((tab: string, id: string | null) => {
    setSelections((held) => (held[tab] === id ? held : { ...held, [tab]: id }));
  }, []);
  // The same call, typed so a literal tab id reads as an id.
  const select: (tab: RevealTab, id: string | null) => void = selectIn;
  const showTab = useCallback((tab: RevealTab) => setActiveTab(tab), []);
  const collapseFor = (tab: RevealTab) => treeCollapse.stateFor(tab);
  // A selection made from outside the list opens the closed groups above it, even when it is already selected.
  const selectFromOutside = useCallback((tab: string, id: string) => {
    selectIn(tab, id);
    requestReveal(tab);
  }, [selectIn, requestReveal]);
  // And over the Items tab, where `equipment` and `currencies` open their pinned entries.
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.tab === 'items' && (devSubtab === EQUIPMENT_ID || devSubtab === CURRENCIES_ID)) select('items', devSubtab);
  }, [devRoute?.tab, devSubtab, select]);

  // ── Find & replace ────────────────────────────────────────────────────────
  const isMobile = useIsMobile();
  // Mobile's floating bar. Desktop's docked field is always there, so the shortcuts never open this.
  const [findOpen, setFindOpen] = useState(false);
  const [findWithReplace, setFindWithReplace] = useState(false);
  // Desktop: the docked field holds text, each Ctrl+F focuses it, and Ctrl+H also expands it.
  const [dockedSearching, setDockedSearching] = useState(false);
  const [dockedFocusSignal, setDockedFocusSignal] = useState(0);
  const [dockedExpanded, setDockedExpanded] = useState(false);
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.find === 'expanded') setDockedExpanded(true);
  }, [devRoute?.find]);
  const dockedSearchRef = useRef<HTMLDivElement>(null);
  // Overview's fields sit in the list pane and every other tab's in the detail pane, so the hit lookup
  // spans the whole editor and skips the two boxes that aren't world text (the find bar, the list filter).
  const editorRootRef = useRef<HTMLDivElement>(null);
  // Where focus was when Find opened, so closing it puts the author back in the field they were typing in.
  const findOpenerRef = useRef<HTMLElement | null>(null);
  const openFind = useCallback((withReplace: boolean) => {
    const active = document.activeElement;
    const control = active instanceof HTMLElement && active !== document.body ? active : null;
    if (!isMobile) {
      // A shortcut pressed inside the search keeps the control recorded before it.
      if (!dockedSearchRef.current?.contains(active)) findOpenerRef.current = control;
      if (withReplace) setDockedExpanded(true);
      setDockedFocusSignal((n) => n + 1);
      return;
    }
    // Only the first press records: Ctrl+H over an open bar would otherwise capture the bar's own field.
    if (!findOpenerRef.current) findOpenerRef.current = control;
    setFindWithReplace(withReplace);
    setFindOpen(true);
  }, [isMobile]);
  const endDockedSearch = useCallback(() => {
    clearEditorMatch();
    setFindField(null);
    setDockedExpanded(false);
    const opener = findOpenerRef.current;
    findOpenerRef.current = null;
    // Otherwise focus stays in the emptied field.
    if (opener?.isConnected) opener.focus();
  }, []);
  const dropFindOpener = useCallback(() => { findOpenerRef.current = null; }, []);
  const closeFind = useCallback(() => {
    setFindOpen(false);
    clearEditorMatch();
    // Dropped with the bar: a panel that opens the hit's own tab must not re-open it the next time the
    // author selects that item themselves.
    setFindField(null);
    const opener = findOpenerRef.current;
    findOpenerRef.current = null;
    // Before the unmount, not after: focus has to leave the bar's field while that field still exists,
    // or removing it drops focus on the body. A navigated hit can unmount the opener, hence the fallback.
    (opener?.isConnected ? opener : editorRootRef.current)?.focus();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key !== 'f' && key !== 'h') return;
      event.preventDefault();
      openFind(key === 'h');
    };
    // Capture: a Lexical field stops keydown from bubbling, so a listener waiting on the way up never runs
    // and the browser's own find opens alongside this one.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [openFind]);
  // A hit on a tab this mode hides has nowhere to navigate to, so it isn't a hit.
  // Collected only while a search runs, so an idle field costs nothing on world edits.
  const searching = isMobile ? findOpen : dockedSearching;
  const writeScripts = useScriptWrites();
  const searchTargets = useMemo(() => {
    if (!searching) return [];
    const reachable = new Set<string>(visibleTabs.map((t) => t.value));
    return collectSearchTargets({
      worldOverview, stats, statGroups, entities, entityGroups, locations, connections, traits, traitGroups, dictionaries, placeholders,
      placeholderGroups, items, itemGroups, scripts: worldScripts, tools: worldTools, updateWorldOverview, updateStat, updateStatGroup, updateEntity,
      updateEntityGroup, updateLocation, updateConnection, updateTrait, updateTraitGroup, updateDictionary, updateDictionaryEntry,
      updatePlaceholder, updatePlaceholderGroup, updateItem, updateItemGroup, effects, updateEffect, effectGroups, updateEffectGroup, skills, updateSkill, skillGroups, updateSkillGroup, advanced, writeScripts, updateTool: updateWorldTool,
    }).filter((t) => reachable.has(t.tab));
  }, [searching, visibleTabs, advanced, worldOverview, stats, statGroups, updateStatGroup, entities, entityGroups, locations, connections, traits,
      traitGroups, dictionaries, placeholders, placeholderGroups, items, itemGroups, worldScripts, worldTools, updateWorldOverview, updateStat,
      updateEntity, updateEntityGroup, updateLocation, updateConnection, updateTrait, updateTraitGroup, updateDictionary,
      updateDictionaryEntry, updatePlaceholder, updatePlaceholderGroup, updateItem, updateItemGroup, effects, updateEffect, effectGroups, updateEffectGroup, skills, updateSkill, skillGroups, updateSkillGroup, writeScripts, updateWorldTool]);
  // A fresh object per navigation, not the bare key: a panel with its own tabs has to re-open the right one
  // even when two consecutive hits sit in the same field and the author flipped tabs between them.
  // `itemId` says which item the hit belongs to — null for Overview's own fields, which sit in no item.
  const [findField, setFindField] = useState<FocusFieldHint | null>(null);
  // The deferred reveal of the latest navigation, held so a newer one or the unmount can drop it.
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deferReveal = useCallback((reveal: () => void) => {
    if (revealTimerRef.current !== null) clearTimeout(revealTimerRef.current);
    revealTimerRef.current = setTimeout(() => {
      revealTimerRef.current = null;
      reveal();
    }, 0);
  }, []);
  const navigateToMatch = useCallback((match: SearchMatch | null) => {
    if (!match) { setFindField(null); clearEditorMatch(); return; }
    setActiveTab(match.target.tab);
    // Same reason as a Bench finding's Open: the list filter would hide the row the hit lives on.
    clearSearch();
    if (match.target.itemId) selectFromOutside(match.target.tab, match.target.itemId);
    else selectIn(match.target.tab, match.target.itemId);
    // A panel that hides some of its fields behind its own tabs (the Readme pair) needs telling which one
    // was asked for; text alone can't reach a field that isn't rendered.
    setFindField({ fieldKey: match.target.fieldKey, itemId: match.target.itemId });
    // Here, not in the panel: a panel effect would replay the hit each time Overview remounts.
    if (match.target.tab === 'overview') {
      setOverviewPlace((held) => overviewPlaceForField(match.target.fieldKey, held.kind) ?? held);
    }
    const hit = {
      value: match.target.value,
      matchText: match.target.value.slice(match.start, match.end),
      start: match.start,
      fieldLabel: match.target.fieldLabel,
      inChipList: match.target.inChipList,
    };
    deferReveal(() => {
      // A chip hit rings the chip itself; a text hit marks the field holding it. The field marker is
      // dropped first either way, so a chip hit never leaves the previous field's ring behind.
      if (match.chip) {
        clearEditorMatch();
        revealEditorChip(match.chip);
      } else {
        revealEditorMatch(editorRootRef.current, hit);
      }
      // The list is the other half of "go to this hit": without it the detail pane jumps and the tree
      // stays wherever it was, with the selected row off screen.
      revealSelectedRow(editorRootRef.current);
    });
  }, [deferReveal, clearSearch, selectIn, selectFromOutside]);
  useEffect(() => () => {
    if (revealTimerRef.current !== null) clearTimeout(revealTimerRef.current);
    cancelEditorReveals();
    clearCodeUseReveal();
    clearEditorMatch();
  }, []);
  // An unmeasured card (0) has room: the rail never flashes collapsed before the first layout.
  const [listCardRef, listCardSize] = useElementSize();
  const railAutoCollapsed = listCardSize.width > 0 && listCardSize.width < RAIL_ROOM_PX;
  const [showExitPrompt, setShowExitPrompt] = useState(false);
  // Leaving asks about unsaved edits first. The dialog around the editor refuses Escape so nothing bypasses
  // that prompt; the Android back button reaches this step instead.
  // What follows once the edits are settled: closing the editor, or a tour on a new world.
  const afterLeave = useRef<() => void>(onClose);
  useLeavePrompt(isWorldDirty);
  const [showAddDictionary, setShowAddDictionary] = useState(false);
  const [showAddEntity, setShowAddEntity] = useState(false);
  // Back out of the connection step reopens the picker on the picks already made rather than a clean one.
  const [resumePicker, setResumePicker] = useState(false);

  // ── Test Bench ────────────────────────────────────────────────────────────
  // A finding's item is a place in the editor: open its tab with it selected, and scroll the list to it
  // the same way a search hit does. A filter left in the list box would hide the very row being navigated to.
  // `entityTab` is for a caller that means one of the entity panel's own tabs — the Placeholders tab's owner
  // node opens the entity where its placeholders are. A finding names none and keeps the author's tab.
  const navigateToBenchItem = useCallback((section: RevealTab, itemId: string, entityTab?: EntityPanelTab) => {
    setActiveTab(section);
    clearSearch();
    selectFromOutside(section, itemId);
    if (entityTab) setEntityTab(entityTab);
    deferReveal(() => revealSelectedRow(editorRootRef.current));
  }, [deferReveal, clearSearch, selectFromOutside]);
  // A code card's Open. An entity's own stat or trait opens on the entity's tab with its row selected.
  const openCodeCardItem = useCallback((item: CodeCardItem) => {
    switch (item.kind) {
      case 'stat':
        if (!item.entityId) return navigateToBenchItem('stats', item.statId);
        setEntityStatId(item.statId);
        return navigateToBenchItem('entities', item.entityId, 'stats');
      case 'trait':
        if (!item.entityId) return navigateToBenchItem('traits', item.traitId);
        setEntityTraitId(item.traitId);
        return navigateToBenchItem('entities', item.entityId, 'traits');
      case 'placeholder': return navigateToBenchItem('placeholders', item.placeholderId);
      case 'entity': return navigateToBenchItem('entities', item.entityId);
      case 'dictionary': return navigateToBenchItem('dictionary', item.dictionaryId);
      case 'location': return navigateToBenchItem('locations', item.locationId);
    }
  }, [navigateToBenchItem]);
  // An owned placeholder opens under its owner; a shared one on the Placeholders tab.
  const openPlaceholder = useCallback((id: string) => {
    const owner = placeholderOwners.get(id);
    if (!owner) return navigateToBenchItem('placeholders', id);
    switch (owner.kind) {
      case 'entity':
        setEntityPlaceholderId(id);
        return navigateToBenchItem('entities', owner.id, 'placeholders');
      case 'item':
        setItemPlaceholderId(id);
        setItemTab('placeholders');
        return navigateToBenchItem('items', owner.id);
      case 'dictionary':
        setBookPlaceholderId(id);
        setBookTab('placeholders');
        return navigateToBenchItem('dictionary', owner.id);
    }
  }, [placeholderOwners, navigateToBenchItem]);
  // A Formaquestion world source opens its item; an entity's own stat or trait opens on the entity.
  const openWorldSource = useCallback(({ worldKind, id }: WorldSource) => WORLD_KINDS[worldKind].open(id, {
    entities: () => getWorldData().entities,
    // A source on a tab Simple hides is a request for Advanced, for this visit only. The tour keeps Simple.
    showAdvanced: () => { if (!touring) setMode('advanced', { store: false }); },
    openPlaceholder,
    select: navigateToBenchItem,
    selectOwned: (kind, entityId, ownedId) => openCodeCardItem(kind === 'stat' ? { kind, statId: ownedId, entityId } : { kind, traitId: ownedId, entityId }),
    overviewPlace,
    showOverview: (place) => {
      setOverviewPlace(place);
      // eslint-disable-next-line i18next/no-literal-string -- a tab id, not text
      setActiveTab('overview');
    },
  }), [getWorldData, openCodeCardItem, navigateToBenchItem, openPlaceholder, setMode, touring, overviewPlace]);
  // An entity card's Add: a blank entity at the root with the block's two fields, shown on the Entities tab.
  const addEntityDraft = useCallback(({ name, aiDescription }: EntityDraft) => {
    const world = getWorldData();
    const chips = chipsFromText(world);
    const entity = { ...newEntity(randomUUID(), entityRootCount(world), chips(name)), aiDescription: chips(aiDescription) };
    addEntity(entity);
    navigateToBenchItem('entities', entity.id);
  }, [getWorldData, addEntity, navigateToBenchItem]);
  useHelpWorldSource(editorToolWorld, getWorldData, { lean: 'editor', world: getWorldData, open: openWorldSource, addEntity: addEntityDraft, supporterCopy: () => supporterCopy });
  // A Find All Uses row: select the box's stat or trait; its panel opens the Scripts tab and the box takes the caret.
  const goToCodeUse = useCallback(({ entityId, rowId, trait, world, tool, item, effect, skill, timing, scriptId, line }: CodeUse) => {
    requestCodeUseReveal({
      entityId, rowId, ...(trait && { trait }), ...(world && { world }), ...(tool && { tool }), ...(item && { item }), ...(effect && { effect }),
      ...(skill && { skill }), timing, scriptId, line,
    });
    // A world script's one place is its row on the Scripts tab, and a World Tool's is its row on the Tools tab.
    if (world) return navigateToBenchItem('scripts', scriptEntryKey({ kind: 'world' }, scriptId));
    if (tool) return navigateToBenchItem('tools', rowId);
    if (effect) return navigateToBenchItem('effects', rowId);
    if (skill) return navigateToBenchItem('skills', rowId);
    if (item) return navigateToBenchItem('items', rowId);
    const tab: RevealTab = trait ? 'traits' : 'stats';
    if (!entityId) return navigateToBenchItem(tab, rowId);
    if (trait) setEntityTraitId(rowId);
    else setEntityStatId(rowId);
    navigateToBenchItem('entities', entityId, tab);
  }, [navigateToBenchItem]);
  const codeCardNavigation = useMemo<CodeCardNavigation>(
    () => ({ open: openCodeCardItem, goToUse: goToCodeUse }),
    [openCodeCardItem, goToCodeUse],
  );
  const bench = useTestBench({
    // Read at the moment of opening for the lens seed; other tabs' selections are not locations.
    selectedLocationId: activeTab === 'locations' ? selections.locations ?? null : null,
    isMobile,
    advanced,
    routedTab: devRoute?.bench,
    requestedTab: initialBenchTab,
    requestedLocationId: initialBenchLocation,
    requestKey,
    navigateToItem: navigateToBenchItem,
    // The tour's In Game pane holds the Bench's desktop slot while the tour runs.
    panelSuspended: touring && !isMobile,
  });
  const benchPanel = <PanelErrorBoundary><TestBench {...bench.panelProps} /></PanelErrorBoundary>;

  const exportCurrentWorld = () => { if (!exportWorldBlock) exportWorld(buildCurrentWorld()); };

  // Export one book to its own standalone `.json` (no image downscale — dictionaries are text only).
  const exportDictionary = async (book: Dictionary) => {
    if (exportBlocks.dictionary) return;
    try {
      // The book's own placeholders go as they are; the shared ones its entries use ride along so its chips
      // resolve after import elsewhere. The link record travels as file relationships, never as a world.
      const links = await exportedComponentLinks(book.link);
      const jsonData = JSON.stringify(buildDictionaryFile(book, placeholders, links), null, 2);
      // A chip in the name would otherwise put a raw placement id in the filename.
      downloadBlob(new Blob([jsonData], { type: 'application/json' }), `${labelPlaceholders(book.name, placeholders, { letters: placementLetters, owners: placeholderOwners }) || t(($) => $.editor.worldEditor.dictionaryFileName)}.json`);
    } catch (error) {
      toastError(error, t(($) => $.editor.worldEditor.exportDictionaryFailed));
    }
  };

  // Export one entity as a shareable WebP character card (its portrait carrying the text fields).
  const exportEntity = async (entity: Entity) => {
    if (exportBlocks.entity) return;
    try {
      // The card's own data keeps the chips; only the filename is flattened, since a placement id is not a name.
      const links = await exportedComponentLinks(entity.link);
      downloadBlob(await exportEntityCard(entity, placeholders, links, undefined, traitWorldOf({ traits, traitGroups, entities, stats, statGroups, items, options: worldOptions, placeholders: worldPlaceholders, placeholderGroups }), worldOverview?.vrmStore, worldOverview?.mediaList), `${labelPlaceholders(entity.name, placeholders, { letters: placementLetters, owners: placeholderOwners }) || t(($) => $.editor.worldEditor.characterFileName)}.webp`);
    } catch (error) {
      toastError(error, t(($) => $.editor.worldEditor.exportEntityFailed));
    }
  };

  // Arriving content goes ungrouped at the root — the folder id it carried names one this world lacks.
  // Its placeholders and its location membership are already resolved by the reference step above it.
  const addEntityToWorld = (entity: Entity) => {
    const placed = { ...entity, groupId: null, order: entityRootSiblingCount() };
    addEntity(placed);
    select('entities', placed.id);
  };
  const addBookToWorld = (book: Dictionary) => {
    addDictionary(book);
    select('dictionary', book.id);
  };

  const linking = useLibraryLinking({
    worldId: worldId ?? '',
    worldName: worldOverview?.name || t(($) => $.editor.worldEditor.thisWorld),
    worldLoad, isLoadPending,
    entities, dictionaries, placeholders, worldPlaceholders, placeholderGroups, locations, traits, traitGroups, stats, statGroups, items, worldOptions,
    updateEntity, updateDictionary, setEntities, setDictionaries,
    addEntityToWorld, addBookToWorld, addPlaceholder, addLocation, setOwnedLibraryIds,
    vrmStore: worldOverview?.vrmStore, weather: worldOverview?.weather, defaultTime: worldOverview?.defaultTime,
    setVrmStore: (vrmStore) => updateWorldOverview({ vrmStore }),
    mediaList: worldOverview?.mediaList,
    setMediaList: (mediaList) => updateWorldOverview({ mediaList }),
    reopenPicker: (kind) => {
      setResumePicker(true);
      if (kind === 'dictionary') setShowAddDictionary(true); else setShowAddEntity(true);
    },
    exportEntity: (entity) => { void exportEntity(entity); },
    exportDictionary: (book) => { void exportDictionary(book); },
    exportBlocks,
    supporterCopy,
  });

  // The Save face walks every save through its states, the tour's and autosaves included.
  const saveStatus = useSaveStatus(isWorldDirty);
  const mounted = useMountedRef();
  const runSave = (markSaved: boolean) => saveStatus.track(async () => {
    const result = await saveWorldCtx({ markSaved });
    if (result.ok) {
      // The links made this session are now on disk, so they stop reading as pending.
      linking.clearPendingLinks();
    } else {
      void toastSaveFailure(result.error, result.world, exportWorldBlock);
    }
    return result.ok;
  });
  const historyMoves = useWorldHistoryMoves();
  const { onChange: onWorldChange } = historyMoves;
  const { edited: saveFaceEdited } = saveStatus;
  useEffect(() => onWorldChange(saveFaceEdited), [onWorldChange, saveFaceEdited]);
  // The tour saves on every Next itself. A save or delete in another tab holds autosave until the author answers.
  const autoSave = useAutoSave({
    enabled: editorAutoSave && !touring && !worldChangedElsewhere,
    idleMs: editorAutoSaveIdleSeconds * 1000,
    worldId,
    stored: isWorldStored,
    dirty: isWorldDirty,
    onChange: historyMoves.onChange,
    save: () => runSave(false),
  });
  const saveWorld = () => autoSave.manual(() => runSave(true));
  // The load starts History over; this visit's links go with the copy they were made in.
  const reloadSavedElsewhere = () => {
    reloadWorld().then((loaded) => {
      if (loaded && mounted.current) linking.clearPendingLinks();
    }, (error: unknown) => { toastError(error, { headline: t(($) => $.editor.worldEditor.reloadFailed) }); });
  };
  // The managers write edits straight into the store as you type, so leaving has to actively roll them
  // back — closing alone would keep them live for the next time this world is opened. The links made
  // this session roll back with them; the library items they named stay. A running save finishes first, so
  // the rollback reaches the world it wrote and the store still matches disk when the editor closes.
  const discardAfterSaves = (then: () => void) => autoSave.afterSaves(() => {
    discardChanges();
    linking.clearPendingLinks();
    then();
  });
  /** Runs `then` now, or after the unsaved-changes prompt. */
  const askToLeave = (then: () => void) => {
    if (!isWorldDirty) { then(); return; }
    afterLeave.current = then;
    setShowExitPrompt(true);
  };
  const askToLeaveRef = useRef(askToLeave);
  askToLeaveRef.current = askToLeave;
  // The two-tab dialog replaces the prompt, in the render it opens in: after its answer, the question is stale.
  if (worldChangedElsewhere && showExitPrompt) setShowExitPrompt(false);
  const { afterSavesRender } = autoSave;
  /**
   * Runs `then` now, or after the running saves and the prompt. False when `then` did not run now. A clean
   * world waits, so the store matches disk when the editor closes; the render after the save decides.
   */
  const leaveWorld = useCallback((then: () => void) => {
    if (isWorldDirty) {
      askToLeaveRef.current(then);
      return false;
    }
    let ranNow = false;
    afterSavesRender(() => { ranNow = true; askToLeaveRef.current(then); });
    return ranNow;
  }, [isWorldDirty, afterSavesRender]);
  const requestClose = useCallback(() => { leaveWorld(onClose); }, [leaveWorld, onClose]);
  useEffect(() => {
    if (!leaveRef) return;
    leaveRef.current = leaveWorld;
    return () => { leaveRef.current = null; };
  }, [leaveRef, leaveWorld]);
  useBackStop(requestClose, editorRootRef);
  // Every render, so the host's prompt runs the latest closures.
  useEffect(() => {
    if (!exitRef) return;
    exitRef.current = {
      save: saveWorld, discard: discardAfterSaves, afterSavesRender, autoSaved: autoSave.autoSaved,
    };
    return () => { exitRef.current = null; };
  });
  // After a delete elsewhere, Keep Mine saves this copy back, and Close leaves as Exit Without Saving does.
  const changedElsewhereProps = worldChangedElsewhere === 'deleted'
    ? { onLeave: () => discardAfterSaves(onClose), onKeepMine: () => { void saveWorld(); } }
    : { onLeave: reloadSavedElsewhere, onKeepMine: keepWorldCopy };
  // The listener reads the latest render's save and dirty flag without re-subscribing every render.
  const saveShortcutRef = useRef<() => void>(() => {});
  // Failed retries like a click, even after an undo leaves the world clean.
  saveShortcutRef.current = () => { if (isWorldDirty || saveStatus.status === 'failed') void saveWorld(); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      // Always: a clean world must not fall through to the browser's Save Page dialog.
      event.preventDefault();
      if (!event.repeat) saveShortcutRef.current();
    };
    // Capture, like the find shortcut: Lexical fields stop keydown from bubbling.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // The stack belongs to one visit: either host closes the editor by unmounting it.
  const clearHistory = historyMoves.clear;
  useEffect(() => clearHistory, [clearHistory]);
  // The in-game host's dialog is the editor's own.
  useHistoryChords(historyMoves, editorRootRef, { hostDialog: 'worldEditor', paused: touring });
  // The lists are built below and read only after a move's commit.
  const listHoldsRef = useRef<(tab: RevealTab, id: string) => boolean>(() => false);
  const listHolds = useCallback((tab: RevealTab, id: string) => listHoldsRef.current(tab, id), []);
  // A sub-tab the mode doesn't offer opens the tab's first one, which the held choice follows.
  const showSubTab = useCallback((tab: string, subTab: string) => {
    const offered = <T extends string>(tabs: readonly { value: T }[], fallback: T): T =>
      tabs.find((t) => t.value === subTab)?.value ?? fallback;
    switch (tab) {
      case 'overview': setOverviewPlace((held) => overviewPlaceFor(subTab, held.kind)); break;
      case 'entities': setEntityTab(offered(entityTabs, 'profile')); break;
      case 'items': setItemTab(offered(itemTabs, 'profile')); break;
      case 'effects': setEffectTab(offered(effectTabs, 'profile')); break;
      case 'skills': setSkillTab(offered(skillTabs, 'profile')); break;
      case 'locations': setLocationTab(offered(locationTabs, 'details')); break;
      case 'stats': setStatTab(offered(statTabs, 'details')); break;
      case 'traits': setTraitTab(offered(traitTabs, 'details')); break;
      case 'placeholders': setPlaceholderTab(offered(placeholderTabs, 'details')); break;
      case 'dictionary': {
        // One tab strip shows at a time, so the value goes to whichever panel offers it.
        const entry = entryTabs.some((t) => t.value === subTab);
        const book = bookTabs.some((t) => t.value === subTab);
        if (entry) setEntryTab(subTab as DictionaryPanelTab);
        if (book) setBookTab(subTab as DictionaryBookPanelTab);
        if (!entry && !book) { setEntryTab('details'); setBookTab('details'); }
        break;
      }
    }
  }, [entityTabs, itemTabs, effectTabs, skillTabs, locationTabs, statTabs, traitTabs, placeholderTabs, entryTabs, bookTabs]);
  // A folded Connection row has no field to land on, so a reveal into one, or the tour's example, opens it.
  const [connectionOpen, setConnectionOpen] = useState<ConnectionOpen | null>(null);
  const clearConnectionOpen = useCallback(() => setConnectionOpen(null), []);
  const openConnection = useCallback((id: string) => setConnectionOpen({ id }), []);
  const {
    connectionReveal, clearConnectionReveal, selectionReveal, clearSelectionReveal, fieldReveal, presenceReveal, clearPresenceReveal,
  } = useHistoryReveal({
    onMove: historyMoves.onMove, touring, visibleTabs, holds: listHolds, setActiveTab, clearSearch, setLocationView,
    showSubTab, navigateToItem: navigateToBenchItem, showConnectionRow: setConnectionOpen,
  });
  const { place: historyPlace } = historyMoves;
  // Only the canvas selects several locations; the open one leads. The place is published below, once the
  // sub-tabs are known.
  const canvasPicked = useRef<string[]>([]);
  const publishPlace = useRef(() => {});
  const onCanvasSelection = useCallback((ids: string[]) => {
    canvasPicked.current = ids;
    publishPlace.current();
  }, []);
  // State, so a write committed on blur renders with the focus change and records the field it left.
  const [fieldInUse, setFieldInUse] = useState<string | undefined>(undefined);
  useEffect(() => watchFieldInUse(document, setFieldInUse), []);

  // ── Authoring Tour ────────────────────────────────────────────────────────
  // A step's field comes on screen the way a search hit does: its tab, a clear list filter, then focus once
  // the tab has rendered it.
  const showTourStep = useCallback((step: TourStep) => {
    if (step.tab) {
      setActiveTab(step.tab);
      clearSearch();
    }
    const itemId = step.item ? readTourRecord(worldId)?.items[step.item] : undefined;
    if (step.tab && itemId) selectFromOutside(step.tab, itemId);
    // Mobile's pushed detail covers the list's +, so a step that points at it goes back to the list.
    else if (step.tab && isMobile && step.anchor === 'list-add') select(step.tab, null);
    if (step.tab === 'locations' && step.item) {
      setLocationTab(LOCATION_PANEL_TABS.find((t) => t.value === step.panelTab)?.value ?? 'details');
    }
    if (step.tab === 'entities' && step.item) {
      setEntityTab(ENTITY_PANEL_TABS.find((t) => t.value === step.panelTab)?.value ?? 'profile');
    }
    if (step.tab === 'stats' && step.item) setStatTab('details');
    if (step.tab === 'traits' && step.item) {
      setTraitTab(TRAIT_PANEL_TABS.find((t) => t.value === step.panelTab)?.value ?? 'details');
    }
    if (step.tab === 'dictionary' && step.item) setEntryTab('details');
    deferReveal(() => focusTourField(step.anchor));
  }, [deferReveal, worldId, clearSearch, select, selectFromOutside, isMobile]);
  const tourApi = useMemo(
    () => ({
      updateWorldOverview, addLocation, updateLocation, addConnection, updateConnection, openConnection, addEntity,
      updateEntity, addStat, updateStat, addTrait, updateTrait, addDictionaryEntry, updateDictionaryEntry, addMedia,
    }),
    [
      updateWorldOverview, addLocation, updateLocation, addConnection, updateConnection, openConnection, addEntity,
      updateEntity, addStat, updateStat, addTrait, updateTrait, addDictionaryEntry, updateDictionaryEntry, addMedia,
    ],
  );
  const tourWorld = useMemo(() => getWorldData(), [getWorldData]);
  const playWorld = useMemo(() => (onPlay && worldId ? () => onPlay(worldId) : undefined), [onPlay, worldId]);
  const tour = useAuthoringTour({
    worldId, world: tourWorld, api: tourApi, save: saveWorld, showStep: showTourStep, onPlay: playWorld,
  });
  // The editor's part of the Surface. Each detail panel and the Bench report their own tabs after these.
  useSurfaceTab('worldEditor', activeTab);
  useSurfaceTab('worldEditorLocations', activeTab === 'locations' ? locationView : null);
  useSurfaceTab('worldEditorTour', tour.running ? tour.step?.id : null);
  // In Game joins the list and detail panels while the tour runs, and the three split the width evenly.
  const panelGroupRef = useRef<ImperativePanelGroupHandle>(null);
  const tourPanelOpen = !!tour.step && !!worldId && !isMobile;
  useEffect(() => {
    const group = panelGroupRef.current;
    // A group that has not measured its panels yet (jsdom, first paint) has nothing to lay out.
    if (tourPanelOpen && group?.getLayout().length === 3) group.setLayout([100 / 3, 100 / 3, 100 / 3]);
  }, [tourPanelOpen]);
  // The Dictionary steps' test line once the author edits it, for this world only. It is never saved.
  const [testLineEdit, setTestLineEdit] = useState<{ worldId: string | null; text: string } | null>(null);
  const tourTestLine = {
    testLineEdit: testLineEdit !== null && testLineEdit.worldId === worldId ? testLineEdit.text : null,
    onTestLineEdit: (text: string) => setTestLineEdit({ worldId, text }),
  };
  // Mobile's In Game sheet. It closes for good when the Bench opens, so the two sheets are never open together.
  const [effectOpen, setEffectOpen] = useState(false);
  const effectShown = effectOpen && isMobile && !!tour.step && !bench.open;
  if (effectOpen && !effectShown) setEffectOpen(false);
  // DEV dev-router: start the tour at a named step, once per world, with every earlier step's Add and Use
  // Example already taken. A tour already running there resumes.
  const devTour = devRoute?.tour;
  const startTour = tour.start;
  const appliedDevTour = useRef<string | null>(null);
  const [devStart, setDevStart] = useState<{ step: string; items: TourItems } | null>(null);
  useEffect(() => {
    if (!import.meta.env.DEV || !devTour || !worldId) return;
    const key = `${worldId}:${devTour}`;
    if (appliedDevTour.current === key) return;
    appliedDevTour.current = key;
    if (touring) return;
    void replayTourSteps(getWorldData(), tourStepIndex(devTour)).then((replay) => {
      loadWorldData({ ...replay.world, id: worldId, version: APP_VERSION }, true);
      setDevStart({ step: devTour, items: replay.items });
    });
  }, [devTour, worldId, touring, getWorldData, loadWorldData]);
  // Starts a render after the replayed world loads, so no tour item reads as deleted.
  useEffect(() => {
    if (!devStart) return;
    setDevStart(null);
    startTour(devStart.step, devStart.items);
  }, [devStart, startTour]);

  // ── More ways to start ────────────────────────────────────────────────────
  // Only New World's own world takes the tour in place. Any other start builds a new world, so the tour
  // never edits a world the author already had. Any start retires the offer.
  useEffect(() => {
    if (!tourWorldId || worldId !== tourWorldId) return;
    setTourWorldId(null);
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    if (!touring) startTour();
  }, [tourWorldId, worldId, touring, startTour]);
  const startTourOnNewWorld = () => {
    const world = newBlankWorld();
    loadWorldData(world, true);
    setTourWorldId(world.id);
  };
  const takeTourOffer = () => (newWorld ? startTour() : leaveWorld(startTourOnNewWorld));

  // A library entity goes at the root, after every root sibling.
  const entityRootSiblingCount = () => entityRootCount({ entities, entityGroups });

  const selectedEntity = entities.find(e => e.id === selections.entities);
  const selectedEntityGroup = entityGroups.find(g => g.id === selections.entities);
  // The Traits tab runs on the List Editor; the host lays out its parts.
  const selectTrait = useCallback((id: string | null) => select('traits', id), [select]);
  const openEffectsTab = useCallback(() => showTab('effects'), [showTab]);
  const openSkillsTab = useCallback(() => showTab('skills'), [showTab]);
  const { adapter: traitsAdapter, dialog: removeWorldTraitDialog } = useWorldTraitsAdapter({
    selectedId: selections.traits ?? null,
    onSelect: selectTrait,
    collapse: collapseFor('traits'),
    navigate: navigateToBenchItem,
    tab: shownTraitTab,
    onTabChange: setTraitTab,
    focusField: findField,
    onOpenEffects: openEffectsTab,
    onOpenSkills: openSkillsTab,
  });
  const traitsParts = useListEditor(traitsAdapter, { selectedId: selections.traits ?? null, onSelect: selectTrait, search });
  // Placeholders tab: selection is a *row*, since one shared placeholder draws a row under every parent placeholder and
  // each of those weights it differently. An owner node opens a header naming its entity or book.
  const selectPlaceholder = useCallback((id: string | null) => select('placeholders', id), [select]);
  const placeholdersEditor = useWorldPlaceholdersAdapter({
    selectedId: selections.placeholders ?? null,
    onSelect: selectPlaceholder,
    collapse: collapseFor('placeholders'),
    tab: shownPlaceholderTab,
    onTabChange: setPlaceholderTab,
    onOpenOwner: (owner) => (owner.kind === 'dictionary'
      ? navigateToBenchItem('dictionary', owner.id)
      : navigateToBenchItem(owner.kind === 'entity' ? 'entities' : 'items', owner.id, 'placeholders')),
  });
  // A panel copy's Edit Blueprint: the blueprint opens on this tab, and the panel keeps its own row.
  const openWorldPlaceholder = useCallback((id: string) => navigateToBenchItem('placeholders', id), [navigateToBenchItem]);
  const placeholdersParts = useListEditor(placeholdersEditor.adapter, {
    selectedId: selections.placeholders ?? null, onSelect: selectPlaceholder, search,
  });
  const selectStat = useCallback((id: string | null) => select('stats', id), [select]);
  const { adapter: statsAdapter, dialog: removeWorldStatDialog } = useWorldStatsAdapter({
    selectedId: selections.stats ?? null, onSelect: selectStat, collapse: collapseFor('stats'), navigate: navigateToBenchItem, search, tab: shownStatTab,
    onTabChange: setStatTab, focusField: findField,
  });
  const statsParts = useListEditor(statsAdapter, { selectedId: selections.stats ?? null, onSelect: selectStat, search });
  const selectScript = useCallback((id: string | null) => select('scripts', id), [select]);
  const scriptsAdapter = useWorldScriptsAdapter({ selectedId: selections.scripts ?? null, onSelect: selectScript, collapse: collapseFor('scripts'), active: activeTab === 'scripts' });
  const scriptsParts = useListEditor(scriptsAdapter, { selectedId: selections.scripts ?? null, onSelect: selectScript, search });
  const selectTool = useCallback((id: string | null) => select('tools', id), [select]);
  const toolsAdapter = useWorldToolsAdapter({ selectedId: selections.tools ?? null, onSelect: selectTool, snapshot: editorToolWorld });
  const toolsParts = useListEditor(toolsAdapter, { selectedId: selections.tools ?? null, onSelect: selectTool, search });
  const selectOption = useCallback((id: string | null) => select('options', id), [select]);
  const optionsAdapter = useWorldOptionsAdapter({ selectedId: selections.options ?? null, onSelect: selectOption });
  const optionsParts = useListEditor(optionsAdapter, { selectedId: selections.options ?? null, onSelect: selectOption, search });
  const selectItem = useCallback((id: string | null) => select('items', id), [select]);
  const { adapter: itemsAdapter, dialog: removeItemDialog } = useWorldItemsAdapter({
    selectedId: selections.items ?? null,
    onSelect: selectItem,
    collapse: collapseFor('items'),
    tab: shownItemTab,
    onTabChange: setItemTab,
    placeholderId: itemPlaceholderId,
    onPlaceholderIdChange: setItemPlaceholderId,
    onOpenWorldPlaceholder: openWorldPlaceholder,
    onOpenEffects: openEffectsTab,
    onOpenSkills: openSkillsTab,
    focusField: findField,
  });
  const itemsParts = useListEditor(itemsAdapter, { selectedId: selections.items ?? null, onSelect: selectItem, search });
  const selectEffect = useCallback((id: string | null) => select('effects', id), [select]);
  const effectsAdapter = useWorldEffectsAdapter({
    selectedId: selections.effects ?? null, onSelect: selectEffect, collapse: collapseFor('effects'), tab: shownEffectTab, onTabChange: setEffectTab,
    onOpenSkills: openSkillsTab, focusField: findField,
  });
  const effectsParts = useListEditor(effectsAdapter, { selectedId: selections.effects ?? null, onSelect: selectEffect, search });
  const selectSkill = useCallback((id: string | null) => select('skills', id), [select]);
  const skillsAdapter = useWorldSkillsAdapter({
    selectedId: selections.skills ?? null, onSelect: selectSkill, collapse: collapseFor('skills'), tab: shownSkillTab, onTabChange: setSkillTab,
    onOpenEffects: openEffectsTab, focusField: findField,
  });
  const skillsParts = useListEditor(skillsAdapter, { selectedId: selections.skills ?? null, onSelect: selectSkill, search });
  // The entity panel's tab and its trait and placeholder rows live here, so a new entity keeps them.
  const selectEntity = useCallback((id: string | null) => select('entities', id), [select]);
  const entitiesEditor = useWorldEntitiesAdapter({
    selectedId: selections.entities ?? null,
    onSelect: selectEntity,
    collapse: collapseFor('entities'),
    tab: shownEntityTab,
    onTabChange: setEntityTab,
    traitId: entityTraitId,
    onTraitIdChange: setEntityTraitId,
    statId: entityStatId,
    onStatIdChange: setEntityStatId,
    placeholderId: entityPlaceholderId,
    onPlaceholderIdChange: setEntityPlaceholderId,
    onOpenWorldPlaceholder: openWorldPlaceholder,
    onOpenEffects: openEffectsTab,
    onOpenSkills: openSkillsTab,
    focusField: findField,
    library: { onAddFromLibrary: () => setShowAddEntity(true), onImport: () => linking.openImportFile('entity') },
    pendingLinks: linking.pendingLinks,
  });
  const entitiesParts = useListEditor(entitiesEditor.adapter, {
    selectedId: selections.entities ?? null, onSelect: selectEntity, search,
  });
  const selectLocation = useCallback((id: string | null) => select('locations', id), [select]);
  const presenceLocationId = activeTab === 'locations' && shownLocationTab === 'presence' ? selections.locations ?? null : null;
  const hasPresenceRow = useCallback(
    (entityId: string) => !!presenceLocationId
      && presenceLines(presenceLocationId, entities, { locations, connections }).some((line) => line.entity.id === entityId),
    [presenceLocationId, entities, locations, connections],
  );
  const entityOf = useCallback((entityId: string) => entities.find((e) => e.id === entityId), [entities]);
  const showLocationCanvas = useCallback(() => setLocationView('canvas'), []);
  const { entityPick } = useEntityPick({
    hasPresenceRow, presenceAt: presenceLocationId, entityOf, reveal: presenceReveal, onRevealTaken: clearPresenceReveal,
    showCanvas: showLocationCanvas,
  });
  const locationsAdapter = useWorldLocationsAdapter({
    entityPick,
    selectedId: selections.locations ?? null,
    onSelect: selectLocation,
    search,
    collapse: collapseFor('locations'),
    view: locationView,
    tab: shownLocationTab,
    onTabChange: setLocationTab,
    focusField: findField,
    revealConnection: connectionReveal,
    onConnectionRevealed: clearConnectionReveal,
    revealSelection: selectionReveal,
    onSelectionRevealed: clearSelectionReveal,
    onCanvasSelection,
    onOpenEntityRoutine: (id) => navigateToBenchItem('entities', id, 'presence'),
    connectionOpen,
    onConnectionOpened: clearConnectionOpen,
  });
  const locationsParts = useListEditor(locationsAdapter, {
    selectedId: selections.locations ?? null, onSelect: selectLocation, search,
  });
  // The book and entry panels' tabs and the book's placeholder row live here, so another book keeps them.
  const selectDictionaryItem = useCallback((id: string | null) => select('dictionary', id), [select]);
  const dictionaryEditor = useWorldDictionaryAdapter({
    selectedId: selections.dictionary ?? null,
    onSelect: selectDictionaryItem,
    collapse: collapseFor('dictionary'),
    bookTab: shownBookTab,
    onBookTabChange: setBookTab,
    bookPlaceholderId,
    onBookPlaceholderIdChange: setBookPlaceholderId,
    onOpenWorldPlaceholder: openWorldPlaceholder,
    entryTab: shownEntryTab,
    onEntryTabChange: setEntryTab,
    focusField: findField,
    library: { onAddFromLibrary: () => setShowAddDictionary(true), onImport: () => linking.openImportFile('dictionary') },
    pendingLinks: linking.pendingLinks,
  });
  const dictionaryParts = useListEditor(dictionaryEditor.adapter, {
    selectedId: selections.dictionary ?? null, onSelect: selectDictionaryItem, search,
  });
  const selectMediaItem = useCallback((id: string | null) => select('media', id), [select]);
  const goToMediaParent = useCallback((parent: MediaParent) => {
    const target = mediaParentSpec(parent.kind).goTo;
    if (target.to === 'overview') showTab('overview');
    else if (target.to === 'equipment') {
      showTab('items');
      select('items', EQUIPMENT_ID);
    } else if (target.to === 'canvas') {
      showTab('locations');
      setLocationView('canvas');
    } else navigateToBenchItem(target.tab, parent.id);
  }, [navigateToBenchItem, select, showTab]);
  const mediaParts = useWorldMediaEditor({
    selectedId: selections.media ?? null, onSelect: selectMediaItem, search, onGoTo: goToMediaParent,
    publishBytes: bench.publishBytes,
    optimize: { progress: optimizeProgress, onRun: () => { void optimizeImages(); }, blocked: optimizeBlock },
  });
  const selectOpeningsOwner = useCallback((id: string | null) => select('openings', id), [select]);
  const openingsParts = useWorldOpeningsEditor({
    selectedId: selections.openings ?? null,
    onSelect: selectOpeningsOwner,
    search,
    collapse: collapseFor('openings'),
    shown: activeTab === 'openings',
    defaultToWorld: !isMobile,
    onOpenEntity: (id) => navigateToBenchItem('entities', id, 'openings'),
    onOpenLocation: (id) => { navigateToBenchItem('locations', id); setLocationTab('openings'); },
  });
  // The active tab's List Editor parts, on a tab that runs on it.
  const partsByTab: Partial<Record<string, ListEditorParts>> = {
    media: mediaParts, openings: openingsParts,
    traits: traitsParts, placeholders: placeholdersParts, stats: statsParts,
    entities: entitiesParts, items: itemsParts, effects: effectsParts, skills: skillsParts, locations: locationsParts, dictionary: dictionaryParts, scripts: scriptsParts,
    tools: toolsParts, options: optionsParts,
  };
  const listEditorParts = partsByTab[activeTab] ?? null;
  const adaptersByTab: Partial<Record<RevealTab, { holds: (id: string) => boolean }>> = {
    traits: traitsAdapter, placeholders: placeholdersEditor.adapter, stats: statsAdapter,
    entities: entitiesEditor.adapter, items: itemsAdapter, effects: effectsAdapter, skills: skillsAdapter, locations: locationsAdapter, dictionary: dictionaryEditor.adapter,
    scripts: scriptsAdapter,
    tools: toolsAdapter, options: optionsAdapter, media: { holds: (id) => mediaHolds(getWorldData(), id) },
    openings: {
      holds: (id) => {
        const { locations: held, entities: owners } = getWorldData();
        return !!resolveOwnerKey(id, held, owners);
      },
    },
  };
  listHoldsRef.current = (tab, id) => !!adaptersByTab[tab]?.holds(id);
  // What the author sees on the active tab beyond the tab itself, for a new Step's Origin.
  const bookOpen = !!selections.dictionary && dictionaryEditor.book?.id === selections.dictionary;
  const placeSubTab: Partial<Record<string, string>> = {
    overview: overviewOriginValue(shownOverviewPlace),
    entities: shownEntityTab,
    items: shownItemTab,
    effects: shownEffectTab,
    skills: shownSkillTab,
    locations: shownLocationTab,
    stats: shownStatTab,
    traits: shownTraitTab,
    placeholders: shownPlaceholderTab,
    dictionary: bookOpen ? shownBookTab : shownEntryTab,
  };
  // The Openings tab holds This World while nothing is selected on desktop.
  const placeId = selections[activeTab] ?? (activeTab === 'openings' && !isMobile ? WORLD_OWNER_KEY : undefined);
  const placeSub = placeSubTab[activeTab];
  const placeView = activeTab === 'locations' ? locationView : undefined;
  // Passive, so a write's layout effect still reads the place from before a tab or focus switch in its commit.
  useEffect(() => {
    const onCanvas = activeTab === 'locations' && locationView === 'canvas';
    if (!onCanvas) canvasPicked.current = [];
    publishPlace.current = () => {
      const others = onCanvas ? canvasPicked.current.filter((id) => id !== placeId) : [];
      const ids = [...(placeId ? [placeId] : []), ...others];
      historyPlace.current = {
        tab: activeTab,
        ...(ids.length ? { ids } : {}),
        ...(placeSub ? { subTab: placeSub } : {}),
        ...(placeView ? { view: placeView } : {}),
        ...(fieldInUse ? { field: fieldInUse } : {}),
      };
    };
    publishPlace.current();
  }, [historyPlace, activeTab, placeId, placeSub, placeView, locationView, fieldInUse]);
  useEffect(() => () => { historyPlace.current = null; }, [historyPlace]);
  // Tabbed panels keep their strip above a body that scrolls itself, so the pane gives them its height.
  // The Overview's right column scrolls inside its own tabs, as a tabbed list panel does.
  const detailFills = activeTab === 'overview' || !!listEditorParts?.fills;
  // Whose panel the palette covers: the entity, the book (selected itself or through an entry), or the
  // owner of what is open on the Placeholders tab.
  const paletteScopeId =
    activeTab === 'entities' ? selectedEntity?.id
    : activeTab === 'dictionary' ? dictionaryEditor.book?.id
    : activeTab === 'placeholders' ? placeholdersEditor.ownerId
    : undefined;

  // What the selected-content split button acts on, on the two tabs that have one. Its menu holds the
  // entity's or the book's Export.
  const selectedLinkable =
    activeTab === 'entities' ? (selectedEntityGroup ? null : selectedEntity)
    // A book, not an entry's book: the button acts on the open book itself.
    : activeTab === 'dictionary' ? (dictionaryEditor.book?.id === selections.dictionary ? dictionaryEditor.book : undefined)
    : null;
  const hasSelectedContent = activeTab === 'entities' || activeTab === 'dictionary';

  // A list that owns its slot (the Locations canvas) opts out of the list pane's scroller and of the
  // click-to-deselect that empties the detail panel.
  const listOwnsSlot = !!listEditorParts?.ownsSlot;
  const deselectOnListClick = listOwnsSlot ? undefined : listEditorParts?.onBack;

  // The per-tab list (master) and detail, extracted so both the desktop resizable split and the mobile
  // single-panel push render from one source. `overview` isn't master-detail — it shows a form in each slot.
  const listContent = (
    <>
      {activeTab === "overview" && <WorldOverviewManager />}
      <EditorRowDeselectProvider value={listEditorParts?.onBack ?? null}>{listEditorParts?.list}</EditorRowDeselectProvider>
      {removeWorldTraitDialog}
      {removeWorldStatDialog}
      {removeItemDialog}
      {placeholdersEditor.dialog}
      {entitiesEditor.dialog}
      {dictionaryEditor.dialog}
    </>
  );
  const detailBody = (
    <div className={cn("p-3 [--panel-gutter:theme(spacing.3)]", detailFills && "flex flex-1 min-h-0 flex-col")}>
      {activeTab === "overview" && (
        <WorldDetailsManager
          focusField={findField}
          fieldReveal={fieldReveal}
          place={shownOverviewPlace}
          onPlaceChange={setOverviewPlace}
          tabs={overviewTabs}
        />
      )}
      {listEditorParts?.detail}
    </div>
  );
  // One palette for the whole panel, the Placeholders tab included: a value is a chip field like any other,
  // and the palette leaves out whatever would loop back into the value being edited. Over an entity's or
  // book's panel its own scoped placeholders come first and read bare. `frozen` puts it above the body's
  // scroller, as the panel's top edge; `capped` rounds it to the card's corners.
  const detailPanel = ({ frozen, capped = false }: { frozen: boolean; capped?: boolean }) => {
    const palette = advanced && (
      <PlaceholderPaletteBar
        placeholders={placeholders}
        scopeId={paletteScopeId}
        className={cn('mx-0 mb-0 shrink-0 px-3', capped && 'rounded-t-[calc(var(--radius)-1px)]')}
      />
    );
    return (
      // A different item opens a fresh panel, so the card clears with the selection.
      <PanelErrorBoundary resetKey={`${activeTab}:${selections[activeTab] ?? ''}`}>
      <ChipInsertTargetProvider>
        {frozen ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {palette}
            {detailFills ? detailBody : <ScrollArea landingRoom className="min-h-0 flex-1">{detailBody}</ScrollArea>}
          </div>
        ) : <>{palette}{detailBody}</>}
      </ChipInsertTargetProvider>
      </PanelErrorBoundary>
    );
  };

  // Shared chrome — reused by the desktop resizable split and the mobile single-panel layout.
  // Only meaningful in Simple mode, where something in this world is out of sight.
  const hasHiddenData = !advanced && worldUsesAdvancedFeatures({
    worldOverview: getWorldData().worldOverview, stats, entities, locations, traits, dictionaries, placeholders, tools: worldTools,
  });
  const findButton = (
    <Tip tip={t(($) => $.editor.worldEditor.findAndReplace)} labelsChild={false}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => openFind(false)}
        aria-label={t(($) => $.editor.worldEditor.findAndReplace)}
        {...targetAttribute('worldEditor', 'find-button')}
      >
        <Search className="h-4 w-4" />
      </Button>
    </Tip>
  );
  // The flask's first stop is quick triage; the full panel is one button inside it.
  const benchButton = (
    <span data-tour-anchor="test-bench" className="inline-flex">
      <BenchPopover {...bench.popoverProps}>
        <TestBenchButton
          count={bench.count}
          newCount={bench.newCount}
          failed={bench.failed}
          open={bench.active}
          onClick={bench.toggleFlask}
        />
      </BenchPopover>
    </span>
  );
  // Using the control is itself the lesson, so it retires the tutorial as surely as the button does.
  const pickMode = (next: EditorMode) => { dismissTutorial(); setMode(next); };
  // The span takes the tip and the tour's focus: a disabled control gets no pointer events or focus of its own.
  const modeShell = (control: ReactNode) => (
    <Tip tip={t(($) => $.editor.worldEditor.endTourToSwitchModes)} disabled={!touring} labelsChild={false}>
      <span
        data-tour-anchor="editor-mode"
        className="inline-flex"
        tabIndex={touring ? 0 : undefined}
        {...targetAttribute('worldEditor', 'editor-mode')}
      >
        <TutorialPopover entry={tutorial?.id === EDITOR_MODE_TUTORIAL_ID ? tutorial : null} nav={tutorialNav}>
          {control}
        </TutorialPopover>
      </span>
    </Tip>
  );
  const modeSelect = modeShell(
    <ModeSelect
      mode={mode}
      onModeChange={pickMode}
      descriptions={EDITOR_MODE_DESCRIPTIONS}
      hiddenNotice={hasHiddenData ? EDITOR_HIDDEN_NOTICE : undefined}
      disabled={touring}
      aria-label={t(($) => $.editor.worldEditor.editorMode)}
    />,
  );
  // Mobile's header. No control here shrinks, so a tight row never squeezes a square button; the gap fits 360px.
  const headerBar = (
    <div className="flex w-full items-center gap-2 [&>*]:shrink-0">
      <div className="flex items-center gap-1">
        {showBackButton && <BackButton onClick={requestClose} />}
        {/* You have just come from tapping this world open, and the row needs every pixel for the controls that
            do something — so the heading is read out but not drawn. */}
        <CardTitle className="sr-only">{t(($) => $.editor.worldEditor.title)}</CardTitle>
      </div>
      {modeSelect}
      {/* History, the Bench and Search sit at the far right, in thumb reach. */}
      <span className="ml-auto" />
      <HistoryPill layout="icon" disabled={touring} />
      {benchButton}
      {findButton}
    </div>
  );
  // Both modes and both layouts reach Export World here.
  const saveMenu = [{
    label: t(($) => $.editor.worldEditor.exportWorld),
    icon: <ActionIcon.export className="mr-2 h-4 w-4 shrink-0" />,
    onClick: exportCurrentWorld,
    disabledTip: exportWorldBlock,
  }, {
    label: t(($) => $.editor.worldEditor.autosave),
    checked: editorAutoSave,
    onClick: () => setEditorAutoSave(!editorAutoSave),
  }];
  const saveProps = { status: saveStatus.status, onSave: () => { void saveWorld(); }, menu: saveMenu };
  // Save's face is the only save signal; the bar names the world being edited.
  const worldName = worldOverview.name.trim();
  const worldTitle = worldName && (
    <>
      <ChevronRight aria-hidden className="mx-1 h-3 w-3 shrink-0 text-muted-foreground" />
      <TruncatedText text={worldName} className="text-body text-muted-foreground" />
    </>
  );
  const appBar = (
    <SurfaceAppBar
      start={(
        <>
          {showBackButton && <BackButton onClick={requestClose} />}
          <CardTitle className={cn('shrink-0', showBackButton && 'ml-1')}>{t(($) => $.editor.worldEditor.title)}</CardTitle>
          {worldTitle}
        </>
      )}
      center={(
        <div ref={dockedSearchRef} className="contents">
          <EditorFindBar
            layout="docked"
            focusSignal={dockedFocusSignal}
            onActiveChange={setDockedSearching}
            onLeave={dropFindOpener}
            expanded={dockedExpanded}
            onExpandedChange={setDockedExpanded}
            fieldAttributes={targetAttribute('worldEditor', 'find-button')}
            targets={searchTargets}
            placeholders={placeholders}
            placementLetters={placementLetters}
            placeholderOwners={placeholderOwners}
            placeholderGroups={placeholderGroups}
            allowPlaceholderReplace={advanced}
            onNavigate={navigateToMatch}
            onAddPlaceholder={addPlaceholder}
            onClose={endDockedSearch}
          />
        </div>
      )}
      end={(
        <>
          <HistoryPill disabled={touring} />
          <Separator orientation="vertical" className="mx-1 h-5" />
          {modeSelect}
          <Separator orientation="vertical" className="mx-1 h-5" />
          {benchButton}
          <SaveSplitButton {...saveProps} />
        </>
      )}
    />
  );
  const tourBar = tour.running && (
    <TourBar tour={tour} onBackToTour={() => { if (tour.step) showTourStep(tour.step); }} />
  );
  // One panel per tab so every trigger's `aria-controls` resolves. Only the active tab has a body, so the
  // rest render empty; `contents` keeps that body a direct flex child of its column.
  const tabPanels = (body: ReactNode) => visibleTabs.map((t) => (
    <TabsContent key={t.value} value={t.value} className="contents">
      {t.value === activeTab ? <PanelErrorBoundary>{body}</PanelErrorBoundary> : null}
    </TabsContent>
  ));
  // The Locations toolbar's List/Canvas switch, icon buttons past the search box.
  const locationViewToggle = activeTab === "locations" && (
    <ToggleGroup
      type="single"
      value={locationView}
      onValueChange={(v) => { if (v) setLocationView(v as LocationView); }}
      aria-label={t(($) => $.editor.worldEditor.locationsView)}
      className="flex-shrink-0"
    >
      {LOCATION_VIEWS.map((v) => (
        <Tip key={v.value} tip={v.label}>
          <ToggleGroupItem value={v.value} className="px-2">
            <v.icon className="h-4 w-4" />
          </ToggleGroupItem>
        </Tip>
      ))}
    </ToggleGroup>
  );
  // A tab with no list (Overview) renders no row, and its body then takes no gap.
  const addSearchBar = listEditorParts
    && listEditorParts.toolbar('', { after: locationViewToggle, target: listToolbarTarget(activeTab) });
  const bodyGap = addSearchBar ? 'mt-4' : undefined;
  // Mobile's pushed detail covers the row too, so the detail gets the full height.
  const mobileListRow = !listEditorParts?.showDetail && addSearchBar;
  // The detail's frozen footer: the List Editor's on a tab that runs on it.
  const detailFooter = listEditorParts?.footer;
  // The tab's own actions: the List Editor's, or Save to Library on the two tabs that act on a selected item.
  const tabActions = listEditorParts?.listActions ?? (hasSelectedContent && (
    // Export moves into this button's menu: what an author does with the selected entity or book is one
    // control, and saving it to the library is the everyday half of it.
    <SelectedContentActions
      disabled={!selectedLinkable}
      {...(selectedLinkable
        ? linking.controlFor(selectedLinkable, advanced)
        : { faceLabel: t(($) => $.editor.worldEditor.saveToLibrary), faceTip: t(($) => $.editor.worldEditor.selectEntityOrDictionaryFirst), onFace: () => {}, menu: [] })}
    />
  ));
  // Desktop's world actions live in the app bar, so its footer draws only on a tab with actions of its own.
  const desktopFooter = tabActions && <div className="p-3 border-t flex flex-wrap gap-2">{tabActions}</div>;
  // Mobile has no app bar, so its footer keeps the world actions within thumb reach. On a wrap they stay right.
  const mobileFooter = (
    <div className="p-3 border-t flex flex-wrap items-center gap-2">
      {tabActions}
      <div className="ml-auto flex items-center gap-2">
        <SaveSplitButton {...saveProps} iconOnly />
      </div>
    </div>
  );

  return (
    <SupporterCopyProvider value={supporterCopy}>
    <OpenWorldIdProvider value={worldId ?? undefined}>
    <CodeCardNavigationContext.Provider value={codeCardNavigation}>
    <OpeningPickProvider value={bench.openingPick}>
    <div className={`${embedded ? "h-full" : "app-viewport pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"} flex flex-col overflow-hidden`}>
      <div
        className={cn('relative flex-grow flex overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', !isMobile && 'flex-col')}
        ref={editorRootRef}
        // Focusable only as Find's fallback target, never in the tab order — and it shows a ring there,
        // so a keyboard author who closed Find can see where focus went.
        tabIndex={-1}
      >
        {findOpen && isMobile && (
          <EditorFindBar
            targets={searchTargets}
            placeholders={placeholders}
            placementLetters={placementLetters}
            placeholderOwners={placeholderOwners}
            placeholderGroups={placeholderGroups}
            // Follows the Placeholders tab, which Simple mode hides.
            allowPlaceholderReplace={advanced}
            startWithReplace={findWithReplace}
            onNavigate={navigateToMatch}
            onAddPlaceholder={addPlaceholder}
            onClose={closeFind}
          />
        )}
        {isMobile ? (
          <div className="h-full w-full">
            <Card className="h-full flex flex-col rounded-none border-x-0 border-t-0">
              <CardHeader className="space-y-0 px-3 py-2">{headerBar}{tourBar}</CardHeader>
              <Tabs
                value={activeTab}
                onValueChange={setActiveTab}
                orientation="vertical"
                activationMode="manual"
                className="flex-grow flex flex-col min-h-0"
              >
                <EditorSectionsBar
                  groups={tabGroups}
                  label={t(($) => $.editor.worldEditor.editorSections)}
                  bodyId="world-editor-sections"
                  value={activeTab}
                  open={sectionsOpen}
                  onOpenChange={setSectionsOpen}
                />
                <CardContent className="flex-grow flex flex-col overflow-hidden p-2">
                  {mobileListRow}
                  {tabPanels(!listEditorParts ? (
                    // Overview isn't master-detail — stack its two forms.
                    <ScrollArea landingRoom className="flex-grow min-h-0">
                      {listContent}
                      {detailPanel({ frozen: false })}
                    </ScrollArea>
                  ) : (
                    <ListDetail
                      className={mobileListRow ? bodyGap : undefined}
                      showDetail={listEditorParts.showDetail}
                      onBack={listEditorParts.onBack}
                      backLabel={visibleTabs.find((t) => t.value === activeTab)?.label ?? t(($) => $.editor.worldEditor.list)}
                      scrollList={!listOwnsSlot}
                      scrollDetail={false}
                      list={<div className="h-full" onClick={deselectOnListClick}>{listContent}</div>}
                      detail={detailPanel({ frozen: true })}
                      detailFooter={detailFooter}
                    />
                  ))}
                </CardContent>
              </Tabs>
              {mobileFooter}
            </Card>
          </div>
        ) : (
          <>
          {/* The app bar spans the window above the panels, with the tour bar under it. */}
          <div className="shrink-0 border-b">
            {appBar}
            {tourBar && <div className="px-3 pb-2">{tourBar}</div>}
          </div>
          <div className="min-h-0 flex-1">
          <PanelGroup direction="horizontal" ref={panelGroupRef}>
            {/* The Bench comes and goes, so every panel carries an id+order for the group to track it. */}
            <Panel id="editor-list" order={1} defaultSize={50} minSize={30}>
              <div className="h-full p-3">
                <Card ref={listCardRef} className="h-full flex flex-col">
                  {/* The rail is the card's first column, full height; the tab root wraps it and the panels. */}
                  <Tabs
                    value={activeTab}
                    onValueChange={setActiveTab}
                    orientation="vertical"
                    className="flex min-h-0 flex-1"
                  >
                    <NavRail
                      label={t(($) => $.editor.worldEditor.editorSections)}
                      groups={tabGroups}
                      value={activeTab}
                      storageKey={RAIL_STORAGE_KEY}
                      autoCollapsed={railAutoCollapsed}
                      disabled={bench.embedded}
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <CardContent className="flex-grow flex flex-col overflow-hidden p-3">
                        {/* The embedded Bench replaces the list; the panels stay mounted empty so each rail tab controls one. */}
                        {bench.embedded ? (
                          <>
                            <div className="flex-grow min-h-0">{benchPanel}</div>
                            {tabPanels(null)}
                          </>
                        ) : (
                          <>
                            {addSearchBar}
                            {/* The tab's content is this list; the detail pane sits in its own panel outside the tab root. */}
                            {tabPanels(
                              <div className={cn('flex-grow min-h-0', bodyGap)} onClick={deselectOnListClick}>
                                {listOwnsSlot ? listContent : <ScrollArea landingRoom className="h-full">{listContent}</ScrollArea>}
                              </div>
                            )}
                          </>
                        )}
                      </CardContent>
                      {desktopFooter}
                    </div>
                  </Tabs>
                </Card>
              </div>
            </Panel>
            <PanelResizeHandle className="w-1 bg-secondary cursor-col-resize" />
            <Panel id="editor-detail" order={2} minSize={30}>
              <div className="h-full p-3">
                <Card className="h-full flex flex-col">
                  <DetailFooterScope>
                    <CardContent className="flex-1 min-h-0 p-0">
                      <div data-detail-fill className="h-full flex flex-col">{detailPanel({ frozen: true, capped: true })}</div>
                    </CardContent>
                    <DetailFooter actions={detailFooter} />
                  </DetailFooterScope>
                </Card>
              </div>
            </Panel>
            {bench.docked && (
              <>
                <PanelResizeHandle className="w-1 bg-secondary cursor-col-resize" />
                <Panel id="editor-bench" order={3} defaultSize={28} minSize={20}>
                  <div className="h-full p-3">
                    <Card className="h-full overflow-hidden">{benchPanel}</Card>
                  </div>
                </Panel>
              </>
            )}
            {tour.step && worldId && (
              <>
                <PanelResizeHandle className="w-1 bg-secondary cursor-col-resize" />
                <Panel id="editor-inplay" order={4} defaultSize={28} minSize={20}>
                  <div className="h-full p-3">
                    <Card className="h-full overflow-hidden">
                      <TourInPlay worldId={worldId} step={tour.step} {...tourTestLine} />
                    </Card>
                  </div>
                </Panel>
              </>
            )}
          </PanelGroup>
          </div>
          </>
        )}
      </div>
      {/* Mobile has no room for a third pane, so the Bench arrives as a full-height sheet over the editor. */}
      {isMobile && (
        <Drawer open={bench.open} onOpenChange={(open) => { if (!open) bench.closeBench(); }}>
          <DrawerContent className="h-[92dvh]">
            <DrawerTitle className="sr-only">{t(($) => $.editor.worldEditor.testBench)}</DrawerTitle>
            <div className="min-h-0 flex-grow">{benchPanel}</div>
          </DrawerContent>
        </Drawer>
      )}
      {isMobile && tour.step && worldId && (
        <Drawer open={effectShown} onOpenChange={(open) => { if (!open) setEffectOpen(false); }}>
          <DrawerContent
            className="h-[92dvh]"
            // Focus goes to the step's field, since Show Effect unmounted with the note. An open Bench keeps focus.
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (tour.step && !bench.open) focusTourField(tour.step.anchor);
            }}
          >
            <DrawerTitle className="sr-only">{t(($) => $.editor.worldEditor.inGame)}</DrawerTitle>
            <div className="min-h-0 flex-grow">
              <TourInPlay worldId={worldId} step={tour.step} {...tourTestLine} />
            </div>
          </DrawerContent>
        </Drawer>
      )}
      <UnsavedChangesDialog
        open={showExitPrompt}
        onOpenChange={setShowExitPrompt}
        autoSaved={autoSave.autoSaved}
        onSave={async () => { if (await saveWorld()) afterLeave.current(); }}
        onExit={() => discardAfterSaves(() => afterLeave.current())}
      />
      <ChangedElsewhereDialog change={worldChangedElsewhere} {...changedElsewhereProps} />
      {worldExportDialog}
      {downscaleDialog}
      <AddDictionaryModal
        open={showAddDictionary}
        resume={resumePicker}
        onOpenChange={(open) => { setShowAddDictionary(open); if (!open) setResumePicker(false); }}
        onAdd={(picks) => linking.beginAdd(picks.map((pick) => ({ kind: 'dictionary', ...pick })))}
      />
      <AddEntityModal
        open={showAddEntity}
        resume={resumePicker}
        onOpenChange={(open) => { setShowAddEntity(open); if (!open) setResumePicker(false); }}
        onAdd={(picks) => linking.beginAdd(picks.map((pick) => ({ kind: 'entity', ...pick })))}
      />
      {/* The Bench's Replace From Library repair. It lives here because the Bench is a hook and the picker
          is a modal; the Bench only says which copy is being repaired. */}
      {bench.replaceSource && (
        <ReplaceSourceModal
          open
          onOpenChange={(open) => { if (!open) bench.onReplaceCancel(); }}
          kind={bench.replaceSource.kind}
          name={bench.replaceSource.name}
          onReplace={bench.onReplacePicked}
        />
      )}
      {/* DEV: the picker over a canned copy, since in the app it opens only from an Issues row. */}
      {import.meta.env.DEV && devRoute?.modal === 'replaceSource' && !devReplaceDone && (
        <ReplaceSourceModal
          open
          onOpenChange={(open) => { if (!open) setDevReplaceDone(true); }}
          kind="entity"
          name="Sedge"
          onReplace={() => setDevReplaceDone(true)}
        />
      )}
      {import.meta.env.DEV && <DevEditorPrompts modal={devRoute?.modal} fixture={devRoute?.fixture} tab={devRoute?.tab} />}
      {linking.dialogs}
      <TutorialPopover
        entry={tutorial?.id !== AUTHORING_TOUR_OFFER_ID ? null
          : newWorld ? tutorial : { ...tutorial, body: authoringTourFirstVisitBody() }}
        nav={tutorialNav}
        anchor={offerAnchor}
        align="start"
        onPrimary={takeTourOffer}
      />
      {tour.running && (
        <TourStepNote tour={tour} onShowEffect={isMobile ? () => setEffectOpen(true) : undefined} />
      )}
      <TourSaveNote tour={tour} />
    </div>
    </OpeningPickProvider>
    </CodeCardNavigationContext.Provider>
    </OpenWorldIdProvider>
    </SupporterCopyProvider>
  );
};

/** Wraps the editor in its Simple/Advanced mode preference. The DEV dev-router's `mode` param seeds it,
 *  so verification can open in either mode without touching localStorage first. */
const WorldEditor = (props: Parameters<typeof WorldEditorInner>[0]) => {
  const devRoute = useDevRoute();
  // The Authoring Tour shows Simple while it runs on this world, without touching the stored preference.
  const { worldId } = useGameData();
  const touring = useTourRecord(worldId) !== null;
  // A request for a tab Simple hides is a request for Advanced.
  const requestedMode: EditorMode | undefined = props.initialTab && !editorTabsFor(false).some((t) => t.value === props.initialTab)
    ? 'advanced'
    : undefined;
  const forcedMode = import.meta.env.DEV && (devRoute?.mode === 'simple' || devRoute?.mode === 'advanced')
    ? devRoute.mode
    : requestedMode;
  // Each parsed route is a fresh object, so this counts navigations — a `goto` with the same mode still
  // re-applies it, which a mount-time seed alone would miss once the switch had been clicked.
  const nonce = useRef(0);
  const lastRoute = useRef(devRoute);
  const lastRequest = useRef(props.requestKey);
  if (lastRoute.current !== devRoute || lastRequest.current !== props.requestKey) {
    lastRoute.current = devRoute;
    lastRequest.current = props.requestKey;
    nonce.current += 1;
  }
  return (
    <LazyNamespaceGate namespaces={editorNamespaces}>
      <EditorModeProvider forcedMode={forcedMode} forcedNonce={nonce.current} lockedMode={touring ? 'simple' : undefined}>
        {/* One set of preview rolls for the whole editor, so every field's Preview shows one value per
            placeholder until a Reroll draws again. Editor state only — a save never sees it. */}
        <EditorPreviewRollsProvider>
          {/* Above the panels, so a rename committed on any of them reaches the one offer and its dialog. */}
          <CodeRenameProvider>
            <WorldEditorInner {...props} />
          </CodeRenameProvider>
        </EditorPreviewRollsProvider>
      </EditorModeProvider>
    </LazyNamespaceGate>
  );
};

export default WorldEditor;
// scroll-guard: allow horizontal: the tab strip scrolls sideways when the tabs overflow
