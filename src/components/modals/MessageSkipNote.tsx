import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Says that the current Thinking mode leaves a narration message out. `mode` is that mode's name in Settings. */
export function MessageSkipNote({ mode }: { mode: string }) {
  const { t } = useTranslation('settings');
  return (
    <p role="status" className="flex items-start gap-1 text-helper text-muted-foreground">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>{t(($) => $.settings.settingsModal.messageSkipped, { mode })}</span>
    </p>
  );
}
