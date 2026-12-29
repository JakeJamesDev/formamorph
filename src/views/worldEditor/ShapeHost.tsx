import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useEditorListSearch, useEditorView, useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorMode } from '@/lib/editorMode';
import { perTabKey } from '@/lib/editorViewState';
import type { RevealTab } from '@/lib/historyReveal';
import { DetailFillsContext, PaletteScopeContext, TabShapeContext, type TabShape } from './editorParts';
import { splitTab } from './tabs/splitTabs';
import { useRuleInputs } from './tabs/useRuleInputs';

/** The open tab's layout facts and palette scope, from its selection. It draws its children, not itself. */
export function ShapeHost({ children }: { children: ReactNode }) {
  const gameData = useGameData();
  const viewStore = useEditorViewStore();
  const { select } = useEditorActions();
  const { advanced } = useEditorMode();
  const search = useEditorListSearch();
  const activeTab = useEditorView('activeTab');
  const locationView = useEditorView('locationView');
  const split = splitTab(activeTab);
  const selectedId = useEditorView(perTabKey('selection', activeTab as RevealTab));
  // A layout asks its tab's rule, so it follows the same inputs.
  useRuleInputs();
  const layout = selectedId ? split?.layout(selectedId, gameData, { get: viewStore.get, search, advanced }) : undefined;
  // Overview has no list, and its right column scrolls inside its own tabs, as a tabbed list panel does.
  const detailFills = activeTab === 'overview' || !!layout?.fills;
  // Whose panel the palette covers: the entity, or what a tab's layout names.
  const paletteScopeId = activeTab === 'entities' ? gameData.entities.find((e) => e.id === selectedId)?.id : layout?.scopeId;

  // A list that owns its slot (the Locations canvas) opts out of the list pane's scroller and of the
  // click-to-deselect that empties the detail panel.
  const backRef = useRef(() => {});
  backRef.current = () => { if (split) select(activeTab as RevealTab, null); };
  const back = useCallback(() => backRef.current(), []);
  const hasList = !!split;
  const showDetail = !!layout?.held;
  const ownsSlot = !!split?.ownsSlot?.(locationView);
  const shape = useMemo<TabShape>(() => ({ hasList, showDetail, ownsSlot, back }), [hasList, showDetail, ownsSlot, back]);

  return (
    <TabShapeContext.Provider value={shape}>
      <DetailFillsContext.Provider value={detailFills}>
        <PaletteScopeContext.Provider value={paletteScopeId}>{children}</PaletteScopeContext.Provider>
      </DetailFillsContext.Provider>
    </TabShapeContext.Provider>
  );
}
