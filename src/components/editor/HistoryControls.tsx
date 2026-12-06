import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, History, Redo2, Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  createTooltipHandle, Tip, Tooltip, TooltipPopup, TooltipPortal, TooltipPositioner, TooltipTrigger,
} from '@/components/ui/tooltip';
import { MENU_ROW } from '@/components/menuRow';
import { joinLabelParts, type StepLabelParts } from '@/lib/editorHistoryLabels';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { cn } from '@/lib/utils';
import { Meta } from '@/components/ui/typography';

/** What the controls read: the rows to list and the positions of the cursor and the Saved marker. */
export interface HistoryView {
  canUndo: boolean;
  canRedo: boolean;
  /** One set of label parts per Step, oldest first. */
  rows: readonly StepLabelParts[];
  /** How many Steps are applied. 0 is the World opened head. */
  cursor: number;
  /** The cursor position at the last save, or null. */
  saved: number | null;
  undo(): void;
  redo(): void;
  /** Moves to a list position. 0 is the World opened head. */
  jump(position: number): void;
}

function SavedMarker() {
  const { t } = useTranslation('editor');
  return (
    <Meta as="div" className="flex items-center gap-2 px-2 py-0.5">
      <Save className="h-3 w-3" aria-hidden />
      {t(($) => $.editor.historyControls.saved)}
      <Separator className="w-auto flex-grow" />
    </Meta>
  );
}

// Brings the current row into view when the list opens or the cursor moves off-screen.
const showRow = (row: HTMLElement | null) => row?.scrollIntoView?.({ block: 'nearest' });

/**
 * A Step's label in parts: a named row sets its name and field chip over the muted verb and type.
 * `wrapped` is the tip's form: the name wraps instead of truncating, and the chip wraps under it.
 */
function StepRowLabel({ parts: { verb, type, name, field }, wrapped = false }: { parts: StepLabelParts; wrapped?: boolean }) {
  // Flex drops the space nodes from layout; they keep the row's text readable as words.
  const verbType = <><span className="shrink-0">{verb}</span>{type && <> <span className="shrink-0">{type}</span></>}</>;
  const chip = field && <> <span className="shrink-0 rounded border px-1 text-meta opacity-80">{field}</span></>;
  const line = cn('flex min-w-0 items-baseline gap-1', wrapped && 'flex-wrap');
  if (!name) return <span className={cn(line, 'flex-grow')} data-step-label="">{verbType}{chip}</span>;
  return (
    <span className="flex min-w-0 flex-grow flex-col" data-step-label="">
      <span className={line}>
        <span className={cn('min-w-0 italic', wrapped ? 'break-words' : 'truncate')}>{name}</span>
        {chip}
      </span>
      {' '}
      {/* Opacity, not a gray, so the muting stacks with an undone row's dimming. */}
      <span className="flex items-center gap-1 text-meta opacity-60">{verbType}</span>
    </span>
  );
}

/** Whether any part of a row's label is cut off at the row's current width. */
const labelCutOff = (row: Element) => {
  const label = row.querySelector('[data-step-label]');
  return !!label && [label, ...label.querySelectorAll('*')].some((part) => part.scrollWidth > part.clientWidth);
};

type StepTipHandle = ReturnType<typeof createTooltipHandle<StepLabelParts>>;

/** The whole label of a cut-off row, beside the list. A row shown in full opens none. */
function StepRowTip({ handle }: { handle: StepTipHandle }) {
  return (
    <Tooltip
      handle={handle}
      onOpenChange={(next, details) => {
        // Measured at open time: the popover width and the text can change after render.
        const cutOff = !!details.trigger && labelCutOff(details.trigger);
        if (!next || cutOff) return;
        details.cancel();
        // A move from a cut-off row's open tip onto a row that fits would otherwise keep that tip.
        handle.close();
      }}
    >
      {({ payload }) => payload && (
        <TooltipPortal>
          <TooltipPositioner side="left">
            <TooltipPopup className="max-w-72 text-label" data-step-tip="">
              <StepRowLabel parts={payload} wrapped />
            </TooltipPopup>
          </TooltipPositioner>
        </TooltipPortal>
      )}
    </Tooltip>
  );
}

