import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Check, Loader2, Save } from 'lucide-react';
import { SplitButton, type SplitButtonAction } from '@/components/ui/split-button';
import { cn } from '@/lib/utils';
import type { SaveStatus } from './useSaveStatus';

/** What the live region says for each status. */
function announcement(t: TFunction<'editor'>, status: SaveStatus): string {
  switch (status) {
    case 'clean': case 'pending': return '';
    case 'saving': return t(($) => $.editor.saveSplitButton.announceSaving);
    case 'saved': return t(($) => $.editor.saveSplitButton.announceSaved);
    case 'failed': return t(($) => $.editor.saveSplitButton.announceFailed);
  }
}

type Face = 'save' | 'saving' | 'saved' | 'failed';
const faces: readonly Face[] = ['save', 'saving', 'saved', 'failed'];
const faceOf = (status: SaveStatus): Face => (status === 'clean' || status === 'pending' ? 'save' : status);
function faceLabel(t: TFunction<'editor'>, face: Face): string {
  switch (face) {
    case 'save': return t(($) => $.editor.saveSplitButton.faceSave);
    case 'saving': return t(($) => $.editor.saveSplitButton.faceSaving);
    case 'saved': return t(($) => $.editor.saveSplitButton.faceSaved);
    case 'failed': return t(($) => $.editor.saveSplitButton.faceFailed);
  }
}

// The spinner turns only while it shows; a hidden one would spin under opacity 0 forever.
const icon = (face: Face, shown: boolean): ReactNode => ({
  save: <Save className="h-4 w-4" />,
  saving: <Loader2 className={cn('h-4 w-4', shown && 'animate-spin')} />,
  saved: <Check className="h-4 w-4" />,
  failed: <AlertCircle className="h-4 w-4" />,
})[face];

// The long ease into the disabled look is the fade.
const TONE: Partial<Record<SaveStatus, string>> = {
  saved: 'bg-success text-success-foreground hover:bg-success',
  failed: 'bg-destructive-fill text-destructive-foreground hover:bg-destructive-fill/90 focus-visible:ring-destructive-foreground',
};
const motion = (status: SaveStatus) => cn(
  'transition-[opacity,color,background-color,border-color]',
  status === 'clean' && 'duration-700 ease-out',
);

/** Every face sits in one grid cell, so the button is as wide as the widest and never shifts. */
function FaceStack({ status, iconOnly }: { status: SaveStatus; iconOnly: boolean }) {
  const { t } = useTranslation('editor');
  const current = faceOf(status);
  return (
    <span className="grid">
      {faces.map((face) => (
        <span
          key={face}
          aria-hidden={face !== current}
          data-save-face={face}
          className={cn(
            '[grid-area:1/1] flex items-center justify-center', motion(status),
            face === current ? 'opacity-100' : 'opacity-0',
          )}
        >
          {icon(face, face === current)}
          {!iconOnly && <span className="ml-2">{faceLabel(t, face)}</span>}
        </span>
      ))}
    </span>
  );
}

/**
 * The World Editor's Save split button. Its face shows the save state: Save, Saving…, Saved and then the muted
 * Save, or Failed until a save succeeds. A polite live region announces each state.
 */
export function SaveSplitButton({ status, onSave, menu, iconOnly = false }: {
  status: SaveStatus;
  onSave: () => void;
  menu: SplitButtonAction[];
  /** Mobile's footer face: the icon morphs and the tip names it. */
  iconOnly?: boolean;
}) {
  const { t } = useTranslation('editor');
  const failed = status === 'failed';
  const failedTip = t(($) => $.editor.saveSplitButton.failedTip);
  return (
    <>
      <SplitButton
        variant="default"
        side={iconOnly ? 'top' : 'bottom'}
        align="end"
        size={iconOnly ? 'icon' : 'sm'}
        // eslint-disable-next-line i18next/no-literal-string -- tour anchor id, not text
        tourAnchor="save"
        menu={menu}
        menuLabel={t(($) => $.editor.saveSplitButton.menuLabel)}
        label={iconOnly ? undefined : faceLabel(t, faceOf(status))}
        faceTip={failed ? failedTip : iconOnly ? t(($) => $.editor.saveSplitButton.saveTip) : t(($) => $.editor.saveSplitButton.saveTipWithChord)}
        // The icon-only face takes the tip as its name already.
        faceDescription={failed && !iconOnly ? failedTip : undefined}
        faceDisabled={status === 'clean'}
        faceAriaDisabled={status === 'saving' || status === 'saved'}
        faceClassName={cn(motion(status), TONE[status])}
        onClick={onSave}
      >
        <FaceStack status={status} iconOnly={iconOnly} />
      </SplitButton>
      <span className="sr-only" aria-live="polite">{announcement(t, status)}</span>
    </>
  );
}
