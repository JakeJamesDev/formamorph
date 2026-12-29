import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameData } from '@/contexts/GameDataContext';
import { useWorldHistoryMoves } from '@/contexts/worldRecorder';
import {
  useEditorListSearch, useEditorSelections, useEditorTreeCollapse, useEditorView, useEditorViewSetter,
} from '@/contexts/editorViewStore';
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
import { editorToolSnapshot } from '@/lib/tools/editorToolSnapshot';
import { mediaHolds } from '@/lib/mediaIndex';
import { resolveOwnerKey, WORLD_OWNER_KEY } from '@/lib/openingsTab';
import { presenceLines } from '@/lib/locationPresenceReasons';
import { APP_VERSION } from '@/lib/version';
import type { World } from '@/types';
import type { RevealTab } from '@/lib/historyReveal';
import { useWorldTraitsAdapter } from '../../managers/useWorldTraitsAdapter';
import { useWorldPlaceholdersAdapter } from '../../managers/useWorldPlaceholdersAdapter';
import { useWorldStatsAdapter } from '../../managers/useWorldStatsAdapter';
import { useWorldScriptsAdapter } from '../../managers/useWorldScriptsAdapter';
import { useWorldToolsAdapter } from '../../managers/useWorldToolsAdapter';
import { useWorldOptionsAdapter } from '../../managers/useWorldOptionsAdapter';
import { useWorldItemsAdapter } from '../../managers/useWorldItemsAdapter';
import { useWorldEffectsAdapter } from '../../managers/useWorldEffectsAdapter';
import { useWorldSkillsAdapter } from '../../managers/useWorldSkillsAdapter';
import { useWorldEntitiesAdapter } from '../../managers/useWorldEntitiesAdapter';
import { useWorldLocationsAdapter } from '../../managers/useWorldLocationsAdapter';
import { useEntityPick } from '../../managers/useEntityPick';
import { useWorldDictionaryAdapter } from '../../managers/useWorldDictionaryAdapter';
import { useWorldMediaEditor } from '../../managers/useWorldMediaEditor';
import type { OptimizeControl } from '../../managers/MediaHeader';
import { PublishMeterPart } from './benchParts';
import { useWorldOpeningsEditor } from '../../managers/useWorldOpeningsEditor';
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
import { TabContext, TabShapeContext, useEditorTabTables, useLinking, type EditorRefs, type TabParts, type TabShape } from './editorParts';

const PUBLISH_METER = <PublishMeterPart />;

/**
 * Runs the unsplit tab adapters, hidden tabs included, and hands the open tab's list and detail to the parts
 * that draw them. It draws its children, not itself.
 */
