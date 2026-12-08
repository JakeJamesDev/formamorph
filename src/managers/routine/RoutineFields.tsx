import { useId, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { GripVertical, Plus, TriangleAlert, X } from 'lucide-react';
import { i18n } from '@/i18n/instance';
import { Button } from '@/components/ui/button';
import { BreadcrumbPicker, type BreadcrumbPickerRow } from '@/components/ui/breadcrumb-picker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { WorldInput } from '@/components/editor/WorldField';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { fieldFrame } from '@/lib/historyField';
import { idleMinutes, idleParts, type IdleUnit } from '@/lib/routineTime';
import { dragStyle, droppedMove } from '@/lib/sortableDrag';
import { cn } from '@/lib/utils';
import { PLAYER_START } from '@/lib/playerStart';
import { playerStartLabel } from '@/lib/locationCanvas';

/** What the Routine tab's pickers know of the world's locations. */
export interface PlaceBook {
  nameOf: (id: string) => string;
  /** Picker rows for these location ids, in the order given. */
  rowsOf: (ids: readonly string[]) => BreadcrumbPickerRow<string>[];
  /** Every location id, in tree order. */
  all: readonly string[];
}

/** The mark on a listed location that the start location no longer connects to. */
export const UnconnectedFlag = () => {
  const { t } = useTranslation('editor');
  const tip = t(($) => $.editor.routineFields.unconnectedTip);
  return (
    <Tip tip={tip}>
      <span role="img" aria-label={tip} className="inline-flex shrink-0">
        <TriangleAlert className="h-4 w-4 text-warning" aria-hidden />
      </span>
    </Tip>
  );
};

/** How a Start at `PLAYER_START` reads inside a routine sentence. */
// eslint-disable-next-line react-refresh/only-export-components -- text read at call time beside the components that show it
export const playerStartName = (): string => i18n.t(($) => $.editor.routineFields.playerStartName);

/** A searchable location list behind `trigger`. `playerStart` offers the player's starting location first. */
export function LocationPicker({ book, places, value, onPick, trigger, ariaLabel, playerStart }: {
  book: PlaceBook; places: readonly string[]; value?: string; onPick: (id: string) => void;
  trigger?: ReactElement; ariaLabel?: string; playerStart?: boolean;
}) {
  const { t } = useTranslation('editor');
  return (
    <BreadcrumbPicker
      sections={[...(playerStart ? [{ rows: [{ key: PLAYER_START, value: PLAYER_START, name: playerStartLabel() }] }] : []), { rows: book.rowsOf(places) }]}
      value={value}
      onPick={onPick}
      searchPlaceholder={t(($) => $.editor.routineFields.searchLocations)}
      placeholder={t(($) => $.editor.routineFields.pickLocation)}
      ariaLabel={ariaLabel}
      trigger={trigger}
    />
  );
}

const idleUnits: readonly IdleUnit[] = ['minutes', 'hours', 'dayparts'];

function unitLabel(unit: IdleUnit): string {
  switch (unit) {
    case 'minutes': return i18n.t(($) => $.editor.routineFields.unit.minutes);
    case 'hours': return i18n.t(($) => $.editor.routineFields.unit.hours);
    case 'dayparts': return i18n.t(($) => $.editor.routineFields.unit.dayparts);
  }
}

/** How long the entity waits: a number and its unit, stored in minutes. */
export function IdleField({ minutes, onChange, label, field }: {
  minutes: number; label?: string; field: string;
  /** `typed` is true for a keystroke in the number box, false for a unit pick. */
  onChange: (minutes: number, typed: boolean) => void;
}) {
  const { t } = useTranslation('editor');
  const { amount, unit } = idleParts(minutes);
  return (
    <div className="flex items-center gap-1.5" {...fieldFrame(field)}>
      {label && <span className="shrink-0 text-meta text-muted-foreground">{label}</span>}
      <WorldInput
        type="number" min={1} step={1} inputMode="numeric" className="h-8 w-16 px-2"
        aria-label={label === undefined ? t(($) => $.editor.routineFields.waitAmount) : t(($) => $.editor.routineFields.amountLabel, { label })}
        value={amount}
        onChange={(e) => onChange(idleMinutes(Number(e.target.value) || 1, unit), true)}
      />
      <Select value={unit} onValueChange={(next) => onChange(idleMinutes(amount, next as IdleUnit), false)}>
        <SelectTrigger
          className="h-8 w-auto gap-1 px-2"
          aria-label={label === undefined ? t(($) => $.editor.routineFields.waitUnit) : t(($) => $.editor.routineFields.unitLabel, { label })}
        ><SelectValue /></SelectTrigger>
        <SelectContent>
          {idleUnits.map((u) => <SelectItem key={u} value={u}>{unitLabel(u)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

const LIST_MODIFIERS = [restrictToVerticalAxis, restrictToParentElement];

/** The Wander and Patrol location list: a grip to reorder, the location, the action's own field, then Remove. */
export function RoutinePlaceList<T extends { place: string }>({ items, book, connected, onChange, make, right, numbered, unique, after, listLabel }: {
  items: readonly T[];
  book: PlaceBook;
  /** Locations the start location connects to: the picker offers only these. */
  connected: readonly string[];
  /** `typed` is true for a keystroke in a row's own field. */
  onChange: (next: T[], typed: boolean) => void;
  make: (place: string) => T;
  right: (item: T, set: (next: T, typed: boolean) => void, index: number) => ReactNode;
  numbered?: boolean;
  /** A location may appear once. */
  unique?: boolean;
  after?: ReactNode;
  listLabel: string;
}) {
  const { t } = useTranslation('editor');
  const labelId = useId();
  const rows = items.map((_, i) => ({ id: `place-${i}` }));
  const onDragEnd = (event: DragEndEvent) => {
    const move = droppedMove(rows, event);
    if (move) onChange(arrayMove([...items], ...move), false);
  };
  const open = connected.filter((p) => !unique || !items.some((it) => it.place === p));
  return (
    <div className="space-y-1">
      <span id={labelId} className="sr-only">{listLabel}</span>
      {items.length > 0 && (
        <EditorDndContext modifiers={LIST_MODIFIERS} onDragEnd={onDragEnd}>
          <StableSortableContext items={rows} strategy={verticalListSortingStrategy}>
            <ol className="flex flex-col gap-1" aria-labelledby={labelId}>
              {items.map((item, i) => (
                <PlaceListRow
                  key={rows[i].id}
                  id={rows[i].id}
                  index={i}
                  numbered={numbered}
                  name={book.nameOf(item.place)}
                  unconnected={!connected.includes(item.place)}
                  right={right(item, (next, typed) => onChange(items.map((x, j) => (j === i ? next : x)), typed), i)}
                  onRemove={() => onChange(items.filter((_, j) => j !== i), false)}
                />
              ))}
            </ol>
          </StableSortableContext>
        </EditorDndContext>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <LocationPicker
          book={book}
          places={open}
          onPick={(place) => onChange([...items, make(place)], false)}
          trigger={(
            <Button variant="ghost" size="sm" className="h-7 gap-1 px-1.5" disabled={open.length === 0}>
              <Plus className="h-4 w-4" aria-hidden />{t(($) => $.editor.routineFields.addLocation)}
            </Button>
          )}
        />
        {after}
      </div>
    </div>
  );
}

function PlaceListRow({ id, index, numbered, name, unconnected, right, onRemove }: {
  id: string; index: number; numbered?: boolean; name: string; unconnected: boolean; right: ReactNode; onRemove: () => void;
}) {
  const { t } = useTranslation('editor');
  const { attributes, listeners, setNodeRef, ...drag } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={dragStyle(drag)} data-routine-place="" className="flex min-w-0 items-center gap-1 rounded-md bg-background">
      <Tip tip={t(($) => $.editor.routineFields.dragToReorder)}>
        <span
          {...attributes}
          {...listeners}
          className="shrink-0 cursor-grab touch-none rounded-sm px-0.5 text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <GripVertical className="h-4 w-4" aria-hidden />
        </span>
      </Tip>
      {numbered && <Meta className="w-4 shrink-0 tabular-nums">{index + 1}</Meta>}
      <span className={cn('min-w-0 flex-1 truncate text-label', unconnected && 'text-warning')}>{name}</span>
      {unconnected && <UnconnectedFlag />}
      {right}
      <Tip tip={t(($) => $.editor.routineFields.remove, { name })}>
        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label={t(($) => $.editor.routineFields.remove, { name })} onClick={onRemove}>
          <X className="h-4 w-4" />
        </Button>
      </Tip>
    </li>
  );
}
