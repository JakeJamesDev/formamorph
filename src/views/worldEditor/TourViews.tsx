import { memo, useEffect, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel, PanelResizeHandle, type ImperativePanelGroupHandle } from 'react-resizable-panels';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { Card } from '@/components/ui/card';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { SurfaceTab } from '@/components/ui/surface';
import { TourBar } from '@/components/authoringTour/TourBar';
import { TourInPlay } from '@/components/authoringTour/InPlayPane';
import { TourOffer } from '@/components/authoringTour/TourOffer';
import { TourStepNote } from '@/components/authoringTour/TourStepNote';
import { TourSaveNote } from '@/components/authoringTour/TourSaveNote';
import { TOUR_STEPS } from '@/lib/authoringTour/steps';
import { AUTHORING_TOUR_OFFER_ID } from '@/lib/tutorials';
import { focusTourField } from '@/lib/authoringTour/useTourAnchor';
import { useIsMobile } from '@/lib/useIsMobile';
import { useBench, useTourParts } from './editorParts';

/** The Authoring Tour's parts. Each draws nothing while the tour is not up. */

/** The tour step, as help reads it. It renders inside `TabHost`, so the step ranks over the open tab. */
export function TourSurface() {
  const { tour } = useTourParts();
  return <SurfaceTab ledger="worldEditorTour" tab={tour.running ? tour.step?.id : null} />;
}

/** `padded` is the desktop app bar's gutter around the bar. */
export function TourBarPartBody({ padded = false }: { padded?: boolean }) {
  const { tour } = useTourParts();
  const { showTourStep } = useEditorActions();
  if (!tour.running) return null;
  const bar = <TourBar tour={tour} onBackToTour={() => { if (tour.step) showTourStep(tour.step); }} />;
  return padded ? <div className="px-3 pb-2">{bar}</div> : bar;
}
export const TourBarPart = memo(TourBarPartBody);

/** The offer, the step note and the Save note. */
export function TourNotesBody() {
  const { tour, offerPending, tutorial, tutorialNav, takeOffer, openEffect } = useTourParts();
  const isMobile = useIsMobile();
  return (
    <>
      <TourOffer
        anchorName={offerPending ? TOUR_STEPS[0].anchor : null}
        entry={tutorial?.id === AUTHORING_TOUR_OFFER_ID ? tutorial : null}
        nav={tutorialNav}
        onPrimary={takeOffer}
      />
      {tour.running && <TourStepNote tour={tour} onShowEffect={isMobile ? openEffect : undefined} />}
      <TourSaveNote tour={tour} />
    </>
  );
}
export const TourNotes = memo(TourNotesBody);

/** Desktop's In Game panel, which splits the width evenly with the list and detail while the tour runs. */
export function InPlayPanelBody({ panelGroup }: { panelGroup: MutableRefObject<ImperativePanelGroupHandle | null> }) {
  const { tour, worldId, testLineEdit, onTestLineEdit } = useTourParts();
  const open = !!tour.step && !!worldId;
  useEffect(() => {
    if (!open) return;
    // The group counts the new panel, and drops a docked Bench, only after this commit.
    const timer = setTimeout(() => {
      const group = panelGroup.current;
      // A group that has not measured its panels yet has nothing to lay out.
      if (group?.getLayout().length === 3) group.setLayout([100 / 3, 100 / 3, 100 / 3]);
    });
    return () => clearTimeout(timer);
  }, [open, panelGroup]);
  if (!tour.step || !worldId) return null;
  return (
    <>
      <PanelResizeHandle className="w-1 bg-secondary cursor-col-resize" />
      <Panel id="editor-inplay" order={4} defaultSize={28} minSize={20}>
        <div className="h-full p-3">
          <Card className="h-full overflow-hidden">
            <TourInPlay worldId={worldId} step={tour.step} testLineEdit={testLineEdit} onTestLineEdit={onTestLineEdit} />
          </Card>
        </div>
      </Panel>
    </>
  );
}
export const InPlayPanel = memo(InPlayPanelBody);

/** Mobile's In Game sheet. */
export function InPlaySheetBody() {
  const { t } = useTranslation('editor');
  const { tour, worldId, testLineEdit, onTestLineEdit, effectShown, closeEffect } = useTourParts();
  const bench = useBench();
  if (!tour.step || !worldId) return null;
  return (
    <Drawer open={effectShown} onOpenChange={(open) => { if (!open) closeEffect(); }}>
      <DrawerContent
        className="h-[92dvh]"
        // Focus goes to the step's field, since Show Effect unmounted with the note. An open Bench keeps focus.
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (tour.step && !bench.open) focusTourField(tour.step.anchor);
        }}
      >
        <DrawerTitle className="sr-only">{t(($) => $.editor.worldEditor.inGame)}</DrawerTitle>
        <div className="min-h-0 flex-grow">
          <TourInPlay worldId={worldId} step={tour.step} testLineEdit={testLineEdit} onTestLineEdit={onTestLineEdit} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
export const InPlaySheet = memo(InPlaySheetBody);
