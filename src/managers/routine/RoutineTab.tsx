import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Coffee, LockOpen, Plus, Trash2, TriangleAlert, X } from 'lucide-react';
import { i18n } from '@/i18n/instance';
import { LocationIcon } from '@/lib/elementIcons';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { Label } from '@/components/ui/label';
import { MultiSelect } from '@/components/ui/multi-select';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tip } from '@/components/ui/tooltip';
import { Hint, Meta } from '@/components/ui/typography';
import { SENTENCE_TOKEN_CLASS, SentenceToken } from '@/components/ui/sentence-token';
import { HereMark } from '@/components/HereMark';
import { WorldInput } from '@/components/editor/WorldField';
import { HostGateField } from '@/components/editor/HostGateField';
import { useEntityRuleHost, useHostRuleText } from '@/components/editor/ImageRuleCog';
import { DESTRUCTIVE_ROW_ACTION_HOVER } from '@/components/EditorRow';
import { OptionSwitcher } from '@/components/SettingsRows';
import { CHIP_BASE } from '@/components/Chip';
import { useGameData } from '@/contexts/GameDataContext';
import { useAuthoredWorld, useDerivedWorld } from '@/contexts/authoredWorldStore';
import { useWorldHistoryStep } from '@/contexts/worldRecorder';
import { chanceChipStyle, relativeChance } from '@/lib/chanceColor';
import { holdsStartList } from '@/lib/customPersona';
import { routineName, withBeginsFollowing, withKind, withStartPlace } from '@/lib/entityKind';
import { namedPlacesOf, withMembership } from '@/lib/entityPlaces';
import { fieldFrame } from '@/lib/historyField';
import { rowNamesLocation, startNamesLocation } from '@/lib/hereMarks';
import { holderOf, locationRows } from '@/lib/locationTree';
import { labelPlaceholders } from '@/lib/placementLetters';
import { startReach } from '@/lib/positionEngine';
import {
  rowPlaceOf, withLockedRest, withNewRow, withoutRow, withoutStart, withRow, withRowAt, withStart, type ActionKind,
} from '@/lib/routineEditing';
import {
  routineLabel, routinesOf, shownRoutine, shownStart, showsRoutineLevel, warnsEmpty, withNewRoutine, withoutRoutine, withRoutineMoved,
  withRoutineName, withRoutineRequires, withRoutineStartAdded, withRoutineTraversable,
} from '@/lib/routineList';
import { CLEARS_ROUTINE_SELECTION, KEEPS_ROUTINE_SELECTION, useRoutineSelection } from '@/lib/routineSelection';
import {
  chancePercent, dayFull, freeRanges, onDaypartEdges, rangeText, toStrip, toWeight, type FreeRange,
} from '@/lib/routineTime';
import { cn } from '@/lib/utils';
import { randomUUID } from '@/lib/uuid';
import { MINUTES_PER_DAY } from '@/lib/gameClock';
import type { Connection, Entity, EntityKind, EntityRoutine, EntityStart, GameLocation, ScheduleRow, Traversable } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import { OnMapField } from '@/managers/OnMapField';
import { DayStrip, STRIP_PART } from './DayStrip';
import { RoutineRow } from './RoutineRow';
import { ACTIONS } from './routineActions';
import { LocationPicker, playerStartName, type PlaceBook } from './RoutineFields';

const kindOptions = (): readonly { value: EntityKind; label: string }[] => [
  { value: 'unique', label: i18n.t(($) => $.editor.routineTab.unique) },
  { value: 'generic', label: i18n.t(($) => $.editor.routineTab.generic) },
];

/** The ⓘ body beside Placement. */
// eslint-disable-next-line react-refresh/only-export-components -- text read at call time beside the components that show it
export const placementInfo = (): string => i18n.t(($) => $.editor.routineTab.placementInfo);

/** The ⓘ body beside a persona's Start Locations. */
// eslint-disable-next-line react-refresh/only-export-components -- text read at call time beside the components that show it
export const startLocationsInfo = (): string => i18n.t(($) => $.editor.routineTab.startLocationsInfo);

/** The ⓘ body beside Can Also Go. */
// eslint-disable-next-line react-refresh/only-export-components -- text read at call time beside the components that show it
export const canAlsoGoInfo = (): string => i18n.t(($) => $.editor.routineTab.canAlsoGoInfo);

