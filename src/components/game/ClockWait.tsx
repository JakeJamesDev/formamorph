import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Minus, Plus } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tip } from '@/components/ui/tooltip';
import { TimeColumns, usesTwelveHourClock } from '@/components/ui/date-time-field';
import {
  DAYPARTS, clampClockEdit, clockFloor, clockLabel, clockReading, daypartAt, elapsedAtDayTime, formatSpan, sameStoryMinute, untilDaypart, waitCeiling,
  type WorldCalendar,
} from '@/lib/gameClock';
import { DAYPART_LABELS } from '@/lib/routineTime';
import { cn } from '@/lib/utils';
import type { Daypart } from '@/types';

/** The fixed wait steps, in hours. */
const WAIT_STEPS = [0.25, 1, 4, 24] as const;
/** Clock order from dawn: the order a wait walks through the day. */
const WAIT_ORDER: readonly Daypart[] = [...DAYPARTS.slice(1), DAYPARTS[0]];

type ClockTab = 'wait' | 'set';
/** A Set Time draft: a 1-based day and a time of day. */
interface DayTime { day: number; hour: number; minute: number }

const pad = (n: number) => String(n).padStart(2, '0');
const dayTimeOf = (elapsed: number, calendar: WorldCalendar | undefined): DayTime => {
  const { day, hour, minute } = clockReading(elapsed, calendar);
  return { day, hour, minute };
};

export interface ClockWaitProps {
  gameTime: number;
  calendar: WorldCalendar | undefined;
  /** The start of the clock entry the next edit merges into, which the one-year caps count from. */
  mergedFrom: number | undefined;
  /** A past page, or a turn or a panel action is running (Q3). */
  disabled: boolean;
  /** The label the trigger shows. */
  label: React.ReactNode;
  tip: string;
  /** Moves the clock to `target`, in elapsed story hours, forward or back. */
  onSetClock: (target: number) => void;
}

