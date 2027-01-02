import { createSliceStore, type SliceStore } from '@/lib/sliceStore';
import { UNFITTED, type TreeKeyState } from '@/components/treeCollapse';
import type { RevealTab } from '@/lib/historyReveal';
import type { FocusFieldHint } from '@/types';
import { WORLD_EDITOR_TABS } from '@/views/worldEditorTabs';
import { DEFAULT_OVERVIEW_PLACE, type OverviewPlace } from '@/views/overviewPanelTabs';
import type { LocationView } from '@/views/locationViews';
import type { PlaceholderPanelTab } from '@/views/placeholderPanelTabs';
import type { EntityPanelTab } from '@/views/entityPanelTabs';
import type { ItemPanelTab } from '@/views/itemPanelTabs';
import type { EffectPanelTab } from '@/views/effectPanelTabs';
import type { SkillPanelTab } from '@/views/skillPanelTabs';
import type { LocationPanelTab } from '@/views/locationPanelTabs';
import type { StatPanelTab } from '@/views/statPanelTabs';
import type { TraitPanelTab } from '@/views/traitPanelTabs';
import type { DictionaryPanelTab } from '@/views/dictionaryPanelTabs';
import type { DictionaryBookPanelTab } from '@/views/dictionaryBookPanelTabs';
import type { ConnectionOpen } from '@/managers/LocationConnections';
import type { SaveStatus } from '@/components/editor/useSaveStatus';
import type { BenchPopoverProps, TestBenchProps } from '@/lib/testBench/benchProps';
import type { OpeningPickHandle } from '@/lib/testBench/useOpeningPick';
import type { MissingSource } from '@/lib/sourceChecks';
import type { TourStep } from '@/lib/authoringTour/steps';
import type { TutorialEntry } from '@/lib/tutorials';
import type { OpeningsSearchFolds } from '@/lib/openingsTab';
import type { WorldToolDraft } from '@/lib/tools/worldToolDraft';
import { editorPrefs, readPref, type ScriptsView } from '@/lib/editorViewPrefs';
import type { MediaFilter, MediaGrouping } from '@/lib/mediaIndex';
import type { MediaEmptyFrame } from '@/lib/mediaSelection';
import type { ScriptRefusal } from '@/lib/worldScripts';

// Object keys, so a RevealTab without one fails to type.
const TABS: Record<RevealTab, true> = {
  overview: true, openings: true, media: true, entities: true, locations: true, items: true, traits: true, stats: true,
  effects: true, skills: true, dictionary: true, placeholders: true, scripts: true, tools: true, options: true,
};

/** Every tab that keeps a selection and tree folds of its own. */
export const EDITOR_VIEW_TABS = Object.keys(TABS) as readonly RevealTab[];

/** The key of one tab's value among those the editor keeps per tab. */
export const perTabKey = <Prefix extends 'selection' | 'folds'>(prefix: Prefix, tab: RevealTab) =>
  [prefix, tab].join(':') as `${Prefix}:${RevealTab}`;

type PerTab<Prefix extends string, T> = { [K in RevealTab as `${Prefix}:${K}`]: T };