/** The Add button's name for a row of `kind`. */
function addActionLabel(kind: ActionKind): string {
  switch (kind) {
    case 'stay': return i18n.t(($) => $.editor.routineTab.addAction.stay);
    case 'wander': return i18n.t(($) => $.editor.routineTab.addAction.wander);
    case 'patrol': return i18n.t(($) => $.editor.routineTab.addAction.patrol);
    case 'away': return i18n.t(($) => $.editor.routineTab.addAction.away);
  }
}

/** The fields a kind edits. A Generic entity keeps weight, Strict and Traversable in its data but hides them. */
type KindFields = { chance: boolean; locks: boolean; canAlsoGo: boolean };
const KIND_FIELDS: Record<EntityKind, KindFields> = {
  unique: { chance: true, locks: true, canAlsoGo: true },
  generic: { chance: false, locks: false, canAlsoGo: false },
};

/** What a press may land on and keep the row selection: a sentence, the strip, an open editor, or the map. */
// eslint-disable-next-line no-restricted-syntax -- a CSS selector, not text
const KEEPS_SELECTION = `[data-routine-row], [${STRIP_PART}], [data-radix-popper-content-wrapper], [role="listbox"], [${KEEPS_ROUTINE_SELECTION}]`;

/** The parent locations of `location`, outermost first. */
function pathOf(locations: readonly GameLocation[], location: GameLocation): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let parent = holderOf(locations as GameLocation[], location);
  while (parent && !seen.has(parent)) {
    seen.add(parent);
    const at = locations.find((l) => l.id === parent);
    if (!at) break;
    out.unshift(at.name);
    parent = holderOf(locations as GameLocation[], at);
  }
  return out;
}

// A Routine edit touches one entity, so its undo returns to where the author made it.
const KEEP_ORIGIN = { keepOrigin: true };

/** The world's locations as picker rows and display names, placeholders labeled. */
export function usePlaceBook(): PlaceBook {
  const locations = useAuthoredWorld('locations');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  return useMemo<PlaceBook>(() => {
    const names = { letters: placementLetters, owners: placeholderOwners };
    const nameOf = (id: string) => (id === PLAYER_START
      ? playerStartName()
      : labelPlaceholders(locations.find((l) => l.id === id)?.name ?? '', placeholders, names) || i18n.t(($) => $.editor.routineTab.unnamedLocation));
    const ordered = locationRows(locations).map(({ location }) => location.id);
    return {
      nameOf,
      all: ordered,
      rowsOf: (ids) => ids.flatMap((id) => {
        const loc = locations.find((l) => l.id === id);
        if (!loc) return [];
        const path = pathOf(locations, loc).map((n) => labelPlaceholders(n, placeholders, names));
        return [{ key: id, value: id, name: nameOf(id), breadcrumb: path.length ? path : undefined }];
      }),
    };
  }, [locations, placeholders, placementLetters, placeholderOwners]);
}

/** Where an entity stands and how it moves: the routine fields of a world entity. Writes the whole entity. */
export function RoutineTab({ entity, onChange, hereMark }: {
  entity: Entity; onChange: (next: Entity) => void;
  /** The location whose Presence tab hosts this editor: what names it gets a mark. Without it nothing is marked. */
  hereMark?: string;
}) {
  const { t } = useTranslation('editor');
  const { locations, connections } = useGameData();
  const step = useWorldHistoryStep(KEEP_ORIGIN);
  const commit = (label: string, next: Entity) => step(label, () => onChange(next));
  const book = usePlaceBook();

  // An entity with no kind yet edits as a new Unique entity; its first write stores the kind.
  const kinded = useMemo(() => (entity.kind ? entity : withKind(entity, 'unique', randomUUID)), [entity]);
  // A persona stands for the player: it keeps only its Start Locations, with no placement or routine.
  if (holdsStartList(entity)) return <PersonaLocations entity={entity} book={book} commit={commit} />;
  const kind: EntityKind = entity.kind ?? 'unique';

  return (
    <div className="space-y-4" data-tour-anchor="entity-locations">
      <div
        className="space-y-1.5"
        // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
        {...fieldFrame('kind')}
      >
        <InfoLabel field={t(($) => $.editor.routineTab.placement)} info={placementInfo()} />
        <OptionSwitcher
          ariaLabel={t(($) => $.editor.routineTab.placement)} value={kind} options={kindOptions()}
          onChange={(next) => commit(i18n.t(($) => $.editor.routineTab.history.changePlacement), withKind(entity, next, randomUUID))}
        />
      </div>
      <OnMapField entity={entity} commit={commit} />
      <EntityRoutine
        entity={kinded} kind={kind} book={book} connections={connections} locations={locations} commit={commit} onChange={onChange}
        hereMark={hereMark}
      />
    </div>
  );
}

