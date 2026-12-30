import { createContext, useContext, useMemo, type MutableRefObject, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { useLibraryLinking } from '@/lib/useLibraryLinking';
import type { FieldReveal } from '../useHistoryReveal';
import { useEditorMode } from '@/lib/editorMode';
import { useEditorView } from '@/contexts/editorViewStore';
import { useEditorCommands } from '@/contexts/editorCommandsHost';
import type { TutorialNav } from '@/lib/tutorials';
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

export type LinkingHandle = ReturnType<typeof useLibraryLinking>;

/** The open tab's layout facts. Renewed only when one changes, so a selection alone redraws no holder of it. */
export interface TabShape {
  hasList: boolean;
  showDetail: boolean;
  ownsSlot: boolean;
  /** Pops the open list's detail. */
  back: () => void;
}

/** The refs the shell creates and the parts share. Stable for the editor's life. */
export interface EditorRefs {
  root: MutableRefObject<HTMLDivElement | null>;
  dockedSearch: MutableRefObject<HTMLDivElement | null>;
}

export const LinkingContext = createContext<Pick<LinkingHandle, 'controlFor' | 'openImportFile' | 'clearPendingLinks' | 'pendingLinks'> | null>(null);
/** The links' own dialogs, apart so an open one redraws no tab. */
export const LinkingDialogsContext = createContext<ReactNode>(null);
/** The links' add call alone, stable for the editor's life, for the closed Add From Library dialogs. */
export const BeginAddContext = createContext<LinkingHandle['beginAdd'] | null>(null);
/** The field a History move asks the Overview panel to flash. */
export const FieldRevealContext = createContext<FieldReveal | null>(null);
export const TabShapeContext = createContext<TabShape | null>(null);
/** The held selection's panel fills the pane, so it takes a flex column instead of a scroll. */
export const DetailFillsContext = createContext(false);
/** Whose scoped placeholders the palette leads with. */
export const PaletteScopeContext = createContext<string | undefined>(undefined);

const required = <T,>(value: T | null): T => {
  if (value === null) throw new Error('A World Editor part is drawn outside its provider');
  return value;
};

export const useLinking = () => required(useContext(LinkingContext));
export const useBeginAdd = () => required(useContext(BeginAddContext));

export const useTabShape = () => required(useContext(TabShapeContext));

/** The panel tab to show: the kept one, or `fallback` while the editor mode hides it. */
export const shownSubTab = <T extends string>(tabs: readonly { value: string }[], kept: T, fallback: T): T =>
  (tabs.some((tab) => tab.value === kept) ? kept : fallback);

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

/** The first-visit note's controls, over the values its run publishes. */
export function useTutorialNav(): TutorialNav {
  const step = useEditorView('tutorialStep');
  const total = useEditorView('tutorialTotal');
  const { nextTutorial, prevTutorial } = useEditorCommands();
  return { step, total, next: nextTutorial, prev: prevTutorial };
}
