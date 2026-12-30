import { memo, type ReactNode, useCallback, useMemo, useRef } from 'react';
import { useDerivedWorld, useReadWorld } from '@/contexts/authoredWorldStore';
import { useWorldHistoryMoves } from '@/contexts/worldRecorder';
import { useEditorViewSetter, useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorMode } from '@/lib/editorMode';
import { useTouring } from '@/lib/authoringTour/progress';
import type { RevealTab } from '@/lib/historyReveal';
import { useHistoryReveal } from '../useHistoryReveal';
import { useEditorTabTables, FieldRevealContext, type EditorRefs } from './editorParts';
import { HistoryPlaceRun } from './HistoryPlaceRun';
import { useProvideActionInputs } from './useProvideActionInputs';
import { EntityPickPart } from './tabs/locations/EntityPickPart';
import { LocationLinksContext, type LocationLinks } from './tabs/locations/locationLinks';
import { TAB_RULES } from './tabs/tabRules';

/**
 * History's side of the editor: the reveals a move or a jump shows, and the links the Locations canvas holds
 * to them. It draws its children, not itself.
 */
export function HistoryHostBody({ editorRoot, dockedSearch, onClose, children }: {
  editorRoot: EditorRefs['root'];
  dockedSearch: EditorRefs['dockedSearch'];
  onClose: () => void;
  children: ReactNode;
}) {
  const worldId = useDerivedWorld('worldId');
  const readWorld = useReadWorld();
  const viewStore = useEditorViewStore();
  const actions = useEditorActions();
  const historyMoves = useWorldHistoryMoves();
  const { advanced } = useEditorMode();
  const touring = useTouring(worldId);
  const { visibleTabs } = useEditorTabTables();
  const setFilter = useEditorViewSetter('listFilter');
  const clearSearch = useCallback(() => setFilter(''), [setFilter]);

  // Read at call time, so History asks the world of the move's commit.
  const latest = useRef({ readWorld, advanced });
  latest.current = { readWorld, advanced };
  const holds = useCallback((tab: RevealTab, id: string) => tab !== 'overview'
    && TAB_RULES[tab].opens(id, { world: latest.current.readWorld(), view: viewStore, advanced: latest.current.advanced }), [viewStore]);

  // Before useHistoryReveal: its layout effect navigates, and must read this commit.
  useProvideActionInputs({ editorRoot, dockedSearch, onClose });
  const {
    connectionReveal, clearConnectionReveal, selectionReveal, clearSelectionReveal, fieldReveal, presenceReveal, clearPresenceReveal,
  } = useHistoryReveal({
    onMove: historyMoves.onMove, touring, visibleTabs, holds, setActiveTab: actions.showTab, clearSearch,
    setLocationView: useEditorViewSetter('locationView'), showSubTab: actions.showSubTab, navigateToItem: actions.navigateToItem,
    // A folded Connection row has no field to land on, so a reveal into one, or the tour's example, opens it.
    showConnectionRow: useEditorViewSetter('connectionOpen'),
  });
  // Only the canvas selects several locations; the open one leads. HistoryPlaceRun publishes the place.
  const canvasPicked = useRef<string[]>([]);
  const publishPlace = useRef(() => {});
  const onCanvasSelection = useCallback((ids: string[]) => {
    canvasPicked.current = ids;
    publishPlace.current();
  }, []);
  const locationLinks = useMemo<LocationLinks>(
    () => ({ connectionReveal, clearConnectionReveal, selectionReveal, clearSelectionReveal, onCanvasSelection }),
    [connectionReveal, clearConnectionReveal, selectionReveal, clearSelectionReveal, onCanvasSelection],
  );

  return (
    <FieldRevealContext.Provider value={fieldReveal}>
      <LocationLinksContext.Provider value={locationLinks}>
        <EntityPickPart reveal={presenceReveal} onRevealTaken={clearPresenceReveal}>{children}</EntityPickPart>
      </LocationLinksContext.Provider>
      <HistoryPlaceRun publishPlace={publishPlace} canvasPicked={canvasPicked} />
    </FieldRevealContext.Provider>
  );
}
export const HistoryHost = memo(HistoryHostBody);
