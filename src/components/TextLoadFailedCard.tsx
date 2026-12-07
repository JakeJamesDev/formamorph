import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** The card a screen group's gate shows when its text failed to load twice. Same composition as the Panel Crash Card. */
export function TextLoadFailedCard({ onTryAgain }: { onTryAgain: () => void }) {
  const { t } = useTranslation('game');
  return (
    <div role="alert" className="flex h-full min-h-48 items-center justify-center p-3">
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-lg border bg-card p-6 text-center text-card-foreground">
        <TriangleAlert className="h-8 w-8 text-warning" aria-hidden />
        <h2 className="text-title font-semibold">{t(($) => $.game.textLoadFailed.title)}</h2>
        <p className="text-muted-foreground">{t(($) => $.game.textLoadFailed.body)}</p>
        <Button onClick={onTryAgain}>{t(($) => $.game.textLoadFailed.tryAgain)}</Button>
      </div>
    </div>
  );
}
