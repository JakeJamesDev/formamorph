import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameData } from '@/contexts/GameDataContext';
import { useWorldHistoryMoves } from '@/contexts/worldRecorder';
import {
  useEditorListSearch, useEditorSelections, useEditorTreeCollapse, useEditorView, useEditorViewSetter, useEditorViewStore,
} from '@/contexts/editorViewStore';
import { useStoreSlice } from '@/contexts/storeSlice';
import { useEditorActions, useProvideEditorActions } from '@/contexts/editorActionsHost';
import { useEditorCommands } from '@/contexts/editorCommandsHost';
import { useSurfaceTab } from '@/components/ui/surface';
import { useListEditor, type ListEditorParts } from '@/components/listEditorHooks';
import { useEditorMode } from '@/lib/editorMode';
import { useIsMobile } from '@/lib/useIsMobile';
import { useTouring } from '@/lib/authoringTour/progress';
import { useDownscalePrompt } from '@/lib/useDownscalePrompt';
import { terminateWorker as terminateJsonWorker } from '@/lib/jsonFileWorkerUtils';
import { openWorldBlock } from '@/lib/supporterCopy';
import { WORLD_OWNER_KEY } from '@/lib/openingsTab';
import { APP_VERSION } from '@/lib/version';
import type { World } from '@/types';
import type { RevealTab } from '@/lib/historyReveal';
import { useWorldScriptsAdapter } from '../../managers/useWorldScriptsAdapter';
import { useWorldMediaEditor } from '../../managers/useWorldMediaEditor';
import type { OptimizeControl } from '../../managers/MediaHeader';
import { PublishMeterPart } from './benchParts';
import { useHistoryReveal } from '../useHistoryReveal';
import { HistoryPlaceRecorder } from '../HistoryPlaceRecorder';
import { overviewOriginValue, type OverviewPlace } from '../overviewPanelTabs';
import type { ItemPanelTab } from '../itemPanelTabs';
import type { EffectPanelTab } from '../effectPanelTabs';
import type { SkillPanelTab } from '../skillPanelTabs';
import type { PlaceholderPanelTab } from '../placeholderPanelTabs';
import type { EntityPanelTab } from '../entityPanelTabs';
import type { LocationPanelTab } from '../locationPanelTabs';
import type { StatPanelTab } from '../statPanelTabs';
import type { TraitPanelTab } from '../traitPanelTabs';
import type { DictionaryPanelTab } from '../dictionaryPanelTabs';
import type { DictionaryBookPanelTab } from '../dictionaryBookPanelTabs';
import { SelectionRun } from './tabs/SelectionRun';
import { EntityPickPart } from './tabs/locations/EntityPickPart';
import { LocationLinksContext, type LocationLinks } from './tabs/locations/locationLinks';
import { splitTab } from './tabs/splitTabs';
import { TAB_RULES } from './tabs/tabRules';
import type { MountedTab } from './tabs/rules';
import { DetailFillsContext, PaletteScopeContext, TabContext, TabShapeContext, useEditorTabTables, type EditorRefs, type TabParts, type TabShape } from './editorParts';

const PUBLISH_METER = <PublishMeterPart />;

/**
 * Runs the unsplit tab adapters, hidden tabs included, and hands the open tab's list and detail to the parts
 * that draw them; a split tab's parts run by themselves. It also applies every tab's selection rules. It draws
 * its children, not itself.
 */