export function TabHost({ editorRoot: editorRootRef, dockedSearch: dockedSearchRef, onClose, children }: {
  editorRoot: EditorRefs['root'];
  dockedSearch: EditorRefs['dockedSearch'];
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation('editor');
  const {
    updateWorldOverview, worldId, getWorldData, locations, connections, entities, entityGroups, addEntity,
    setEntities, setLocations, setDictionaries, setItems, setBodies, placeholderOwners, isWorldDirty, supporterCopy,
  } = useGameData();
  const actions = useEditorActions();
  const commands = useEditorCommands();
  const linking = useLinking();
  const historyMoves = useWorldHistoryMoves();
  const { setMode } = useEditorMode();
  const isMobile = useIsMobile();
  const touring = useTouring(worldId);
  const tabTables = useEditorTabTables();
  const { visibleTabs } = tabTables;
  const { select, showTab, navigateToItem } = actions;
  // A World Tool's Try It reads the world as the editor holds it, unsaved edits included.
  const editorToolWorld = useCallback(() => editorToolSnapshot(getWorldData()), [getWorldData]);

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
  const setPlaceholderTab = useEditorViewSetter('placeholderTab');
  const shownPlaceholderTab: PlaceholderPanelTab = tabTables.placeholderTabs.some((t) => t.value === placeholderTab) ? placeholderTab : 'details';
  // Which of the entity panel's tabs is showing. Held here rather than in the panel, which remounts per
  // entity, so an author reviewing every entity's descriptions stays on Descriptions down the list.
  const entityTab = useEditorView('entityTab');
  const setEntityTab = useEditorViewSetter('entityTab');
  // Simple mode has no Openings or Placeholders tab. Derived rather than corrected in an effect, which would
  // draw one frame of a strip with nothing selected over an empty body. The choice itself is kept, so
  // returning to Advanced returns to the tab the author left.
  const shownEntityTab: EntityPanelTab = tabTables.entityTabs.some((t) => t.value === entityTab) ? entityTab : 'profile';
  // The entity Traits tab's open trait, held here for the same reason. Never reset here: the tab's editor
  // clears a selection the shown entity doesn't hold, and a tab switch away and back keeps it.
  const entityTraitId = useEditorView('entityTraitId');
  const setEntityTraitId = useEditorViewSetter('entityTraitId');
  // The entity Stats tab's open stat, held and cleared the same way.
  const entityStatId = useEditorView('entityStatId');
  const setEntityStatId = useEditorViewSetter('entityStatId');
  // The entity and book panels' open placeholder rows, one per panel, held and cleared the same way.
  const entityPlaceholderId = useEditorView('entityPlaceholderId');
  const setEntityPlaceholderId = useEditorViewSetter('entityPlaceholderId');
  const bookPlaceholderId = useEditorView('bookPlaceholderId');
  const setBookPlaceholderId = useEditorViewSetter('bookPlaceholderId');
  // The item panel's tab and open placeholder, held and derived as the entity panel's are.
  const itemTab = useEditorView('itemTab');
  const setItemTab = useEditorViewSetter('itemTab');
  const shownItemTab: ItemPanelTab = tabTables.itemTabs.some((t) => t.value === itemTab) ? itemTab : 'profile';
  const itemPlaceholderId = useEditorView('itemPlaceholderId');
  const setItemPlaceholderId = useEditorViewSetter('itemPlaceholderId');
  // The Effect panel's tab, held and derived the same way.
  const effectTab = useEditorView('effectTab');
  const setEffectTab = useEditorViewSetter('effectTab');
  const shownEffectTab: EffectPanelTab = tabTables.effectTabs.some((t) => t.value === effectTab) ? effectTab : 'profile';
  // The Skill panel's tab, held and derived the same way.
  const skillTab = useEditorView('skillTab');
  const setSkillTab = useEditorViewSetter('skillTab');
  const shownSkillTab: SkillPanelTab = tabTables.skillTabs.some((t) => t.value === skillTab) ? skillTab : 'profile';
  // The location panel's own tabs, held here for the same reason and answered the same way.
  const locationTab = useEditorView('locationTab');
  const setLocationTab = useEditorViewSetter('locationTab');
  const shownLocationTab: LocationPanelTab = tabTables.locationTabs.some((t) => t.value === locationTab) ? locationTab : 'details';
  // The stat panel's own tabs, held here for the same reason. Simple mode leaves Details and Appearance.
  const statTab = useEditorView('statTab');
  const setStatTab = useEditorViewSetter('statTab');
  const shownStatTab: StatPanelTab = tabTables.statTabs.some((t) => t.value === statTab) ? statTab : 'details';
  // The trait panel's own tabs, held here for the same reason. Pins is the only Advanced-only one, so Simple
  // mode keeps a strip of two.
  const traitTab = useEditorView('traitTab');
  const setTraitTab = useEditorViewSetter('traitTab');
  const shownTraitTab: TraitPanelTab = tabTables.traitTabs.some((t) => t.value === traitTab) ? traitTab : 'details';
  // The dictionary entry panel's own tabs, held here for the same reason. Matching is Advanced only, so
  // Simple mode leaves one tab and the panel reads that as no strip, as the stat panel does.
  const entryTab = useEditorView('entryTab');
  const setEntryTab = useEditorViewSetter('entryTab');
  const shownEntryTab: DictionaryPanelTab = tabTables.entryTabs.some((t) => t.value === entryTab) ? entryTab : 'details';
  // The dictionary book panel's own tabs, held here for the same reason. Placeholders is Advanced only, so
  // Simple mode leaves one tab and no strip.
  const bookTab = useEditorView('bookTab');
  const setBookTab = useEditorViewSetter('bookTab');
  const shownBookTab: DictionaryBookPanelTab = tabTables.bookTabs.some((t) => t.value === bookTab) ? bookTab : 'details';
  const search = useEditorListSearch();
  const { clear: clearSearch } = search;
  // Each tab's collapsed tree groups, kept for the visit.
  const treeCollapse = useEditorTreeCollapse();
  // Each tab keeps its own selection, so leaving a tab and coming back reopens what it showed.
  const selections = useEditorSelections();
  const collapseFor = (tab: RevealTab) => treeCollapse.stateFor(tab);
  const findField = useEditorView('findField');
  const setOpenDialog = useEditorViewSetter('openDialog');

  // ── History ───────────────────────────────────────────────────────────────
  // The lists are built below and read only after a move's commit.
  const listHoldsRef = useRef<(tab: RevealTab, id: string) => boolean>(() => false);
  const listHolds = useCallback((tab: RevealTab, id: string) => listHoldsRef.current(tab, id), []);
  // A folded Connection row has no field to land on, so a reveal into one, or the tour's example, opens it.
  const connectionOpen = useEditorView('connectionOpen');
  const setConnectionOpen = useEditorViewSetter('connectionOpen');
  const clearConnectionOpen = useCallback(() => setConnectionOpen(null), [setConnectionOpen]);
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
  const selectedEntityGroup = entityGroups.find(g => g.id === selections.entities);
  // The Traits tab runs on the List Editor; the host lays out its parts.
  const selectTrait = useCallback((id: string | null) => select('traits', id), [select]);
  const openEffectsTab = useCallback(() => showTab('effects'), [showTab]);
  const openSkillsTab = useCallback(() => showTab('skills'), [showTab]);
  const { adapter: traitsAdapter, dialog: removeWorldTraitDialog } = useWorldTraitsAdapter({
    selectedId: selections.traits ?? null,
    onSelect: selectTrait,
    collapse: collapseFor('traits'),
    navigate: navigateToItem,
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
      ? navigateToItem('dictionary', owner.id)
      : navigateToItem(owner.kind === 'entity' ? 'entities' : 'items', owner.id, 'placeholders')),
  });
  // A panel copy's Edit Blueprint: the blueprint opens on this tab, and the panel keeps its own row.
  const openWorldPlaceholder = useCallback((id: string) => navigateToItem('placeholders', id), [navigateToItem]);
  const placeholdersParts = useListEditor(placeholdersEditor.adapter, {
    selectedId: selections.placeholders ?? null, onSelect: selectPlaceholder, search,
  });
  const selectStat = useCallback((id: string | null) => select('stats', id), [select]);
  const { adapter: statsAdapter, dialog: removeWorldStatDialog } = useWorldStatsAdapter({
    selectedId: selections.stats ?? null, onSelect: selectStat, collapse: collapseFor('stats'), navigate: navigateToItem, search, tab: shownStatTab,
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
    library: { onAddFromLibrary: () => setOpenDialog('addEntity'), onImport: () => linking.openImportFile('entity') },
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
  const showLocationCanvas = useCallback(() => setLocationView('canvas'), [setLocationView]);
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
    onOpenEntityRoutine: (id) => navigateToItem('entities', id, 'presence'),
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
    library: { onAddFromLibrary: () => setOpenDialog('addDictionary'), onImport: () => linking.openImportFile('dictionary') },
    pendingLinks: linking.pendingLinks,
  });
  const dictionaryParts = useListEditor(dictionaryEditor.adapter, {
    selectedId: selections.dictionary ?? null, onSelect: selectDictionaryItem, search,
  });
  const selectMediaItem = useCallback((id: string | null) => select('media', id), [select]);
  const mediaParts = useWorldMediaEditor({
    selectedId: selections.media ?? null, onSelect: selectMediaItem, search, onGoTo: actions.goToMediaParent,
    publishMeter: PUBLISH_METER,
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
    onOpenEntity: (id) => navigateToItem('entities', id, 'openings'),
    onOpenLocation: (id) => { navigateToItem('locations', id); setLocationTab('openings'); },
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
  const placeId = selections[activeTab as RevealTab] ?? (activeTab === 'openings' && !isMobile ? WORLD_OWNER_KEY : undefined);
  const placeSub = placeSubTab[activeTab];
  const placeView = activeTab === 'locations' ? locationView : undefined;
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
  const listRef = useRef(listEditorParts);
  listRef.current = listEditorParts;
  const back = useCallback(() => listRef.current?.onBack(), []);
  const hasList = !!listEditorParts;
  const showDetail = !!listEditorParts?.showDetail;
  const ownsSlot = !!listEditorParts?.ownsSlot;

  const shape = useMemo<TabShape>(() => ({ hasList, showDetail, ownsSlot, paletteScopeId, back }), [hasList, showDetail, ownsSlot, paletteScopeId, back]);

  const parts: TabParts = {
    list: listEditorParts,
    dialogs: (
      <>
        {removeWorldTraitDialog}
        {removeWorldStatDialog}
        {removeItemDialog}
        {placeholdersEditor.dialog}
        {entitiesEditor.dialog}
        {dictionaryEditor.dialog}
      </>
    ),
    detailFills,
    selectedLinkable,
    hasSelectedContent,
    findField,
    fieldReveal,
    overviewPlace: shownOverviewPlace,
    setOverviewPlace,
  };
  return (
    <TabShapeContext.Provider value={shape}>
    <TabContext.Provider value={parts}>
      {children}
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
    </TabContext.Provider>
    </TabShapeContext.Provider>
  );
}
