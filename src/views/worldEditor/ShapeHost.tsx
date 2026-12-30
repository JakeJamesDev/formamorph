import { memo, type ReactNode, useCallback, useMemo, useRef } from 'react';
import { buildWorldData, useDerivedWorld, useWorldSelect } from '@/contexts/authoredWorldStore';
import { useEditorListSearch, useEditorView, useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorMode } from '@/lib/editorMode';
import { perTabKey } from '@/lib/editorViewState';
import type { RevealTab } from '@/lib/historyReveal';
import { DetailFillsContext, PaletteScopeContext, TabShapeContext, type TabShape } from './editorParts';
import { splitTab } from './tabs/splitTabs';
import { useRuleInputs } from './tabs/useRuleInputs';

/** The open tab's layout facts and palette scope, from its selection. It draws its children, not itself. */
export function ShapeHostBody({ children }: { children: ReactNode }) {
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const allPlaceholders = useDerivedWorld('allPlaceholders');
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
  // The layout's answer, so an edit that leaves it the same redraws nothing.
  const facts = useWorldSelect((slices) => {
    const layout = selectedId ? split?.layout(
      selectedId,
      { world: buildWorldData(slices), placeholders: allPlaceholders, placementLetters, placeholderOwners },
      { get: viewStore.get, search, advanced },
    ) : undefined;
    // Overview has no list, and its right column scrolls inside its own tabs, as a tabbed list panel does.
    const fills = activeTab === 'overview' || !!layout?.fills;
    // Whose panel the palette covers: the entity, or what a tab's layout names.
    const scopeId = activeTab === 'entities' ? slices.entities.find((e) => e.id === selectedId)?.id : layout?.scopeId;
    return JSON.stringify([!!layout?.held, fills, scopeId ?? null]);
  });
  const [showDetail, detailFills, scopeId] = JSON.parse(facts) as [boolean, boolean, string | null];
  const paletteScopeId = scopeId ?? undefined;

  // A list that owns its slot (the Locations canvas) opts out of the list pane's scroller and of the
  // click-to-deselect that empties the detail panel.
  const backRef = useRef(() => {});
  backRef.current = () => { if (split) select(activeTab as RevealTab, null); };
  const back = useCallback(() => backRef.current(), []);
  const hasList = !!split;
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
export const ShapeHost = memo(ShapeHostBody);
