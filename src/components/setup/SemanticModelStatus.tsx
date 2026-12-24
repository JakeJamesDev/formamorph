import { useTranslation } from 'react-i18next';
import { downloadCopy, sizeLine } from '@/components/downloads/downloadCopy';
import { ModelDownloadBar } from '@/components/formaquestion/ModelDownloadBar';
import { HeldLine } from '@/components/SettingsRows';
import { Button } from '@/components/ui/button';
import { FieldError, Hint } from '@/components/ui/typography';
import type { SemanticModelChoice } from './useSemanticModelChoice';

interface SemanticModelStatusProps extends Pick<SemanticModelChoice, 'item' | 'on' | 'retry'> {
  /** Takes only the room of what shows, for a place where the failure moves no control. */
  fitted?: boolean;
}

/** The Semantic Model's download: its progress, its size, or its failure with Retry. One height in every state, unless `fitted`. */
export function SemanticModelStatus({ item, on, retry, fitted = false }: SemanticModelStatusProps) {
  const { t } = useTranslation('game');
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
    <div data-semantic-model-status className="flex items-center gap-3">
      <div className="min-w-0 flex-1">{fitted ? status() : <HeldLine reserve={[failedText, offText]}>{status()}</HeldLine>}</div>
      {/* Retry keeps its room, so the text beside it never wraps another way. */}
      {(failed || !fitted) && (
        <Button
          variant="outline"
          size="sm"
          style={failed ? undefined : { visibility: 'hidden' }}
          aria-label={t(($) => $.game.downloads.retryNamed, { name })}
          onClick={retry}
        >
          {t(($) => $.game.downloads.retry)}
        </Button>
      )}
    </div>
  );
}
