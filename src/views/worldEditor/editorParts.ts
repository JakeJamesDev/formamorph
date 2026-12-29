import { createContext, useContext, useMemo, type MutableRefObject, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { useTestBench } from '@/lib/testBench/useTestBench';
import type { useLibraryLinking } from '@/lib/useLibraryLinking';
import type { useAuthoringTour } from '@/lib/authoringTour/useAuthoringTour';
import type { TutorialEntry, TutorialNav } from '@/lib/tutorials';
import type { ListEditorParts } from '@/components/listEditorHooks';
import type { FieldReveal } from '../useHistoryReveal';
import type { OverviewPlace } from '../overviewPanelTabs';
import type { Dictionary, Entity, FocusFieldHint } from '@/types';
import { useEditorMode } from '@/lib/editorMode';
import { editorTabGroupsFor, editorTabsFor } from '../worldEditorTabs';
import { overviewPanelTabsFor } from '../overviewPanelTabs';
import { placeholderPanelTabsFor } from '../placeholderPanelTabs';
import { entityPanelTabsFor } from '../entityPanelTabs';
import { itemPanelTabsFor } from '../itemPanelTabs';
import { effectPanelTabsFor } from '../effectPanelTabs';
import { skillPanelTabsFor } from '../skillPanelTabs';
import { locationPanelTabsFor } from '../locationPanelTabs';
import { statPanelTabsFor } from '../statPanelTabs';
import { traitPanelTabsFor } from '../traitPanelTabs';
import { dictionaryPanelTabsFor } from '../dictionaryPanelTabs';
import { dictionaryBookPanelTabsFor } from '../dictionaryBookPanelTabs';

/** The values the editor's parts hand to each other, and the tab tables they share. */

export type BenchHandle = ReturnType<typeof useTestBench>;
export type LinkingHandle = ReturnType<typeof useLibraryLinking>;
export type TourHandle = ReturnType<typeof useAuthoringTour>;

export interface TourParts {
  tour: TourHandle;
  worldId: string | null;
  testLineEdit: string | null;
  onTestLineEdit: (text: string) => void;
  /** Mobile's In Game sheet. */
  effectShown: boolean;
  openEffect: () => void;
  closeEffect: () => void;
  offerPending: boolean;
  tutorial: TutorialEntry | null;
  tutorialNav: TutorialNav;
  dismissModeNote: () => void;
  takeOffer: () => void;
}

export interface TabParts {
  list: ListEditorParts | null;
  /** The unsplit adapters' confirm dialogs, drawn with the list. */
  dialogs: ReactNode;
  detailFills: boolean;
  selectedLinkable: Entity | Dictionary | null | undefined;
  hasSelectedContent: boolean;
  findField: FocusFieldHint | null;
  fieldReveal: FieldReveal | null;
  overviewPlace: OverviewPlace;
  setOverviewPlace: (place: OverviewPlace | ((held: OverviewPlace) => OverviewPlace)) => void;
}

/** The open tab's layout facts. Renewed only when one changes, so a selection alone redraws no holder of it. */
export interface TabShape {
  hasList: boolean;
  showDetail: boolean;
  ownsSlot: boolean;
  /** Whose scoped placeholders the palette leads with. */
  paletteScopeId: string | undefined;
  /** Pops the open list's detail. */
  back: () => void;
}

/** The refs the shell creates and the parts share. Stable for the editor's life. */
export interface EditorRefs {
  root: MutableRefObject<HTMLDivElement | null>;
  dockedSearch: MutableRefObject<HTMLDivElement | null>;
}

export const BenchContext = createContext<BenchHandle | null>(null);
export const LinkingContext = createContext<LinkingHandle | null>(null);
/** The links' add call alone, stable for the editor's life, for the closed Add From Library dialogs. */
export const BeginAddContext = createContext<LinkingHandle['beginAdd'] | null>(null);
export const TourContext = createContext<TourParts | null>(null);
export const TabContext = createContext<TabParts | null>(null);
export const TabShapeContext = createContext<TabShape | null>(null);

const required = <T,>(value: T | null): T => {
  if (value === null) throw new Error('A World Editor part is drawn outside its provider');
  return value;
};

export const useBench = () => required(useContext(BenchContext));
export const useLinking = () => required(useContext(LinkingContext));
export const useBeginAdd = () => required(useContext(BeginAddContext));
export const useTourParts = () => required(useContext(TourContext));
export const useTabParts = () => required(useContext(TabContext));

export const useTabShape = () => required(useContext(TabShapeContext));

/** The tab tables hold catalog names, so they follow the UI Language as well as the mode. */
export function useEditorTabTables() {
  const { i18n: { language } } = useTranslation('editor');
  const { advanced } = useEditorMode();
  return useMemo(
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
}
