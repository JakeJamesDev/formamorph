import { Trans, useTranslation } from 'react-i18next';
import { Archive } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/ui/typography';
import { formatDate } from '@/i18n/formatLocale';
import type { BackupFile } from '@/lib/autoBackup/target';
import { formatModelSize } from '@/lib/localModels';

/** Offers the newest auto backup when the app starts with nothing of the player's. Escape and an outside press decline. */
export function RestoreOfferDialog({ open, backup, onRestore, onDecline }: {
  open: boolean;
  backup: BackupFile;
  onRestore: () => void;
  onDecline: () => void;
}) {
  const { t } = useTranslation('game');
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onDecline(); }}>
      <DialogContent surface="restoreOffer" className="sm:max-w-lg" hideClose>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Archive className="h-4 w-4" /> {t(($) => $.game.restoreOffer.title)}</DialogTitle>
          <DialogDescription>
            {t(($) => $.game.restoreOffer.description, {
              date: formatDate(backup.time, { dateStyle: 'medium', timeStyle: 'short' }),
              size: formatModelSize(backup.size),
            })}
          </DialogDescription>
        </DialogHeader>
        <Hint><Trans t={t} i18nKey={($) => $.game.restoreOffer.later} components={{ strong: <strong /> }} /></Hint>
        <DialogFooter>
          <Button variant="outline" onClick={onDecline}>{t(($) => $.game.restoreOffer.notNow)}</Button>
          <Button onClick={onRestore}>{t(($) => $.game.restoreOffer.restore)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
