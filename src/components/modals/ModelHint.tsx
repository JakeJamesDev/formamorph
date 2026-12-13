import { useTranslation } from 'react-i18next';
import { ModelDownloadBar, toMegabytes } from '@/components/formaquestion/ModelDownloadBar';
import { HeldLine } from '@/components/SettingsRows';
import { TruncatedText } from '@/components/TruncatedText';
import { Hint } from '@/components/ui/typography';
import { EMBEDDING_MODEL_BYTES } from '@/lib/embeddingModelFiles';
import type { EmbeddingModelRow } from '@/lib/embeddingModelState';
import type { EmbeddingDownload } from './useEmbeddingDownload';

/**
 * The description line of a setting that can start the embedding model's download. The progress, or the error
 * with Retry, takes the line's place in a row the player used. The line keeps the height of its tallest text.
 */
export function ModelHint({ row, model, description, showsSize = true, reason = null, reasons = [] }: {
  row: EmbeddingModelRow;
  model: EmbeddingDownload;
  description: string;
  /** Gives the download size while the model is missing. */
  showsSize?: boolean;
  /** Why the setting has no effect now, shown in place of everything else. */
  reason?: string | null;
  /** Every text `reason` can have, so the line holds room for each. */
  reasons?: readonly string[];
}) {
  const { t } = useTranslation('settings');
  const withSize = t(($) => $.settings.outputSettingsSection.descriptionWithSize, { description, megabytes: toMegabytes(EMBEDDING_MODEL_BYTES) });
  const reserve = [showsSize ? withSize : description, ...reasons];
  const used = reason === null && model.rows.includes(row);

  if (used && model.downloading) {
    return <HeldLine reserve={reserve}><ModelDownloadBar progress={model.progress} /></HeldLine>;
  }
  if (used && model.error !== null) {
    return (
      <HeldLine reserve={reserve}>
        <div className="flex items-center gap-2 text-helper">
          <TruncatedText className="text-destructive" text={t(($) => $.settings.outputSettingsSection.downloadFailed, { error: model.error })} />
          <button
            type="button"
            onClick={() => model.start(row)}
            className="relative shrink-0 rounded-sm text-primary underline underline-offset-2 outline-none before:absolute before:-inset-y-2 before:inset-x-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {t(($) => $.settings.outputSettingsSection.retry)}
          </button>
        </div>
      </HeldLine>
    );
  }
  return <HeldLine reserve={reserve}><Hint as="div">{reason ?? (showsSize && model.missing ? withSize : description)}</Hint></HeldLine>;
}