/** The Start Locations field of a persona: a pick list over every location. */
function PlaceList({ entity, book, selected, onChange }: {
  entity: Entity; book: PlaceBook; selected: string[]; onChange: (ids: string[]) => void;
}) {
  const { t } = useTranslation('editor');
  const options = book.rowsOf(book.all).map((r) => ({ label: r.name, value: r.value, depth: r.breadcrumb?.length ?? 0 }));
  return (
    <div
      className="space-y-1.5"
      // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
      {...fieldFrame('locations')}
    >
      <InfoLabel field={t(($) => $.editor.routineTab.startLocations)} info={startLocationsInfo()} />
      <MultiSelect
        key={entity.id} options={options} defaultValue={selected.filter((id) => book.all.includes(id))}
        placeholder={t(($) => $.editor.routineTab.selectLocations)} onValueChange={onChange}
      />
    </div>
  );
}

function PersonaLocations({ entity, book, commit }: { entity: Entity; book: PlaceBook; commit: (label: string, next: Entity) => void }) {
  return (
    <PlaceList
      entity={entity} book={book} selected={namedPlacesOf(entity)}
      onChange={(ids) => commit(i18n.t(($) => $.editor.routineTab.history.changeStartLocations), withMembership(entity, ids))}
    />
  );
}

/** The Starts, the shown Start's routine and, for a Unique entity, Can Also Go. A Generic entity hides weight, Strict and
 *  Traversable but keeps them in the data. */
function EntityRoutine({ entity, kind, book, locations, connections, commit, onChange, hereMark }: {
  entity: Entity; kind: EntityKind; book: PlaceBook; locations: readonly GameLocation[]; connections: readonly Connection[];
  commit: (label: string, next: Entity) => void; onChange: (next: Entity) => void; hereMark?: string;
}) {
  const { t } = useTranslation('editor');
  const fields = KIND_FIELDS[kind];
  const selection = useRoutineSelection(entity.id);
  const { showStart, showRoutine } = selection;
  const routine = shownRoutine(entity, selection);
  const { starts } = routine;
  const start = shownStart(entity, selection);
  const weights = starts.map((s) => s.weight);
  const level = showsRoutineLevel(entity);
  const addStart = (place: string) => {
    const startId = randomUUID();
    commit(i18n.t(($) => $.editor.routineTab.history.addStart), withRoutineStartAdded(entity, routine.id, place, () => startId));
    showStart(startId);
  };
  const addTrigger = (label: string) => (
    <Button variant="ghost" size="sm" className="h-8 gap-1 px-2" aria-label={t(($) => $.editor.routineTab.addStart)}><Plus className="h-4 w-4" aria-hidden />{label}</Button>
  );
  const canAlsoGo = fields.canAlsoGo && (
    <TraversableField
      value={routine.traversable ?? []} book={book} hereMark={hereMark}
      onChange={(traversable) => commit(i18n.t(($) => $.editor.routineTab.history.changeCanAlsoGo), withRoutineTraversable(entity, routine.id, traversable))}
    />
  );

  return (
    <>
      <RoutineLevel entity={entity} routine={routine} level={level} book={book} commit={commit} onChange={onChange} hereMark={hereMark} onShow={showRoutine} />
      <div
        className="space-y-2"
        // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
        {...fieldFrame('starts')}
      >
        <div className="flex flex-wrap items-center gap-1 border-b pb-2" role="group" aria-label={t(($) => $.editor.routineTab.starts)}>
          {starts.map((s, i) => (
            <button
              key={s.id} type="button" aria-pressed={s.id === start?.id} onClick={() => showStart(s.id)}
              className={cn('flex items-center gap-1.5 rounded-md border px-2 py-1 text-label',
                s.id === start?.id ? 'border-primary bg-accent' : 'border-transparent hover:bg-muted')}
            >
              {t(($) => $.editor.routineTab.startNumber, { index: i + 1 })}
              {hereMark && startNamesLocation(s, hereMark) && <HereMark locationName={book.nameOf(hereMark)} />}
              {fields.chance && starts.length > 1 && (
                <span className={CHIP_BASE} style={chanceChipStyle(relativeChance(s.weight, weights))}>
                  {t(($) => $.editor.routineTab.chance, { percent: chancePercent(s.weight, weights) })}
                </span>
              )}
            </button>
          ))}
          <LocationPicker
            book={book} places={book.all} playerStart onPick={addStart}
            trigger={addTrigger(starts.length ? '' : t(($) => $.editor.routineTab.addStart))}
          />
        </div>
        {entity.persona === true && <Hint>{t(($) => $.editor.routineTab.personaStartsAnywhere)}</Hint>}
        {!start && <Hint>{t(($) => $.editor.routineTab.pickStartLocation)}</Hint>}
      </div>
      {start && (
        <StartRoutine
          entity={entity} kind={kind} start={start} many={starts.length > 1} weights={weights} book={book} commit={commit} onChange={onChange} hereMark={hereMark}
          connected={[...startReach(start.place, { locations, connections })]}
          onDeleted={() => showRoutine(routine.id)}
        />
      )}
      {canAlsoGo}
    </>
  );
}

