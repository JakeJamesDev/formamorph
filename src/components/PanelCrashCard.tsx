import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

interface PanelCrashCardProps {
  onViewDetails: () => void;
  onTryAgain: () => void;
}

/** The card a crashed editor panel shows in its own place. The rest of the editor stays live. */
export function PanelCrashCard({ onViewDetails, onTryAgain }: PanelCrashCardProps) {
  const { t } = useTranslation('game');
  return (
    <div role="alert" className="flex h-full min-h-48 items-center justify-center p-3">
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-lg border bg-card p-6 text-center text-card-foreground">
        <TriangleAlert className="h-8 w-8 text-warning" aria-hidden />
        <h2 className="text-title font-semibold">{t(($) => $.game.panelCrash.title)}</h2>
        <p className="text-muted-foreground">
          {t(($) => $.game.panelCrash.body)}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={onViewDetails}>{t(($) => $.game.panelCrash.viewDetails)}</Button>
          <Button onClick={onTryAgain}>{t(($) => $.game.panelCrash.tryAgain)}</Button>
        </div>
      </div>
    </div>
  );
}
