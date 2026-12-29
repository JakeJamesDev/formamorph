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

/** What the World Editor remembers but never saves. */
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
};

export type EditorViewStore = SliceStore<EditorViewState>;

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
  });
}
