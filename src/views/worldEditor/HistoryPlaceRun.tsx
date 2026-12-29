import { memo, type MutableRefObject } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useWorldHistoryMoves } from '@/contexts/worldRecorder';
import { useEditorSelections, useEditorView } from '@/contexts/editorViewStore';
import { useIsMobile } from '@/lib/useIsMobile';
import { WORLD_OWNER_KEY } from '@/lib/openingsTab';
import type { RevealTab } from '@/lib/historyReveal';
import { HistoryPlaceRecorder } from '../HistoryPlaceRecorder';
import { overviewOriginValue } from '../overviewPanelTabs';
import { shownSubTab, useEditorTabTables } from './editorParts';

/** What the author sees on the active tab beyond the tab itself, for a new Step's Origin. */
export function HistoryPlaceRunBody({ publishPlace, canvasPicked }: {
  publishPlace: MutableRefObject<() => void>;
  canvasPicked: MutableRefObject<string[]>;
}) {
  const { dictionaries } = useGameData();
  const { place: historyPlace } = useWorldHistoryMoves();
  const isMobile = useIsMobile();
  const tables = useEditorTabTables();
  const activeTab = useEditorView('activeTab');
  const selections = useEditorSelections();
  const locationView = useEditorView('locationView');
  const overviewPlace = useEditorView('overviewPlace');
  const bookOpen = dictionaries.some((b) => b.id === selections.dictionary);
  // Simple mode hides some panel tabs, so each reads as its first.
  const entryTab = shownSubTab(tables.entryTabs, useEditorView('entryTab'), 'details');
  const bookTab = shownSubTab(tables.bookTabs, useEditorView('bookTab'), 'details');
  const subTabs: Partial<Record<string, string>> = {
    overview: overviewOriginValue({ ...overviewPlace, tab: shownSubTab(tables.overviewTabs, overviewPlace.tab, 'details') }),
    entities: shownSubTab(tables.entityTabs, useEditorView('entityTab'), 'profile'),
    items: shownSubTab(tables.itemTabs, useEditorView('itemTab'), 'profile'),
    effects: shownSubTab(tables.effectTabs, useEditorView('effectTab'), 'profile'),
    skills: shownSubTab(tables.skillTabs, useEditorView('skillTab'), 'profile'),
    locations: shownSubTab(tables.locationTabs, useEditorView('locationTab'), 'details'),
    stats: shownSubTab(tables.statTabs, useEditorView('statTab'), 'details'),
    traits: shownSubTab(tables.traitTabs, useEditorView('traitTab'), 'details'),
    placeholders: shownSubTab(tables.placeholderTabs, useEditorView('placeholderTab'), 'details'),
    dictionary: bookOpen ? bookTab : entryTab,
  };
  // The Openings tab holds This World while nothing is selected on desktop.
  const placeId = selections[activeTab as RevealTab] ?? (activeTab === 'openings' && !isMobile ? WORLD_OWNER_KEY : undefined);
  return (
    <HistoryPlaceRecorder
      historyPlace={historyPlace}
      publishPlace={publishPlace}
      canvasPicked={canvasPicked}
      tab={activeTab}
      placeId={placeId}
      subTab={subTabs[activeTab]}
      view={activeTab === 'locations' ? locationView : undefined}
    />
  );
}
export const HistoryPlaceRun = memo(HistoryPlaceRunBody);
