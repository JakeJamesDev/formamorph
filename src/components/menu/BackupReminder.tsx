import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Archive } from 'lucide-react';
import { TRANSLATION_NOTICE_PLACEMENT } from '@/components/menu/TranslationNotice';
import { Button } from '@/components/ui/button';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useBackupReminderPlace, type BackupReminderPlace } from '@/lib/autoBackup/appAutoBackup';
import { restartBackupReminder, startBackupReminder, useBackupReminderDue } from '@/lib/backupReminder';
import { useDevRoute } from '@/lib/devRouter';
import { probeAutoBackupInWorker } from '@/lib/jsonFileWorkerUtils';
import { onLibraryWrite } from '@/lib/libraryWriteSignal';
import { useMenuCornerSlot } from '@/lib/menuCornerSlot';
import { useTutorialNoteWaiting } from '@/lib/tutorials';
import { useModalOpen } from '@/lib/useModalOpen';

interface BackupReminderProps {
  /** Where the player's data is kept, which names what can delete it. */
  place: BackupReminderPlace;
  onBackUp: () => void;
  onRemindLater: () => void;
}

/** The card that asks the player to keep a backup file outside the app. Its host places it. */
export function BackupReminder({ place, onBackUp, onRemindLater }: BackupReminderProps) {
  const { t } = useTranslation('game');
  return (
    <div
      role="region"
      aria-label={t(($) => $.game.backupReminder.region)}
      className="space-y-3 rounded-lg border bg-card p-4 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <Archive className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 space-y-0.5">
          <p className="text-label font-medium">{t(($) => $.game.backupReminder.title)}</p>
          <p className="text-helper text-muted-foreground">
            {place === 'app' ? t(($) => $.game.backupReminder.bodyApp) : t(($) => $.game.backupReminder.bodyBrowser)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onRemindLater}>{t(($) => $.game.backupReminder.remindLater)}</Button>
        <Button size="sm" onClick={onBackUp}>{t(($) => $.game.backupReminder.backUp)}</Button>
      </div>
    </div>
  );
}

/** Whether a backup would hold anything, read while `asked` and again after each library write. False until known. */
function useHasDataToBackUp(asked: boolean): boolean {
  const [hasData, setHasData] = useState(false);
  useEffect(() => {
    if (!asked) return;
    let latest = 0;
    const read = () => {
      const mine = ++latest;
      const settle = (value: boolean) => { if (mine === latest) setHasData(value); };
      // A library that can't be read asks for nothing.
      probeAutoBackupInWorker().then(({ hasContent }) => settle(hasContent), () => settle(false));
    };
    read();
    const unsubscribe = onLibraryWrite(read);
    return () => {
      latest = -1;
      unsubscribe();
      setHasData(false);
    };
  }, [asked]);
  return hasData;
}

/**
 * Shows a due reminder in the main menu's corner slot, where no auto backup outlives the app. It waits as the
 * new-translation notice does, and stays until the player saves a backup or asks for a later reminder.
 */
export function BackupReminderHost({ held, onBackUp }: { held: boolean; onBackUp: () => void }) {
  const place = useBackupReminderPlace();
  const { autoBackupsKept } = useSettings();
  const { libraryReady } = useLibraryStore();
  const due = useBackupReminderDue();
  const hasData = useHasDataToBackUp(due && !held && libraryReady && place !== null && autoBackupsKept > 0);
  const modalOpen = useModalOpen();
  const tutorialWaiting = useTutorialNoteWaiting();
  const slot = useMenuCornerSlot();
  const devRoute = useDevRoute();
  const [devClosed, setDevClosed] = useState(false);
  useEffect(startBackupReminder, []);

  const dev = import.meta.env.DEV && devRoute?.modal === 'backupReminder';
  // eslint-disable-next-line i18next/no-literal-string -- a place id
  const devPlace = devRoute?.tab === 'app' ? 'app' : 'browser';
  const shown = dev ? !devClosed && devPlace : hasData && place;
  if (!shown || !slot || held || modalOpen || tutorialWaiting) return null;
  return createPortal(
    <div className={`${TRANSLATION_NOTICE_PLACEMENT} z-20`}>
      <BackupReminder place={shown} onBackUp={onBackUp} onRemindLater={dev ? () => setDevClosed(true) : restartBackupReminder} />
    </div>,
    slot,
  );
}
