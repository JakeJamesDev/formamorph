import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { canStep, type FullScreenView, type ReaderHistory } from '@/lib/formaquestion/readerHistory';

/** The Back and Forward buttons that move through the reader's history. A button is off where its direction has no entry. */
export function ReaderHistoryButtons({ history, fullScreen, onStep }: {
  history: ReaderHistory;
  /** Set in the full screen, which steps over what it cannot show. */
  fullScreen?: FullScreenView;
  onStep: (delta: -1 | 1) => void;
}) {
  const { t } = useTranslation('help');
  return (
    <div role="group" aria-label={t(($) => $.help.guide.readerHistory)} className="flex items-center">
      <StepButton
        label={t(($) => $.help.guide.back)}
        tip={t(($) => $.help.guide.backTip)}
        // eslint-disable-next-line i18next/no-literal-string -- aria-keyshortcuts key names
        shortcut="Alt+ArrowLeft"
        icon={ChevronLeft}
        disabled={!canStep(history, -1, fullScreen)}
        onClick={() => onStep(-1)}
      />
      <StepButton
        label={t(($) => $.help.guide.forward)}
        tip={t(($) => $.help.guide.forwardTip)}
        // eslint-disable-next-line i18next/no-literal-string -- aria-keyshortcuts key names
        shortcut="Alt+ArrowRight"
        icon={ChevronRight}
        disabled={!canStep(history, 1, fullScreen)}
        onClick={() => onStep(1)}
      />
    </div>
  );
}

function StepButton({ label, tip, shortcut, icon: Icon, disabled, onClick }: {
  label: string;
  /** The label with its shortcut, as the tip shows it. */
  tip: string;
  /** The shortcut as `aria-keyshortcuts` names it. */
  shortcut: string;
  icon: LucideIcon;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Tip tip={tip}>
      <Button variant="ghost" size="icon" aria-label={label} aria-keyshortcuts={shortcut} disabled={disabled} onClick={onClick} className="h-8 w-8">
        <Icon aria-hidden className="h-4 w-4" />
      </Button>
    </Tip>
  );
}
