import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** The editor header's tour row: where the tour is, the way back to its step, and the way out. */
export function TourBar({ stepNumber, total, onEnd, onBackToTour }: {
  stepNumber: number;
  total: number;
  onEnd: () => void;
  onBackToTour: () => void;
}) {
  const { t } = useTranslation('help');
  return (
    <div role="region" aria-label={t(($) => $.help.tour.name)} className="flex flex-wrap items-center gap-2 pt-2">
      <span className="mr-auto text-label font-medium tabular-nums">
        {t(($) => $.help.tour.barProgress, { step: stepNumber, total })}
      </span>
      <Button size="sm" variant="outline" onClick={onBackToTour}>{t(($) => $.help.tour.backToTour)}</Button>
      <Button size="sm" variant="ghost" onClick={onEnd}>{t(($) => $.help.tour.endTour)}</Button>
    </div>
  );
}
