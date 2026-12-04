import { createElement, useState, type ReactNode } from 'react';
import { type DragEndEvent } from '@dnd-kit/core';
import { useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Ban, ChevronDown, GripVertical, Plus, Trash2 } from 'lucide-react';
import { CollapseAllButton } from '@/components/CollapseAllButton';
import { useCardCollapse } from '@/lib/cardCollapse';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { HintInfo } from '@/components/SettingsRows';
import PlaceholderField from '@/components/prompt/PlaceholderField';
import { Badge, badgeVariants } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tip } from '@/components/ui/tooltip';
import { Hint, Meta } from '@/components/ui/typography';
import { ListSearchToolbar } from '@/components/ListToolbar';
import { useListSearch } from '@/components/listToolbarHooks';
import {
  addOpening, DEFAULT_OPENING, moveOpening, openingLabel, openingNameTaken, ownerOpeningRows, removeOpening,
  setOpeningKind, setOpeningName, setOpeningSelf, setOpeningText, setOpeningTime, setOpeningWeather, setOpeningWeight, canOwnSelfOpenings, type EditorOpeningRow, type OpeningOwner,
  type OpeningsEditorView,
} from '@/lib/openings';
import { matchesListSearch, type ListSearchNames } from '@/lib/listSearch';
import { cn } from '@/lib/utils';
import { WeatherSelect } from '@/components/editor/WeatherSelect';
import type { WeatherKind, Daypart, Entity, GameLocation, Opening, OpeningKind, Placeholder } from '@/types';
import { DaypartSelect } from '@/components/editor/DaypartSelect';
import { DAYPART_ICON } from '@/components/editor/daypartIcons';
import { DAYPART_LABELS } from '@/lib/routineTime';
import { WEATHER_ICON } from '@/components/weatherIcons';
import { WEATHER_LABELS } from '@/lib/weather';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame, fieldPath } from '@/lib/historyField';
import type { OpeningOwnerRef } from '@/lib/openingNameCode';
import { useRenameField } from '@/lib/useCodeRename';
import { formatList } from '@/i18n/formatLocale';

/** The ⓘ beside Default Time. */
export const DEFAULT_TIME_INFO = `Sets the time of day the story starts at

- An opening with its own **Time** starts at that time instead
- With **Not Set**, the AI reads the time from page one. With **Measured Clock** off, the story starts at 8 in the morning.`;

/** The ⓘ for how the world's openings draw. */
export const WORLD_OPENINGS_INFO = `Draws one opening by weight when a player starts this world

- **Player Action** fills the player's input box with text to edit and send
- **Narration** shows as the first page, as written
- Locations and entities can have openings too. With none anywhere, players start on the default opening.`;

/** The ⓘ for how an entity's openings draw. It holds for every Persona choice, and in the library. */
export const ENTITY_OPENINGS_INFO = `Adds ways a game can start with this entity

- **Others** openings join the world's draw when a game starts at one of this entity's locations. When the player adds this entity from the library, they replace the world's draw. In a world, those of the **Custom Persona** or a **Persona-Only** entity never draw.
- **Self** openings are for an entity the player can play. While the player plays it, only they draw. The **Custom Persona** entity's also draw for a library persona without any.`;

/** The ⓘ for how a location's openings draw. */
export const LOCATION_OPENINGS_INFO = `Adds openings to the world's draw when a game starts at this location

- A game that starts at a location inside this one doesn't draw them
- A persona with **Self** openings draws only those`;

/** An outline badge with a tip. A span, not Badge: the tip's trigger needs a ref, and Badge forwards none. */
const TipBadge = ({ tip, children }: { tip: string; children: ReactNode }) => (
  <Tip tip={tip} labelsChild={false}>
    <span tabIndex={0} className={cn(badgeVariants({ variant: 'outline' }), 'gap-1')}>{children}</span>
  </Tip>
);

/** What a game starts on where no opening can come up, and where that is. */
export function DefaultOpeningNote({ view, label }: { view: OpeningsEditorView; label: (name: string) => string }) {
  return (
    <div className="space-y-1">
      <Hint>
        {view.defaultStarts.length
          ? `No opening comes up at ${formatList(view.defaultStarts.map((l) => label(l.name)), 'disjunction')}. Games there start on this text.`
          : 'No opening can come up, so every game starts on this text'}
      </Hint>
      <div
        role="note"
        aria-label="Default Opening"
        className="whitespace-pre-wrap rounded-md border bg-muted/40 px-3 py-2 text-helper text-muted-foreground"
      >
        {DEFAULT_OPENING.text}
      </div>
    </div>
  );
}

