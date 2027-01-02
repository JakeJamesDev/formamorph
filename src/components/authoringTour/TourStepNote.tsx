import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { TutorialNote } from '@/components/TutorialPopover';
import { useTutorialScreenOnTop } from '@/lib/tutorials';
import { useTourAnchor } from '@/lib/authoringTour/useTourAnchor';
import type { AuthoringTour } from '@/lib/authoringTour/useAuthoringTour';
import { Meta } from '@/components/ui/typography';

/** The current tour step's note, beside its field. Hidden while the field is off screen or covered.
 *  `onShowEffect` adds Show Effect, which opens In Game on mobile. */
export function TourStepNote({ tour, onShowEffect }: {
  tour: Pick<AuthoringTour, 'step' | 'stepNumber' | 'total' | 'complete' | 'canUseExample' | 'saving' | 'showSaveNote'>
    & { prev: () => void; next: () => void; applyExample: () => void; play: (() => void) | null };
  onShowEffect?: () => void;
}) {
  const { t } = useTranslation('help');
  const onTop = useTutorialScreenOnTop('worldEditor');
  const anchor = useTourAnchor(tour.step?.anchor ?? null);
  const { step } = tour;
  const last = tour.stepNumber >= tour.total;
  return (
    <TutorialNote
      open={!!step && onTop && !tour.showSaveNote}
      title={step ? step.heading() : ''}
      body={step?.body()}
      anchor={anchor}
      // The note keeps to the pane its field is in, so it never covers In Game beside it.
      within={anchor?.closest('[data-panel-id]') ?? null}
      side="bottom"
      align="start"
      width="w-80"
      action={onShowEffect && (
        <Button size="xs" variant="secondary" className="w-full" onClick={onShowEffect}>{t(($) => $.help.tour.showEffect)}</Button>
      )}
      footer={(
        <>
          <Meta className="mr-auto shrink-0 whitespace-nowrap tabular-nums">
            {tour.stepNumber} / {tour.total}
          </Meta>
          <Button size="xs" variant="ghost" onClick={tour.prev} disabled={tour.stepNumber === 1}>{t(($) => $.help.tour.previous)}</Button>
          {tour.canUseExample && (
            <Button size="xs" variant="outline" onClick={tour.applyExample}>{t(($) => $.help.tour.useExample)}</Button>
          )}
          <Button
            size="xs"
            variant={last && tour.play ? 'outline' : 'default'}
            onClick={tour.next}
            disabled={!tour.complete || tour.saving}
          >
            {last ? t(($) => $.help.tour.finish) : t(($) => $.help.tour.next)}
          </Button>
          {last && tour.play && (
            <Button size="xs" onClick={() => tour.play?.()} disabled={!tour.complete || tour.saving}>
              {t(($) => $.help.tour.play)}
            </Button>
          )}
        </>
      )}
    />
  );
}
