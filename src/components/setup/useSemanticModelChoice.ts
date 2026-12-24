import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadCopy } from '@/components/downloads/downloadCopy';
import type { DownloadItem } from '@/lib/downloads/downloads';
import { downloads, useDownloadItems, useDownloadsSource } from '@/lib/downloads/downloadsApp';
import { markSemanticModelTold } from '@/lib/firstTimeFlowStore';
import { sendFunnelStep } from '@/lib/funnel';
import { toastError } from '@/lib/linkToast';

export interface SemanticModelChoice {
  item: DownloadItem;
  /** Something uses the model. */
  on: boolean;
  setOn: (on: boolean) => void;
  retry: () => void;
}

/**
 * The Semantic Model as one choice. `shown` is true while its line is on screen: that tells the player, and the
 * download starts then. Off deletes the files and turns off every use. Keep the hook mounted for as long as the
 * player can come back to the line, because On restores what Off changed. A failure on screen counts for `place`.
 */
export function useSemanticModelChoice(shown: boolean, place: 'semantic_setup' | 'semantic_notice'): SemanticModelChoice | null {
  const { t } = useTranslation('game');
  const source = useDownloadsSource();
  const item = useDownloadItems(source).find(({ id }) => id === 'semanticModel');
  const on = !!item && item.usedBy.length > 0;
  const restore = useRef<(() => void) | null>(null);
  const removal = useRef<Promise<void>>(Promise.resolve());

  // The dev route's samples tell nobody anything.
  useEffect(() => { if (shown && source === downloads()) markSemanticModelTold(); }, [shown, source]);
  const failed = shown && on && item.phase === 'failed';
  useEffect(() => { if (failed) sendFunnelStep(`${place}_failed`); }, [failed, place]);
  useEffect(() => {
    if (!shown || !on) return;
    const deleted = removal.current;
    // Files not yet deleted read as a model on the device. A download that failed waits for Retry.
    // The line can close first: the player's choice still stands.
    void deleted.then(() => source.look('semanticModel')).then((found) => {
      if (removal.current === deleted && found?.phase === 'absent' && found.usedBy.length > 0) source.download('semanticModel');
    });
  }, [shown, on, source]);

  if (!item) return null;
  return {
    item,
    on,
    setOn(next) {
      if (next) {
        (restore.current ?? source.remember('semanticModel'))();
        restore.current = null;
        return;
      }
      restore.current = source.remember('semanticModel');
      removal.current = source.remove('semanticModel').catch((error: unknown) => {
        toastError(error, { headline: t(($) => $.game.downloads.deleteFailed, { name: downloadCopy('semanticModel').name }) });
      });
    },
    retry: () => source.download('semanticModel'),
  };
}
