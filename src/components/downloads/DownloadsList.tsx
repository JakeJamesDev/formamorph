import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toastError } from '@/lib/linkToast';
import { useDownloadItems } from '@/lib/downloads/downloadsApp';
import type { DownloadId, Downloads } from '@/lib/downloads/downloads';
import { downloadCopy } from './downloadCopy';
import { DownloadRow } from './DownloadRow';

/** Every item of a downloads module, one row each. */
export function DownloadsList({ source }: { source: Downloads }) {
  const { t } = useTranslation('game');
  const items = useDownloadItems(source);
  // The browser can clear a cache, and play fills the image cache, so each opening reads the device again.
  useEffect(() => { source.refresh(); }, [source]);
  const remove = (id: DownloadId) => {
    source.remove(id).catch((error: unknown) => {
      toastError(error, { headline: t(($) => $.game.downloads.deleteFailed, { name: downloadCopy(id).name }) });
    });
  };
  return items.map((item) => (
    <DownloadRow
      key={item.id}
      item={item}
      onDownload={() => source.download(item.id)}
      onCancel={() => source.cancel(item.id)}
      onDelete={() => remove(item.id)}
    />
  ));
}
