import React from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Meta } from '@/components/ui/typography';
import { cn } from '@/lib/utils';
import { Amount } from './ChangeList';
import { facetLabel, numberText, sourceName, timeText } from './modifierText';
import type { RegenUnit } from '@/types';
import type { ModifierLineView, StatBreakdownView, StatFacet } from './types';

const HOVER_OPEN_MS = 200;
const HOVER_CLOSE_MS = 150;
const boundFacets: readonly Exclude<StatFacet, 'value'>[] = ['max', 'min', 'regen'];

/** One line: source, time left, then the amount. */
function Line({ name, time, children }: { name: string; time?: string | null; children: React.ReactNode }) {
  return (
    <li className="flex items-baseline gap-2 py-0.5 text-meta">
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {time && <Meta className="shrink-0">{time}</Meta>}
      <span className="w-16 shrink-0 text-right tabular-nums">{children}</span>
    </li>
  );
}

const modifierLine = (line: ModifierLineView, facet: StatFacet, per?: RegenUnit) => (
  <Line key={line.key} name={sourceName(line.source) ?? ''} time={timeText(line.time)}>
    <Amount amount={line.amount} facet={facet} per={per} />
  </Line>
);

/** The lines of one stat's breakdown: the stat and its value, Base, the value's Modifiers, then each bound facet that has any. */
export function StatBreakdownList({ statName, value, view }: { statName: string; value: number; view: StatBreakdownView }) {
  const { t } = useTranslation('play');
  return (
    <div aria-label={t(($) => $.play.statBreakdown.label, { stat: statName })} role="group">
      <div className="mb-1 flex items-baseline gap-2 border-b border-border pb-1">
        <span className="min-w-0 flex-1 truncate font-semibold">{statName}</span>
        <span className="font-semibold tabular-nums">{numberText(value)}</span>
      </div>
      <ul>
        <Line name={t(($) => $.play.statBreakdown.base)}>{numberText(view.base)}</Line>
        {(view.facets.value ?? []).map((line) => modifierLine(line, 'value'))}
      </ul>
      {boundFacets.map((facet) => {
        const lines = view.facets[facet] ?? [];
        if (lines.length === 0) return null;
        return (
          <div key={facet} className="mt-1.5">
            <Meta as="p" className="font-medium">{facetLabel(facet)}</Meta>
            <ul>{lines.map((line) => modifierLine(line, facet, view.regenUnit))}</ul>
          </div>
        );
      })}
    </div>
  );
}

/** Breakdowns open now, and when the last one closed: while one is open or just closed, the next opens at once. */
let openCount = 0;
let warmUntil = 0;
const WARM_MS = 400;

/**
 * Opens a stat's breakdown over the panel: on hover with a mouse, on tap or click otherwise. It floats, so
 * opening it moves no row. Unpinned, it lets the pointer through to the rows under it, so the mouse moves
 * straight from one row's breakdown to the next; a click pins it.
 */
export function StatBreakdownPopover({ statName, value, view, defaultOpen = false, children }: {
  statName: string;
  value: number;
  view: StatBreakdownView;
  defaultOpen?: boolean;
  /** The trigger: one element that takes a ref. */
  children: React.ReactElement;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [pinned, setPinned] = React.useState(defaultOpen);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  React.useEffect(() => {
    if (!open) return;
    openCount += 1;
    return () => { openCount -= 1; warmUntil = Date.now() + WARM_MS; };
  }, [open]);
  const change = (next: boolean) => {
    clearTimeout(timer.current);
    if (!next) setPinned(false);
    setOpen(next);
  };
  const hover = (next: boolean) => (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse' || pinned) return;
    clearTimeout(timer.current);
    const warm = openCount > 0 || Date.now() < warmUntil;
    const delay = next ? (warm ? 0 : HOVER_OPEN_MS) : HOVER_CLOSE_MS;
    if (delay === 0) setOpen(next);
    else timer.current = setTimeout(() => setOpen(next), delay);
  };
  const click = (event: React.MouseEvent) => {
    // Handled here, so a click on a breakdown the hover already opened pins it rather than closing it.
    event.preventDefault();
    if (pinned) { change(false); return; }
    setPinned(true);
    change(true);
  };

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild onPointerEnter={hover(true)} onPointerLeave={hover(false)} onClick={click}>
        {children}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        className={cn('w-72 p-3', !pinned && 'pointer-events-none')}
        data-pass-through={pinned ? undefined : ''}
        // Focus stays on the page: handing it back on close would dismiss the next row's breakdown.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onFocusOutside={(event) => { if (!pinned) event.preventDefault(); }}
      >
        <StatBreakdownList statName={statName} value={value} view={view} />
      </PopoverContent>
    </Popover>
  );
}