export function TabHost({ editorRoot: editorRootRef, dockedSearch: dockedSearchRef, onClose, children }: {
  editorRoot: EditorRefs['root'];
  dockedSearch: EditorRefs['dockedSearch'];
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation('editor');
  const gameData = useGameData();
  const viewStore = useEditorViewStore();
  const {
    updateWorldOverview, worldId, getWorldData, entities, addEntity,
    setEntities, setLocations, setDictionaries, setItems, setBodies, placeholderOwners, isWorldDirty, supporterCopy,
  } = gameData;
  const actions = useEditorActions();
  const commands = useEditorCommands();
  const historyMoves = useWorldHistoryMoves();
  const { advanced, setMode } = useEditorMode();
  const isMobile = useIsMobile();
  const touring = useTouring(worldId);
  const tabTables = useEditorTabTables();
  const { visibleTabs } = tabTables;
  const { select, showTab, navigateToItem } = actions;

  // ── Optimize images ───────────────────────────────────────────────────────
  const { promptWorld, dialog: downscaleDialog } = useDownscalePrompt();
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
        // Assemble the editor's live world for an image scan/downscale (id/version unused by the scan).
        { id: worldId ?? '', version: APP_VERSION, ...getWorldData() },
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

  // ── What each tab shows ───────────────────────────────────────────────────
  const activeTab = useEditorView('activeTab');
  const locationView = useEditorView('locationView');
  const setLocationView = useEditorViewSetter('locationView');
  // Simple mode shows Details; the kept place returns with Advanced.
  const overviewPlace = useEditorView('overviewPlace');
  const setOverviewPlace = useEditorViewSetter('overviewPlace');
  const overviewTabs = tabTables.overviewTabs;
  const shownOverviewPlace = useMemo<OverviewPlace>(
    () => (overviewTabs.some((t) => t.value === overviewPlace.tab) ? overviewPlace : { ...overviewPlace, tab: 'details' }),
    [overviewTabs, overviewPlace],
  );
  const placeholderTab = useEditorView('placeholderTab');
  const shownPlaceholderTab: PlaceholderPanelTab = tabTables.placeholderTabs.some((t) => t.value === placeholderTab) ? placeholderTab : 'details';
  // Which of the entity panel's tabs is showing. Held here rather than in the panel, which remounts per
  // entity, so an author reviewing every entity's descriptions stays on Descriptions down the list.
  const entityTab = useEditorView('entityTab');
  // Simple mode has no Openings or Placeholders tab. Derived rather than corrected in an effect, which would
  // draw one frame of a strip with nothing selected over an empty body. The choice itself is kept, so
  // returning to Advanced returns to the tab the author left.
  const shownEntityTab: EntityPanelTab = tabTables.entityTabs.some((t) => t.value === entityTab) ? entityTab : 'profile';
  // The item panel's tab, held and derived the same way.
  const itemTab = useEditorView('itemTab');
  const shownItemTab: ItemPanelTab = tabTables.itemTabs.some((t) => t.value === itemTab) ? itemTab : 'profile';
  // The Effect panel's tab, held and derived the same way.
  const effectTab = useEditorView('effectTab');
  const shownEffectTab: EffectPanelTab = tabTables.effectTabs.some((t) => t.value === effectTab) ? effectTab : 'profile';
  // The Skill panel's tab, held and derived the same way.
  const skillTab = useEditorView('skillTab');
  const shownSkillTab: SkillPanelTab = tabTables.skillTabs.some((t) => t.value === skillTab) ? skillTab : 'profile';
  // The location panel's own tabs, held here for the same reason and answered the same way.
  const locationTab = useEditorView('locationTab');
  const shownLocationTab: LocationPanelTab = tabTables.locationTabs.some((t) => t.value === locationTab) ? locationTab : 'details';
  // The stat panel's own tabs, held here for the same reason. Simple mode leaves Details and Appearance.
  const statTab = useEditorView('statTab');
  const shownStatTab: StatPanelTab = tabTables.statTabs.some((t) => t.value === statTab) ? statTab : 'details';
  // The trait panel's own tabs, held here for the same reason. Pins is the only Advanced-only one, so Simple
  // mode keeps a strip of two.
  const traitTab = useEditorView('traitTab');
  const shownTraitTab: TraitPanelTab = tabTables.traitTabs.some((t) => t.value === traitTab) ? traitTab : 'details';
  // The dictionary entry panel's own tabs, held here for the same reason. Matching is Advanced only, so
  // Simple mode leaves one tab and the panel reads that as no strip, as the stat panel does.
  const entryTab = useEditorView('entryTab');
  const shownEntryTab: DictionaryPanelTab = tabTables.entryTabs.some((t) => t.value === entryTab) ? entryTab : 'details';
  // The dictionary book panel's own tabs, held here for the same reason. Placeholders is Advanced only, so
  // Simple mode leaves one tab and no strip.
  const bookTab = useEditorView('bookTab');
  const shownBookTab: DictionaryBookPanelTab = tabTables.bookTabs.some((t) => t.value === bookTab) ? bookTab : 'details';
  const search = useEditorListSearch();
  const { clear: clearSearch } = search;
  // Each tab's collapsed tree groups, kept for the visit.
  const treeCollapse = useEditorTreeCollapse();
  // Each tab keeps its own selection, so leaving a tab and coming back reopens what it showed.
  const selections = useEditorSelections();
  const collapseFor = (tab: RevealTab) => treeCollapse.stateFor(tab);
  const findField = useEditorView('findField');

  // ── History ───────────────────────────────────────────────────────────────
  // The lists are built below and read only after a move's commit.
  const listHoldsRef = useRef<(tab: RevealTab, id: string) => boolean>(() => false);
  const listHolds = useCallback((tab: RevealTab, id: string) => listHoldsRef.current(tab, id), []);
  // A folded Connection row has no field to land on, so a reveal into one, or the tour's example, opens it.
  const setConnectionOpen = useEditorViewSetter('connectionOpen');
  // Before useHistoryReveal: its layout effect navigates, and must read this commit.
  useProvideEditorActions({
    isMobile, touring, isWorldDirty, worldId, getWorldData, placeholderOwners, addEntity, setMode, subTabs: tabTables,
    afterSavesRender: commands.afterSavesRender, promptLeave: commands.promptLeave, onClose,
    editorRoot: editorRootRef, dockedSearch: dockedSearchRef,
  });
  const {
    connectionReveal, clearConnectionReveal, selectionReveal, clearSelectionReveal, fieldReveal, presenceReveal, clearPresenceReveal,
  } = useHistoryReveal({
    onMove: historyMoves.onMove, touring, visibleTabs, holds: listHolds, setActiveTab: showTab, clearSearch, setLocationView,
    showSubTab: actions.showSubTab, navigateToItem, showConnectionRow: setConnectionOpen,
  });
  const { place: historyPlace } = historyMoves;
  // Only the canvas selects several locations; the open one leads. HistoryPlaceRecorder publishes the place,
  // once the sub-tabs are known.
  const canvasPicked = useRef<string[]>([]);
  const publishPlace = useRef(() => {});
  const onCanvasSelection = useCallback((ids: string[]) => {
    canvasPicked.current = ids;
    publishPlace.current();
  }, []);
  // The editor's part of the Surface. Each detail panel and the Bench report their own tabs after these.
  useSurfaceTab('worldEditor', activeTab);
  useSurfaceTab('worldEditorLocations', activeTab === 'locations' ? locationView : null);

  // ── The adapters ──────────────────────────────────────────────────────────
  const selectedEntity = entities.find(e => e.id === selections.entities);
  const selectScript = useCallback((id: string | null) => select('scripts', id), [select]);
  const scriptsAdapter = useWorldScriptsAdapter({ selectedId: selections.scripts ?? null, onSelect: selectScript, collapse: collapseFor('scripts'), active: activeTab === 'scripts' });
  const scriptsParts = useListEditor(scriptsAdapter, { selectedId: selections.scripts ?? null, onSelect: selectScript, search, clearsStale: false });
  const selectMediaItem = useCallback((id: string | null) => select('media', id), [select]);
  const mediaParts = useWorldMediaEditor({
    selectedId: selections.media ?? null, onSelect: selectMediaItem, search, onGoTo: actions.goToMediaParent,
    publishMeter: PUBLISH_METER,
    optimize: { progress: optimizeProgress, onRun: () => { void optimizeImages(); }, blocked: optimizeBlock },
    clearsStale: false,
  });
  // The active tab's List Editor parts, on a tab that runs on it.
  const partsByTab: Partial<Record<string, ListEditorParts>> = {
    media: mediaParts, scripts: scriptsParts,
  };
  const listEditorParts = partsByTab[activeTab] ?? null;
  // What each unsplit tab's adapter answers about its selection, for History and the selection rules.
  const mounted: Partial<Record<RevealTab, MountedTab>> = {
    scripts: scriptsAdapter, media: mediaParts.selection,
  };
  listHoldsRef.current = (tab, id) => tab !== 'overview'
    && TAB_RULES[tab].opens(id, { world: getWorldData(), view: viewStore, mounted: mounted[tab], advanced });
  // What the author sees on the active tab beyond the tab itself, for a new Step's Origin.
  const bookOpen = gameData.dictionaries.some((b) => b.id === selections.dictionary);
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
  const placeId = selections[activeTab as RevealTab] ?? (activeTab === 'openings' && !isMobile ? WORLD_OWNER_KEY : undefined);
  const placeSub = placeSubTab[activeTab];
  const placeView = activeTab === 'locations' ? locationView : undefined;
  // Tabbed panels keep their strip above a body that scrolls itself, so the pane gives them its height.
  // The Overview's right column scrolls inside its own tabs, as a tabbed list panel does.
  const split = splitTab(activeTab);
  const splitId = split ? selections[activeTab as RevealTab] : null;
  // The Tools layout reads the draft; typing in it keeps its id, so it redraws nothing here.
  useStoreSlice(viewStore, 'toolDraft', (held, next) => held?.tool.id === next?.tool.id);
  const splitLayout = splitId ? split?.layout(splitId, gameData, { get: viewStore.get, search, advanced }) : undefined;
  const detailFills = activeTab === 'overview' || !!(splitLayout ?? listEditorParts)?.fills;
  // Whose panel the palette covers: the entity, or what a split tab's layout names.
  const paletteScopeId = activeTab === 'entities' ? selectedEntity?.id : splitLayout?.scopeId;

  // A list that owns its slot (the Locations canvas) opts out of the list pane's scroller and of the
  // click-to-deselect that empties the detail panel.
  const backRef = useRef<(() => void) | undefined>(undefined);
  backRef.current = split ? () => select(activeTab as RevealTab, null) : listEditorParts?.onBack;
  const back = useCallback(() => backRef.current?.(), []);
  const hasList = !!split || !!listEditorParts;
  const showDetail = split ? !!splitLayout?.held : !!listEditorParts?.showDetail;
  const ownsSlot = split ? !!split.ownsSlot?.(locationView) : !!listEditorParts?.ownsSlot;

  const shape = useMemo<TabShape>(() => ({ hasList, showDetail, ownsSlot, back }), [hasList, showDetail, ownsSlot, back]);

  const locationLinks = useMemo<LocationLinks>(
    () => ({ connectionReveal, clearConnectionReveal, selectionReveal, clearSelectionReveal, onCanvasSelection }),
    [connectionReveal, clearConnectionReveal, selectionReveal, clearSelectionReveal, onCanvasSelection],
  );

  const parts: TabParts = {
    list: listEditorParts,
    findField,
    fieldReveal,
    overviewPlace: shownOverviewPlace,
    setOverviewPlace,
  };
  return (
    <TabShapeContext.Provider value={shape}>
    <TabContext.Provider value={parts}>
    <DetailFillsContext.Provider value={detailFills}>
    <PaletteScopeContext.Provider value={paletteScopeId}>
      <LocationLinksContext.Provider value={locationLinks}>
        <EntityPickPart reveal={presenceReveal} onRevealTaken={clearPresenceReveal}>{children}</EntityPickPart>
      </LocationLinksContext.Provider>
      {downscaleDialog}
      <HistoryPlaceRecorder
        historyPlace={historyPlace}
        publishPlace={publishPlace}
        canvasPicked={canvasPicked}
        tab={activeTab}
        placeId={placeId}
        subTab={placeSub}
        view={placeView}
      />
      <SelectionRun selections={selections} mounted={mounted} />
    </PaletteScopeContext.Provider>
    </DetailFillsContext.Provider>
    </TabContext.Provider>
    </TabShapeContext.Provider>
  );
}
