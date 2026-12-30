import { memo, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react';
import { PanelGroup, Panel, PanelResizeHandle, type ImperativePanelGroupHandle } from 'react-resizable-panels';
import { useDerivedWorld } from '@/contexts/authoredWorldStore';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { DetailFooterScope } from '@/components/ui/detail-footer';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorView } from '@/contexts/editorViewStore';
import { OpeningPickProvider } from '@/contexts/OpeningPickContext';
import { CodeCardNavigationContext, type CodeCardNavigation } from '@/lib/codeCardNavigation';
import { useIsMobile } from '@/lib/useIsMobile';
import { OpenWorldIdProvider, SupporterCopyProvider } from '@/lib/useSupporterCopyBlock';
import { cn } from '@/lib/utils';
import type { EditorExit } from '../WorldEditor';
import { AppBar, MobileHeader } from './AppBar';
import { BenchDock, BenchDrawer } from './benchParts';
import { FloatingFind } from './chromeParts';
import { DetailFooterPart, DetailPanel } from './detailParts';
import { AddFromLibraryDialogs, ReplaceSourceDialogs } from './dialogParts';
import { AutoSaveRun, ChangedElsewhere, ExitPrompt, LeaveRun, WorldExportDialogs } from './EditorRuns';
import { EditorRoutes } from './EditorRoutes';
import { LinkingDialogs, LinkingHost } from './LinkingHost';
import { ListPane, MobileFooter, MobileTabs } from './listParts';
import { HistoryHost } from './HistoryHost';
import { ShapeHost } from './ShapeHost';
import { JsonWorkerRun, SurfaceRun, ViewPrefsRun } from './TabRuns';
import { ImportMediaRun, OptimizeImagesRun } from './tabs/media/MediaRuns';
import { ScriptsRun } from './tabs/scripts/ScriptsRun';
import { SelectionRun } from './tabs/SelectionRun';
import { TourHost } from './TourHost';
import { InPlayPanel, InPlaySheet, TourBarPart, TourNotes, TourSurface } from './TourViews';

export interface EditorShellProps {
  onClose: () => void;
  /** A tab an outside request selects. */
  initialTab?: string;
  /** An Overview right-column tab an outside request selects. */
  initialOverviewTab?: string;
  /** The route text of the control a Take Me There request opens. */
  initialTarget?: string;
  /** Changes with each outside request, so a repeat request selects its tab again. */
  requestKey?: string;
  /** Filled with the editor's leave step: it runs `then` now, or after the unsaved-changes prompt. */
  leaveRef?: MutableRefObject<((then: () => void) => void) | null>;
  /** Filled with the save and discard a host's own leave prompt runs. */
  exitRef?: MutableRefObject<EditorExit | null>;
  embedded?: boolean;
  /** The world is one New World just made. The editor offers the Authoring Tour on it. */
  newWorld?: boolean;
  /** The editor is open over a running game. The tour never starts there, so its offer waits. */
  inGame?: boolean;
  /** The host opened a new world for the Authoring Tour. The tour starts on it at once. */
  startTour?: boolean;
  /** Enters the world through the host's normal entry flow. The tour's last step offers it. */
  onPlay?: (worldId: string) => void;
  /** Force the header back arrow on/off independent of `embedded`. Defaults to `!embedded`: a full-screen
   *  host (MainMenu modal) wants the back arrow without the toast/chrome; GameViewer's popup uses the X. */
  backButton?: boolean;
}

/** What the open world hands every field, apart from the shell so a world edit redraws no layout. */
function WorldProviders({ children }: { children: ReactNode }) {
  const worldId = useDerivedWorld('worldId');
  const supporterCopy = useDerivedWorld('supporterCopy');
  // A code card's Open and Find All Uses, as this editor answers them.
  const { openCodeCardItem, goToCodeUse } = useEditorActions();
  const codeCardNavigation = useMemo<CodeCardNavigation>(() => ({ open: openCodeCardItem, goToUse: goToCodeUse }), [openCodeCardItem, goToCodeUse]);
  return (
    <SupporterCopyProvider value={supporterCopy}>
      <OpenWorldIdProvider value={worldId ?? undefined}>
        <CodeCardNavigationContext.Provider value={codeCardNavigation}>{children}</CodeCardNavigationContext.Provider>
      </OpenWorldIdProvider>
    </SupporterCopyProvider>
  );
}

/** The Test Bench's Opening pick, for every Test Code box. A new pick redraws only its readers. */
function OpeningPickHost({ children }: { children: ReactNode }) {
  return <OpeningPickProvider value={useEditorView('openingPick')}>{children}</OpeningPickProvider>;
}

