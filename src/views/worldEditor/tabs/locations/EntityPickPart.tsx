import { useCallback, type ReactNode } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { presenceLines } from '@/lib/locationPresenceReasons';
import type { PresenceReveal } from '@/lib/entityPicking';
import { useEntityPick } from '@/managers/useEntityPick';
import type { LocationPanelTab } from '../../../locationPanelTabs';
import { useEditorTabTables } from '../../editorParts';
import { EntityPickContext } from './entityPickContext';

/**
 * Holds the World Editor's one entity pick for the canvas and the location panel. It takes its subtree as
 * children, so a pick redraws only the two parts that read it.
 */
export function EntityPickPart({ reveal, onRevealTaken, children }: {
  reveal: PresenceReveal | null;
  onRevealTaken: () => void;
  children: ReactNode;
}) {
  const { entities, locations, connections } = useGameData();
  const { locationTabs } = useEditorTabTables();
  const locationTab = useEditorView('locationTab');
  const shownTab: LocationPanelTab = locationTabs.some((t) => t.value === locationTab) ? locationTab : 'details';
  const activeTab = useEditorView('activeTab');
  const selectedId = useEditorView('selection:locations');
  const setLocationView = useEditorViewSetter('locationView');
  // Null while the Presence tab is off screen, so a hidden tab walks no presence line.
  const presenceAt = activeTab === 'locations' && shownTab === 'presence' ? selectedId ?? null : null;
  const hasPresenceRow = useCallback(
    (entityId: string) => !!presenceAt
      && presenceLines(presenceAt, entities, { locations, connections }).some((line) => line.entity.id === entityId),
    [presenceAt, entities, locations, connections],
  );
  const entityOf = useCallback((entityId: string) => entities.find((e) => e.id === entityId), [entities]);
  const showCanvas = useCallback(() => setLocationView('canvas'), [setLocationView]);
  const { entityPick } = useEntityPick({ hasPresenceRow, presenceAt, entityOf, reveal, onRevealTaken, showCanvas });
  return <EntityPickContext.Provider value={entityPick}>{children}</EntityPickContext.Provider>;
}
