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
import { useEditorCommands } from '@/contexts/editorCommandsHost';
import { useEditorView, useEditorViewStore } from '@/contexts/editorViewStore';
import { useTutorialNav } from './editorParts';

/** The Authoring Tour's parts. Each draws nothing while the tour is not up. */

/** The tour step, as help reads it. It renders after `SurfaceRun`, so the step ranks over the open tab. */
export function TourSurface() {
  const step = useEditorView('tourStep');
  return <SurfaceTab ledger="worldEditorTour" tab={step?.id ?? null} />;
}

/** `padded` is the desktop app bar's gutter around the bar. */
export function TourBarPartBody({ padded = false }: { padded?: boolean }) {
  const running = useEditorView('tourStep') !== null;
  const stepNumber = useEditorView('tourStepNumber');
  const { showTourStep } = useEditorActions();
  const { endTour } = useEditorCommands();
  const store = useEditorViewStore();
  if (!running) return null;
  const bar = (
    <TourBar
      stepNumber={stepNumber}
      total={TOUR_STEPS.length}
      onEnd={endTour}
      onBackToTour={() => { const step = store.get('tourStep'); if (step) showTourStep(step); }}
    />
  );
  return padded ? <div className="px-3 pb-2">{bar}</div> : bar;
}
export const TourBarPart = memo(TourBarPartBody);

/** What the step note and the Save note show, in the shape their components take. */
function useShownTour() {
  const commands = useEditorCommands();
  const step = useEditorView('tourStep');
  const stepNumber = useEditorView('tourStepNumber');
  const complete = useEditorView('tourComplete');
  const canUseExample = useEditorView('tourCanUseExample');
  const canPlay = useEditorView('tourCanPlay');
  const saving = useEditorView('tourSaving');
  const showSaveNote = useEditorView('tourSaveNote');
  return {
    step, stepNumber, total: TOUR_STEPS.length, complete, canUseExample, saving, showSaveNote,
    prev: commands.prevTourStep, next: commands.nextTourStep, applyExample: commands.applyTourExample,
    play: canPlay ? commands.playTour : null, dismissSaveNote: commands.dismissTourSaveNote,
  };
}

/** The offer, the step note and the Save note. */
export function TourNotesBody() {
  const tour = useShownTour();
  const offerPending = useEditorView('tourOffer');
  const tutorial = useEditorView('tutorial');
  const tutorialNav = useTutorialNav();
  const { takeTourOffer, openTourEffect } = useEditorCommands();
  const isMobile = useIsMobile();
  return (
    <>
      <TourOffer
        anchorName={offerPending ? TOUR_STEPS[0].anchor : null}
        entry={tutorial?.id === AUTHORING_TOUR_OFFER_ID ? tutorial : null}
        nav={tutorialNav}
        onPrimary={takeTourOffer}
      />
      {tour.step && <TourStepNote tour={tour} onShowEffect={isMobile ? openTourEffect : undefined} />}
      <TourSaveNote tour={tour} />
    </>
  );
}
export const TourNotes = memo(TourNotesBody);

/** The In Game pane's values, shared by the desktop panel and the mobile sheet. */
function useInPlay() {
  const step = useEditorView('tourStep');
  const worldId = useEditorView('tourWorldId');
  const testLineEdit = useEditorView('tourTestLine');
  const { editTourTestLine } = useEditorCommands();
  return { step, worldId, testLineEdit, onTestLineEdit: editTourTestLine };
}

/** Desktop's In Game panel, which splits the width evenly with the list and detail while the tour runs. */
export function InPlayPanelBody({ panelGroup }: { panelGroup: MutableRefObject<ImperativePanelGroupHandle | null> }) {
  const { step, worldId, testLineEdit, onTestLineEdit } = useInPlay();
  const open = !!step && !!worldId;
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
  if (!step || !worldId) return null;
  return (
    <>
      <PanelResizeHandle className="w-1 bg-secondary cursor-col-resize" />
      <Panel id="editor-inplay" order={4} defaultSize={28} minSize={20}>
        <div className="h-full p-3">
          <Card className="h-full overflow-hidden">
            <TourInPlay worldId={worldId} step={step} testLineEdit={testLineEdit} onTestLineEdit={onTestLineEdit} />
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
  const { step, worldId, testLineEdit, onTestLineEdit } = useInPlay();
  const effectShown = useEditorView('tourEffectShown');
  const { closeTourEffect } = useEditorCommands();
  const store = useEditorViewStore();
  if (!step || !worldId) return null;
  return (
    <Drawer open={effectShown} onOpenChange={(open) => { if (!open) closeTourEffect(); }}>
      <DrawerContent
        className="h-[92dvh]"
        // Focus goes to the step's field, since Show Effect unmounted with the note. An open Bench keeps focus.
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (!store.get('benchOpen')) focusTourField(step.anchor);
        }}
      >
        <DrawerTitle className="sr-only">{t(($) => $.editor.worldEditor.inGame)}</DrawerTitle>
        <div className="min-h-0 flex-grow">
          <TourInPlay worldId={worldId} step={step} testLineEdit={testLineEdit} onTestLineEdit={onTestLineEdit} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
export const InPlaySheet = memo(InPlaySheetBody);
