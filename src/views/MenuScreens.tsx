import { Activity, type ReactNode } from 'react';
import { ScreenShell } from '@/components/ScreenShell';
import { useScreens, useScreensState, useWorldEditorScreenWiring } from '@/contexts/ScreensContext';
import WorldEditor from './WorldEditor';

/** The World Editor as a screen over the main menu. */
function WorldEditorScreen() {
  const { editor, phase } = useScreensState();
  const { zoomEnded } = useScreens();
  const { leaveRef, nav, close, play } = useWorldEditorScreenWiring();
  if (!editor || !phase) return null;
  return (
    <ScreenShell id="worldEditor" label="World Editor" phase={phase} onZoomEnd={zoomEnded}>
      <WorldEditor
        key={editor.run}
        embedded
        backButton
        newWorld={editor.newWorld}
        startTour={editor.tour}
        onPlay={play}
        onClose={close}
        initialTab={nav.tab('worldEditor')}
        initialOverviewTab={nav.tab('worldEditorOverview')}
        initialBenchTab={nav.tab('worldEditorBench')}
        initialTarget={nav.target}
        requestKey={nav.key}
        leaveRef={leaveRef}
      />
    </ScreenShell>
  );
}

/**
 * The main menu and the screens that open over it. Under an open screen the menu is hidden: it keeps its
 * state and runs no effects. It shows while a screen zooms open or closed.
 */
export function MenuScreens({ menu }: { menu: ReactNode }) {
  const { phase } = useScreensState();
  return (
    <>
      <Activity mode={phase === 'open' ? 'hidden' : 'visible'}>{menu}</Activity>
      <WorldEditorScreen />
    </>
  );
}
