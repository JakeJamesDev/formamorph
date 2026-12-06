import { useState, type ReactElement, type Ref } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ArrowLeftRight, Lock, LockOpen, Trash2 } from 'lucide-react';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import { Button } from '@/components/ui/button';
import { DateTimeField } from '@/components/ui/date-time-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { SentenceToken } from '@/components/ui/sentence-token';
import { HereMark } from '@/components/HereMark';
import { cn } from '@/lib/utils';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { NEW_STOP_IDLE, switchAction, type ActionKind } from '@/lib/routineEditing';
import {
  blocked, CLOCK_ORDER, chancePercent, DAYPART_LABELS, daypartEnd, daypartStart, edgeDaypart, hhmm, idleText,
  parseHhmm, rangeText, snapToDayparts, timedCover, toWeight,
} from '@/lib/routineTime';
import { placesOf } from '@/lib/positionEngine';
import type { Daypart, ScheduleRange, ScheduleRow } from '@/types';
import { ACTION_TONE, ACTIONS } from './routineActions';
import { IdleField, LocationPicker, RoutinePlaceList, UnconnectedFlag, type PlaceBook } from './RoutineFields';

/** An action's verb inside its row's sentence. */
function verbOf(kind: ActionKind): string {
  switch (kind) {
    case 'stay': return i18n.t(($) => $.editor.routineRow.verb.stay);
    case 'wander': return i18n.t(($) => $.editor.routineRow.verb.wander);
    case 'patrol': return i18n.t(($) => $.editor.routineRow.verb.patrol);
    case 'away': return i18n.t(($) => $.editor.routineRow.verb.away);
  }
}

const ALL_DAY = 'allDay';

/** A row's time editor. Dayparts by default; the swap button switches to hours. Stored minutes never change on a
 *  swap to hours, and a swap back snaps to the covering dayparts. A pick that touches another timed row is
 *  disabled, and a typed one is refused. */
