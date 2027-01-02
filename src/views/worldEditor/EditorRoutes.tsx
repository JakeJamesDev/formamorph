import { memo, useCallback, useEffect } from 'react';
import { useAuthoredWorldStore, useDerivedWorld, useReadWorld } from '@/contexts/authoredWorldStore';
import { useWorldHistoryMoves } from '@/contexts/worldRecorder';
import { useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useHistoryChords } from '@/components/editor/useHistoryChords';
import { useDevRoute } from '@/lib/devRouter';
import { useRouteLanding } from '@/lib/surface/useLanding';
import { useRequestKey } from '@/lib/surface/useRequestKey';
import { useTouring } from '@/lib/authoringTour/progress';
import { useHelpWorldSource, useWorldIndexWarmup } from '@/lib/formaquestion/helpWorld';
import { editorToolSnapshot } from '@/lib/tools/editorToolSnapshot';
import type { RevealTab } from '@/lib/historyReveal';
import { CURRENCIES_ID, EQUIPMENT_ID } from '../../managers/useWorldItemsAdapter';
import { ITEM_PANEL_TABS, type ItemPanelTab } from '../itemPanelTabs';
import { EFFECT_PANEL_TABS, type EffectPanelTab } from '../effectPanelTabs';
import { SKILL_PANEL_TABS, type SkillPanelTab } from '../skillPanelTabs';
import { LOCATION_VIEWS, type LocationView } from '../locationViews';
import { OVERVIEW_PANEL_TABS, WORLD_ANATOMY_ROUTES, type OverviewPanelTab } from '../overviewPanelTabs';
import { ENTITY_PANEL_TABS, type EntityPanelTab } from '../entityPanelTabs';
import { LOCATION_PANEL_TABS, type LocationPanelTab } from '../locationPanelTabs';
import { STAT_PANEL_TABS, type StatPanelTab } from '../statPanelTabs';
import { TRAIT_PANEL_TABS, type TraitPanelTab } from '../traitPanelTabs';
import { DICTIONARY_PANEL_TABS, type DictionaryPanelTab } from '../dictionaryPanelTabs';
import { DICTIONARY_BOOK_PANEL_TABS, type DictionaryBookPanelTab } from '../dictionaryBookPanelTabs';
import { useEditorTabTables, type EditorRefs } from './editorParts';

export interface EditorRoutesProps {
  /** A tab an outside request selects. */
  initialTab?: string;
  /** An Overview right-column tab an outside request selects. */
  initialOverviewTab?: string;
  /** The route text of the control a Take Me There request opens. */
  initialTarget?: string;
  requestKey?: string;
  editorRoot: EditorRefs['root'];
}