/** The head row, every Step, the Saved marker and the dimmed future. A click on a row only jumps. */
export function HistoryList({ history }: { history: HistoryView }) {
  const { t } = useTranslation('editor');
  const { rows, cursor, saved, jump } = history;
  const [tipHandle] = useState(() => createTooltipHandle<StepLabelParts>());
  return (
    <div className="flex flex-col">
      <StepRowTip handle={tipHandle} />
      <button
        type="button"
        className={cn(MENU_ROW, 'text-meta text-muted-foreground', cursor === 0 && 'bg-accent')}
        ref={cursor === 0 ? showRow : undefined}
        onClick={() => jump(0)}
        aria-current={cursor === 0 ? 'step' : undefined}
      >
        {t(($) => $.editor.historyControls.worldOpened)}
      </button>
      {saved === 0 && <SavedMarker />}
      {rows.map((row, i) => {
        const done = i < cursor;
        const current = i === cursor - 1;
        const label = joinLabelParts(row);
        return (
          // eslint-disable-next-line react/no-array-index-key -- a Step has no id; the list is its position
          <div key={i}>
            <TooltipTrigger
              handle={tipHandle}
              payload={row}
              render={(
                <button
                  type="button"
                  className={cn(MENU_ROW, !done && 'text-muted-foreground/60', current && 'bg-accent')}
                  ref={current ? showRow : undefined}
                  onClick={() => jump(i + 1)}
                  aria-label={done ? label : t(($) => $.editor.historyControls.undoneRow, { label })}
                  aria-current={current ? 'step' : undefined}
                  data-undone={done ? undefined : 'true'}
                >
                  <StepRowLabel parts={row} />
                  {current && <Meta>{t(($) => $.editor.historyControls.now)}</Meta>}
                </button>
              )}
            />
            {saved === i + 1 && <SavedMarker />}
          </div>
        );
      })}
    </div>
  );
}

/** One move's button: Undo or Redo, with the chord in its tip. */
function HistoryFace({ move, history, disabled, className, size }: {
  move: 'undo' | 'redo'; history: HistoryView; disabled: boolean; className?: string; size: 'sm' | 'icon';
}) {
  const { t } = useTranslation('editor');
  const undo = move === 'undo';
  const Icon = undo ? Undo2 : Redo2;
  return (
    <Tip tip={undo ? t(($) => $.editor.historyControls.undoTip) : t(($) => $.editor.historyControls.redoTip)} labelsChild={false}>
      <Button
        variant="ghost" size={size} className={className} onClick={undo ? history.undo : history.redo}
        disabled={disabled || !(undo ? history.canUndo : history.canRedo)}
        aria-label={undo ? t(($) => $.editor.historyControls.undo) : t(($) => $.editor.historyControls.redo)}
      >
        <Icon className="h-4 w-4" />
      </Button>
    </Tip>
  );
}

const PILL_FACE = 'h-8 rounded-none border-y border-l px-2.5';

/**
 * The app bar's history control. Desktop is a split pill: Undo, Redo and a chevron that opens the list.
 * Mobile is one History icon whose popover carries Undo and Redo in its head.
 */
export function HistoryControls({ history, layout, disabled = false, openRequest = false, fieldAttributes }: {
  history: HistoryView;
  layout: 'pill' | 'icon';
  disabled?: boolean;
  /** Opens the list whenever it turns true (the dev route). */
  openRequest?: boolean;
  /** The Take Me There attribute for the control: on the pill's group, or on the icon button. */
  fieldAttributes?: TargetAttribute;
}) {
  const { t } = useTranslation('editor');
  const historyLabel = t(($) => $.editor.historyControls.history);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openRequest && !disabled) setOpen(true); }, [openRequest, disabled]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  const pill = layout === 'pill';
  const trigger: ReactNode = (
    <Tip tip={historyLabel} labelsChild={false}>
      <PopoverTrigger asChild pressOpen>
        <Button
          variant={open ? 'secondary' : 'ghost'}
          size={pill ? 'sm' : 'icon'}
          className={pill ? 'h-8 rounded-l-none rounded-r-md border px-1.5' : undefined}
          aria-label={historyLabel}
          aria-pressed={open}
          disabled={disabled}
          {...(pill ? undefined : fieldAttributes)}
        >
          {pill ? <ChevronDown className="h-3.5 w-3.5" /> : <History className="h-4 w-4" />}
        </Button>
      </PopoverTrigger>
    </Tip>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {pill ? (
        <div className="flex items-center" role="group" aria-label={historyLabel} {...fieldAttributes}>
          <HistoryFace move="undo" history={history} disabled={disabled} size="sm" className={cn(PILL_FACE, 'rounded-l-md')} />
          <HistoryFace move="redo" history={history} disabled={disabled} size="sm" className={PILL_FACE} />
          {trigger}
        </div>
      ) : trigger}
      {/* portal={false}: the editor can render inside a modal Dialog, whose scroll lock swallows wheel events
          on portaled content. align="end" keeps the bubble under the control at the bar's right edge. */}
      <PopoverContent
        portal={false}
        align="end"
        sideOffset={8}
        className="flex w-80 max-w-[90vw] flex-col p-2"
        aria-label={historyLabel}
      >
        <div className="flex items-center gap-2 pb-1">
          <History className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          <Meta className="font-medium">{historyLabel}</Meta>
          {!pill && (
            <span className="ml-auto flex items-center">
              <HistoryFace move="undo" history={history} disabled={disabled} size="icon" />
              <HistoryFace move="redo" history={history} disabled={disabled} size="icon" />
            </span>
          )}
        </div>
        <ScrollArea className="max-h-[50vh]">
          <HistoryList history={history} />
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
