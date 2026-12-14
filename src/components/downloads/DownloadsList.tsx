import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toastError } from '@/lib/linkToast';
import { useDownloadItems } from '@/lib/downloads/downloadsApp';
import type { DownloadId, Downloads } from '@/lib/downloads/downloads';
import { downloadCopy } from './downloadCopy';
import { DownloadRow } from './DownloadRow';

const shownIds = (source: Downloads) => source.getItems().filter((item) => !item.hidden).map((item) => item.id);

/** One row per item that concerns this device. The rows are chosen as the list opens, so none moves later. */
export function DownloadsList({ source }: { source: Downloads }) {
  const { t } = useTranslation('game');
  const items = useDownloadItems(source);
  const [opened, setOpened] = useState(() => ({ source, ids: shownIds(source) }));
  if (opened.source !== source) setOpened({ source, ids: shownIds(source) });
  // The browser can clear a cache, and play fills the image cache, so each opening reads the device again.
  useEffect(() => { source.refresh(); }, [source]);
  const remove = (id: DownloadId) => {
    source.remove(id).catch((error: unknown) => {
      toastError(error, { headline: t(($) => $.game.downloads.deleteFailed, { name: downloadCopy(id).name }) });
    });
  };
  return items.filter((item) => opened.ids.includes(item.id)).map((item) => (
    <DownloadRow
      key={item.id}
      item={item}
      onDownload={() => source.download(item.id)}
      onCancel={() => source.cancel(item.id)}
      onDelete={() => remove(item.id)}
    />
  ));
}