/** The ⓘ body beside a Routine's Requires. */
// eslint-disable-next-line react-refresh/only-export-components -- text read at call time beside the components that show it
export const routineRequiresInfo = (): string => i18n.t(($) => $.editor.routineTab.routineRequiresInfo);
const emptyWarning = (): string => i18n.t(($) => $.editor.routineTab.emptyWarning);

const ROUTINE_KEYS: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => Math.min(at + 1, count - 1),
  ArrowUp: (at) => Math.max(at - 1, 0),
  Home: () => 0,
  End: (_, count) => count - 1,
};

/** The Routine list and the shown Routine's name and Requires. One ungated Routine shows only Add Routine
 *  (Q16, Q30). */
function RoutineLevel({ entity, routine, level, book, commit, onChange, onShow, hereMark }: {
  entity: Entity; routine: EntityRoutine; level: boolean; book: PlaceBook;
  commit: (label: string, next: Entity) => void; onChange: (next: Entity) => void; onShow: (routineId: string | null) => void;
  hereMark?: string;
}) {
  const { t } = useTranslation('editor');
  const host = useEntityRuleHost(entity.id);
  const routines = routinesOf(entity);
  const at = routines.findIndex((r) => r.id === routine.id);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const add = () => {
    const added = withNewRoutine(entity, randomUUID);
    commit(i18n.t(($) => $.editor.routineTab.history.addRoutine), added.entity);
    onShow(added.routineId);
  };
  const addButton = (
    <Button variant="ghost" size="sm" className="h-8 gap-1 px-2" onClick={add}>
      <Plus className="h-4 w-4" aria-hidden />{t(($) => $.editor.routineTab.addRoutine)}
    </Button>
  );
  if (!level) return <div role="group" aria-label={t(($) => $.editor.routineTab.routines)}>{addButton}</div>;

  const moveFocus = (event: KeyboardEvent, from: number) => {
    const to = ROUTINE_KEYS[event.key]?.(from, routines.length);
    if (to === undefined) return;
    event.preventDefault();
    rowRefs.current[to]?.focus();
  };
  const empty = warnsEmpty(entity, routine);

  return (
    <div
      className="space-y-3"
      // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
      {...fieldFrame('routines')}
    >
      <div className="space-y-2">
        <Label className="block">{t(($) => $.editor.routineTab.routines)}</Label>
        <ul aria-label={t(($) => $.editor.routineTab.routines)} className="divide-y divide-border overflow-hidden rounded-md border border-border">
          {routines.map((r, i) => (
            <RoutineListRow
              key={r.id} entity={entity} routine={r} index={i} count={routines.length} selected={r.id === routine.id}
              tabbable={i === Math.max(at, 0)} book={book} hereMark={hereMark} commit={commit} onShow={onShow}
              buttonRef={(el) => { rowRefs.current[i] = el; }} onKeyDown={(event) => moveFocus(event, i)}
            />
          ))}
        </ul>
        {addButton}
      </div>
      <div
        className="space-y-1.5"
        // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
        {...fieldFrame('routines', routine.id, 'name')}
      >
        <Label htmlFor={`routine-name-${routine.id}`}>{t(($) => $.editor.routineTab.name)}</Label>
        <WorldInput
          id={`routine-name-${routine.id}`} value={routine.name} placeholder={routineName(at + 1)}
          onChange={(e) => onChange(withRoutineName(entity, routine.id, e.target.value))}
        />
      </div>
      {host && (
        <div
          // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
          {...fieldFrame('routines', routine.id, 'requires')}
        >
          <HostGateField
            host={host} requirements={routine.requires ?? []} label={t(($) => $.editor.routineTab.requires)} info={routineRequiresInfo()}
            emptyLabel={empty ? undefined : t(($) => $.editor.routineTab.alwaysApplies)} warning={empty && emptyWarning()}
            onChange={(requirements) => commit(i18n.t(($) => $.editor.routineTab.history.changeRequires), withRoutineRequires(entity, routine.id, requirements))}
          />
        </div>
      )}
    </div>
  );
}