/** The time of day a game starts at when its opening sets none. */
export function DefaultTimeField({ value, onChange }: { value: Daypart | undefined; onChange: (time: Daypart | undefined) => void }) {
  return (
    <div {...fieldFrame('worldOverview', 'defaultTime')}>
      <div className="flex items-center gap-2">
        <span className="text-label font-medium">Default Time</span>
        <HintInfo field="Default Time">{DEFAULT_TIME_INFO}</HintInfo>
        <DaypartSelect
          value={value}
          onChange={(time) => onChange(time ?? undefined)}
          unsetLabel="Not Set"
          ariaLabel="Default Time"
        />
      </div>
    </div>
  );
}

/** One entity's openings, for both entity editors. */
export function EntityOpenings({ entity, library = false, onChange, placeholders, names = { placeholders }, weatherKinds }: {
  /** The kinds a row can pick while the world's weather can change. Absent hides the picker. */
  weatherKinds?: WeatherKind[];
  entity: Entity;
  /** A library entity, whose Self rows show only with the Persona mark: no player picks a library Custom Persona. */
  library?: boolean;
  onChange: (patch: OpeningOwner) => void;
  placeholders: Placeholder[];
  /** How the search reads chips; defaults to the placeholders alone. */
  names?: ListSearchNames;
}) {
  const search = useListSearch();
  const showSelf = library ? !!entity.persona : canOwnSelfOpenings(entity);
  // A library entity's marks mean nothing until a world holds it.
  const worldOwner = library ? { ...entity, customPersona: false, personaOnly: false } : entity;
  return (
    <div className="space-y-2">
      <ListSearchToolbar
        search={search}
        add={{ label: 'Add Opening', onAdd: () => onChange(addOpening(entity)) }}
        after={<HintInfo field="Openings">{ENTITY_OPENINGS_INFO}</HintInfo>}
        placeholder="Search openings"
      />
      <OpeningsList
        owner={entity}
        rows={ownerOpeningRows(worldOwner, showSelf)}
        onChange={onChange}
        placeholders={placeholders}
        ownerId={entity.id}
        ownerName={entity.name}
        renameOwner={library ? undefined : { kind: 'entity', id: entity.id }}
        search={search.typed}
        names={names}
        addButton={false}
        selfSwitch={showSelf}
        weatherKinds={weatherKinds}
        empty={<Hint>No openings yet</Hint>}
      />
    </div>
  );
}

/** One location's openings, for the location editor. A location has no Self rows. */
export function LocationOpenings({ location, onChange, placeholders, names = { placeholders }, weatherKinds }: {
  weatherKinds?: WeatherKind[];
  location: GameLocation;
  onChange: (patch: OpeningOwner) => void;
  placeholders: Placeholder[];
  /** How the search reads chips; defaults to the placeholders alone. */
  names?: ListSearchNames;
}) {
  const search = useListSearch();
  return (
    <div className="space-y-2">
      <ListSearchToolbar
        search={search}
        add={{ label: 'Add Opening', onAdd: () => onChange(addOpening(location)) }}
        after={<HintInfo field="Openings">{LOCATION_OPENINGS_INFO}</HintInfo>}
        placeholder="Search openings"
      />
      <OpeningsList
        owner={location}
        labelOwner={location.name}
        renameOwner={{ kind: 'location', id: location.id }}
        weatherKinds={weatherKinds}
        rows={ownerOpeningRows(location, false)}
        onChange={onChange}
        placeholders={placeholders}
        search={search.typed}
        names={names}
        addButton={false}
        empty={<Hint>No openings yet</Hint>}
      />
    </div>
  );
}

/** The rows whose text matches a search. */
function matchingRows(rows: EditorOpeningRow[], typed: string, names: ListSearchNames) {
  return rows.filter((row) => matchesListSearch(row.opening.text, typed, names));
}

function NoMatch({ typed }: { typed: string }) {
  return <Meta as="p" className="p-2">No openings match &ldquo;{typed}&rdquo;.</Meta>;
}

/**
 * One owner's openings: a card per row with its kind, text, weight and chance, in draw order, and an optional
 * Add button. Each edit goes to `onChange` as a patch of the owner's opening fields. A null chance renders as a
 * dash: the row is outside the pool the chances describe.
 */
