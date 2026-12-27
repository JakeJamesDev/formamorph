import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { CheckRow, HeldLine, Row, ValueSlider } from '@/components/SettingsRows';
import { FieldError, Hint } from '@/components/ui/typography';
import { DEFAULT_AUTO_BACKUPS_KEPT, MAX_AUTO_BACKUPS_KEPT } from '@/contexts/settingsDefaults';
import { formatDate } from '@/i18n/formatLocale';
import { backupsToDelete, type AutoBackupState, type BackupFailure } from '@/lib/autoBackup/autoBackup';
import { backupFailureKind, useAutoBackupState, useBackupReminderPlace } from '@/lib/autoBackup/appAutoBackup';
import { rowCopy } from './settingsRowCopy';

const SLIDER_ID = 'autoBackupsKept';
const formatTime = (time: number) => formatDate(time, { dateStyle: 'medium', timeStyle: 'short' });

function failureLine(t: TFunction<'settings'>, failure: BackupFailure): string {
  const date = formatTime(failure.at);
  if (failure.deleting) return t(($) => $.settings.autoBackup.failedDelete, { date });
  if (failure.skipped) return t(($) => $.settings.autoBackup.failedSkipped, { date, count: failure.skipped });
  if (failure.interrupted) return t(($) => $.settings.autoBackup.failedInterrupted, { date });
  switch (backupFailureKind(failure.message)) {
    case 'diskFull': return t(($) => $.settings.autoBackup.failedDiskFull, { date });
    case 'noAccess': return t(($) => $.settings.autoBackup.failedNoAccess, { date });
    case 'other': return t(($) => $.settings.autoBackup.failed, { date, reason: failure.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '') });
  }
}

/** Each line keeps its place while a backup runs, so the rows below stay put as its result arrives. */
function Status({ state }: { state: AutoBackupState }) {
  const { t } = useTranslation('settings');
  const last = state.backups?.at(-1);
  return (
    <div className="grid gap-1">
      <HeldLine reserve={[t(($) => $.settings.autoBackup.folder, { folder: '' })]}>
        {state.folder && <Hint className="select-text [overflow-wrap:anywhere]">{t(($) => $.settings.autoBackup.folder, { folder: state.folder })}</Hint>}
      </HeldLine>
      <HeldLine reserve={[t(($) => $.settings.autoBackup.noBackups)]}>
        {state.backups && (
          <Hint>
            {last ? t(($) => $.settings.autoBackup.lastBackup, { date: formatTime(last.time) }) : t(($) => $.settings.autoBackup.noBackups)}
          </Hint>
        )}
      </HeldLine>
      <HeldLine reserve={[t(($) => $.settings.autoBackup.failedNoAccess, { date: formatTime(last?.time ?? 0) })]}>
        {state.failure && <FieldError role="status" className="[overflow-wrap:anywhere]">{failureLine(t, state.failure)}</FieldError>}
      </HeldLine>
    </div>
  );
}

/**
 * How many auto backups to keep, and how the last one went. The web makes none, so there the same
 * setting is the backup reminder's checkbox: any count is on.
 * `keptAtOpen` is the count when Settings opened: a lower one deletes files once Settings closes.
 */
export function AutoBackupRows({ kept, keptAtOpen, onChange }: { kept: number; keptAtOpen: number; onChange: (kept: number) => void }) {
  const { t } = useTranslation('settings');
  const state = useAutoBackupState();
  const reminderPlace = useBackupReminderPlace();
  if (reminderPlace === 'browser') {
    return (
      <CheckRow
        htmlFor="backupReminder"
        checked={kept > 0}
        onChange={(on) => onChange(on ? DEFAULT_AUTO_BACKUPS_KEPT : 0)}
        {...rowCopy('backupReminder')}
      />
    );
  }
  const deleted = state && kept < keptAtOpen ? backupsToDelete(state.backups ?? [], kept, undefined, state.held).length : 0;
  return (
    <>
      <Row htmlFor={SLIDER_ID} {...rowCopy(reminderPlace === 'app' ? 'autoBackupsKeptWithReminder' : 'autoBackupsKept')}>
        <div className="grid gap-1">
          <ValueSlider
            id={SLIDER_ID}
            value={kept}
            min={0}
            max={MAX_AUTO_BACKUPS_KEPT}
            step={1}
            onChange={onChange}
            format={(count) => (count ? String(count) : t(($) => $.settings.autoBackup.off))}
          />
          {deleted > 0 && <FieldError role="status">{t(($) => $.settings.autoBackup.deletesOnClose, { count: deleted })}</FieldError>}
        </div>
      </Row>
      {state && <Row><Status state={state} /></Row>}
    </>
  );
}