/** One Routine in the list: its name, its gate as a muted line, and its order and delete actions. */
function RoutineListRow({ entity, routine, index, count, selected, tabbable, book, hereMark, commit, onShow, buttonRef, onKeyDown }: {
  entity: Entity; routine: EntityRoutine; index: number; count: number; selected: boolean; tabbable: boolean; book: PlaceBook;
  hereMark?: string; commit: (label: string, next: Entity) => void; onShow: (routineId: string | null) => void;
  buttonRef: (el: HTMLButtonElement | null) => void; onKeyDown: (event: KeyboardEvent) => void;
}) {
  const { t } = useTranslation('editor');
  const host = useEntityRuleHost(entity.id);
  const rule = useHostRuleText(host, routine.requires ?? []);
  const label = routineLabel(routine, index);
  const reason = rule ? t(($) => $.editor.routineTab.appliesWhile, { rule }) : t(($) => $.editor.routineTab.alwaysApplies);
  const action = (tip: string, Icon: typeof ArrowUp, disabled: boolean, onClick: () => void, className?: string) => (
    <Tip tip={tip}>
      <Button
        variant="ghost" size="icon" className={cn('h-8 w-8 shrink-0', className)}
        aria-label={t(($) => $.editor.routineTab.routineAction, { action: tip, name: label })} disabled={disabled} onClick={onClick}
      >
        <Icon className="h-4 w-4" />
      </Button>
    </Tip>
  );
  return (
    <li data-testid="routine-row" className={cn('flex items-center gap-1 pr-1', selected ? 'bg-accent' : 'hover:bg-accent/60')}>
      <button
        ref={buttonRef} type="button" aria-current={selected ? 'true' : undefined} aria-label={t(($) => $.editor.routineTab.routineReason, { name: label, reason })}
        tabIndex={tabbable ? 0 : -1} onClick={() => onShow(routine.id)} onKeyDown={onKeyDown}
        className={cn(
          'flex min-w-0 flex-1 items-baseline gap-2 py-2 pl-3 text-left outline-none',
          'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        )}
      >
        <span className={cn('max-w-[60%] shrink-0 truncate text-label', selected && 'font-medium')}>{label}</span>
        <Meta className="min-w-0 flex-1 truncate">{reason}</Meta>
      </button>
      {hereMark && routine.starts.some((s) => startNamesLocation(s, hereMark)) && <HereMark locationName={book.nameOf(hereMark)} />}
      {warnsEmpty(entity, routine) && <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-warning" role="img" aria-label={emptyWarning()} />}
      {action(t(($) => $.editor.routineTab.moveEarlier), ArrowUp, index === 0, () => (
        commit(i18n.t(($) => $.editor.routineTab.history.moveRoutine), withRoutineMoved(entity, routine.id, -1))
      ))}
      {action(t(($) => $.editor.routineTab.moveLater), ArrowDown, index === count - 1, () => (
        commit(i18n.t(($) => $.editor.routineTab.history.moveRoutine), withRoutineMoved(entity, routine.id, 1))
      ))}
      {count > 1 && action(t(($) => $.editor.routineTab.deleteRoutine), Trash2, false, () => {
        commit(i18n.t(($) => $.editor.routineTab.history.deleteRoutine), withoutRoutine(entity, routine.id));
        if (selected) onShow(null);
      }, DESTRUCTIVE_ROW_ACTION_HOVER)}
    </li>
  );
}

function StartRoutine({ entity, kind, start, many, weights, book, connected, commit, onChange, onDeleted, hereMark }: {
  entity: Entity; kind: EntityKind; start: EntityStart; many: boolean; weights: number[]; book: PlaceBook; connected: string[];
  commit: (label: string, next: Entity) => void; onChange: (next: Entity) => void; onDeleted: () => void; hereMark?: string;
}) {
  const { t } = useTranslation('editor');
  const fields = KIND_FIELDS[kind];
  const percent = chancePercent(start.weight, weights);
  const free = freeRanges(start.schedule);
  type Line = { at: number; row: ScheduleRow; free?: undefined } | { at: number; row?: undefined; free: FreeRange };
  // The sentences read from Dawn, the way the strip above them does.
  const lines: Line[] = [
    ...start.schedule.map((row) => ({ at: row.time === 'allDay' ? -1 : toStrip(row.time.start), row })),
    ...free.map((f) => ({ at: toStrip(f.start), free: f })),
  ].sort((a, b) => a.at - b.at);
  const full = dayFull(start.schedule);
  const startName = book.nameOf(start.place);
  // A row needs a real location, so one added at the player's starting location begins at the first.
  const firstPlace = book.all[0];

  const { rowId, selectRow } = useRoutineSelection(entity.id);
  const selected = start.schedule.some((r) => r.id === rowId) ? rowId : null;
  // A row shows as hours when its ends sit off daypart edges, until its swap button says otherwise.
  const [formats, setFormats] = useState<Record<string, boolean>>({});
  const asHoursOf = (row: ScheduleRow) => formats[row.id] ?? (row.time !== 'allDay' && !onDaypartEdges(row.time));
  const rowEls = useRef(new Map<string, HTMLLIElement>());

  // A press outside the rows, their bands, their handles and their open editors clears the selection.
  useEffect(() => {
    if (!selected) return;
    const onDown = (e: PointerEvent) => {
      // The nearest marked ancestor decides, so a panel that clears wins over the surface around it.
      const marked = e.target instanceof Element ? e.target.closest(`${KEEPS_SELECTION}, [${CLEARS_ROUTINE_SELECTION}]`) : null;
      if (marked && !marked.hasAttribute(CLEARS_ROUTINE_SELECTION)) return;
      selectRow(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [selected, selectRow]);

  // A filled gap's new sentence exists only after the write renders, so it scrolls into view then.
  const scrollTo = useRef<string | null>(null);
  useEffect(() => {
    if (!selected || scrollTo.current !== selected) return;
    scrollTo.current = null;
    rowEls.current.get(selected)?.scrollIntoView?.({ block: 'nearest' });
  }, [selected, start.schedule]);

  const showRow = (id: string) => {
    selectRow(id);
    rowEls.current.get(id)?.scrollIntoView?.({ block: 'nearest' });
  };
  const fill = (time: ScheduleRow['time']) => {
    const added = withRowAt(entity, start.id, time, randomUUID, firstPlace);
    if (!added.rowId) return;
    commit(i18n.t(($) => $.editor.routineTab.history.addRoutineRow), added.entity);
    scrollTo.current = added.rowId;
    selectRow(added.rowId);
  };
  const move = (id: string, time: ScheduleRow['time'], gesture: boolean) => {
    // The row keeps its format through a drag, All Day included, so it snaps the same way on the way back.
    setFormats((f) => (id in f ? f : { ...f, [id]: asHoursOf(start.schedule.find((r) => r.id === id)!) }));
    const write = withRow(entity, start.id, id, (r) => ({ ...r, time }));
    if (gesture) onChange(write); else commit(i18n.t(($) => $.editor.routineTab.history.moveRoutineTime), write);
  };

  const startParts = {
    place: (
      <LocationPicker
        book={book} places={book.all} value={start.place} playerStart
        onPick={(place) => commit(i18n.t(($) => $.editor.routineTab.history.changeStartLocation), withStart(entity, start.id, (s) => withStartPlace(s, place)))}
        trigger={(
          <button type="button" aria-label={t(($) => $.editor.routineTab.startLocationLabel, { name: startName })} className={SENTENCE_TOKEN_CLASS}>
            {startName}
          </button>
        )}
      />
    ),
    chance: (
      <SentenceToken label={t(($) => $.editor.routineTab.chanceLabel, { percent })} editor={(
        <div
          className="space-y-1.5"
          // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
          {...fieldFrame('starts', start.id, 'weight')}
        >
          <Label htmlFor={`weight-${start.id}`}>{t(($) => $.editor.routineTab.weight)}</Label>
          <WorldInput
            id={`weight-${start.id}`} type="number" min={1} step={1} inputMode="numeric" value={start.weight}
            onChange={(e) => onChange(withStart(entity, start.id, (s) => ({ ...s, weight: toWeight(e.target.value) })))}
          />
          <Meta as="p">{t(($) => $.editor.routineTab.pickedIn, { percent })}</Meta>
        </div>
      )}>{t(($) => $.editor.routineTab.chance, { percent })}</SentenceToken>
    ),
  };

  return (
    <div className="space-y-3">
      <p className="text-label leading-7">
        <LocationIcon className="mr-1 inline h-4 w-4 text-muted-foreground" aria-hidden />
        {many && fields.chance
          ? <Trans t={t} i18nKey={($) => $.editor.routineTab.startsAtChance} components={startParts} />
          : <Trans t={t} i18nKey={($) => $.editor.routineTab.startsAt} components={startParts} />}
        {many && (
          <Tip tip={t(($) => $.editor.routineTab.deleteStart)}>
            <Button
              variant="ghost" size="icon" className="ml-1 h-7 w-7 align-middle text-muted-foreground" aria-label={t(($) => $.editor.routineTab.deleteStart)}
              onClick={() => {
                commit(i18n.t(($) => $.editor.routineTab.history.deleteStart), withoutStart(entity, start.id));
                onDeleted();
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </Tip>
        )}
      </p>
      {kind === 'unique' && start.place === PLAYER_START && (
        <div
          className="space-y-0.5"
          // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
          {...fieldFrame('starts', start.id, 'beginsFollowing')}
        >
          <div className="flex items-center gap-2">
            <Checkbox
              id={`follows-${start.id}`} checked={!!start.beginsFollowing}
              onCheckedChange={(on) => commit(
                i18n.t(($) => $.editor.routineTab.history.changeFollowsPlayer), withStart(entity, start.id, (s) => withBeginsFollowing(s, on === true)),
              )}
            />
            <Label htmlFor={`follows-${start.id}`}>{t(($) => $.editor.routineTab.followsPlayer)}</Label>
          </div>
        </div>
      )}

      <DayStrip
        rows={start.schedule} free={free} lockable={fields.locks} asHoursOf={asHoursOf} selected={selected}
        onSelect={showRow} onFill={fill} onMove={move}
      />

      <ol className="space-y-0.5 border-l pl-2" aria-label={t(($) => $.editor.routineTab.routine)}>
        {lines.map((line) => line.row ? (
          <RoutineRow
            key={line.row.id} row={line.row} startPlace={rowPlaceOf(start, firstPlace) ?? start.place} book={book} connected={connected} lockable={fields.locks}
            here={hereMark && rowNamesLocation(line.row, hereMark) ? book.nameOf(hereMark) : undefined}
            asHours={asHoursOf(line.row)} onAsHours={(hours) => setFormats((f) => ({ ...f, [line.row.id]: hours }))}
            selected={selected === line.row.id} onSelect={() => selectRow(line.row.id)}
            rowRef={(el) => { if (el) rowEls.current.set(line.row.id, el); else rowEls.current.delete(line.row.id); }}
            others={start.schedule.filter((r) => r.id !== line.row.id)}
            onChange={(next, typed) => {
              const write = withRow(entity, start.id, line.row.id, () => next);
              if (typed) onChange(write); else commit(i18n.t(($) => $.editor.routineTab.history.editRoutine), write);
            }}
            onDelete={() => commit(i18n.t(($) => $.editor.routineTab.history.deleteRoutineRow), withoutRow(entity, start.id, line.row.id))}
          />
        ) : (
          <li key={`free-${line.free.start}`} className="flex items-center gap-1 px-1 text-label leading-7 text-muted-foreground">
            <Coffee className="h-4 w-4 shrink-0" aria-hidden />
            {/* Free time has no row to lock, so locking it writes one: a locked All-day Stay under the timed rows. */}
            {fields.locks && (
              <Tip tip={t(($) => $.editor.routineTab.unlockedTip)}>
                <button
                  type="button" className="shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={t(($) => $.editor.routineTab.lockFreeTime)}
                  onClick={() => {
                    const added = withLockedRest(entity, start.id, randomUUID, firstPlace);
                    if (!added.rowId) return;
                    commit(i18n.t(($) => $.editor.routineTab.history.lockFreeTime), added.entity);
                    scrollTo.current = added.rowId;
                    selectRow(added.rowId);
                  }}
                >
                  <LockOpen className="h-4 w-4" />
                </button>
              </Tip>
            )}
            <span>
              {line.free.wholeDay
                ? t(($) => $.editor.routineTab.freeAllDay, { place: startName })
                : t(($) => $.editor.routineTab.freeTime, {
                  time: rangeText({ start: line.free.start, end: line.free.end % MINUTES_PER_DAY }), place: startName,
                })}
            </span>
          </li>
        ))}
        {free.length === 0 && <li className="px-1 text-label italic leading-7 text-muted-foreground">{t(($) => $.editor.routineTab.busyAllDay)}</li>}
      </ol>

      <div className="flex flex-wrap items-center gap-1">
        {ACTIONS.map(({ value, label, Icon }) => (
          <Button
            key={value} variant="outline" size="sm" className="gap-1" disabled={full} aria-label={addActionLabel(value)}
            onClick={() => commit(i18n.t(($) => $.editor.routineTab.history.addRoutineRow), withNewRow(entity, start.id, value, randomUUID, firstPlace))}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden /><Icon className="h-4 w-4" aria-hidden />{label}
          </Button>
        ))}
        {full && <Meta>{t(($) => $.editor.routineTab.shortenRow)}</Meta>}
      </div>
    </div>
  );
}

function TraversableField({ value, book, onChange, hereMark }: {
  value: Traversable; book: PlaceBook; onChange: (next: Traversable) => void; hereMark?: string;
}) {
  const { t } = useTranslation('editor');
  const anywhere = value === 'anywhere';
  const list = anywhere ? [] : value;
  return (
    <div
      className="space-y-1.5 border-t pt-3"
      // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
      {...fieldFrame('traversable')}
    >
      <InfoLabel field={t(($) => $.editor.routineTab.canAlsoGo)} info={canAlsoGoInfo()} />
      <Select value={anywhere ? 'anywhere' : 'listed'} onValueChange={(v) => onChange(v === 'anywhere' ? 'anywhere' : [])}>
        <SelectTrigger className="h-9 w-56" aria-label={t(($) => $.editor.routineTab.canAlsoGo)}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="anywhere">{t(($) => $.editor.routineTab.anywhere)}</SelectItem>
          <SelectItem value="listed">{t(($) => $.editor.routineTab.onlyListed)}</SelectItem>
        </SelectContent>
      </Select>
      {!anywhere && (
        <div className="flex flex-wrap items-center gap-1">
          {list.map((id) => (
            <span key={id} className={cn(CHIP_BASE, 'bg-secondary text-secondary-foreground')}>
              {book.nameOf(id)}
              {id === hereMark && <HereMark locationName={book.nameOf(id)} />}
              <button type="button" aria-label={t(($) => $.editor.routineTab.remove, { name: book.nameOf(id) })} onClick={() => onChange(list.filter((x) => x !== id))}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <LocationPicker
            book={book} places={book.all.filter((id) => !list.includes(id))} onPick={(id) => onChange([...list, id])}
            trigger={<Button variant="ghost" size="sm" className="h-7 gap-1 px-1.5"><Plus className="h-4 w-4" aria-hidden />{t(($) => $.editor.routineTab.addLocation)}</Button>}
          />
        </div>
      )}
    </div>
  );
}