/** What the World Editor remembers. The world never holds these values; the device keeps the `editorPrefs` ones. */
export type EditorViewState = PerTab<'selection', string | null> & PerTab<'folds', TreeKeyState> & {
  activeTab: string;
  locationView: LocationView;
  overviewPlace: OverviewPlace;
  placeholderTab: PlaceholderPanelTab;
  entityTab: EntityPanelTab;
  itemTab: ItemPanelTab;
  effectTab: EffectPanelTab;
  skillTab: SkillPanelTab;
  locationTab: LocationPanelTab;
  statTab: StatPanelTab;
  traitTab: TraitPanelTab;
  entryTab: DictionaryPanelTab;
  bookTab: DictionaryBookPanelTab;
  /** The open rows inside the entity, item and book panels. */
  entityTraitId: string | null;
  entityStatId: string | null;
  entityPlaceholderId: string | null;
  itemPlaceholderId: string | null;
  bookPlaceholderId: string | null;
  listFilter: string;
  /** The Tools tab's unsaved Tool. */
  toolDraft: WorldToolDraft | null;
  /** The Openings tab's folds during a search. */
  openingsSearchFolds: OpeningsSearchFolds;
  mediaFilter: MediaFilter;
  mediaEmptyFrame: MediaEmptyFrame | null;
  mediaGrouping: MediaGrouping;
  mediaLargestFirst: boolean;
  optimizeProgress: OptimizeProgress;
  scriptsView: ScriptsView;
  /** Why the last script drop was refused. */
  scriptRefused: ScriptRefusal | null;
  /** The added script whose box takes the focus. */
  scriptFocus: string | null;
  /** The script selection the Scripts view last followed. */
  scriptShown: string | null;
  /** Mobile's floating find bar, and whether it opens with the replace row. */
  findOpen: boolean;
  findWithReplace: boolean;
  /** Desktop's docked field: each new value focuses it; expanded shows the full bar. */
  dockedFocusSignal: number;
  dockedExpanded: boolean;
  /** The field a jump asks a panel to show, and the Connection row one asks it to open. */
  findField: FocusFieldHint | null;
  connectionOpen: ConnectionOpen | null;
  openDialog: 'addEntity' | 'addDictionary' | null;
  /** The picker reopens on the picks already made. */
  resumePicker: boolean;
  /** What the Save face shows. */
  saveStatus: SaveStatus;
  /** An autosave wrote the open world during this visit. */
  autoSaved: boolean;
  /** The Authoring Tour runs on the open world. */
  touring: boolean;
  /** The full Test Bench panel shows, and where it sits on desktop. */
  benchOpen: boolean;
  benchDocked: boolean;
  benchEmbedded: boolean;
  /** The flask: pressed, its two totals, and a failed rule pass. */
  benchActive: boolean;
  benchCount: number;
  benchNewCount: number;
  benchFailed: boolean;
  /** The findings and their actions, as the popover and panel draw them. Held while neither shows. */
  benchIssues: TestBenchProps['issues'] | null;
  /** The popover's own list, so the flask does not redraw for the panel's. */
  benchPopoverIssues: TestBenchProps['issues'] | null;
  benchPopover: Omit<BenchPopoverProps, 'issues'> | null;
  benchPanel: Omit<TestBenchProps, 'issues'> | null;
  /** The copy waiting on a Replace From Library pick. */
  benchReplace: MissingSource | null;
  openingPick: OpeningPickHandle | null;
  /** The world's measured publish size, or null until the first measure. */
  publishBytes: number | null;
  /** The tour's current step, or null while it does not run, and what its controls show. */
  tourStep: TourStep | null;
  tourStepNumber: number;
  tourComplete: boolean;
  tourCanUseExample: boolean;
  tourCanPlay: boolean;
  tourSaving: boolean;
  tourSaveNote: boolean;
  tourWorldId: string | null;
  tourTestLine: string | null;
  tourEffectShown: boolean;
  /** The tour offer waits on the open world. */
  tourOffer: boolean;
  /** The editor's first-visit note on screen, and its place in its run. */
  tutorial: TutorialEntry | null;
  tutorialStep: number;
  tutorialTotal: number;
};

export type EditorViewStore = SliceStore<EditorViewState>;

/** The Optimize Images run: null while idle, 'scanning' while it measures for the choice, then the encode count. */
export type OptimizeProgress = { done: number; total: number } | 'scanning' | null;

const perTab = <Prefix extends 'selection' | 'folds', T>(prefix: Prefix, value: T) =>
  Object.fromEntries(EDITOR_VIEW_TABS.map((tab) => [perTabKey(prefix, tab), value])) as PerTab<Prefix, T>;

/** One store for one mounted editor. */
export function createEditorViewStore(initialTab: string = WORLD_EDITOR_TABS[0].value): EditorViewStore {
  return createSliceStore<EditorViewState>({
    ...perTab('selection', null as string | null),
    ...perTab('folds', UNFITTED),
    activeTab: initialTab,
    locationView: 'list',
    overviewPlace: DEFAULT_OVERVIEW_PLACE,
    placeholderTab: 'details',
    entityTab: 'profile',
    itemTab: 'profile',
    effectTab: 'profile',
    skillTab: 'profile',
    locationTab: 'details',
    statTab: 'details',
    traitTab: 'details',
    entryTab: 'details',
    bookTab: 'details',
    entityTraitId: null,
    entityStatId: null,
    entityPlaceholderId: null,
    itemPlaceholderId: null,
    bookPlaceholderId: null,
    listFilter: '',
    toolDraft: null,
    openingsSearchFolds: { query: '', collapsed: new Set<string>() },
    mediaFilter: 'all',
    mediaEmptyFrame: null,
    mediaGrouping: readPref(editorPrefs.mediaGrouping),
    mediaLargestFirst: readPref(editorPrefs.mediaLargestFirst),
    optimizeProgress: null,
    scriptsView: readPref(editorPrefs.scriptsView),
    scriptRefused: null,
    scriptFocus: null,
    scriptShown: null,
    findOpen: false,
    findWithReplace: false,
    dockedFocusSignal: 0,
    dockedExpanded: false,
    findField: null,
    connectionOpen: null,
    openDialog: null,
    resumePicker: false,
    saveStatus: 'clean',
    autoSaved: false,
    touring: false,
    benchOpen: false,
    benchDocked: false,
    benchEmbedded: false,
    benchActive: false,
    benchCount: 0,
    benchNewCount: 0,
    benchFailed: false,
    benchIssues: null,
    benchPopoverIssues: null,
    benchPopover: null,
    benchPanel: null,
    benchReplace: null,
    openingPick: null,
    publishBytes: null,
    tourStep: null,
    tourStepNumber: 1,
    tourComplete: false,
    tourCanUseExample: false,
    tourCanPlay: false,
    tourSaving: false,
    tourSaveNote: false,
    tourWorldId: null,
    tourTestLine: null,
    tourEffectShown: false,
    tourOffer: false,
    tutorial: null,
    tutorialStep: 1,
    tutorialTotal: 0,
  });
}
