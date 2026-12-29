import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { TutorialNote } from '@/components/TutorialPopover';
import { useTutorialScreenOnTop } from '@/lib/tutorials';
import { useTourAnchor } from '@/lib/authoringTour/useTourAnchor';
import type { AuthoringTour } from '@/lib/authoringTour/useAuthoringTour';

/** The one-time note on the Save button, after the tour's first save. It counts as no step. */
export function TourSaveNote({ tour }: { tour: Pick<AuthoringTour, 'showSaveNote' | 'dismissSaveNote'> }) {
  const { t } = useTranslation('help');
  const onTop = useTutorialScreenOnTop('worldEditor');
  // eslint-disable-next-line i18next/no-literal-string -- tour anchor id
  const anchor = useTourAnchor(tour.showSaveNote ? 'save' : null);
  return (
    <TutorialNote
      open={tour.showSaveNote && onTop}
      title={t(($) => $.help.tour.savedTitle)}
      body={t(($) => $.help.tour.savedBody)}
      anchor={anchor}
      side="top"
      align="end"
      footer={<Button size="xs" onClick={tour.dismissSaveNote}>{t(($) => $.help.tour.gotIt)}</Button>}
    />
  );
}
