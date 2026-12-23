import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadCopy, sizeLine } from '@/components/downloads/downloadCopy';
import { ModelDownloadBar } from '@/components/formaquestion/ModelDownloadBar';
import { HeldLine } from '@/components/SettingsRows';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { FieldError, Hint } from '@/components/ui/typography';
import type { SemanticModelChoice } from './useSemanticModelChoice';

/** The Semantic Model on one step: its switch, what it does, and its download. One height in every state. */
export function SemanticModelLine({ item, on, setOn, retry }: SemanticModelChoice) {
  const { t } = useTranslation('game');
  const id = useId();
  const { name } = downloadCopy(item.id);
  const failedText = t(($) => $.game.setup.semanticModel.failed);
  const offText = t(($) => $.game.setup.semanticModel.off);
  const failed = on && item.phase === 'failed';
  const status = () => {
    if (failed) return <FieldError as="span">{failedText}</FieldError>;
    if (item.phase === 'ready') return <Hint as="span">{sizeLine(item)}</Hint>;
    if (!on) return <Hint as="span">{offText}</Hint>;
    return (
      <ModelDownloadBar
        label={t(($) => $.game.downloads.progressLabel, { name })}
        progress={item.phase === 'downloading' ? item.progress : null}
      />
    );
  };
  return (
    <div className="flex items-start gap-3">
      <Checkbox id={id} checked={on} onCheckedChange={(next) => setOn(next === true)} aria-describedby={`${id}-hint`} className="mt-0.5" />
      <div className="min-w-0 flex-1 space-y-1">
        <Label htmlFor={id}>{name}</Label>
        <Hint id={`${id}-hint`}>{t(($) => $.game.setup.semanticModel.hint)}</Hint>
        <div data-semantic-model-status className="flex items-center gap-3">
          <div className="min-w-0 flex-1"><HeldLine reserve={[failedText, offText]}>{status()}</HeldLine></div>
          {/* Retry keeps its room, so the text beside it never wraps another way. */}
          <Button
            variant="outline"
            size="sm"
            style={failed ? undefined : { visibility: 'hidden' }}
            aria-label={t(($) => $.game.downloads.retryNamed, { name })}
            onClick={retry}
          >
            {t(($) => $.game.downloads.retry)}
          </Button>
        </div>
      </div>
    </div>
  );
}
