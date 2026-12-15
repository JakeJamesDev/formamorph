import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import {
  DAYPARTS, clockLabel, daypartAt, formatSpan, sameStoryMinute, untilDaypart, waitCeiling, type WorldCalendar,
} from '@/lib/gameClock';
import { DAYPART_LABELS } from '@/lib/routineTime';
import { cn } from '@/lib/utils';
import type { Daypart } from '@/types';

/** The fixed wait steps, in hours. */
const WAIT_STEPS = [0.25, 1, 4, 24] as const;
/** Clock order from dawn: the order a wait walks through the day. */
const WAIT_ORDER: readonly Daypart[] = [...DAYPARTS.slice(1), DAYPARTS[0]];

export interface ClockWaitProps {
  gameTime: number;
  calendar: WorldCalendar | undefined;
  /** The start of the clock entry the next edit merges into, which the one-year ceiling counts from. */
  mergedFrom: number | undefined;
  /** A past page, or a turn or a panel action is running (Q3). */
  disabled: boolean;
  /** The label the trigger shows. */
  label: React.ReactNode;
  tip: string;
  /** Moves the clock forward to `target`, in elapsed story hours. */
  onWait: (target: number) => void;
}

/** The status panel's clock: a button that opens the Wait popover. Nothing changes until the player confirms. */
export function ClockWait({ gameTime, calendar, mergedFrom, disabled, label, tip, onWait }: ClockWaitProps) {
  const { t } = useTranslation('play');
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(gameTime);
  const ceiling = waitCeiling(gameTime, mergedFrom);
  const unchanged = sameStoryMinute(target, gameTime, calendar);
  const change = unchanged ? t(($) => $.play.clockWait.noChange) : t(($) => $.play.clockWait.add, { span: formatSpan(target - gameTime) });
  const isOpen = open && !disabled;
  return (
    <Popover open={isOpen} onOpenChange={(next) => { if (next && disabled) return; if (next) setTarget(gameTime); setOpen(next); }}>
      <Tip tip={tip} labelsChild={false}>
        <PopoverTrigger asChild>
          {/* aria-disabled, not disabled: a locked clock still takes focus and hover, so its tip still shows. */}
          <button
            type="button"
            aria-disabled={disabled || undefined}
            aria-label={t(($) => $.play.clockWait.trigger, { time: clockLabel(gameTime, calendar) })}
            className={cn(
              'self-center flex items-center gap-1.5 rounded-sm px-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
              disabled
                ? 'cursor-default'
                : 'transition-colors hover:bg-accent popup-open:bg-accent [--state-layer:var(--accent-foreground)] pressed:shadow-[inset_0_0_0_100vmax_hsl(var(--state-layer)/0.1)]',
            )}
          >
            {label}
          </button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent className="w-72 p-3" align="center" collisionPadding={16}>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-4 gap-1">
            {WAIT_STEPS.map((hours) => {
              const span = formatSpan(hours);
              return (
                <Button
                  key={hours} size="sm" variant="outline" disabled={target + hours > ceiling}
                  aria-label={t(($) => $.play.clockWait.addLabel, { span })} onClick={() => setTarget(target + hours)}
                >
                  {t(($) => $.play.clockWait.add, { span })}
                </Button>
              );
            })}
          </div>
          <div>
            <p className="mb-1 text-meta text-muted-foreground">{t(($) => $.play.clockWait.until)}</p>
            <div className="grid grid-cols-3 gap-1">
              {WAIT_ORDER.map((part) => {
                const at = untilDaypart(part, target, calendar);
                return (
                  <Button
                    key={part} size="sm" variant="outline" disabled={at > ceiling}
                    aria-label={t(($) => $.play.clockWait.untilLabel, { daypart: DAYPART_LABELS[part] })} onClick={() => setTarget(at)}
                  >
                    {DAYPART_LABELS[part]}
                  </Button>
                );
              })}
            </div>
          </div>
          <Button size="sm" variant="ghost" className="self-start" disabled={unchanged} onClick={() => setTarget(gameTime)}>
            {t(($) => $.play.clockWait.reset)}
          </Button>
          <p className="text-meta text-muted-foreground" aria-live="polite">
            {t(($) => $.play.clockWait.preview, { time: clockLabel(target, calendar), daypart: DAYPART_LABELS[daypartAt(target, calendar)], change })}
          </p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{t(($) => $.play.clockWait.cancel)}</Button>
            <Button size="sm" disabled={unchanged} onClick={() => { onWait(target); setOpen(false); }}>
              {t(($) => $.play.clockWait.confirm)}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