/** The editor's layout. It reads only the screen size; each part reads its own values. */
export function EditorShellBody({
  onClose, embedded = false, backButton, newWorld = false, inGame = false, startTour = false, onPlay,
  initialTab, initialOverviewTab, initialTarget, requestKey, leaveRef, exitRef,
}: EditorShellProps) {
  const isMobile = useIsMobile();
  const showBackButton = backButton ?? !embedded;
  const editorRoot = useRef<HTMLDivElement>(null);
  const dockedSearch = useRef<HTMLDivElement>(null);
  const panelGroup = useRef<ImperativePanelGroupHandle>(null);
  return (
    <OpeningPickHost>
      <WorldProviders>
        <LinkingHost>
          <SurfaceRun />
          <HistoryHost editorRoot={editorRoot} dockedSearch={dockedSearch} onClose={onClose}>
            <ShapeHost>
              <TourSurface />
              <div className={`${embedded ? 'h-full' : 'app-viewport pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'} flex flex-col overflow-hidden`}>
                <div
                  className={cn('relative flex-grow flex overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', !isMobile && 'flex-col')}
                  ref={editorRoot}
                  // Focusable only as Find's fallback target, never in the tab order — and it shows a ring there,
                  // so a keyboard author who closed Find can see where focus went.
                  tabIndex={-1}
                >
                  <FloatingFind />
                  {isMobile ? (
                    <div className="h-full w-full">
                      <Card className="h-full flex flex-col rounded-none border-x-0 border-t-0">
                        <CardHeader className="space-y-0 px-3 py-2">
                          <MobileHeader showBackButton={showBackButton} />
                          <TourBarPart />
                        </CardHeader>
                        <MobileTabs />
                        <MobileFooter />
                      </Card>
                    </div>
                  ) : (
                    <>
                      {/* The app bar spans the window above the panels, with the tour bar under it. */}
                      <div className="shrink-0 border-b">
                        <AppBar showBackButton={showBackButton} dockedSearch={dockedSearch} />
                        <TourBarPart padded />
                      </div>
                      <div className="min-h-0 flex-1">
                        <PanelGroup direction="horizontal" ref={panelGroup}>
                          {/* The Bench comes and goes, so every panel carries an id+order for the group to track it. */}
                          <Panel id="editor-list" order={1} defaultSize={50} minSize={30}>
                            <div className="h-full p-3"><ListPane /></div>
                          </Panel>
                          <PanelResizeHandle className="w-1 bg-secondary cursor-col-resize" />
                          <Panel id="editor-detail" order={2} minSize={30}>
                            <div className="h-full p-3">
                              <Card className="h-full flex flex-col">
                                <DetailFooterScope>
                                  <CardContent className="flex-1 min-h-0 p-0">
                                    <div data-detail-fill className="h-full flex flex-col"><DetailPanel frozen capped /></div>
                                  </CardContent>
                                  <DetailFooterPart />
                                </DetailFooterScope>
                              </Card>
                            </div>
                          </Panel>
                          <BenchDock />
                          <InPlayPanel panelGroup={panelGroup} />
                        </PanelGroup>
                      </div>
                    </>
                  )}
                </div>
                <BenchDrawer />
                {isMobile && <InPlaySheet />}
                <AutoSaveRun />
                <ExitPrompt onClose={onClose} />
                <ChangedElsewhere onClose={onClose} />
                <WorldExportDialogs />
                <AddFromLibraryDialogs />
                <ReplaceSourceDialogs />
                <LinkingDialogs />
                <ImportMediaRun />
                <OptimizeImagesRun />
                <ScriptsRun />
                <ViewPrefsRun />
                <JsonWorkerRun />
                <EditorRoutes
                  initialTab={initialTab}
                  initialOverviewTab={initialOverviewTab}
                  initialTarget={initialTarget}
                  requestKey={requestKey}
                  editorRoot={editorRoot}
                />
                <TourNotes />
                <LeaveRun leaveRef={leaveRef} exitRef={exitRef} editorRoot={editorRoot} />
                {/* After the routes, so a resumed tour's step wins over the tab the host asks for. */}
                <TourHost newWorld={newWorld} inGame={inGame} startTourOnOpen={startTour} onPlay={onPlay} />
              </div>
              {/* Last, so its check runs after every part's effects. */}
              <SelectionRun />
            </ShapeHost>
          </HistoryHost>
        </LinkingHost>
      </WorldProviders>
    </OpeningPickHost>
  );
}
export const EditorShell = memo(EditorShellBody);