/** The status panel's clock: a button that opens the Wait and Set Time popover. Nothing changes until the player confirms. */
export function ClockWait({ gameTime, calendar, mergedFrom, disabled, label, tip, onSetClock }: ClockWaitProps) {
  const { t } = useTranslation('play');
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ClockTab>('wait');
  const [waitTarget, setWaitTarget] = useState(gameTime);
  const [draft, setDraft] = useState<DayTime>(() => dayTimeOf(gameTime, calendar));
  const hour12 = useMemo(usesTwelveHourClock, []);
  const ceiling = waitCeiling(gameTime, mergedFrom);
  const floor = clockFloor(gameTime, mergedFrom);
  const first = dayTimeOf(floor, calendar);
  const last = dayTimeOf(ceiling, calendar);
  const clamp = (elapsed: number) => clampClockEdit(elapsed, gameTime, mergedFrom);
  // A pick outside the caps moves to the nearest reachable minute, so the draft always shows the target.
  const pick = (next: DayTime) => setDraft(dayTimeOf(clamp(elapsedAtDayTime(next.day, next.hour, next.minute, calendar)), calendar));
  const exactTarget = clamp(elapsedAtDayTime(draft.day, draft.hour, draft.minute, calendar));
  const target = tab === 'wait' ? waitTarget : exactTarget;
  const unchanged = sameStoryMinute(target, gameTime, calendar);
  const span = formatSpan(target - gameTime);
  const change = unchanged ? t(($) => $.play.clockWait.noChange)
    : target > gameTime ? t(($) => $.play.clockWait.add, { span }) : t(($) => $.play.clockWait.subtract, { span });
  const isOpen = open && !disabled;
  // An hour is out of reach when none of its minutes lies within the caps on the draft's day.
  const hourDisabled = (hour: number) =>
    (draft.day === first.day && hour < first.hour) || (draft.day === last.day && hour > last.hour);
  const reopen = () => {
    setWaitTarget(gameTime);
    setDraft(dayTimeOf(gameTime, calendar));
  };
  return (
    <Popover open={isOpen} onOpenChange={(next) => { if (next && disabled) return; if (next) reopen(); setOpen(next); }}>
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
        <Tabs value={tab} onValueChange={(next) => setTab(next === 'set' ? 'set' : 'wait')} className="flex flex-col gap-3">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="wait">{t(($) => $.play.clockWait.waitTab)}</TabsTrigger>
            <TabsTrigger value="set">{t(($) => $.play.clockWait.setTab)}</TabsTrigger>
          </TabsList>
          <TabsContent value="wait" className="mt-0 flex flex-col gap-3">
            <div className="grid grid-cols-4 gap-1">
              {WAIT_STEPS.map((hours) => {
                const step = formatSpan(hours);
                return (
                  <Button
                    key={hours} size="sm" variant="outline" disabled={waitTarget + hours > ceiling}
                    aria-label={t(($) => $.play.clockWait.addLabel, { span: step })} onClick={() => setWaitTarget(waitTarget + hours)}
                  >
                    {t(($) => $.play.clockWait.add, { span: step })}
                  </Button>
                );
              })}
            </div>
            <div>
              <p className="mb-1 text-meta text-muted-foreground">{t(($) => $.play.clockWait.until)}</p>
              <div className="grid grid-cols-3 gap-1">
                {WAIT_ORDER.map((part) => {
                  const at = untilDaypart(part, waitTarget, calendar);
                  return (
                    <Button
                      key={part} size="sm" variant="outline" disabled={at > ceiling}
                      aria-label={t(($) => $.play.clockWait.untilLabel, { daypart: DAYPART_LABELS[part] })} onClick={() => setWaitTarget(at)}
                    >
                      {DAYPART_LABELS[part]}
                    </Button>
                  );
                })}
              </div>
            </div>
            <Button size="sm" variant="ghost" className="self-start" disabled={unchanged} onClick={() => setWaitTarget(gameTime)}>
              {t(($) => $.play.clockWait.reset)}
            </Button>
          </TabsContent>
          <TabsContent value="set" className="mt-0 flex flex-col items-center gap-2">
            <div className="flex items-center gap-1">
              <Button
                type="button" variant="ghost" size="icon" className="h-8 w-8 border-transparent" disabled={draft.day <= first.day}
                aria-label={t(($) => $.play.clockWait.previousDay)} onClick={() => pick({ ...draft, day: draft.day - 1 })}
              >
                <Minus className="h-4 w-4" aria-hidden />
              </Button>
              <span className="min-w-[4.5rem] text-center text-label tabular-nums">{t(($) => $.play.clockWait.day, { day: draft.day })}</span>
              <Button
                type="button" variant="ghost" size="icon" className="h-8 w-8 border-transparent" disabled={draft.day >= last.day}
                aria-label={t(($) => $.play.clockWait.nextDay)} onClick={() => pick({ ...draft, day: draft.day + 1 })}
              >
                <Plus className="h-4 w-4" aria-hidden />
              </Button>
            </div>
            <TimeColumns
              time={`${pad(draft.hour)}:${pad(draft.minute)}`}
              hour12={hour12}
              hourDisabled={hourDisabled}
              onCommit={(next) => {
                const [hour = 0, minute = 0] = next.split(':').map(Number);
                pick({ ...draft, hour, minute });
              }}
            />
          </TabsContent>
          <p className="text-meta text-muted-foreground" aria-live="polite">
            {t(($) => $.play.clockWait.preview, { time: clockLabel(target, calendar), daypart: DAYPART_LABELS[daypartAt(target, calendar)], change })}
          </p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{t(($) => $.play.clockWait.cancel)}</Button>
            <Button size="sm" disabled={unchanged} onClick={() => { onSetClock(target); setOpen(false); }}>
              {tab === 'wait' ? t(($) => $.play.clockWait.confirm) : t(($) => $.play.clockWait.setConfirm)}
            </Button>
          </div>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}
