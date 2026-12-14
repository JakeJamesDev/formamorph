import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ModelDownloadBar } from '@/components/formaquestion/ModelDownloadBar';
import { HeldLine, Row } from '@/components/SettingsRows';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { QuietTrashButton } from '@/components/ui/quiet-trash-button';
import { Tip } from '@/components/ui/tooltip';
import { Hint, Meta } from '@/components/ui/typography';
import { formatList } from '@/i18n/formatLocale';
import type { DownloadItem } from '@/lib/downloads/downloads';
import { cn } from '@/lib/utils';
import { downloadCopy, sizeLine } from './downloadCopy';

export interface DownloadActions {
  onDownload: () => void;
  onCancel: () => void;
  onDelete: () => void;
}

/** An error cut at the height of `room`. Its full text then opens on hover, on focus and on a tap. */
export function HeldError({ text, room }: { text: string; room: HTMLElement | null }) {
  const line = useRef<HTMLParagraphElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const p = line.current;
    if (!room || !p) return;
    const measure = () => {
      const fits = Math.max(1, Math.floor(room.clientHeight / (parseFloat(getComputedStyle(p).lineHeight) || 1)));
      p.style.webkitLineClamp = String(fits);
      setCut(p.scrollHeight > p.clientHeight + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(room);
    return () => observer.disconnect();
  }, [room, text]);
  return (
    <div className="relative">
      <p ref={line} aria-hidden={cut || undefined} className="line-clamp-1 break-words text-helper text-destructive">{text}</p>
      {cut && (
        <Popover>
          <Tip tip={text}>
            <PopoverTrigger asChild>
              <button type="button" className="absolute inset-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" />
            </PopoverTrigger>
          </Tip>
          <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] break-words text-helper">{text}</PopoverContent>
        </Popover>
      )}
    </div>
  );
}

const SIZE_LINE = 'mt-0.5 tabular-nums';
/** Keeps a line's height while it has no text. */
const BLANK = '\u00a0';

/**
 * What the download does, its progress, its error, or why this device can't use it, with the size under it. One
 * height while a download starts, runs, ends or fails: an invisible copy of the tallest text holds it. `centered`
 * puts the lines in the middle of that height, for a row that centers its label and its buttons.
 */
export function DownloadStatus({ item, centered }: { item: DownloadItem; centered?: boolean }) {
  const { t } = useTranslation('game');
  const [room, setRoom] = useState<HTMLElement | null>(null);
  const { name, description, messages, failure, amount, longestSize = BLANK } = downloadCopy(item.id);
  const status = () => {
    if (item.phase === 'downloading' && !item.step) {
      return (
        <ModelDownloadBar
          label={t(($) => $.game.downloads.progressLabel, { name })}
          progress={item.progress}
          amount={amount}
          note={item.updates ? t(($) => $.game.downloads.updating) : undefined}
        />
      );
    }
    if (item.phase === 'failed') return <HeldError text={failure(item.error ?? '')} room={room} />;
    return <Hint as="div">{item.unsupported ?? item.step ?? item.notice ?? description}</Hint>;
  };
  return (
    <div className="grid min-w-0 [&>*]:col-start-1 [&>*]:row-start-1 [&>*]:min-w-0">
      <div aria-hidden className="invisible">
        <div ref={setRoom}><HeldLine reserve={[description, ...messages]}>{null}</HeldLine></div>
        <Meta as="div" data-text={longestSize} className={cn(SIZE_LINE, 'before:content-[attr(data-text)]')} />
      </div>
      <div data-download-lines className={cn(centered && 'self-center')}>
        {status()}
        <Meta as="div" className={SIZE_LINE}>{sizeLine(item) || BLANK}</Meta>
      </div>
    </div>
  );
}

/**
 * Download, Cancel and Retry share one slot, which is empty when nothing is left to do. The slot is as wide as
 * its longest label in the language of the app, so no state moves a control. `marksDone` shows in it that the
 * files of the last download are in.
 */
export function DownloadAction({ item, onDownload, onCancel, marksDone }: {
  item: DownloadItem;
  marksDone?: boolean;
} & Omit<DownloadActions, 'onDelete'>) {
  const { t } = useTranslation(['game', 'shared']);
  const { name } = downloadCopy(item.id);
  const labels = {
    download: t(($) => $.game.downloads.download),
    cancel: t(($) => $.shared.buttons.cancel),
    retry: t(($) => $.game.downloads.retry),
  };
  const action = !item.canDownload || item.phase === 'ready' || item.step ? null
    : item.phase === 'downloading' ? { label: labels.cancel, name: t(($) => $.game.downloads.cancelNamed, { name }), run: onCancel }
      : item.phase === 'failed' ? { label: labels.retry, name: t(($) => $.game.downloads.retryNamed, { name }), run: onDownload }
        : { label: labels.download, name: t(($) => $.game.downloads.downloadNamed, { name }), run: onDownload };
  return (
    <div className="grid shrink-0 items-center [&>*]:col-start-1 [&>*]:row-start-1">
      {Object.values(labels).map((label) => (
        <span key={label} aria-hidden data-text={label} className="invisible h-0 border px-3 text-label font-medium before:content-[attr(data-text)]" />
      ))}
      {action && (
        <Button variant="outline" size="sm" className="w-full" aria-label={action.name} disabled={item.unsupported !== null} onClick={action.run}>
          {action.label}
        </Button>
      )}
      {marksDone && item.finished && (
        <Meta as="div" className="flex items-center justify-center gap-1">
          <Check className="h-4 w-4 shrink-0" aria-hidden />
          {t(($) => $.game.downloads.done)}
        </Meta>
      )}
    </div>
  );
}

/** The action slot, and Delete in its own. */
export function DownloadControls({ item, onDownload, onCancel, onDelete }: { item: DownloadItem } & DownloadActions) {
  const { t } = useTranslation('game');
  const { name, afterDelete, size: sizeText } = downloadCopy(item.id);
  const size = sizeText(item.storedBytes);
  const frees = item.usedBy.length > 0
    ? t(($) => $.game.downloads.turnsOffAndFrees, { settings: formatList(item.usedBy, 'conjunction'), size })
    : t(($) => $.game.downloads.frees, { size });
  return (
    <div className="flex shrink-0 items-center gap-1">
      <DownloadAction item={item} onDownload={onDownload} onCancel={onCancel} />
      <ConfirmDialog
        destructive
        title={t(($) => $.game.downloads.deleteTitle, { name })}
        description={item.deleteWarning
          ? t(($) => $.game.downloads.deleteDescriptionWithWarning, { frees, warning: item.deleteWarning, afterDelete })
          : t(($) => $.game.downloads.deleteDescription, { frees, afterDelete })}
        confirmLabel={t(($) => $.game.downloads.delete)}
        onConfirm={onDelete}
      >
        <QuietTrashButton label={t(($) => $.game.downloads.deleteNamed, { name })} disabled={item.storedBytes === 0} />
      </ConfirmDialog>
    </div>
  );
}

/** One download in the list: its name, its status line, its size, and the two slots of its actions. */
export function DownloadRow({ item, ...actions }: { item: DownloadItem } & DownloadActions) {
  return (
    <Row label={downloadCopy(item.id).name}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1"><DownloadStatus item={item} centered /></div>
        <DownloadControls item={item} {...actions} />
      </div>
    </Row>
  );
}