export function RowTimeEditor({ time, asHours, onAsHours, others, onChange }: {
  time: ScheduleRow['time']; asHours: boolean; onAsHours: (hours: boolean) => void;
  /** The Start's other rows. */
  others: readonly ScheduleRow[];
  onChange: (time: ScheduleRow['time']) => void;
}) {
  const { t } = useTranslation('editor');
  const [note, setNote] = useState<string | null>(null);
  const covered = timedCover(others);
  const allDayTaken = others.some((r) => r.time === 'allDay');
  const range = time === 'allDay' ? null : time;

  const write = (next: ScheduleRange) => {
    if (blocked(covered, next)) { setNote(i18n.t(($) => $.editor.routineRow.overlap)); return; }
    setNote(null);
    onChange(next);
  };
  const swap = () => {
    if (!range) return;
    if (!asHours) { setNote(null); onAsHours(true); return; }
    const { range: snapped, snapped: moved } = snapToDayparts(range);
    if (blocked(covered, snapped)) { setNote(i18n.t(($) => $.editor.routineRow.daypartsOverlap)); return; }
    onAsHours(false);
    setNote(moved ? i18n.t(($) => $.editor.routineRow.snapped) : null);
    if (moved) onChange(snapped);
  };
  const pickFrom = (v: string) => {
    setNote(null);
    if (v === ALL_DAY) { onChange('allDay'); return; }
    const start = daypartStart(v as Daypart);
    const keepEnd = range && !blocked(covered, { start, end: range.end });
    onChange({ start, end: keepEnd ? range.end : daypartEnd(v as Daypart) });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        <Tip tip={asHours ? t(($) => $.editor.routineRow.useTimeOfDay) : t(($) => $.editor.routineRow.useHours)}>
          <Button
            variant="ghost" size="icon" className="h-8 w-8 shrink-0" disabled={!range} onClick={swap}
            aria-label={asHours ? t(($) => $.editor.routineRow.useTimeOfDay) : t(($) => $.editor.routineRow.useHours)}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </Button>
        </Tip>
        {range && asHours ? (
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <DateTimeField
              timeOnly label={t(($) => $.editor.routineRow.from)} value={hhmm(range.start)}
              hourDisabled={(h) => blocked(covered, { start: h * 60 + (range.start % 60), end: range.end })}
              onChange={(v) => write({ start: parseHhmm(v), end: range.end })}
            />
            <Meta>{t(($) => $.editor.routineRow.toWord)}</Meta>
            <DateTimeField
              timeOnly label={t(($) => $.editor.routineRow.to)} value={hhmm(range.end)}
              hourDisabled={(h) => blocked(covered, { start: range.start, end: h * 60 + (range.end % 60) })}
              onChange={(v) => write({ start: range.start, end: parseHhmm(v) })}
            />
          </div>
        ) : (
          <>
            <Select value={range ? edgeDaypart(range.start, 'start') ?? '' : ALL_DAY} onValueChange={pickFrom}>
              <SelectTrigger aria-label={t(($) => $.editor.routineRow.from)} className="h-8 min-w-0 flex-1 px-2"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_DAY} disabled={allDayTaken}>{t(($) => $.editor.routineRow.allDayOption)}</SelectItem>
                {CLOCK_ORDER.map((d) => (
                  <SelectItem key={d} value={d} disabled={blocked(covered, { start: daypartStart(d), end: daypartEnd(d) })}>
                    {DAYPART_LABELS[d]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {range && (
              <>
                <Meta>{t(($) => $.editor.routineRow.toWord)}</Meta>
                <Select value={edgeDaypart(range.end, 'end') ?? ''} onValueChange={(v) => { setNote(null); onChange({ start: range.start, end: daypartEnd(v as Daypart) }); }}>
                  <SelectTrigger aria-label={t(($) => $.editor.routineRow.to)} className="h-8 min-w-0 flex-1 px-2"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CLOCK_ORDER.map((d) => (
                      <SelectItem key={d} value={d} disabled={blocked(covered, { start: range.start, end: daypartEnd(d) })}>
                        {DAYPART_LABELS[d]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            )}
          </>
        )}
      </div>
      {note && <Meta as="p" role="status">{note}</Meta>}
    </div>
  );
}

/** The row's action as a Stay, Wander, Patrol or Away switch. */
function ActionEditor({ value, onChange }: { value: ActionKind; onChange: (kind: ActionKind) => void }) {
  const { t } = useTranslation('editor');
  return (
    <ToggleGroup
      type="single" className="grid w-full grid-cols-2" value={value} aria-label={t(($) => $.editor.routineRow.action)}
      onValueChange={(v) => { if (v) onChange(v as ActionKind); }}
    >
      {ACTIONS.map(({ value: v, label, Icon }) => (
        <ToggleGroupItem key={v} value={v} className="gap-1.5 px-1.5"><Icon className="h-4 w-4" aria-hidden />{label}</ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** The row's locations: one for Stay, the shared list for Wander and Patrol. */
function PlacesEditor({ row, book, connected, onChange, field }: {
  row: ScheduleRow; book: PlaceBook; connected: readonly string[]; onChange: (row: ScheduleRow, typed: boolean) => void; field: string;
}) {
  const { t } = useTranslation('editor');
  const { action } = row;
  if (action.kind === 'away') return null;
  if (action.kind === 'stay') {
    return (
      <div className="space-y-1">
        <LocationPicker book={book} places={connected} value={action.place} ariaLabel={t(($) => $.editor.routineRow.location)}
          onPick={(place) => onChange({ ...row, action: { ...action, place } }, false)} />
        {!connected.includes(action.place) && (
          <Meta as="p" className="text-warning">{t(($) => $.editor.routineRow.notConnected, { name: book.nameOf(action.place) })}</Meta>
        )}
      </div>
    );
  }
  if (action.kind === 'wander') {
    const weights = action.places.map((p) => p.weight);
    return (
      <div className="space-y-2">
        <RoutinePlaceList
          listLabel={t(($) => $.editor.routineRow.wanderLocations)} items={action.places} book={book} connected={connected} unique
          make={(place) => ({ place, weight: 1 })}
          onChange={(places, typed) => onChange({ ...row, action: { ...action, places } }, typed)}
          right={(p, set, i) => (
            <span
              className="flex shrink-0 items-center gap-1"
              // eslint-disable-next-line i18next/no-literal-string -- a history-frame field name, not text
              {...fieldFrame(field, 'weight', String(i))}
            >
              <WorldInput
                type="number" min={1} step={1} inputMode="numeric" className="h-8 w-14 px-2" aria-label={t(($) => $.editor.routineRow.weightOf, { name: book.nameOf(p.place) })}
                value={p.weight} onChange={(e) => set({ ...p, weight: toWeight(e.target.value) }, true)}
              />
              <Meta className="w-9 text-right tabular-nums">{t(($) => $.editor.routineRow.chance, { percent: chancePercent(p.weight, weights) })}</Meta>
            </span>
          )}
        />
        <IdleField label={t(($) => $.editor.routineRow.waits)} field={`${field}/idle`} minutes={action.idle} onChange={(idle, typed) => onChange({ ...row, action: { ...action, idle } }, typed)} />
      </div>
    );
  }
  return (
    <RoutinePlaceList
      listLabel={t(($) => $.editor.routineRow.patrolStops)} items={action.stops} book={book} connected={connected} numbered
      make={(place) => ({ place, idle: NEW_STOP_IDLE })}
      onChange={(stops, typed) => onChange({ ...row, action: { ...action, stops } }, typed)}
      right={(s, set, i) => (
        <IdleField field={`${field}/stop/${i}`} label={t(($) => $.editor.routineRow.waits)} minutes={s.idle} onChange={(idle, typed) => set({ ...s, idle }, typed)} />
      )}
      after={action.stops.length > 1 ? <Meta>{t(($) => $.editor.routineRow.backToStop, { stop: 1 })}</Meta> : undefined}
    />
  );
}

/** A row's sentence in its action's shape; a Patrol of several stops says it starts over. */
function RowSentence({ action, repeats, parts }: { action: ScheduleRow['action']; repeats: boolean; parts: Record<string, ReactElement> }) {
  const { t } = useTranslation('editor');
  switch (action.kind) {
    case 'stay': return <Trans t={t} i18nKey={($) => $.editor.routineRow.sentence.stay} components={parts} />;
    case 'wander': return (
      <Trans t={t} i18nKey={($) => $.editor.routineRow.sentence.wander} values={{ idle: idleText(action.idle) }} components={parts} />
    );
    case 'patrol': return repeats
      ? <Trans t={t} i18nKey={($) => $.editor.routineRow.sentence.patrolRepeats} components={parts} />
      : <Trans t={t} i18nKey={($) => $.editor.routineRow.sentence.patrol} components={parts} />;
    case 'away': return <Trans t={t} i18nKey={($) => $.editor.routineRow.sentence.away} components={parts} />;
  }
}

/** One schedule row as a sentence. The time, the action and the locations each open their own editor. */
export function RoutineRow({ row, others, startPlace, book, connected, lockable = true, asHours, onAsHours, selected, onSelect, rowRef, onChange, onDelete, here }: {
  row: ScheduleRow; others: readonly ScheduleRow[]; startPlace: string; book: PlaceBook; connected: readonly string[];
  /** Whether the Strict lock shows. A Generic entity's rows keep their flag but hide it. */
  lockable?: boolean;
  /** Whether the row's time shows as hours. */
  asHours: boolean; onAsHours: (hours: boolean) => void;
  selected: boolean; onSelect: () => void; rowRef?: Ref<HTMLLIElement>;
  /** The name of the host's location, when this row names it: the row gets a mark. */
  here?: string;
  /** `typed` is true for a keystroke in a number box, which joins the typing run; a pick is its own Step. */
  onChange: (row: ScheduleRow, typed?: boolean) => void; onDelete: () => void;
}) {
  const { t } = useTranslation('editor');
  const timeText = row.time === 'allDay'
    ? (others.some((r) => r.time !== 'allDay') ? t(($) => $.editor.routineRow.restOfDay) : t(($) => $.editor.routineRow.allDay))
    : rangeText(row.time, asHours);
  const places = placesOf(row.action);
  const placeText = places.length === 0 ? t(($) => $.editor.routineRow.noLocations)
    : row.action.kind === 'patrol'
      ? places.map(book.nameOf).reduce((from, to) => t(($) => $.editor.routineRow.routeStep, { from, to }))
      : formatList(places.map(book.nameOf), 'unit');
  const unconnected = places.some((p) => !connected.includes(p));
  // eslint-disable-next-line i18next/no-literal-string -- a history-frame path, not text
  const field = `routine/${row.id}`;
  const strictTip = row.strict ? t(($) => $.editor.routineRow.lockedTip) : t(($) => $.editor.routineRow.unlockedTip);
  const verb = verbOf(row.action.kind);
  const parts: Record<string, ReactElement> = {
    time: (
      <SentenceToken wide label={t(($) => $.editor.routineRow.timeLabel, { time: timeText })} editor={(
        <RowTimeEditor time={row.time} asHours={asHours} onAsHours={onAsHours} others={others} onChange={(time) => onChange({ ...row, time })} />
      )}>{timeText}</SentenceToken>
    ),
    action: (
      <SentenceToken label={t(($) => $.editor.routineRow.actionLabel, { verb })} editor={(
        <ActionEditor value={row.action.kind} onChange={(kind) => onChange({ ...row, action: switchAction(row.action, kind, startPlace) })} />
      )}>{verb}</SentenceToken>
    ),
    places: (
      <SentenceToken wide label={t(($) => $.editor.routineRow.locationsLabel, { places: placeText })} editor={<PlacesEditor row={row} book={book} connected={connected} onChange={onChange} field={field} />}>
        {placeText}
      </SentenceToken>
    ),
    flag: unconnected ? <span className="ml-1 inline-flex align-middle"><UnconnectedFlag /></span> : <></>,
  };

  return (
    <li
      ref={rowRef} data-routine-row={row.id} aria-current={selected || undefined} onClickCapture={onSelect}
      className={cn('group flex items-start gap-1 rounded px-1 py-0.5 text-label leading-7 transition-colors', selected ? 'bg-accent/60' : 'hover:bg-muted/40')}
    >
      {/* As wide as the free-time line's icon, so the swatch centers on it and the two locks line up. */}
      <span className="mt-1.5 flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden>
        <span className={cn('h-2.5 w-2.5 rounded-sm', ACTION_TONE[row.action.kind])} />
      </span>
      {lockable && (
        <Tip tip={strictTip}>
          <button
            type="button" className="mt-1.5 shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t(($) => $.editor.routineRow.locked)} aria-pressed={!!row.strict}
            onClick={() => onChange({ ...row, strict: !row.strict })}
          >
            {row.strict ? <Lock className="h-4 w-4 text-warning" /> : <LockOpen className="h-4 w-4 text-muted-foreground" />}
          </button>
        </Tip>
      )}
      <p className="min-w-0 flex-1">
        {here && <HereMark locationName={here} className="mr-1.5 align-middle" />}
        <RowSentence action={row.action} repeats={places.length > 1} parts={parts} />
      </p>
      <Tip tip={t(($) => $.editor.routineRow.deleteRow, { time: timeText })}>
        <Button
          variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-muted-foreground"
          aria-label={t(($) => $.editor.routineRow.deleteRow, { time: timeText })} onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </Tip>
    </li>
  );
}
