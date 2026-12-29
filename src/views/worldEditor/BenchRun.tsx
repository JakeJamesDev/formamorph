import { memo, type ReactNode } from 'react';
import { useEditorView } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useDevRoute } from '@/lib/devRouter';
import { useEditorMode } from '@/lib/editorMode';
import { useIsMobile } from '@/lib/useIsMobile';
import { useRequestKey } from '@/lib/surface/useRequestKey';
import { useTestBench } from '@/lib/testBench/useTestBench';
import { OpeningPickProvider } from '@/contexts/OpeningPickContext';
import { BenchContext } from './editorParts';

export interface BenchRunProps {
  requestKey?: string;
  initialBenchTab?: string;
  initialBenchLocation?: string;
  children: ReactNode;
}

/**
 * Runs the Test Bench around the shell, so its reads redraw only the parts that show a Bench value. The shell
 * arrives as `children` and keeps its identity.
 */
export function BenchRunBody({ requestKey: landingKey, initialBenchTab, initialBenchLocation, children }: BenchRunProps) {
  const activeTab = useEditorView('activeTab');
  const locationSelection = useEditorView('selection:locations');
  const touring = useEditorView('touring');
  const { advanced } = useEditorMode();
  const isMobile = useIsMobile();
  const devRoute = useDevRoute();
  const requestKey = useRequestKey(landingKey);
  const { navigateToItem } = useEditorActions();
  const bench = useTestBench({
    // Read at the moment of opening for the lens seed; other tabs' selections are not locations.
    selectedLocationId: activeTab === 'locations' ? locationSelection : null,
    isMobile,
    advanced,
    routedTab: devRoute?.bench,
    requestedTab: initialBenchTab,
    requestedLocationId: initialBenchLocation,
    requestKey,
    navigateToItem,
    // The tour's In Game pane holds the Bench's desktop slot while the tour runs.
    panelSuspended: touring && !isMobile,
  });
  return (
    <BenchContext.Provider value={bench}>
      <OpeningPickProvider value={bench.openingPick}>{children}</OpeningPickProvider>
    </BenchContext.Provider>
  );
}
export const BenchRun = memo(BenchRunBody);