/** What steers the editor from outside its own controls: requests, the dev-router, shortcuts and History. */
export function EditorRoutesBody({ initialTab, initialOverviewTab, initialTarget, requestKey: landingKey, editorRoot }: EditorRoutesProps) {
  const worldId = useDerivedWorld('worldId');
  const supporterCopy = useDerivedWorld('supporterCopy');
  const readWorld = useReadWorld();
  const store = useAuthoredWorldStore();
  const actions = useEditorActions();
  const { select, showTab, openFind, openWorldSource, addEntityDraft } = actions;
  const requestKey = useRequestKey(landingKey);
  const tabTables = useEditorTabTables();
  const { visibleTabs, entryTabs, bookTabs } = tabTables;
  const activeTab = useEditorView('activeTab');
  const setActiveTab = useEditorViewSetter('activeTab');
  const setLocationView = useEditorViewSetter('locationView');
  const setOverviewPlace = useEditorViewSetter('overviewPlace');
  const setEntityTab = useEditorViewSetter('entityTab');
  const setItemTab = useEditorViewSetter('itemTab');
  const setSkillTab = useEditorViewSetter('skillTab');
  const setEffectTab = useEditorViewSetter('effectTab');
  const setLocationTab = useEditorViewSetter('locationTab');
  const setStatTab = useEditorViewSetter('statTab');
  const setTraitTab = useEditorViewSetter('traitTab');
  const setEntryTab = useEditorViewSetter('entryTab');
  const setBookTab = useEditorViewSetter('bookTab');
  const setDockedExpanded = useEditorViewSetter('dockedExpanded');

  useEffect(() => { if (initialTab) showTab(initialTab as RevealTab); }, [initialTab, requestKey, showTab]);
  // The Bench's drawer on mobile and its popover sit outside the editor's own tree, so the lookup is page-wide.
  const landTarget = useRouteLanding();
  useEffect(() => { if (initialTarget) landTarget(initialTarget); }, [initialTarget, requestKey, landTarget]);
  // Switching to Simple while standing on a hidden tab would blank the panel with no way back to it.
  useEffect(() => {
    // eslint-disable-next-line i18next/no-literal-string -- a tab id, not text
    if (!visibleTabs.some((t) => t.value === activeTab)) setActiveTab('overview');
  }, [visibleTabs, activeTab, setActiveTab]);
  useEffect(() => {
    if (entryTabs.length === 1) setEntryTab('details');
  }, [entryTabs, setEntryTab]);
  useEffect(() => {
    if (bookTabs.length === 1) setBookTab('details');
  }, [bookTabs, setBookTab]);

  // DEV dev-router: jump to a specific editor tab via `#dev?modal=worldEditor&tab=…`. Tree-shaken in prod.
  const devRoute = useDevRoute();
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.tab) setActiveTab(devRoute.tab);
  }, [devRoute?.tab, setActiveTab]);
  const devSubtab = devRoute?.subtab;
  useEffect(() => {
    if (import.meta.env.DEV && LOCATION_VIEWS.some((v) => v.value === devSubtab)) {
      setLocationView(devSubtab as LocationView);
    }
  }, [devSubtab, setLocationView]);
  // The same `subtab=…` slot over the Entities tab, where it names one of the entity panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && ENTITY_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setEntityTab(devSubtab as EntityPanelTab);
    }
  }, [devSubtab, setEntityTab]);
  // And over the Items tab, where it names one of the item panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && ITEM_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setItemTab(devSubtab as ItemPanelTab);
    }
  }, [devSubtab, setItemTab]);
  // And over the Skills tab, where it names one of the Skill panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && SKILL_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setSkillTab(devSubtab as SkillPanelTab);
    }
  }, [devSubtab, requestKey, setSkillTab]);
  // And over the Effects tab, where it names one of the Effect panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && EFFECT_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setEffectTab(devSubtab as EffectPanelTab);
    }
  }, [devSubtab, setEffectTab]);
  // And over the Locations tab, where the slot already names a view. The two value sets are disjoint, so
  // one `subtab=…` reaches both the List/Canvas switch and the detail panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && LOCATION_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setLocationTab(devSubtab as LocationPanelTab);
    }
  }, [devSubtab, setLocationTab]);
  // And over the Overview tab, where the slot names one of the right column's tabs.
  useEffect(() => {
    if (import.meta.env.DEV && OVERVIEW_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setOverviewPlace((held) => ({ ...held, tab: devSubtab as OverviewPanelTab }));
    }
    const anatomy = import.meta.env.DEV && devSubtab ? WORLD_ANATOMY_ROUTES[devSubtab] : undefined;
    // eslint-disable-next-line no-restricted-syntax -- a tab id, not text
    if (anatomy) setOverviewPlace({ tab: 'prompts', kind: anatomy });
  }, [devSubtab, setOverviewPlace]);
  // A Take Me There request that names a right-column tab.
  useEffect(() => {
    const tab = OVERVIEW_PANEL_TABS.find((t) => t.value === initialOverviewTab)?.value;
    if (tab) setOverviewPlace((held) => ({ ...held, tab }));
  }, [initialOverviewTab, requestKey, setOverviewPlace]);
  // And over the Stats tab, where the slot names one of the stat panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && STAT_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setStatTab(devSubtab as StatPanelTab);
    }
  }, [devSubtab, setStatTab]);
  // And over the Traits tab, where the slot names one of the trait panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && TRAIT_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setTraitTab(devSubtab as TraitPanelTab);
    }
  }, [devSubtab, setTraitTab]);
  // And over the Dictionary tab, where the slot names one of the entry panel's own tabs.
  useEffect(() => {
    if (import.meta.env.DEV && DICTIONARY_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setEntryTab(devSubtab as DictionaryPanelTab);
    }
  }, [devSubtab, setEntryTab]);
  // And over the book panel, which shares the Dictionary tab's slot. Only one of the two panels shows at a
  // time, so `details` reaching both is the same request to each.
  useEffect(() => {
    if (import.meta.env.DEV && DICTIONARY_BOOK_PANEL_TABS.some((t) => t.value === devSubtab)) {
      setBookTab(devSubtab as DictionaryBookPanelTab);
    }
  }, [devSubtab, setBookTab]);
  // And over the Items tab, where `equipment` and `currencies` open their pinned entries.
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.tab === 'items' && (devSubtab === EQUIPMENT_ID || devSubtab === CURRENCIES_ID)) select('items', devSubtab);
  }, [devRoute?.tab, devSubtab, select]);
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.find === 'expanded') setDockedExpanded(true);
  }, [devRoute?.find, setDockedExpanded]);

  // ── Find & replace ────────────────────────────────────────────────────────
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

  // ── Formaquestion ─────────────────────────────────────────────────────────
  // It reads the world as the editor holds it, unsaved edits included.
  const editorToolWorld = useCallback(() => editorToolSnapshot(readWorld()), [readWorld]);
  useWorldIndexWarmup(readWorld, { subscribe: store.subscribe });
  useHelpWorldSource(editorToolWorld, readWorld, { lean: 'editor', world: readWorld, open: openWorldSource, addEntity: addEntityDraft, supporterCopy: () => supporterCopy });

  // ── History ───────────────────────────────────────────────────────────────
  const historyMoves = useWorldHistoryMoves();
  // The stack belongs to one visit: either host closes the editor by unmounting it.
  const clearHistory = historyMoves.clear;
  useEffect(() => clearHistory, [clearHistory]);
  const touring = useTouring(worldId);
  // The in-game host's dialog is the editor's own.
  useHistoryChords(historyMoves, editorRoot, { hostDialog: 'worldEditor', paused: touring });
  return null;
}
export const EditorRoutes = memo(EditorRoutesBody);