export function OpeningsList({
  owner, rows, onChange, placeholders, ownerId, empty, ownerLabel, ownerName, search = '', names, addButton = true,
  selfSwitch = false, selfBadge = false, weatherKinds, labelOwner, renameOwner,
}: {
  /** Whose openings these are, so a renamed Opening can offer to update code. Absent, no offer. */
  renameOwner?: OpeningOwnerRef;
  /** Names the owner in a blank-named row's label. Absent: the entity's name, else "World". */
  labelOwner?: string;
  /** The kinds a row's Weather can pick while the world's weather can change. Absent hides the picker. */
  weatherKinds?: WeatherKind[];
  owner: OpeningOwner;
  rows: EditorOpeningRow[];
  onChange: (patch: OpeningOwner) => void;
  placeholders: Placeholder[];
  /** The entity whose openings these are. Absent for the world's own. */
  ownerId?: string;
  /** What shows in place of the rows while there are none. */
  empty: ReactNode;
  /** Names the owner in each row's accessible labels, where several owners share one screen. */
  ownerLabel?: string;
  /** The entity's authored name, which a Entity Name chip previews as. */
  ownerName?: string;
  /** The trimmed search text; only cards whose text matches draw. */
  search?: string;
  names?: ListSearchNames;
  /** False where a toolbar's + adds to this owner. */
  addButton?: boolean;
  /** Each card sets whether its row is Others or Self. */
  selfSwitch?: boolean;
  /** A Self row names itself with a badge, where several owners share one screen. */
  selfBadge?: boolean;
}) {
  const shown = search ? matchingRows(rows, search, names ?? { placeholders }) : rows;
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    // The owner's own indexes: the rows may leave out its hidden Self rows.
    const ids = (owner.openings ?? []).map((o) => o.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from !== -1 && to !== -1) onChange(moveOpening(owner, from, to));
  };
  const collapse = useCardCollapse(shown.map((row) => row.opening.id));
  const neverDrawsOwner = owner.customPersona ? 'the Custom Persona' : 'a Persona-Only entity';

  return (
    <div className="space-y-2">
      {shown.length > 1 && (
        <div className="flex justify-end">
          <CollapseAllButton anyOpen={collapse.anyOpen} noun="openings" onClick={collapse.toggleAll} />
        </div>
      )}
      {shown.length === 0 ? (search ? <NoMatch typed={search} /> : empty) : (
        <EditorDndContext onDragEnd={handleDragEnd}>
          <StableSortableContext items={shown.map((row) => row.opening)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-3">
              {shown.map(({ opening, index: i, weight, chance, neverDraws }) => (
                <OpeningCard
                  key={opening.id}
                  opening={opening}
                  siblings={owner.openings ?? []}
                  renameOwner={renameOwner}
                  label={openingLabel(opening, labelOwner ?? ownerName ?? 'World', i)}
                  nameTaken={(name) => openingNameTaken(owner, opening.id, name)}
                  onName={(name) => onChange(setOpeningName(owner, opening.id, name))}
                  a11yLabel={ownerLabel ? `${ownerLabel} Opening ${i + 1}` : `Opening ${i + 1}`}
                  open={collapse.isOpen(opening.id)}
                  onToggle={() => collapse.toggle(opening.id)}
                  weight={weight}
                  chance={chance}
                  neverDrawsOn={neverDraws ? neverDrawsOwner : undefined}
                  placeholders={placeholders}
                  ownerId={ownerId}
                  ownerName={ownerName}
                  onKind={(kind) => onChange(setOpeningKind(owner, opening.id, kind))}
                  onSelf={selfSwitch ? (self) => onChange(setOpeningSelf(owner, opening.id, self)) : undefined}
                  onTime={(time) => onChange(setOpeningTime(owner, opening.id, time))}
                  weatherKinds={weatherKinds}
                  onWeather={(weather) => onChange(setOpeningWeather(owner, opening.id, weather))}
                  selfBadge={selfBadge && !!opening.self}
                  onText={(text) => onChange(setOpeningText(owner, opening.id, text))}
                  onWeight={(w) => onChange(setOpeningWeight(owner, opening.id, w))}
                  onRemove={() => onChange(removeOpening(owner, opening.id))}
                />
              ))}
            </div>
          </StableSortableContext>
        </EditorDndContext>
      )}
      {addButton && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => onChange(addOpening(owner))}
        >
          <Plus className="mr-1 h-3.5 w-3.5" /> {ownerLabel ? `Add Opening to ${ownerLabel}` : 'Add Opening'}
        </Button>
      )}
    </div>
  );
}

