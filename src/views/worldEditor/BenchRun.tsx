import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useEditorView, useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useRegisterEditorCommands } from '@/contexts/editorCommandsHost';
import { useDevRoute } from '@/lib/devRouter';
import { useEditorMode } from '@/lib/editorMode';
import { perTabKey } from '@/lib/editorViewState';
import { useIsMobile } from '@/lib/useIsMobile';
import { useRequestKey } from '@/lib/surface/useRequestKey';
import { useTestBench } from '@/lib/testBench/useTestBench';

export interface BenchRunProps {
  requestKey?: string;
  initialBenchTab?: string;
  initialBenchLocation?: string;
}

/** Runs the Test Bench and publishes what its parts show. It draws nothing. */
export function BenchRunBody({ requestKey: landingKey, initialBenchTab, initialBenchLocation }: BenchRunProps) {
  const store = useEditorViewStore();
  const touring = useEditorView('touring');
  const { advanced } = useEditorMode();
  const isMobile = useIsMobile();
  const devRoute = useDevRoute();
  const requestKey = useRequestKey(landingKey);
  const { navigateToItem } = useEditorActions();
  const bench = useTestBench({
    // Read, not subscribed: the lens seeds from it only at the moment the Bench opens.
    selectedLocationId: store.get('activeTab') === 'locations' ? store.get(perTabKey('selection', 'locations')) : null,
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

  useRegisterEditorCommands({
    toggleBench: bench.toggleFlask,
    closeBench: bench.closeBench,
    cancelReplace: bench.onReplaceCancel,
    pickReplacement: bench.onReplacePicked,
  });

  const { pick, groups, setPick } = bench.openingPick;
  const openingPick = useMemo(() => ({ pick, groups, setPick }), [pick, groups, setPick]);

  // What a closed surface draws is held, so a world edit redraws nothing that is not on screen. The commit
  // that closes one still publishes, so its exit animation shows the last state.
  const shown = useRef({ popover: false, panel: false });
  useLayoutEffect(() => {
    const { issues, ...panel } = bench.panelProps;
    const { issues: _popoverIssues, ...popover } = bench.popoverProps;
    const popoverLive = popover.open || shown.current.popover;
    const panelLive = bench.open || shown.current.panel;
    shown.current = { popover: popover.open, panel: bench.open };
    store.set('benchIssues', (held) => (held === null || popoverLive || panelLive ? issues : held));
    store.set('benchPopoverIssues', (held) => (held === null || popoverLive ? issues : held));
    store.set('benchPopover', (held) => (held === null || popoverLive ? popover : held));
    store.set('benchPanel', (held) => (held === null || panelLive ? panel : held));
    store.set('benchOpen', bench.open);
    store.set('benchDocked', bench.docked);
    store.set('benchEmbedded', bench.embedded);
    store.set('benchActive', bench.active);
    store.set('benchCount', bench.count);
    store.set('benchNewCount', bench.newCount);
    store.set('benchFailed', bench.failed);
    store.set('benchReplace', bench.replaceSource);
    store.set('publishBytes', bench.publishBytes);
    store.set('openingPick', openingPick);
  });
  return null;
}
export const BenchRun = memo(BenchRunBody);