/**
 * The row's name. A name another row of the owner has shows an error and is not written; leaving the field
 * restores the saved name.
 */
function OpeningNameField({ opening, siblings, renameOwner, placeholder, a11yLabel, taken, onName }: {
  opening: Opening;
  /** Every Opening of the owner, hidden Self rows included. */
  siblings: readonly Opening[];
  /** Whose Opening it is, so a rename can offer to update code. Absent, no offer. */
  renameOwner?: OpeningOwnerRef;
  /** The derived label, shown while the name is blank. */
  placeholder: string;
  a11yLabel: string;
  taken: (name: string) => boolean;
  onName: (name: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const clash = draft !== null && taken(draft);
  // A draft that is neither refused nor what the row holds is stale, such as after an undo.
  const live = draft !== null && (clash || (opening.name ?? '') === draft.trim());
  const shown = live ? draft : opening.name ?? '';
  const change = (value: string) => {
    setDraft(value);
    if (!taken(value)) onName(value);
  };
  const rename = useRenameField({
    root: 'openings',
    value: shown,
    siblings: siblings.map((row) => ({ id: row.id, name: row.name ?? '' })),
    ownId: opening.id,
    ...(renameOwner && { openingOwner: renameOwner }),
  });
  return (
    <div className="space-y-1" {...fieldFrame('openings', opening.id, 'name')}>
      <WorldInput
        value={shown}
        onChange={(e) => change(e.target.value)}
        onFocus={rename.onFocus}
        onBlur={() => { rename.onBlur(); setDraft(null); }}
        onKeyDown={(e) => { if (e.key === 'Enter') rename.onSubmit(); }}
        placeholder={placeholder}
        aria-label={`Name, ${a11yLabel}`}
        aria-invalid={clash}
        className="h-7 text-helper"
      />
      {clash && <Hint role="alert">Another opening here has this name. Type a different one.</Hint>}
    </div>
  );
}

const OpeningCard = ({
  opening, siblings, renameOwner, label, nameTaken, onName, a11yLabel, open, onToggle, weight, chance, neverDrawsOn, placeholders, ownerId, ownerName, onKind, onSelf, onTime, weatherKinds, onWeather, selfBadge,
  onText, onWeight, onRemove,
}: {
  siblings: readonly Opening[];
  renameOwner?: OpeningOwnerRef;
  nameTaken: (name: string) => boolean;
  onName: (name: string) => void;
  weatherKinds?: WeatherKind[];
  onWeather: (weather: WeatherKind | null) => void;
  opening: Opening;
  label: string;
  /** The row's accessible name, owner included where several share the screen. */
  a11yLabel: string;
  /** Collapsed, the card shows its header alone. */
  open: boolean;
  onToggle: () => void;
  weight: number;
  chance: number | null;
  /** Names the owner in the Never Draws mark's tip. Absent on a row that can draw. */
  neverDrawsOn?: string;
  placeholders: Placeholder[];
  ownerId?: string;
  ownerName?: string;
  onKind: (kind: OpeningKind) => void;
  /** Sets Others or Self. Absent, the card has no switch. */
  onSelf?: (self: boolean) => void;
  onTime: (time: Daypart | null) => void;
  selfBadge: boolean;
  onText: (text: string) => void;
  onWeight: (weight: number) => void;
  onRemove: () => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: opening.id });
  const { time } = opening;
  const weather = weatherKinds ? opening.weather : undefined;
  return (
    <div
      ref={setNodeRef}
      // Translate, not Transform: Transform scales the dragged card to the target slot.
      style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      className="rounded-md border bg-card"
      data-testid="opening-row"
    >
      {/* Wraps on a narrow pane: the weight, chance and remove group drops to a second line, right-aligned. */}
      <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1.5', open && 'border-b')}>
        <button
          type="button"
          className="cursor-grab touch-none text-muted-foreground"
          aria-label={`Reorder ${a11yLabel}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          className="text-muted-foreground"
          aria-expanded={open}
          aria-label={`${open ? 'Collapse' : 'Expand'} ${a11yLabel}`}
          onClick={onToggle}
        >
          <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', !open && '-rotate-90')} />
        </button>
        <div className="min-w-[8rem] flex-1">
          <OpeningNameField
            opening={opening}
            siblings={siblings}
            renameOwner={renameOwner}
            placeholder={label}
            a11yLabel={a11yLabel}
            taken={nameTaken}
            onName={onName}
          />
        </div>
        {!open && time && (
          <Tip tip={`Starts at ${DAYPART_LABELS[time]}`} labelsChild={false}>
            <span role="img" aria-label={`Time, ${DAYPART_LABELS[time]}`} className="inline-flex text-muted-foreground">
              {createElement(DAYPART_ICON[time], { className: 'h-3.5 w-3.5', 'aria-hidden': true })}
            </span>
          </Tip>
        )}
        {!open && weather && (
          <Tip tip={`Starts with ${WEATHER_LABELS[weather]}`} labelsChild={false}>
            <span role="img" aria-label={`Weather, ${WEATHER_LABELS[weather]}`} className="inline-flex text-muted-foreground">
              {createElement(WEATHER_ICON[weather], { className: 'h-3.5 w-3.5', 'aria-hidden': true })}
            </span>
          </Tip>
        )}
        {selfBadge && <Badge variant="outline">Self</Badge>}
        {neverDrawsOn && (
          <TipBadge tip={`Never draws on ${neverDrawsOn}. Select "Self" to draw this opening.`}>
            <Ban className="h-3 w-3" aria-hidden /> Never Draws
          </TipBadge>
        )}
        <ToggleGroup
          type="single"
          value={opening.kind}
          onValueChange={(v) => { if (v) onKind(v as OpeningKind); }}
          aria-label={`Opens As, ${a11yLabel}`}
          className="h-6"
          {...fieldFrame('openings', opening.id, 'kind')}
        >
          <ToggleGroupItem value="action" className="px-2 py-0 text-helper">Player Action</ToggleGroupItem>
          <ToggleGroupItem value="narration" className="px-2 py-0 text-helper">Narration</ToggleGroupItem>
        </ToggleGroup>
        {onSelf && (
          <ToggleGroup
            type="single"
            value={opening.self ? 'self' : 'others'}
            onValueChange={(v) => { if (v) onSelf(v === 'self'); }}
            aria-label={`Drawn For, ${a11yLabel}`}
            className="h-6"
            {...fieldFrame('openings', opening.id, 'self')}
          >
            <ToggleGroupItem value="others" className="px-2 py-0 text-helper">Others</ToggleGroupItem>
            <ToggleGroupItem value="self" className="px-2 py-0 text-helper">Self</ToggleGroupItem>
          </ToggleGroup>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span className="inline-flex" {...fieldFrame('openings', opening.id, 'weight')}>
            <WorldInput
              type="number"
              min={0}
              step={1}
              value={weight}
              onChange={(e) => onWeight(Math.max(0, Math.round(Number(e.target.value) || 0)))}
              className="h-6 w-14 px-1.5 text-helper"
              aria-label={`Draw weight for ${a11yLabel}`}
              title="Draw weight"
            />
          </span>
          <span className="w-10 text-right text-meta text-muted-foreground" aria-label={`Chance for ${a11yLabel}`}>
            {chance === null ? '—' : `${Math.round(chance)}%`}
          </span>
          <Tip tip="Remove opening" labelsChild={false}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              aria-label={`Remove ${a11yLabel}`}
              onClick={onRemove}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </Tip>
        </div>
      </div>
      {open && (
        <div className="space-y-2 p-2">
          <PlaceholderField
            leading={(
              <>
                <span className="inline-flex items-center gap-2" {...fieldFrame('openings', opening.id, 'time')}>
                  <span className="text-helper font-medium text-muted-foreground">Time</span>
                  <DaypartSelect
                    value={time}
                    onChange={onTime}
                    unsetLabel="World Default"
                    ariaLabel={`Time, ${a11yLabel}`}
                  />
                </span>
                {weatherKinds && (
                  <span className="inline-flex items-center gap-2" {...fieldFrame('openings', opening.id, 'weather')}>
                    <span className="text-helper font-medium text-muted-foreground">Weather</span>
                    <WeatherSelect
                      value={opening.weather}
                      kinds={weatherKinds}
                      onChange={onWeather}
                      unsetLabel="World Default"
                      ariaLabel={`Weather, ${a11yLabel}`}
                    />
                  </span>
                )}
              </>
            )}
            historyField={fieldPath('openings', opening.id, 'text')}
            value={opening.text}
            onChange={onText}
            placeholders={placeholders}
            ownerId={ownerId}
            ownerName={ownerName}
            ariaLabel={a11yLabel}
            placeholder={opening.kind === 'narration' ? 'Page one, exactly as the player reads it' : "What the player's first action says"}
            resizable
          />
        </div>
      )}
    </div>
  );
};
