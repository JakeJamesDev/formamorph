import type {
  BodyPick, CodeBounds, CurrencyBacking, Daypart, EntityKind, ItemInstanceWhere, ItemScriptTiming, MediaEntry, MediaOverrides, OpeningKind, ScheduleAction, Stat,
  ValuedWorldOption, WorldOption, WeatherKind, WorldOptionValueOf, WorldOptionValues,
} from '@/types';
import { MEDIA_MEMBER_KIND, MEDIA_NAME_MEMBERS, type MediaWrite } from './mediaOverrides';
import { optionValue, snapNumber, valuedOptions } from './worldOptions';
import type { SlotOwner } from './bodies';
import type { EffectCodeWrite, HeldEffectRow } from './modifierSettle';
import type { InventoryOp } from './inventory';
import { itemArgsAt, type ItemEventArgs, type SkillUseArgs } from './triggerArgs';
import { clamp } from './utils';
import { activeDescriptor } from './statContext';
import { isSandboxFailed, runInSandbox, type SandboxAnswer, type SandboxEngine, type SandboxHooks, type SandboxValue } from './scriptSandbox';
import { sliceRecorder } from './devScriptSlices';
import type { DataAnswer, DataJoin, DataSlots, MoneySettled, RollDraw, ShippedState } from './sandboxRules';
import type { ScriptMoneyState } from './scriptMoney';
import {
  CODE_BOUND_FIELDS, entityPath, memberPath, readEntityStatWrites, readOnlyPaths, readStatWrites, SELF_WRITABLE_FIELDS,
  type CodeBoundField, type StatOwnerEntry, type StatWriteEntry,
} from './statWriteReaders';
import {
  dietProgram, groupOfGlobal, keepsOwnerStats, keptGroups, ownerOnlyReach, readsLayers, runsOnAsyncEngine, statReach, type DroppableGroup, type PreludeSegment,
} from './preludeDiet';
import { isPromptCanceled, namesPlayer, scriptPrompts, SHOW_SIZES, SHOW_WRAPS, type ScriptPromptHost, type ScriptPromptRequest } from './scriptPrompts';
import { sameChoices } from './scriptedChoices';
import { VALUE_JOIN } from './placeholders';
import { hasEntityKey, statsByCodeName } from './statCodeNames';
import {
  PLACEHOLDER_ENTRY_MEMBERS, placeholderPathExpression, placeholderPathLabel, type PlaceholderPathRoot,
} from './statCodePaths';
import { clockReading, FLAT_HOURS_PER_TURN, type WorldCalendar } from './gameClock';
import { FIXED_SCRIPT_TIMING_NAMES } from './scripts';
import { namedEntries, type LoreWrite } from './loreToggles';
import type { NamedWrite } from './namedMemories';

/** A lore write with the path code wrote it through. */
export type PathedLoreWrite = LoreWrite & { path: string };

// Stat code sees only the marshalled stat data below.

/** Where the story's clock stands for one stat-code run. `elapsedHours` is the total as of the END of the
 *  turn, so the turn's own duration is already included; the start-of-turn readings derive from it. */
export interface StatClock {
  /** Story hours this turn consumed. Defaults to the flat hour, which is also what a clock-off game charges. */
  deltaHours?: number;
  /** Total story hours at the end of this turn. Defaults to one turn's worth, so a clock-less caller reads
   *  as the opening turn having just closed rather than as no time having passed at all. */
  elapsedHours?: number;
  /** Story hours earlier scripts of the run advanced, which replace the turn's own duration. Absent ⇒ none. */
  advancedHours?: number;
  calendar?: WorldCalendar;
}

/** The `clock` object a run reads, resolved from `clock` and its defaults. */
const clockObject = (clock?: StatClock) => {
  const deltaHours = Math.max(0, clock?.deltaHours ?? FLAT_HOURS_PER_TURN);
  const elapsedHours = Math.max(0, clock?.elapsedHours ?? deltaHours);
  const end = clockReading(elapsedHours, clock?.calendar);
  // A turn spans time, so its start can sit in a different day/daypart than its end — a long sleep begins
  // in the afternoon and ends at night. Both readings are exposed; neither is derivable from the other.
  const start = clockReading(Math.max(0, elapsedHours - deltaHours), clock?.calendar);
  return {
    day: end.day,
    daypart: end.daypart,
    hour: end.hour,
    minute: end.minute,
    deltaHours,
    elapsedHours,
    previous: { day: start.day, daypart: start.daypart, hour: start.hour, minute: start.minute },
  };
};

/** How a run failed, for a caller that sorts failures rather than printing them. `bad-write` is a
 *  placeholder or trait written a value of the wrong type; `canceled` is a prompt the player closed. */
export type StatCodeFailure = 'timeout' | 'non-number' | 'throw' | 'bad-write' | 'canceled';

export { CODE_BOUND_FIELDS, memberPath, SELF_WRITABLE_FIELDS, type CodeBoundField } from './statWriteReaders';

/** The one field on a trait entry a write reaches. The switch lands after the run. */
export const TRAIT_WRITABLE_FIELD = 'enabled';

/** The one field on a placeholder entry a write reaches, with `pin` as its alias. The pin lands after the run. */
export const PLACEHOLDER_WRITABLE_FIELD = 'value';

/** What one run wrote to one stat other than `self`. The value is as written: the turn clamps it once every
 *  writer's bounds have landed. */
export type StatWrite = { id: string; name: string } & Partial<Pick<StatNumbers, 'value' | CodeBoundField>> & { hidden?: boolean };

/** One World Option value a run wrote, as the Option holds it: a choice's value id, a boolean, or a snapped number. */
export interface OptionWrite {
  id: string;
  value: WorldOptionValueOf;
}

export interface StatCodeResult {
  /** The value the code set, by return or by `self.value`, as written: the turn clamps it once every bound
   *  and trait switch has landed. Null when it left the value alone. */
  value: number | null;
  error: string | null;
  /** Present exactly when `error` is. */
  kind?: StatCodeFailure;
  /** The bounds the code assigned on `self`, changed or not. Absent when it assigned none. */
  bounds?: CodeBounds;
  /** The `hidden` the code assigned on `self`, changed or not. Absent when it assigned none. */
  hidden?: boolean;
  /** The global stats other than `self` the code wrote through `stats`, in map order. Absent when it wrote none. */
  statWrites?: StatWrite[];
  /** The entity stats other than `self` the code wrote, by owner: the run's own owner first, then each other
   *  entity in map order. Absent when it wrote none. */
  ownerStatWrites?: OwnerStatWrites[];
  /** Stat fields the code wrote through a name no stat has, as code spelled them; each write was dropped. */
  unknownStatWrites?: string[];
  /** Fields of switched-off stats the code wrote, as code spelled them; each write was dropped. */
  disabledStatWrites?: string[];
  /** The placeholders the code wrote or unpinned, in map order. Absent when it touched none. */
  placeholders?: PlaceholderWrite[];
  /** Paths the code wrote that no placeholder answers, as code spelled them; each write was dropped. */
  unknownPlaceholders?: string[];
  /** Paths the code wrote through an owner no run can know, an unknown entity or dictionary or the empty
   *  persona, as labels; each write was dropped. */
  unknownOwnerPlaceholders?: string[];
  /** The traits the code switched, in map order. Absent when it switched none. */
  traits?: TraitWrite[];
  /** Names the code switched that no trait has; each switch was dropped. */
  unknownTraits?: string[];
  /** Traits whose `acquired` the code wrote; each write was dropped. */
  acquiredWrites?: string[];
  /** What the code did to each entity's traits, through `entities` or `persona`, in map order. Absent when
   *  it wrote into none. */
  entities?: EntityTraitWrites[];
  /** Entity names the code switched a trait through that no entity in play has; each switch was dropped. */
  unknownEntities?: string[];
  /** The dictionary entry fields the code wrote, each entry's in assignment order, with the path code wrote through.
   *  Absent when it wrote none. */
  lore?: PathedLoreWrite[];
  /** Entry fields the code wrote through a name no entry has, as code spelled them; each write was ignored. */
  unknownLore?: string[];
  /** Read-only fields the code wrote, as code spelled them, such as `traits.Brave.mode`; each write was dropped. */
  readOnlyWrites?: string[];
  /** Each `pay` call the run made, in order. Absent when it made none. */
  payments?: ScriptPayment[];
  /** The `turn.choices` the run left, when it takes the write and the list differs from the one it read (Q12). */
  choices?: string[];
  /** The World Option values the code wrote through `options`, in Options-tab order. Absent when it wrote none. */
  optionWrites?: OptionWrite[];
  /** Unknown `options` names the code wrote, as code spelled them; each write was ignored. */
  unknownOptions?: string[];
  /** The sentence the code left, by return or by `narration.sentence`. Present on a During AI Output run that
   *  succeeded, the sentence as it came when the code did not touch it. */
  sentence?: string;
  /** What the code did to the location, the clock and the discovered cast. Absent when it did none of it. */
  worldWrites?: WorldWrites;
  /** The media members the code assigned, in order. Absent when it assigned none. */
  mediaWrites?: MediaWrite[];
  /** The `diary` names an `openCast` run found outside its cast, once each. */
  maybeDiary?: string[];
  /** The unknown memory names a verb was called on, once each. Those calls are ignored (Q12, Q25). */
  unknownMemories?: string[];
  /** A World Tool run's return value as text: a string as is, any other value as JSON, null for nothing. */
  reply?: string | null;
}

/** A location as `location.move` finds it: by id, else by code name. */
export interface SandboxPlace {
  id: string;
  name: string;
}

/** One place the router offers from a location, under its code name. */
export interface SandboxExit {
  name: string;
  /** The Connection leg's travel hint, its placeholders filled in; empty for implicit travel or a hintless leg. */
  hint: string;
  distance: 'nearby' | 'far';
  /** True when the Connection runs this way only. */
  oneWay: boolean;
}

/** Where a location sits in the tree and where travel from it goes, all by code name. */
export interface SandboxLocationLinks {
  /** Empty at the top level. */
  parent: string;
  children: readonly string[];
  exits: readonly SandboxExit[];
}

/** One `locations` entry's input. Text left out reads empty; `starting` left out reads false. */
export interface SandboxLocation extends SandboxPlace {
  description?: string;
  summary?: string;
  starting?: boolean;
  /** Called on the run's first read of `parent`, `children` or `exits`. Left out, they read empty. */
  links?: () => SandboxLocationLinks;
}

/** The world's locations a run can name, and where the turn stands. */
export interface SandboxPlaces {
  locations: readonly SandboxLocation[];
  location: SandboxPlace | null;
}

/** The World Weather a run reads and the kinds `world.weather` can be set to. A run without it has Weather off. */
export interface SandboxWeather {
  current: WeatherKind;
  /** Clear first, then each kind the world allows. */
  allowed: readonly WeatherKind[];
}

/** The Drawn Opening as `opening` reads it. `owner` names the entity or location whose entry `opening.owner` is. */
export interface SandboxOpening {
  id: string;
  name: string | null;
  kind: OpeningKind;
  self: boolean;
  time: Daypart | null;
  weather: WeatherKind | null;
  /** The text with its placeholders filled in. */
  text: string;
  owner: { category: 'entity' | 'location'; id: string } | null;
}

/** One entry of `memories`: a Memory panel row as a script reads it. */
export interface SandboxMemory {
  id: string;
  /** The play turn, 1-based; a Custom line's is the turn that closed before it was added. */
  turn: number;
  /** Story hours at the end of that turn. */
  timestamp: number;
  day: number;
  daypart: string;
  text: string;
  /** The name a script pinned the memory under. Absent or empty, the memory has none. */
  name?: string;
  custom: boolean;
  kept: boolean;
  inContext: boolean;
  pinned: boolean;
  forgotten: boolean;
}

/** `row` with only the fields an entry reads, so nothing else a caller holds crosses into the VM; its text as a host slot. */
const memoryData = (row: SandboxMemory, reads: HostReads) => ({
  id: row.id, category: 'memory', turn: row.turn, timestamp: row.timestamp, day: row.day, daypart: row.daypart, text: reads.text(row.text),
  name: row.name ?? '', custom: row.custom, kept: row.kept, inContext: row.inContext, pinned: row.pinned, forgotten: row.forgotten,
});

/** One `discover` call. With a description the entity is created at once; without, the discover pass
 *  describes it. */
export interface DiscoverWrite {
  name: string;
  description?: string;
}

/** A run's writes to the turn's world fields. Each field is absent when no call wrote it. */
export interface WorldWrites {
  /** The id of the location the last `location.move` named. */
  location?: string;
  /** Every `clock.advance` of the run, added up. */
  minutes?: number;
  /** The last `world.weather` the run set. */
  weather?: WeatherKind;
  /** Once per name, in first-call order; a call with a description fills in one without. */
  discover?: DiscoverWrite[];
  /** Every `memories.append` line, in call order. */
  memory?: string[];
  /** Every `memories.pin` line, in call order. */
  pins?: string[];
  /** Every `memories.pin(name, text)` and every `edit` or `remove` on a named entry, in call order. */
  namedWrites?: NamedWrite[];
  /** Every `diary` line, in call order. */
  diary?: DiaryWrite[];
  /** Every `move`, `follow`, `unfollow` and `meet` on an entity entry, in call order. */
  entities?: EntityCodeWrite[];
  /** Every `pin`, `forget`, `edit` and `remove` on a `memories` entry, in call order. */
  memoryWrites?: MemoryWrite[];
  /** Every verb on `items` and its Item Instance entries, in call order (Q41). */
  inventory?: InventoryOp[];
  /** Every `body` assignment on an entity entry or the persona, in call order (Q14). */
  bodies?: BodyWrite[];
  /** Every `apply`, `remove` and `removeEffects` call, in call order. */
  effects?: EffectCodeWrite[];
}

/** One `body` assignment: the owner key (the empty string is the played Persona, else the entity id) and the pick it sets. */
export interface BodyWrite {
  owner: string;
  pick: BodyPick;
}

/** One verb on a `memories` entry, by the row's id. An edit marks whether the row is a Custom line. */
export type MemoryWrite = { id: string } & ({ kind: 'pin' | 'forget' | 'remove' } | { kind: 'edit'; text: string; custom: boolean });

/** One `move`, `follow`, `unfollow` or `meet` on an entity entry: the entity's id, or its name when it has none. */
export type EntityCodeWrite = { entity: string } & ({ kind: 'move'; location: string } | { kind: 'follow' | 'unfollow' | 'meet' });

/** One `diary` call: the entity's id, or its name when it has none, and the line. */
export interface DiaryWrite {
  entity: string;
  line: string;
}

/** The `narration` a During AI Output run reads. Its presence marks the run's timing. */
export interface NarrationInput {
  /** The sentence that just completed; the one field code writes. */
  sentence: string;
  /** The narration as it stands, the sentence and the partial tail included. */
  full: string;
  /** The sentence's position in the reply, from 0. */
  index: number;
  /** Earlier sentences the reveal has released to the screen, as rewritten. */
  sent: readonly string[];
  /** Earlier sentences past their scripts that the reveal still holds. */
  buffered: readonly string[];
}

/** What one run wrote to one entity's stats. */
export interface OwnerStatWrites {
  /** Matched by id, so an entity a same-name one hides in `entities` still gets its own writes. */
  ownerId: string;
  writes: StatWrite[];
}

/** What one run did to one entity's traits. */
export interface EntityTraitWrites {
  /** The entity's code name; empty for the empty persona and for `owner`. */
  entity: string;
  /** Set when the code reached the entry through `owner` alone: the owner is no entry of `entities`. */
  owner?: true;
  /** Absent when the code switched none. */
  traits?: TraitWrite[];
  /** Names the code switched that the entity's set lacks; each switch was dropped. */
  unknownTraits?: string[];
  /** Traits whose `acquired` the code wrote; each write was dropped. */
  acquiredWrites?: string[];
}

/** One placeholder a run pinned, or released with `unpin()`. The pin carries the type the entry's `value`
 *  reads: one text on a Wildcard or a Variable, a list on an Object. `id` is the placeholder the write
 *  lands on, whichever path reached it; `path` is how the code spelled it. */
export type PlaceholderWrite = { id: string; path: readonly string[] }
  & ({ value: string | string[] } | { unpin: true });

/** One trait a run switched on or off. */
export interface TraitWrite {
  name: string;
  enabled: boolean;
}

/** One entry of the sandbox's `traits` map. A caller with no playthrough leaves the identity fields out, and
 *  they read as an optional trait with no group, closed to the player. */
export interface SandboxTrait {
  name: string;
  /** Acquired and not switched off. */
  enabled: boolean;
  /** In the player's list, on or off. */
  acquired: boolean;
  id?: string;
  mode?: 'optional' | 'alwaysOn' | 'hidden';
  /** Whether the trait's requirements hold for its owner now. */
  available?: boolean;
  /** The group's code name; empty when ungrouped. */
  group?: string;
  playerToggle?: boolean;
}

/** The `trait` a When a Trait Switches run reads: the switched trait's entry, `enabled` its new state, and
 *  `owner` the code name of the entity that holds it, empty for a global trait. */
export type SwitchedTrait = SandboxTrait & { owner: string };

/** One entry of the sandbox's `entities`, or `persona`. Identity fields left out read blank. */
export interface SandboxEntity {
  name: string;
  traits: readonly SandboxTrait[];
  id?: string;
  type?: string;
  pronouns?: string;
  inScene?: boolean;
  /** Whether the player has met the entity. Absent reads false; the played persona is always met. */
  met?: boolean;
  description?: string;
  summary?: string;
  aliases?: readonly string[];
  /** The id of the location the entity stands at in play. Absent, it stands at every one of `locationIds`. */
  locationId?: string;
  /** The ids of the locations the entity is authored to list. */
  locationIds?: readonly string[];
  /** Whether the entity follows the player, which places it where the player stands. */
  following?: boolean;
  /** Whether the entity is a follower left waiting where it stands. */
  waiting?: boolean;
  /** Absent for an entity with no kind. */
  kind?: EntityKind;
  /** What the entity's routine row does now. Absent with no row, or while it follows or waits. */
  action?: ScheduleAction['kind'];
  /** Whether a pull or a script move holds it off its routine now. */
  held?: boolean;
  /** Where the AI knows of it while it isn't present: `picked` names the places in `knownInPlaces`. Absent = nearby. */
  knownIn?: 'nowhere' | 'nearby' | 'picked';
  /** Code names of the Picked Locations. */
  knownInPlaces?: readonly string[];
  /** The entity's owner node in the placeholder tree. Absent, its `placeholders` holds no names. */
  placeholders?: SandboxPlaceholderNode;
  /** What its `stats` reads and takes writes on. Absent, it holds no stats. */
  stats?: SandboxStats;
  /** The Body in force for the entity (null = none), and whether a trait forces it so a write cannot change what `body`
   *  reads. Absent, it holds no Body. */
  body?: { id: string | null; locked: boolean };
  /** The Custom Persona under a library persona: a target of `give` or `pay` that means the player. */
  holdsAsPlayer?: boolean;
}

/** One Body of the world as `body` reads it: its slots in entry order with each capacity. */
export interface SandboxBodyDef {
  id: string;
  name: string;
  slots: readonly { name: string; capacity: number }[];
}

/** One owner's stats as its `stats` map reads them: each entry's turn inputs and enabled flag by stat id. */
export interface SandboxStats {
  stats: readonly Stat[];
  readings?: Readonly<Record<string, StatTurnInputs>>;
  enabled?: Readonly<Record<string, boolean>>;
}

/** What `turn` reads: the player's action, the turn number on the `memories[].turn` scale, and the finished
 *  page and choices, empty until the turn's reply lands. */
export interface SandboxTurn {
  action: string;
  number: number;
  /** The turn's id, which its digest row and script pins carry in `memories`. Absent in the editor. */
  id?: string;
  narration: string;
  choices: readonly string[];
  /** The player has choices off: `choices` reads empty and takes no write (Q11). */
  choicesOff?: boolean;
}

/** One entry of a book's `entries`, by its code name. */
export interface SandboxDictionaryEntry {
  id: string;
  name: string;
  keys: readonly string[];
  value: string;
  /** As the lore overlay leaves it. */
  enabled: boolean;
  constant: boolean;
}

/** One entry of the sandbox's `dictionaries`: a book's code name, its owner node in the placeholder tree, and its
 *  entries in authored order, disabled ones included. */
export interface SandboxDictionary {
  name: string;
  id?: string;
  /** As the lore overlay leaves it; absent, on. */
  enabled?: boolean;
  /** Absent, its `placeholders` holds no names. */
  placeholders?: SandboxPlaceholderNode;
  entries?: readonly SandboxDictionaryEntry[];
}

/** A stat's value and max, as one turn input carries them. */
export interface ValueAndMax {
  value: number;
  max: number;
}

/** The plain shape of a stat, with none of the turn-relative parts `self` and `stats` entries add.
 *  What `previous` marshals down to. */
export interface StatSnapshot {
  id: string;
  category: 'stat';
  name: string;
  type: string;
  description: string;
  min: number;
  max: number;
  value: number;
  regen: number;
  hidden: boolean;
  /** The active band's text, chips as the caller resolved them; empty when no band applies. */
  descriptor: string;
}

/** The numbers a stat carries, and the fields of every `delta` source. */
export type StatNumbers = Pick<StatSnapshot, 'value' | 'min' | 'max' | 'regen'>;

/** Each thing that moves a stat in a turn, one `delta` source apiece. `delta.total` adds them up. */
export const DELTA_SOURCES = ['ai', 'regen'] as const;
export type DeltaSource = (typeof DELTA_SOURCES)[number];

/** What this turn did to one stat before its code runs. Every entry in `stats` carries these; a part left
 *  out reads as untouched: `previous` as a copy of the current entry, a change as zero. */
export interface StatTurnInputs {
  /** The whole stat as it stood at the start of the turn. `min`, `max` and `regen` are the effective
   *  numbers then, traits and code writes included. */
  previous?: Stat;
  /** Each source's change this turn. `ai` is the raw ask, before flags and the range; `regen` is what regen
   *  did, after the enabled gate and clamping. */
  delta?: Partial<Record<DeltaSource, Partial<StatNumbers>>>;
}

/** Each of the four numbers as `read` gives it. */
const fieldwise = (read: (field: keyof StatNumbers) => number): StatNumbers =>
  ({ value: read('value'), min: read('min'), max: read('max'), regen: read('regen') });

// Only whitelisted plain data crosses into the VM (never `code`/`descriptors`).
const marshalSnapshot = (stat: Stat): StatSnapshot => ({
  id: String(stat.id),
  category: 'stat',
  name: stat.name || '',
  type: stat.type || 'number',
  description: stat.description || '',
  min: stat.min || 0,
  max: stat.max || 100,
  value: stat.value || 0,
  regen: stat.regen || 0,
  hidden: stat.hidden === true,
  descriptor: activeDescriptor(stat, stat.value || 0)?.description ?? '',
});

/** `value` clamped to the range an authored `stat` holds after a run's own bound writes, the min floored at
 *  the authored min and the max at the min: where the value lands when no other writer and no trait moves
 *  the bounds. */
export function clampToOwnRange(value: number, stat: Stat, bounds: CodeBounds = {}): number {
  const snapshot = marshalSnapshot(stat);
  const min = Math.max(snapshot.min, bounds.min ?? snapshot.min);
  return clamp(value, min, Math.max(min, bounds.max ?? snapshot.max));
}

/** A stat's entry in a `stats` map: its snapshot, whether it is on, and what the turn did to it. */
function marshalStat(stat: Stat, inputs: StatTurnInputs | undefined, enabled: boolean) {
  const snapshot = marshalSnapshot(stat);
  // No pre-turn entry: `previous` reads as this same entry's own current fields.
  const previous = inputs?.previous ? marshalSnapshot(inputs.previous) : snapshot;
  // fromEntries types its keys as string; the map is over DELTA_SOURCES, so every source is present.
  const sources = Object.fromEntries(DELTA_SOURCES.map((source) =>
    [source, fieldwise((field) => inputs?.delta?.[source]?.[field] ?? 0)])) as Record<DeltaSource, StatNumbers>;
  return {
    ...snapshot,
    enabled,
    previous,
    delta: {
      ...sources,
      total: fieldwise((field) => DELTA_SOURCES.reduce((sum, source) => sum + sources[source][field], 0)),
      actual: fieldwise((field) => snapshot[field] - previous[field]),
    },
  };
}

type StatEntry = ReturnType<typeof marshalStat>;

/** Each owner's entries in stat order. */
const marshalStats = ({ stats, readings, enabled }: SandboxStats): StatEntry[] =>
  stats.map((stat) => marshalStat(stat, readings?.[stat.id], enabled?.[stat.id] !== false));

/** The entries a `stats` map keys, in stat order. */
function keyedStatEntries(entries: readonly StatEntry[]): StatEntry[] {
  const owner = statsByCodeName(entries, (entry) => entry.name, (entry) => entry.enabled);
  return entries.filter((entry) => owner.get(entry.name) === entry);
}

/** A `stats` entry for a name no stat has: every field blank, so off and shown. Its `category` still reads "stat". */
const blankStatEntry = (template: StatEntry): unknown => {
  const blank = blankOf(template) as StatEntry;
  return { ...blank, category: 'stat', previous: { ...blank.previous, category: 'stat' } };
};

/** One entry of the sandbox's `placeholders` map. `draw` ships as the state of `roll()`; the rest rides in as data.
 *  A list `value` marks an Object, and is what `pin` takes on that entry. */
export interface SandboxPlaceholder {
  /** The placeholder this entry reads, so a write lands on it whichever path reached it. */
  id: string;
  /** What is in force: one text on a Wildcard or a Variable, the values in force on an Object. */
  value: string | string[];
  /** Every authored value as text, in authored order, benched ones included. */
  values: readonly string[];
  /** `value` as one string, exactly what the prompt sees for this placeholder. */
  text: string;
  draw: RollDraw;
}

/**
 * One node of the sandbox's `placeholders` map. A placeholder node carries an entry; an owner node stands
 * for an entity or a dictionary that owns placeholders and carries none, so it has no fixed members at all.
 * One placeholder reachable by two keys is one node object, so it holds one pin state.
 */
export interface SandboxPlaceholderNode {
  /** The key this node takes in its parent. */
  name: string;
  /** Every segment from the map root to this node, by the path that names it. */
  path: readonly string[];
  /** The kind of owner whose entry the path starts at; absent for the world's own rows. */
  ownedBy?: PlaceholderPathRoot;
  /** Absent on an owner node. */
  entry?: SandboxPlaceholder;
  /** The placeholders this node owns, as members. */
  children?: readonly SandboxPlaceholderNode[];
}

// The hook every entry's `roll()` calls, answered from shipped state. The prelude takes it and deletes the global.
export const ROLL_HOOK = '__formamorphRollPlaceholder';
// The hook a heavy read calls with its slot, answered from shipped data, taken and deleted like the roll hook.
const HOST_READ_HOOK = '__formamorphHostRead';
// The prelude's reader of a shipped slot, each answer cached for the run. User code's parameters shadow it.
const HOST_READ = '__formamorphRead';

/** The run's shipped reads (Q37, Q48, Q8): heavy text and a book's entries ship as data the VM parses only when code
 *  reads them. The prelude carries slot numbers; -1 is the empty value. */
interface HostReads {
  /** The slot of `value`; one slot per distinct text, so two paths to one text ship once. With `resolve`, the slot
   *  holds the text resolved; a run passes one resolver. */
  text(value: string | undefined, resolve?: (text: string) => string): number;
  /** A slot whose value `build` makes when the run ships. */
  deferred(build: () => unknown): number;
  /** A slot that joins `parts` as it reads them, by `join`. */
  group(parts: readonly number[], join: DataJoin): number;
  /** Every slot's answer as JSON, so every string crosses into the VM intact. */
  ship(): DataSlots;
}

function hostReads(): HostReads {
  const slots: ((() => unknown) | null)[] = [];
  const groups: Record<number, { parts: readonly number[]; join: DataJoin }> = {};
  const byText = new Map<string, number>();
  const byResolved = new Map<string, number>();
  const deferred = (build: () => unknown) => slots.push(build) - 1;
  const answer = (build: () => unknown): DataAnswer => {
    try {
      return JSON.stringify(build() ?? null);
    } catch (error) {
      return { error: error instanceof Error ? { name: error.name, message: error.message } : { name: 'Error', message: String(error) } };
    }
  };
  return {
    text: (value, resolve) => {
      if (!value) return -1;
      const known = resolve ? byResolved : byText;
      let at = known.get(value);
      if (at === undefined) known.set(value, at = deferred(resolve ? () => resolve(value) : () => value));
      return at;
    },
    deferred,
    group: (parts, join) => {
      const at = slots.push(null) - 1;
      groups[at] = { parts, join };
      return at;
    },
    ship: () => {
      // A build may add slots for the data it sends, so the walk runs to the end as it grows.
      const answers: (DataAnswer | null)[] = [];
      for (let at = 0; at < slots.length; at += 1) {
        const build = slots[at];
        answers.push(build ? answer(build) : null);
      }
      return { answers, groups };
    },
  };
}

/** The reads of a group the diet drops: its builder still runs for the lines it holds, and none of its slots ship. */
function droppedReads(): HostReads {
  let next = 0;
  const slot = () => (next += 1) - 1;
  return { text: (value) => (value ? slot() : -1), deferred: slot, group: slot, ship: () => ({ answers: [], groups: {} }) };
}

/** One lazy map's slots (Q3, Q6): a slot per entry, in `entries` order, and one slot holding, in that order, the data
 *  of each entry its own slot has not sent, null for the rest. */
function lazyEntrySlots<T>(reads: HostReads, entries: readonly T[], build: (entry: T) => unknown): { slots: number[]; all: number } {
  const slots = entries.map((entry) => reads.deferred(() => build(entry)));
  return {
    slots,
    all: reads.group(slots, 'list'),
  };
}

// The built-ins a lazy fill calls, taken before user code can replace any (Q19, Q20). User code's parameters shadow it.
const BUILT_INS = '__formamorphBuiltIns';
const B = BUILT_INS;

/** The prelude that binds `BUILT_INS`. Its list helpers use index loops: no Array.prototype method, no iterator. */
const BUILT_INS_PRELUDE = `const ${BUILT_INS} = ((O, R, J, isArray, P, isFinite) => {
  const each = (list, fn) => { for (let i = 0; i < list.length; i += 1) fn(list[i], i); };
  const map = (list, fn) => { const out = []; for (let i = 0; i < list.length; i += 1) out[i] = fn(list[i], i); return out; };
  const filter = (list, fn) => { const out = []; for (let i = 0; i < list.length; i += 1) if (fn(list[i], i)) out[out.length] = list[i]; return out; };
  const some = (list, fn) => { for (let i = 0; i < list.length; i += 1) if (fn(list[i], i)) return true; return false; };
  const includes = (list, value) => some(list, (item) => item === value);
  const push = (list, value) => { list[list.length] = value; return value; };
  return O.freeze({
    define: O.defineProperty, freeze: O.freeze, keys: O.keys, create: O.create, descriptor: O.getOwnPropertyDescriptor,
    ownKeys: R.ownKeys, apply: R.apply, parse: J.parse,
    reflect: O.freeze({
      getOwnPropertyDescriptor: R.getOwnPropertyDescriptor, defineProperty: R.defineProperty, deleteProperty: R.deleteProperty, set: R.set,
      preventExtensions: R.preventExtensions, isExtensible: R.isExtensible, setPrototypeOf: R.setPrototypeOf,
    }), stringify: J.stringify, isArray, isFinite, Proxy: P, each, map, filter, some, includes, push,
  });
})(Object, Reflect, JSON, Array.isArray, Proxy, Number.isFinite);`;

/** JS source of `(target, fields) => setters`: a setter per field that assigns through `target`'s own accessor. */
const FORWARD_SETTERS = `(target, fields) => {
  const out = ${B}.create(null);
  ${B}.each(fields, (field) => { out[field] = (next) => { target[field] = next; }; });
  return out;
}`;

/** The prelude that binds `HOST_READ`: a slot's shipped value parsed on first read, from its cache after. */
const HOST_READ_PRELUDE = [
  `const ${HOST_READ} = ((hook, parse) => {`,
  `  const answers = [];`,
  `  return (at) => (at < 0 ? '' : at in answers ? answers[at] : (answers[at] = parse(hook(at))));`,
  `})(globalThis.${HOST_READ_HOOK}, JSON.parse);`,
  `delete globalThis.${HOST_READ_HOOK};`,
].join('\n');

/** JS source of `(target, fields, prefix, note) => target`: each field, holding a slot, becomes a getter of the slot's
 *  text whose setter calls `note(prefix + field)`, as `LOCK_FIELDS` does for a held value. */
const LAZY_TEXT = `(target, fields, prefix, note) => {
  ${B}.each(fields, (field) => {
    const at = target[field];
    ${B}.define(target, field, { enumerable: true, get: () => ${HOST_READ}(at), set: () => note(prefix + field) });
  });
  return target;
}`;

/** A setter for a `LAZY_TEXT` source object that code never reaches: its entry's own accessors record writes. */
const NO_NOTE = '() => {}';
// The preludes' readers of what the run did to each map; the program's completion value calls them. User
// code runs in a function whose parameters shadow both names, so it cannot reach them.
const PLACEHOLDER_WRITES = '__formamorphPlaceholderWrites';
const TRAIT_WRITES = '__formamorphTraitWrites';
const ENTITY_WRITES = '__formamorphEntityWrites';
const DICTIONARY_WRITES = '__formamorphDictionaryWrites';
// The `placeholders` prelude's view of one owner node, which the owner entries' `placeholders` read.
const OWNER_VIEW = '__formamorphOwnerPlaceholders';
// The `placeholders` prelude's reserver of an empty owner's place in its reader.
const OWNER_RESERVE = '__formamorphReserveOwner';
/** The Proxy traps besides `get` that a placeholder root's view loads its subtree on. */
const LAZY_VIEW_TRAPS = ['has', 'ownKeys', 'getOwnPropertyDescriptor', 'set', 'defineProperty', 'deleteProperty', 'preventExtensions', 'isExtensible'] as const;
const STAT_WRITES = '__formamorphStatWrites';
// `owner.stats`, which the entities prelude hangs on the owner's entry, and the reader of its writes.
const OWNER_STATS = '__formamorphOwnerStats';
const OWNER_STAT_WRITES = '__formamorphOwnerStatWrites';
// The reader of every other entity entry's stat writes.
const ENTITY_STAT_WRITES = '__formamorphEntityStatWrites';
// The writable fields of `self` the code assigned, in assignment order.
const SELF_ASSIGNED = '__formamorphSelfAssigned';
// `JSON.stringify` as it stood before user code, which may replace the global one, for the program's completion value.
const STRINGIFY = '__formamorphStringify';
// Read-only writes outside every map, as full paths: on a `self` that is no entry of `stats`, and on `clock`.
const LOOSE_WRITES = '__formamorphLooseWrites';
const LOOSE_NOTE = '__formamorphLooseNote';

/** How one sandbox map's entries are tracked. Every `string` field is JS source the prelude inlines. */
interface TrackedMapBase {
  /** `(name, entry, state) => void`: installs the entry's accessors; `state` starts as `{ entry }`. */
  track: string;
  /** The literal an unknown name reads as. */
  blank: string;
}

/** How the host reads back what a run wrote to a map. A map the host reads nothing back from leaves it out. */
interface TrackedMapWrites {
  /** `(name, state) => row | null` for an entry still in place; null when the run left it alone. */
  row: string;
  /** `(name, entry) => row` for an entry the code replaced wholesale. */
  replaced: string;
}

type TrackedMapKind = TrackedMapBase & (TrackedMapWrites | { [K in keyof TrackedMapWrites]?: undefined });

/** One sandbox map: its kind, the variable code reads it by, its data, and the reader of its writes. */
type TrackedMapSpec = TrackedMapKind & {
  root: string;
  data: Record<string, unknown>;
  /** The variable the reader of the map's writes is bound to. Absent when the host reads nothing back. */
  reader?: string;
};

/** JS source of `(data) => [map, rows]`, closing over `keys`. The map has a null prototype; an unknown name
 *  reads as a tracked blank entry. `rows()` lists what the run did. */
const trackedMapFactory = (kind: TrackedMapKind): string => [
  `((data) => {`,
  `  const map = ${B}.create(null);`,
  `  ${B}.each(${B}.keys(data), (name) => { map[name] = data[name]; });`,
  `  const own = ${B}.create(null);`,
  `  const track = (name, entry) => { const state = own[name] = ${B}.create(null); state.entry = entry; (${kind.track})(name, entry, state); return entry; };`,
  `  ${B}.each(${B}.keys(map), (name) => track(name, map[name]));`,
  `  const proxy = new ${B}.Proxy(map, {`,
  `    get: (target, key) => typeof key !== 'string' || key in target ? target[key]`,
  `      : own[key] ? own[key].entry : track(key, ${kind.blank}),`,
  `  });`,
  kind.row === undefined ? `  const rows = () => [];` : [
    `  const rows = () => [...keys(map), ...keys(own).filter((name) => !(name in map))].map((name) => {`,
    `    const entry = map[name], state = own[name];`,
    `    if (!state || (name in map && entry !== state.entry)) return (${kind.replaced})(name, entry);`,
    `    return (${kind.row})(name, state);`,
    `  }).filter((row) => row);`,
  ].join('\n'),
  `  return [proxy, rows];`,
  `})`,
].join('\n');

/** The prelude that builds one sandbox map and, with a `reader`, a reader of what the run did to it. The
 *  data rides in as a JSON string. */
const trackedMapPrelude = (spec: TrackedMapSpec): string => [
  `const [${spec.root}${spec.reader ? `, ${spec.reader}` : ''}] = ((stringify, keys) => {`,
  `  const [map, rows] = ${trackedMapFactory(spec)}(JSON.parse(${JSON.stringify(JSON.stringify(spec.data))}));`,
  `  return [map, () => stringify(rows())];`,
  `})(JSON.stringify, Object.keys);`,
].join('\n');

/** `entry` with every string emptied, every number zeroed and every boolean false, at every depth. */
const blankOf = (entry: unknown): unknown => {
  if (typeof entry === 'string') return '';
  if (typeof entry === 'number') return 0;
  if (typeof entry === 'boolean') return false;
  if (typeof entry !== 'object' || entry === null) return entry;
  return Object.fromEntries(Object.entries(entry).map(([key, value]) => [key, blankOf(value)]));
};

/** JS source of `(list, path) => void`: adds a reported path to `list` unless it is already there. */
const ADD_ONCE = `(list, path) => { if (!list.includes(path)) list.push(path); }`;

/** JS source of `(target, fields, prefix, note) => target`: each field becomes a getter of its value whose
 *  setter calls `note(prefix + field)`. */
const LOCK_FIELDS = `(target, fields, prefix, note) => {
  ${B}.each(fields, (field) => {
    const held = target[field];
    ${B}.define(target, field, { enumerable: true, get: () => held, set: () => note(prefix + field) });
  });
  return target;
}`;

/** JS source of `(target, text, prefix, note) => target`: the `text` fields lazy, every other field locked. */
const LOCK_ENTRY = `(target, text, prefix, note) => (${LAZY_TEXT})(
  (${LOCK_FIELDS})(target, ${B}.filter(${B}.keys(target), (field) => !${B}.includes(text, field)), prefix, note), text, prefix, note)`;

/** JS source of `(entry, assigned, note) => void`: locks every field of a stat entry, at every depth. With an
 *  `assigned` list, the writable fields stay open and each assignment to one is listed there, changed or not. */
const LOCK_STAT = `(entry, assigned, note) => {
  const lock = ${LOCK_FIELDS};
  const deep = (target, prefix) => ${B}.freeze(lock(target, ${B}.keys(target), prefix, note));
  ${B}.each(${B}.keys(entry.delta), (source) => deep(entry.delta[source], 'delta.' + source + '.'));
  deep(entry.delta, 'delta.');
  deep(entry.previous, 'previous.');
  const writable = assigned ? ${JSON.stringify(SELF_WRITABLE_FIELDS)} : [];
  ${B}.each(writable, (field) => {
    let held = entry[field];
    ${B}.define(entry, field, {
      enumerable: true, get: () => held, set: (next) => { held = next; (${ADD_ONCE})(assigned, field); },
    });
  });
  lock(entry, ${B}.filter(${B}.keys(entry), (field) => !${B}.includes(writable, field)), '', note);
}`;

/** A stat map's kind. Rows are `[name, readOnlyPaths, [[field, number], ...]]` with each writable field
 *  assigned on an entry other than `self`, or `[name, null]` for an entry replaced whole. `self`'s own
 *  assignments, on the entry named `selfName`, go to `SELF_ASSIGNED`. */
const statMapKind = (blank: unknown, selfName: string | null): TrackedMapKind => ({
  track: `(name, entry, state) => {
    state.written = [];
    state.assigned = [];
    const assigned = name === ${JSON.stringify(selfName)} ? ${SELF_ASSIGNED} : state.assigned;
    (${LOCK_STAT})(entry, assigned, (path) => (${ADD_ONCE})(state.written, path));
  }`,
  blank: JSON.stringify(blank),
  row: `(name, state) => state.written.length || state.assigned.length
    ? [name, state.written, state.assigned.map((field) => [field, state.entry[field]])] : null`,
  replaced: `(name) => [name, null]`,
});

/** A stat map's data: its entries keyed by name. */
const statMapData = (entries: readonly { name: string }[]) => Object.fromEntries(entries.map((entry) => [entry.name, entry]));

/** One top-level stat map the code writes through: `stats`, or `owner.stats`. */
interface StatMapSpec {
  root: string;
  reader: string;
  entries: readonly { name: string }[];
  blank: unknown;
  /** `self`'s name when `self` is an entry of this map. */
  selfName: string | null;
}

const statsPrelude = ({ root, reader, entries, blank, selfName }: StatMapSpec): string =>
  trackedMapPrelude({ ...statMapKind(blank, selfName), root, reader, data: statMapData(entries) });

/** The `placeholders` map as the prelude and the write reader both read it: its top-level keys, and every
 *  node it holds under an index apiece. */
interface FlatPlaceholderMap {
  top: readonly SandboxPlaceholderNode[];
  /** Every node, each once, in the order a walk from the top reaches them. */
  nodes: readonly SandboxPlaceholderNode[];
  indexOf: ReadonlyMap<SandboxPlaceholderNode, number>;
  /** The top nodes and the owner nodes, each once: the nodes whose subtree loads on its first read (Q1, Q15). */
  roots: readonly SandboxPlaceholderNode[];
}

/** Flatten the map and the owner nodes the entries carry. A node shared by two routes takes one index, so it
 *  holds one pin state, and a world whose placeholders hold each other terminates. */
function flattenPlaceholderMap(
  top: readonly SandboxPlaceholderNode[], owned: readonly (SandboxPlaceholderNode | undefined)[],
): FlatPlaceholderMap {
  const indexOf = new Map<SandboxPlaceholderNode, number>();
  const nodes: SandboxPlaceholderNode[] = [];
  const visit = (node: SandboxPlaceholderNode) => {
    if (indexOf.has(node)) return;
    indexOf.set(node, nodes.length);
    nodes.push(node);
    for (const child of node.children ?? []) visit(child);
  };
  for (const node of top) visit(node);
  for (const node of owned) if (node) visit(node);
  const roots = [...new Set([...top, ...owned.filter((node) => !!node)])];
  return { top, nodes, indexOf, roots };
}

/** Each node `root` reaches, itself first, as `[index, spec]`: its path, its entry, and its children by key. */
function placeholderSubtree(root: SandboxPlaceholderNode, indexOf: FlatPlaceholderMap['indexOf']): [number, unknown][] {
  const seen = new Set<SandboxPlaceholderNode>();
  const out: [number, unknown][] = [];
  const walk = (node: SandboxPlaceholderNode) => {
    if (seen.has(node)) return;
    seen.add(node);
    out.push([indexOf.get(node)!, {
      p: [node.ownedBy ?? '', ...node.path],
      ...(node.entry ? { e: { id: node.entry.id, name: node.name, value: node.entry.value, values: node.entry.values, text: node.entry.text } } : {}),
      ...(node.children?.length ? { c: node.children.map((child) => [child.name, indexOf.get(child)]) } : {}),
    }]);
    for (const child of node.children ?? []) walk(child);
  };
  walk(root);
  return out;
}

/**
 * The `placeholders` prelude. The map is a tree: every node is an object on a null prototype carrying its
 * children as members, then its own fixed members, which win a name a child shares. A Proxy on each node
 * hands an unknown member a tracked blank entry, so a write to `placeholders.Hair.Shdae` is dropped rather
 * than thrown, and reported by the path that named it.
 *
 * `value` is an accessor, so the reader knows whether the entry was written and whether an unpin came after;
 * `text` follows it and takes no write. `pin(x)` is an alias of the `value` setter — same state, same row —
 * so the last of `pin`, `value` and `unpin` a run calls wins. Rows are `[index, 'set', value]` or
 * `[index, 'unpin']`; an entry a run replaced wholesale is a write of itself when it is a string or a list,
 * else of its own value.
 *
 * It also hands back an owner node's view by index, each owner entry's `placeholders`, and a reserver that
 * keeps a lazily built entry's empty owner in the reader's order.
 *
 * Each top node and owner node is a root: its subtree comes from the host on the first touch of its view
 * (Q1, Q15), and a listing of the map loads every top subtree in one call (Q6). A row names its node by the
 * index the host gave it, so a subtree loaded late reads back in the same order as one built at once.
 *
 * `stats` and `traits` are flat maps and share `trackedMapPrelude`. This one does not: its objects nest, one
 * node sits at two keys, and a key a run adds has to be told apart from the members its node was built with.
 * A factory serving both shapes would carry every one of those cases for the two maps that never meet them.
 */
const placeholdersPrelude = ({ top, nodes, indexOf, roots }: FlatPlaceholderMap, reads: HostReads): string => {
  const rootSlots = new Map(roots.map((root) => [root, reads.deferred(() => placeholderSubtree(root, indexOf))]));
  const spec = {
    count: nodes.length,
    // A top key with whether its node holds an entry, which a wholesale replacement reads without a load.
    top: top.map((node) => [node.name, indexOf.get(node), !!node.entry]),
    roots: Object.fromEntries(roots.map((root) => [indexOf.get(root), rootSlots.get(root)])),
    // A listing sends only the top subtrees no root read has sent (Q6).
    all: reads.group(top.map((node) => rootSlots.get(node) ?? -1), 'concat'),
  };
  return [
    `const [placeholders, ${PLACEHOLDER_WRITES}, ${OWNER_VIEW}, ${OWNER_RESERVE}] = ((stringify, keys, isArray, define, roll, read, reflect) => {`,
    `  const spec = JSON.parse(${JSON.stringify(JSON.stringify(spec))});`,
    `  const nodes = [];`,
    `  const built = [];`,
    `  const states = [];`,
    `  const strays = Object.create(null);`,
    `  const track = (target, state, id, name) => {`,
    `    const set = (v) => {`,
    `      state.value = v;`,
    `      state.text = isArray(v) ? v.join(${JSON.stringify(VALUE_JOIN)}) : String(v);`,
    `      state.assigned = true; state.unpinned = false;`,
    `    };`,
    `    define(target, ${JSON.stringify(PLACEHOLDER_WRITABLE_FIELD)}, { enumerable: true, get: () => state.value, set });`,
    `    define(target, 'text', { enumerable: true, get: () => state.text });`,
    `    target.pin = set;`,
    `    target.unpin = () => { state.unpinned = true; };`,
    `    ${B}.each([['id', id], ['name', name]], (pair) => {`,
    `      define(target, pair[0], { enumerable: true, get: () => pair[1], set: () => (${ADD_ONCE})(state.readOnly, pair[0]) });`,
    `    });`,
    `  };`,
    `  const strayAt = (path, key, absent) => {`,
    `    const at = stringify([...path, key]);`,
    `    if (strays[at]) return strays[at].entry;`,
    `    const state = { value: '', text: '', assigned: false, unpinned: false, readOnly: [], path: [...path, key], absent };`,
    `    const entry = Object.create(null);`,
    `    entry.values = []; entry.roll = () => '';`,
    `    track(entry, state, '', '');`,
    `    strays[at] = { entry, state };`,
    `    return entry;`,
    `  };`,
    `  const view = (target, path, absent = false) => new ${B}.Proxy(target, {`,
    `    get: (t, key) => (typeof key !== 'string' || key in t ? t[key] : strayAt(path, key, absent)),`,
    `  });`,
    // Every key each object is meant to carry. A run can also write a key no node answers, which lands on
    // the object itself rather than on a blank entry, so the reader diffs against these to find it.
    `  const expected = (pairs, entry) => {`,
    `    const set = ${B}.create(null);`,
    `    ${B}.each(pairs, (pair) => { set[pair[0]] = 1; });`,
    `    if (entry) ${B}.each(${JSON.stringify(PLACEHOLDER_ENTRY_MEMBERS)}, (member) => { set[member] = 1; });`,
    `    return set;`,
    `  };`,
    `  const targets = [];`,
    `  const views = [];`,
    // Each built node's object for the reader, by index.
    `  const scans = [];`,
    // Every key an entry actually sits at, so a run that replaced one wholesale is read back as a write of
    // it. A child whose name lost to a member of its parent sits at no key, so it has no site here.
    `  const sites = [];`,
    `  const targetOf = (i) => targets[i] || (targets[i] = ${B}.create(null));`,
    `  const viewOf = (i) => views[i] || (views[i] = built[i] ? view(targetOf(i), nodes[i].p) : lazyView(i));`,
    // One batch at a time: every node's members, then every entry's own, then the sites, as one build of the whole map does.
    // A batch item is `[index, node]`; a member is `[key, index]`.
    `  const build = (batch) => {`,
    `    const fresh = [];`,
    `    ${B}.each(batch, (one) => { if (!built[one[0]]) { nodes[one[0]] = one[1]; built[one[0]] = true; ${B}.push(fresh, one); } });`,
    `    ${B}.each(fresh, (one) => ${B}.each(one[1].c || [], (member) => { targetOf(one[0])[member[0]] = viewOf(member[1]); }));`,
    `    ${B}.each(fresh, (one) => {`,
    `      const i = one[0], n = one[1];`,
    `      if (!n.e) return;`,
    `      states[i] = { value: n.e.value, text: n.e.text, assigned: false, unpinned: false, readOnly: [] };`,
    `      targetOf(i).values = n.e.values;`,
    `      targets[i].roll = () => roll(i);`,
    `      track(targets[i], states[i], n.e.id, n.e.name);`,
    `    });`,
    `    ${B}.each(fresh, (one) => {`,
    `      const i = one[0], n = one[1];`,
    `      scans[i] = { object: targetOf(i), built: expected(n.c || [], !!n.e), path: n.p };`,
    `      ${B}.each(n.c || [], (member) => {`,
    `        const key = member[0], at = member[1];`,
    `        if (targets[i][key] === views[at] && nodes[at].e) ${B}.push(sites, { parent: targets[i], key, at, rank: i });`,
    `      });`,
    `    });`,
    `  };`,
    `  const load = (i) => { if (!built[i]) build(read(spec.roots[i])); };`,
    // A root's view before its subtree is in: any touch loads the subtree, then acts on the filled object.
    `  const lazyView = (i) => {`,
    `    const handler = ${B}.create(null);`,
    `    handler.get = (t, key) => { load(i); return typeof key !== 'string' || key in t ? t[key] : strayAt(nodes[i].p, key, false); };`,
    `    ${B}.each(keys(reflect), (trap) => { handler[trap] = (...args) => { load(i); return ${B}.apply(reflect[trap], undefined, args); }; });`,
    `    return new ${B}.Proxy(targetOf(i), handler);`,
    `  };`,
    `  const root = Object.create(null);`,
    `  for (const [key, at] of spec.top) root[key] = viewOf(at);`,
    `  for (const [key, at, entry] of spec.top) if (entry && root[key] === views[at]) sites.push({ parent: root, key, at, rank: -1 });`,
    `  const rootView = new Proxy(root, {`,
    `    get: (t, key) => (typeof key !== 'string' || key in t ? t[key] : strayAt([''], key, false)),`,
    `    ownKeys: (t) => {`,
    `      if (${B}.some(spec.top, (top) => !built[top[1]])) build(read(spec.all));`,
    `      return reflect.ownKeys(t);`,
    `    },`,
    `  });`,
    // Empty owners, in the order a build of every entry at once makes them; a lazy entry reserves its place.
    `  const owned = [];`,
    // `count` places in a row, each made when its entry is: `(i) => rec`.
    `  const reserve = (count) => {`,
    `    const base = owned.length;`,
    `    owned.length = base + count;`,
    `    return (i) => owned[base + i] || (owned[base + i] = ${B}.create(null));`,
    `  };`,
    `  const readWrites = () => {`,
    `    const replaced = Object.create(null);`,
    // Root first, then by parent index, as one build of the whole map walks them, so the same replacement wins.
    `    for (const { parent, key, at } of [...sites].sort((a, b) => a.rank - b.rank)) {`,
    `      const held = parent[key];`,
    `      if (held === views[at]) continue;`,
    `      replaced[at] = typeof held === 'string' || held == null || isArray(held) ? held : held.value;`,
    `    }`,
    `    const rows = [];`,
    `    for (let i = 0; i < spec.count; i += 1) {`,
    `      if (i in replaced) rows.push([i, 'set', replaced[i]]);`,
    `      else if (!states[i]) continue;`,
    `      else if (states[i].unpinned) rows.push([i, 'unpin']);`,
    `      else if (states[i].assigned) rows.push([i, 'set', states[i].value]);`,
    `    }`,
    `    const missed = [];`,
    `    const missedOwners = [];`,
    `    const seen = Object.create(null);`,
    `    const miss = (path, absent) => { const at = stringify(path); if (!seen[at]) { seen[at] = 1; (absent ? missedOwners : missed).push(path); } };`,
    `    const scanned = [{ object: root, built: expected(spec.top, false), path: [''] }];`,
    `    for (let i = 0; i < spec.count; i += 1) if (scans[i]) scanned.push(scans[i]);`,
    `    for (const rec of owned) if (rec && rec.object) scanned.push(rec);`,
    `    for (const { object, built, path, absent } of scanned) {`,
    `      for (const key of keys(object)) if (!(key in built)) miss([...path, key], absent);`,
    `    }`,
    `    for (const at of keys(strays)) {`,
    `      const state = strays[at].state;`,
    `      if (state.assigned || state.unpinned) miss(state.path, state.absent);`,
    `    }`,
    `    const readOnly = [];`,
    `    for (let i = 0; i < spec.count; i += 1) if (states[i]) for (const field of states[i].readOnly) readOnly.push([...nodes[i].p, field]);`,
    `    for (const at of keys(strays)) for (const field of strays[at].state.readOnly) readOnly.push([...strays[at].state.path, field]);`,
    `    return stringify([rows, missed, readOnly, missedOwners]);`,
    `  };`,
    // An owner entry's `placeholders`: its node's view, or an empty owner of its own whose writes the reader
    // scans like any node's, in the place `rec` reserved. `absent` marks the owner no run can know: an unknown
    // name or the empty persona.
    `  const ownerView = (at, path, absent, rec) => {`,
    `    if (at >= 0) return viewOf(at);`,
    `    const target = ${B}.create(null);`,
    `    const scan = rec || reserve(1)(0);`,
    `    scan.object = target; scan.built = ${B}.create(null); scan.path = path; scan.absent = absent;`,
    `    return view(target, path, absent);`,
    `  };`,
    `  return [rootView, readWrites, ownerView, reserve];`,
    `})(JSON.stringify, Object.keys, Array.isArray, Object.defineProperty, globalThis.${ROLL_HOOK}, ${HOST_READ},`,
    `  ${JSON.stringify(LAZY_VIEW_TRAPS)}.reduce((out, trap) => (out[trap] = Reflect[trap], out), Object.create(null)));`,
    `delete globalThis.${ROLL_HOOK};`,
  ].join('\n');
};

/** The fields on a trait entry that a write never reaches. A write to one is recorded and dropped. */
const TRAIT_READ_ONLY_FIELDS = ['id', 'category', 'name', 'mode', 'available', 'group', 'playerToggle'] as const;

/** A trait map, `traits` or an entity's; only `enabled` takes a write. Rows are
 *  `[name, enabled, assigned, acquiredWritten, readOnlyFields]`. */
const TRAIT_MAP: TrackedMapKind = {
  track: `(name, entry, state) => {
    state.enabled = entry.enabled; state.acquired = entry.acquired; state.assigned = false; state.acquiredWritten = false;
    state.readOnly = [];
    ${B}.define(entry, ${JSON.stringify(TRAIT_WRITABLE_FIELD)}, { enumerable: true, get: () => state.enabled, set: (v) => { state.enabled = v; state.assigned = true; } });
    ${B}.define(entry, 'acquired', { enumerable: true, get: () => state.acquired, set: () => { state.acquiredWritten = true; } });
    ${B}.each(${JSON.stringify(TRAIT_READ_ONLY_FIELDS)}, (field) => {
      const value = entry[field];
      ${B}.define(entry, field, { enumerable: true, get: () => value, set: () => (${ADD_ONCE})(state.readOnly, field) });
    });
  }`,
  blank: `{ enabled: false, acquired: false, id: '', category: 'trait', name: '', mode: '', available: false, group: '', playerToggle: false }`,
  row: `(name, state) => state.assigned || state.acquiredWritten || state.readOnly.length ? [name, state.enabled, state.assigned, state.acquiredWritten, state.readOnly] : null`,
  replaced: `(name, entry) => [name, typeof entry === 'object' && entry !== null ? entry.enabled : entry, true, false, []]`,
};

const traitData = (entries: readonly SandboxTrait[]) =>
  Object.fromEntries(entries.map(({ name, enabled, acquired, id = '', mode = 'optional', available = true, group = '', playerToggle = false }) =>
    [name, { enabled, acquired, id, category: 'trait', name, mode, available, group, playerToggle }]));

/** An entity entry's verbs, in the order its `moves` holds them. */
const ENTITY_VERBS = ['move', 'follow', 'unfollow', 'meet', 'diary'] as const;

/** The fields on an entity entry that a write never reaches. */
const ENTITY_READ_ONLY_FIELDS = [
  'id', 'category', 'name', 'type', 'pronouns', 'inScene', 'met', 'location', 'following', 'waiting', 'kind', 'action', 'held', 'knownIn', 'knownInPlaces', 'description', 'summary', 'aliases', 'traits', 'placeholders',
  'stats', 'items', 'effects', 'removeEffects', 'skills', 'body', ...MEDIA_NAME_MEMBERS.entity, 'layers', 'instances', 'move', 'follow', 'unfollow', 'meet', 'diary',
] as const;

/** Each Generic entity's Generic Entity Instances as its `instances` reads them: `[Start id, location code name]`. */
function instanceRowsOf(media: SandboxMedia | undefined, { locations }: SandboxPlaces): Record<string, [string, string][]> {
  const nameOf = new Map(locations.map((place) => [place.id, place.name]));
  return Object.fromEntries(Object.entries(media?.instances ?? {}).map(([id, list]) =>
    [id, list.map((instance): [string, string] => [instance.id, (instance.locationId && nameOf.get(instance.locationId)) || ''])]));
}

/** The entities in play keyed by code name, and the played persona, which may be one of them. */
export interface KeyedEntities<T extends SandboxEntity = SandboxEntity> {
  byName: ReadonlyMap<string, T>;
  persona: T;
}

/** The entities as the sandbox keys them: an unnamed one is left out, the later of two sharing a name wins,
 *  and the played persona holds its own name whatever comes after it. */
export function keyedEntities<T extends SandboxEntity>(entities: readonly T[], persona: T): KeyedEntities<T> {
  const byName = new Map(entities.filter((entity) => hasEntityKey(entity.name)).map((entity) => [entity.name, entity]));
  if (hasEntityKey(persona.name)) byName.set(persona.name, persona);
  return { byName, persona };
}

/** Whether `entity` is the played persona: the entry itself, or one with its id. */
const isPlayed = (entity: SandboxEntity, persona: SandboxEntity): boolean =>
  entity === persona || (!!persona.id && entity.id === persona.id);

/** Whether Item Instances and money at `entity` are the player's. */
const holdsForPlayer = (entity: SandboxEntity, persona: SandboxEntity): boolean => isPlayed(entity, persona) || !!entity.holdsAsPlayer;

/** JS source of `(fields, hidden, fixed, fill, note) => entry`: a frozen entry whose `fields` are accessors made
 *  before its data. A read or a write of a field calls `fill()` for `{ values, setters }` and acts on those; a field
 *  with no setter calls `note(field)`. `hidden` fields are left out of the entry's keys; a field of `fixed` reads
 *  its value there without a fill. */
const LAZY_ENTRY = `(fields, hidden, fixed, fill, note) => {
  const out = {};
  ${B}.each(fields, (field) => {
    const get = fixed && field in fixed ? () => fixed[field] : () => fill().values[field];
    const set = (next) => { const setters = fill().setters; return setters[field] ? setters[field](next) : note(field); };
    define(out, field, { enumerable: !${B}.includes(hidden, field), get, set });
  });
  return freeze(out);
}`;

/** JS source of `(names, make, stray, fillAll) => proxy`: a frozen map of `names`, each entry made by `make(at)` on its
 *  first read by name, an unknown name read as `stray(name)` once per name, and a listing calling `fillAll()` before
 *  it lists (Q6). Any other look at the map itself makes every entry and freezes it first, so it reads as one built
 *  whole. */
const LAZY_MAP = `(names, make, stray, fillAll) => {
  const index = ${B}.create(null);
  ${B}.each(names, (name, at) => { index[name] = at; });
  const shells = [];
  const shellAt = (at) => shells[at] || (shells[at] = make(at));
  const strays = ${B}.create(null);
  const target = ${B}.create(null);
  let whole = false;
  const materialize = () => {
    if (whole) return;
    whole = true;
    ${B}.each(names, (name, at) => { target[name] = shellAt(at); });
    freeze(target);
  };
  const handler = ${B}.create(null);
  handler.get = (t, key) => (typeof key !== 'string' ? t[key] : key in index ? shellAt(index[key]) : strays[key] || (strays[key] = stray(key)));
  handler.has = (t, key) => typeof key === 'string' && key in index;
  handler.ownKeys = () => { materialize(); fillAll(); return ownKeys(target); };
  ${B}.each(['getOwnPropertyDescriptor', 'defineProperty', 'deleteProperty', 'set', 'preventExtensions', 'isExtensible', 'setPrototypeOf'], (trap) => {
    handler[trap] = (...args) => { materialize(); return ${B}.apply(${B}.reflect[trap], undefined, args); };
  });
  return new ${B}.Proxy(target, handler);
}`;

/** JS source of `(fields, entries, blank, build, lazy?) => [map, readWrites, entry, readRows]`: frozen entries with
 *  read-only `fields`, built by `build(key, data, unknown, reserved) => [values, rows, hidden?, setters?]`, where
 *  `hidden` fields are left out of the entry's keys and a field in `setters` takes its write there; an unknown name
 *  builds from `blank`. An entry's data is an object, or a host slot whose data loads on the first field read, with
 *  its `hidden` fields given beside it. `lazy.all` is the slot of every entry's data in `entries` order, which a
 *  listing loads in one call; `lazy.reserve(key, unknown, at)` runs as each entry is made, before its data, with the
 *  entry's index in `entries` or -1, and its result reaches `build`. `entry(key, data, unknown, tag, hidden, fixed)`
 *  makes one more, whose reader row carries `tag`. Rows keep `entries` order, then the order the others were made in,
 *  loaded or not. */
const READ_ONLY_ENTRY_MAP = `(fields, entries, blank, build, lazy = {}) => {
  const readers = [];
  readers.length = entries.length;
  const reserve = lazy.reserve || (() => null);
  let made = null;
  const entry = (key, data, unknown, tag = null, hidden = [], fixed = null, at = -1) => {
    const reserved = reserve(key, unknown, at);
    const written = [];
    let built = null;
    const fill = (given) => {
      if (built) return built;
      const out = build(key, given === undefined ? ${HOST_READ}(data) : given, unknown, reserved);
      return (built = { values: out[0], rows: out[1], hiddenFields: out[2] || [], setters: out[3] || ${B}.create(null) });
    };
    const reader = [key, unknown, () => (built ? built.rows() : []), written, tag];
    if (at >= 0) readers[at] = reader;
    else ${B}.push(readers, reader);
    const eager = typeof data !== 'number';
    if (eager) fill(data);
    made = { fill, loaded: () => !!built };
    return (${LAZY_ENTRY})(fields, eager ? built.hiddenFields : hidden, fixed, fill, (field) => (${ADD_ONCE})(written, field));
  };
  // Each named entry's fill by index, once its shell is made.
  const filled = [];
  const make = (at) => {
    const one = entries[at];
    const shell = entry(one[0], one[1], false, null, one[2], one[3], at);
    filled[at] = made;
    return shell;
  };
  // Every shell is made before this runs.
  const fillAll = () => {
    if (!${B}.some(filled, (one) => !one.loaded())) return;
    const all = ${HOST_READ}(lazy.all);
    ${B}.each(filled, (one, at) => { if (all[at] !== null) one.fill(all[at]); });
  };
  const proxy = (${LAZY_MAP})(${B}.map(entries, (one) => one[0]), make, (key) => entry(key, blank, true), fillAll);
  const readRows = () => readers
    .map(([key, unknown, rows, written, tag]) => [key, unknown, rows(), written, tag])
    .filter((row) => row[2].length || row[3].length);
  return [proxy, () => stringify(readRows()), entry, readRows];
}`;

// The read-only entry-map factory, bound once for every prelude that builds one.
const ENTRY_MAP = '__formamorphEntryMap';

/** The prelude that binds `ENTRY_MAP`. */
const ENTRY_MAP_PRELUDE = `const ${ENTRY_MAP} = ((stringify, freeze, define, ownKeys) => ${READ_ONLY_ENTRY_MAP})(JSON.stringify, Object.freeze, Object.defineProperty, Reflect.ownKeys);`;

/** The prelude that binds `names` to what `body` returns, with the read-only entry-map factory in scope as
 *  `entryMap` and the spec as `spec`. */
const readOnlyEntryMapPrelude = (names: string, spec: unknown, body: readonly string[]): string => [
  `const [${names}] = ((stringify, freeze, define) => {`,
  `  const entryMap = ${ENTRY_MAP};`,
  `  const spec = JSON.parse(${JSON.stringify(JSON.stringify(spec))});`,
  ...body.map((line) => `  ${line}`),
  `})(JSON.stringify, Object.freeze, Object.defineProperty);`,
].join('\n');

/** Where `owner` sits: the `entities` entry of that name, the unnamed persona, or an entry of its own, which
 *  holds the owner's fields or, for the empty owner, none. */
type OwnerPlace = { kind: 'entity'; name: string } | { kind: 'persona' } | { kind: 'own'; entity: SandboxEntity | null };

/** Where `owner` sits among the keyed entities. The owner is matched by id, so an entity a later one of the
 *  same name hides gets an entry of its own. */
function ownerPlace({ byName, persona }: KeyedEntities, owner: SandboxEntity | undefined): OwnerPlace {
  if (!owner) return { kind: 'own', entity: null };
  if (owner.id) {
    if (hasEntityKey(owner.name) && byName.get(owner.name)?.id === owner.id) return { kind: 'entity', name: owner.name };
    if (!hasEntityKey(persona.name) && persona.id === owner.id) return { kind: 'persona' };
  }
  return { kind: 'own', entity: owner };
}

/** The reader tag on the row of an `owner` entry of its own. */
const OWN_OWNER_TAG = 'owner';

/** The `entities`, `persona` and `owner` prelude: each entry with its own trait map, owner view and stat map;
 *  the owner's entry holds `owner.stats`. The stat-write reader's rows are `[key, unknown, statMapRows]`. Under
 *  `ownerOnly` it carries the owner's entry alone, and `persona` is null unless the persona is the owner. */
const entitiesPrelude = (
  { byName, persona }: KeyedEntities, { indexOf }: FlatPlaceholderMap, blankStat: unknown, place: OwnerPlace,
  statEntriesOf: (entity: SandboxEntity) => StatEntry[], standing: Standing, reads: HostReads, bodies: readonly SandboxBodyDef[],
  generics: Readonly<Record<string, [string, string][]>>, heldBy: ItemHolders, ownerOnly: boolean,
): string => {
  const data = (entity: SandboxEntity, owner: boolean) => {
    const { id = '', type = '', pronouns = '', inScene = false, met = false, description, summary, aliases = [], traits, placeholders } = entity;
    const played = isPlayed(entity, persona);
    return {
      holding: heldBy(played ? 'you' : `entity:${id}`),
      id, type, pronouns, inScene, met: played || met, location: standing.nameOf(entity, played), following: !played && !!entity.following,
      waiting: !played && !!entity.waiting,
      kind: played ? '' : entity.kind ?? '', action: played ? '' : entity.action ?? '', held: !played && !!entity.held,
      knownIn: played ? '' : entity.knownIn ?? 'nearby', knownInPlaces: played ? [] : entity.knownInPlaces ?? [],
      description: reads.text(description), summary: reads.text(summary), aliases, traits: traitData(traits), ph: ownerIndex(indexOf, placeholders),
      stats: owner ? {} : statMapData(statEntriesOf(entity)), owner, played, body: entity.body ?? null,
      generic: played || !id ? [] : generics[id] ?? [],
    };
  };
  const own = place.kind === 'own' ? place.entity : undefined;
  const named = !ownerOnly ? [...byName] : place.kind === 'entity' ? [...byName].filter(([name]) => name === place.name) : [];
  // Each entry's data loads from its host slot on the first read of a field (Q1, Q3).
  const slots = lazyEntrySlots(reads, named, ([name, entity]) => data(entity, place.kind === 'entity' && place.name === name));
  const spec = {
    entities: named.map(([name, entity], at) => [name, slots.slots[at], isPlayed(entity, persona)]),
    all: slots.all,
    persona: ownerOnly && place.kind !== 'persona' ? false
      : hasEntityKey(persona.name) ? null : reads.deferred(() => data(persona, place.kind === 'persona')),
    ownerName: place.kind === 'entity' ? place.name : null,
    personaOwner: place.kind === 'persona',
    // An owner entry of its own carries its name; the empty owner's placeholders belong to no one.
    ownEntry: own === undefined ? null : own
      ? { slot: reads.deferred(() => ({ ...data(own, true), name: own.name, own: true })), played: isPlayed(own, persona) }
      : { data: { owner: true, absent: true, own: true } },
    bodies,
  };
  return readOnlyEntryMapPrelude(`entities, persona, owner, ${ENTITY_WRITES}, ${ENTITY_STAT_WRITES}`, spec, [
    `const lazy = ${LAZY_TEXT};`,
    `const traitMap = ((keys) => ${trackedMapFactory(TRAIT_MAP)})(Object.keys);`,
    `const statMapOf = ((keys) => ${trackedMapFactory(statMapKind(blankStat, null))})(Object.keys);`,
    `const statReaders = [];`,
    `const meets = new Set();`,
    // The played entry's verbs are left out of its keys.
    `const hiddenOf = (played) => (played ? ${JSON.stringify(ENTITY_VERBS)} : []);`,
    // `owner.stats` is eager, so reading it loads no entry (Q16).
    `const ownerFixed = Object.assign(Object.create(null), { stats: ${OWNER_STATS} });`,
    // Each entry's reader places, taken as the entry is made, so the rows keep that order whenever its data loads.
    // A named entry's places sit at its index; any other's follow, in the order they are made.
    `statReaders.length = spec.entities.length;`,
    `const scanAt = ${OWNER_RESERVE}(spec.entities.length);`,
    `const reserve = (key, unknown, at) => {`,
    `  const stats = ${B}.create(null);`,
    `  stats.key = key; stats.unknown = unknown; stats.rows = null;`,
    `  if (at >= 0) statReaders[at] = stats;`,
    `  else ${B}.push(statReaders, stats);`,
    `  return { stats, scan: at >= 0 ? scanAt(at) : ${OWNER_RESERVE}(1)(0) };`,
    `};`,
    `const entries = spec.entities.map(([name, slot, played]) => [name, slot, hiddenOf(played), name === spec.ownerName ? ownerFixed : null]);`,
    `const [entities, readWrites, entry] = entryMap(${JSON.stringify(ENTITY_READ_ONLY_FIELDS)}, entries, {}, (key, data, unknown, reserved) => {`,
    `  const traitPair = traitMap(data.traits || {});`,
    `  const traits = traitPair[0], rows = traitPair[1];`,
    `  const placeholders = data.own ? ${OWNER_VIEW}(data.ph ?? -1, ['owner', 'owner'], !!data.absent, reserved.scan)`,
    `    : ${OWNER_VIEW}(data.ph ?? -1, key ? ['entity', key] : ['persona', 'persona'], unknown || !key, reserved.scan);`,
    `  let stats = ${OWNER_STATS};`,
    `  if (!data.owner) { const statPair = statMapOf(data.stats || {}); stats = statPair[0]; reserved.stats.rows = statPair[1]; }`,
    `  const who = { id: data.id || '', name: data.own ? data.name || '' : key, played: !!data.played, unknown: unknown || !!data.absent };`,
    `  const write = (kind) => (target) => { ${ENTITY_WRITE}(who, kind, target); if (kind === 'meet') meets.add(who.id || who.name); };`,
    `  const moves = ${B}.create(null);`,
    `  ${B}.each(${JSON.stringify(ENTITY_VERBS)}, (verb) => { moves[verb] = write(verb); });`,
    `  const blank = { id: '', category: 'entity', type: '', pronouns: '', inScene: false, met: false, location: '', following: false, waiting: false, kind: '', action: '', held: false, knownIn: '', knownInPlaces: [], description: -1, summary: -1 };`,
    `  const aliases = freeze(${B}.map(data.aliases || [], (alias) => alias));`,
    `  const knownInPlaces = freeze(${B}.map(data.knownInPlaces || [], (name) => name));`,
    `  const itemsKey = data.played ? 'you' : 'entity:' + who.id;`,
    `  const values = { ...blank, ...data, name: data.own ? data.name || '' : unknown ? '' : key, aliases, knownInPlaces, traits, placeholders, stats, ...moves };`,
    // A meet in this run shows on a later read of `met`; the commit lands it.
    `  define(values, 'met', { enumerable: true, get: () => !!data.met || (!who.unknown && !who.played && meets.has(who.id || who.name)) });`,
    // The items prelude runs later; the getter reads it once code runs.
    `  define(values, 'items', { enumerable: true, get: () => (who.unknown ? Object.freeze([]) : ${ITEMS_AT}(itemsKey, data.holding)) });`,
    // The effects prelude runs later, as the items prelude does.
    `  define(values, 'effects', { enumerable: true, get: () => (who.unknown ? Object.freeze([]) : ${EFFECTS_AT}(itemsKey)) });`,
    `  define(values, 'removeEffects', { enumerable: true, value: (tag) => ${REMOVE_EFFECTS}(who, tag) });`,
    // The skills prelude runs later too.
    `  define(values, 'skills', { enumerable: true, get: () => (who.unknown ? Object.freeze([]) : ${SKILLS_AT}(itemsKey)) });`,
    // `body` reads the Body in force, or the one this run assigned unless a trait forces its own (Q14).
    `  const held = data.body || { id: null, locked: false };`,
    `  let assigned;`,
    `  let shown = null;`,
    `  define(values, 'body', { enumerable: true, get: () => {`,
    `    const id = who.unknown ? null : held.locked || assigned === undefined ? held.id : assigned;`,
    `    if (shown && shown.id === id) return shown.view;`,
    `    const def = id === null ? undefined : spec.bodies.find((body) => body.id === id);`,
    `    if (!def) return null;`,
    `    const slots = def.slots.map((slot) => Object.freeze({`,
    `      name: slot.name, capacity: slot.capacity, items: ${ITEMS_AT}(itemsKey, data.holding, slot.name),`,
    `    }));`,
    `    shown = { id, view: Object.freeze({ name: def.name, slots: Object.freeze(slots) }) };`,
    `    return shown.view;`,
    `  } });`,
    `  const setters = ${B}.create(null);`,
    `  setters.body = (next) => { assigned = ${ENTITY_WRITE}(who, 'body', next); };`,
    // The played persona's media key is empty, as its Body's is, so it follows whoever the player plays.
    `  const mediaKey = 'e:' + (who.played ? '' : who.id);`,
    `  const mediaOwner = { kind: 'entity', id: who.played ? '' : who.id };`,
    `  const absent = () => who.unknown || (!who.played && !who.id);`,
    `  ${B}.each(${JSON.stringify(MEDIA_NAME_MEMBERS.entity)}, (field) => {`,
    `    define(values, field, { enumerable: true, get: () => (absent() ? null : ${MEDIA}.get([mediaKey], field)) });`,
    `    setters[field] = (next) => {`,
    `      if (absent()) ${MEDIA}.fail('The game has no entity named "' + who.name + '"');`,
    `      ${MEDIA}.set(mediaKey, mediaOwner, field, next);`,
    `    };`,
    `  });`,
    `  const entityPath = who.played ? 'persona' : 'entities.' + who.name;`,
    `  let layerMap = null;`,
    `  define(values, 'layers', { enumerable: true, get: () => layerMap || (layerMap = ${MEDIA}.layers([mediaKey], mediaOwner, entityPath)) });`,
    // One entry per Generic Entity Instance, whose override beats the entity's (Q50).
    `  let generic = null;`,
    `  const instanceEntry = (row, at) => {`,
    `    const startId = row[0], place = row[1];`,
    `    const path = 'entities.' + who.name + '.instances[' + at + '].';`,
    `    const key = 'i:' + who.id + ':' + startId;`,
    `    const owner = { kind: 'instance', entityId: who.id, startId };`,
    `    const out = {};`,
    `    define(out, 'id', { enumerable: true, get: () => startId, set: () => ${LOOSE_NOTE}(path + 'id') });`,
    `    define(out, 'location', { enumerable: true, get: () => place, set: () => ${LOOSE_NOTE}(path + 'location') });`,
    `    ${B}.each(${JSON.stringify(MEDIA_NAME_MEMBERS.entity)}, (field) => {`,
    `      define(out, field, { enumerable: true, get: () => ${MEDIA}.get([key, mediaKey], field), set: (next) => ${MEDIA}.set(key, owner, field, next) });`,
    `    });`,
    `    define(out, 'layers', { enumerable: true, value: ${MEDIA}.layers([key, mediaKey], owner, ${MEDIA}.parent(path)) });`,
    `    return freeze(out);`,
    `  };`,
    `  define(values, 'instances', { enumerable: true, get: () => generic || (generic = freeze(${B}.map(data.generic || [], instanceEntry))) });`,
    `  return [lazy(values, ['description', 'summary'], '', ${NO_NOTE}), rows, hiddenOf(who.played), setters];`,
    `}, { reserve, all: spec.all });`,
    `const persona = spec.persona === false ? null : spec.persona === null ? entities[${JSON.stringify(persona.name)}]`,
    `  : entry('', spec.persona, false, null, hiddenOf(true), spec.personaOwner ? ownerFixed : null);`,
    `const own = spec.ownEntry;`,
    `const owner = own ? entry('', own.data || own.slot, false, ${JSON.stringify(OWN_OWNER_TAG)}, hiddenOf(!!own.played), own.data ? null : ownerFixed)`,
    `  : spec.ownerName !== null ? entities[spec.ownerName] : persona;`,
    `const readStatWrites = () => stringify(statReaders.filter((rec) => rec.rows)`,
    `  .map((rec) => [rec.key, rec.unknown, rec.rows()]).filter((row) => row[2].length));`,
    `return [entities, persona, owner, readWrites, readStatWrites];`,
  ]);
};

/** The index of an owner node in the flattened map, or -1 where the owner has none. */
const ownerIndex = (indexOf: FlatPlaceholderMap['indexOf'], node: SandboxPlaceholderNode | undefined): number =>
  (node ? indexOf.get(node) ?? -1 : -1);

/** The fields on a dictionary entry. Only `DICTIONARY_WRITABLE_FIELD` takes a write. */
const DICTIONARY_KEYS = ['id', 'category', 'name', 'enabled', 'entries', 'placeholders'] as const;

/** The book field a write sets, through the lore overlay. */
export const DICTIONARY_WRITABLE_FIELD = 'enabled' satisfies keyof SandboxDictionary;

/** The fields on an entry of a book's `entries`. Only `DICTIONARY_ENTRY_WRITABLE_FIELDS` take a write. */
const DICTIONARY_ENTRY_KEYS = ['id', 'category', 'name', 'keys', 'value', 'enabled', 'constant'] as const;

/** The entry fields a write sets, through the lore overlay. */
export const DICTIONARY_ENTRY_WRITABLE_FIELDS = ['enabled', 'constant'] as const satisfies readonly (keyof SandboxDictionaryEntry)[];

/** Each book under its code name, the later of two sharing one winning. */
const namedBooks = (dictionaries: readonly SandboxDictionary[]) => new Map(dictionaries.map((book) => [book.name, book]));

/** The `dictionaries` prelude, the later of two books sharing a name winning. A book's `entries` map comes from the
 *  host on its first read (Q48), and each `value` resolves on its own (Q54). A book's `enabled` and an entry's
 *  `enabled` and `constant` take writes, which read back in the run; an entry's reader rows are the `[field, value]`
 *  pairs assigned, in order. A book's reader rows are `[entriesRows, assignedPairs]`, or none when both are empty. */
const dictionariesPrelude = (
  dictionaries: readonly SandboxDictionary[], { indexOf }: FlatPlaceholderMap, reads: HostReads, resolve?: (value: string) => string,
): string => {
  const entriesOf = (book: SandboxDictionary) => [...namedEntries(book.entries ?? [])]
    .map(([name, { id, keys, value, enabled, constant }]) => [name, { id, keys, value: reads.text(value, resolve), enabled, constant }]);
  const named = [...namedBooks(dictionaries)];
  // Each book's data loads on its first read (Q1); its `entries` map loads on its own read after that.
  const slots = lazyEntrySlots(reads, named, ([, book]) =>
    ({ id: book.id ?? '', on: book.enabled !== false, ph: ownerIndex(indexOf, book.placeholders), entries: reads.deferred(() => entriesOf(book)) }));
  const spec = { books: named.map(([name], at) => [name, slots.slots[at], [], null]), all: slots.all };
  return readOnlyEntryMapPrelude(`dictionaries, ${DICTIONARY_WRITES}`, spec, [
    `const lazy = ${LAZY_TEXT};`,
    `const blankEntry = { id: '', keys: [], value: -1, enabled: false, constant: false };`,
    // Each book keeps its place among the owners' empty placeholder maps, loaded or not.
    `const scanAt = ${OWNER_RESERVE}(spec.books.length);`,
    `const reserve = (key, unknown, at) => ({ scan: at >= 0 ? scanAt(at) : ${OWNER_RESERVE}(1)(0) });`,
    `const [dictionaries, readWrites] = entryMap(${JSON.stringify(DICTIONARY_KEYS)}, spec.books, { id: '', on: false, ph: -1, entries: -1 }, (key, data, unknown, reserved) => {`,
    `  let built = null;`,
    `  const entries = () => built || (built = entryMap(${JSON.stringify(DICTIONARY_ENTRY_KEYS)},`,
    `    data.entries < 0 ? [] : ${HOST_READ}(data.entries), blankEntry, (name, entry, stray) => {`,
    `      const values = lazy({ id: entry.id, category: 'dictionaryEntry', name: stray ? '' : name, keys: freeze(${B}.map(entry.keys, (k) => k)), value: entry.value,`,
    `        enabled: entry.enabled, constant: entry.constant }, ['value'], '', ${NO_NOTE});`,
    `      const assigned = [];`,
    `      const setters = {};`,
    `      ${B}.each(${JSON.stringify(DICTIONARY_ENTRY_WRITABLE_FIELDS)}, (field) => { setters[field] = (next) => { values[field] = next; assigned.push([field, next]); }; });`,
    `      return [values, () => assigned, [], setters];`,
    `    }));`,
    `  const values = { id: data.id, category: 'dictionary', name: unknown ? '' : key, enabled: data.on, placeholders: ${OWNER_VIEW}(data.ph, ['dictionary', key], unknown, reserved.scan) };`,
    `  define(values, 'entries', { get: () => entries()[0] });`,
    `  const assigned = [];`,
    `  const setters = { ${DICTIONARY_WRITABLE_FIELD}: (next) => { values.${DICTIONARY_WRITABLE_FIELD} = next; assigned.push(next); } };`,
    `  const rows = () => { const entryRows = built ? built[3]() : []; return entryRows.length || assigned.length ? [entryRows, assigned] : []; };`,
    `  return [values, rows, [], setters];`,
    `}, { reserve, all: spec.all });`,
    `return [dictionaries, readWrites];`,
  ]);
};

/** One Item Instance as `items` reads it. */
export interface SandboxItemInstance {
  id: string;
  where: ItemInstanceWhere;
  quantity: number;
  equipped: boolean;
  /** The slot's name; empty when carried. */
  slot: string;
  /** Every slot an equipped instance occupies, by name. */
  occupies: readonly string[];
  /** The slots the item's rule lists, which `equip` names pick from. */
  allowed: readonly { id: string; name: string }[];
  hidden: boolean;
  /** It shows the item's unidentified face to the player. Absent = identified. */
  unidentified?: boolean;
  /** Uses left. Absent: the item has no Uses. */
  uses?: number;
  /** The State word. Absent: none. */
  state?: string;
}

/** One entry of the sandbox's `items`: an authored item, its owner node in the placeholder tree, and its Item
 *  Instances in play. */
export interface SandboxItem {
  id: string;
  name: string;
  /** The authored Unidentified Name. Absent = blank. */
  unidentifiedName?: string;
  /** The authored Unidentified Description. Absent = blank. */
  unidentifiedDescription?: string;
  /** Absent, its `placeholders` holds no names. */
  placeholders?: SandboxPlaceholderNode;
  instances: readonly SandboxItemInstance[];
}

/** The Item Instance event an item script runs on (Q33). */
export interface SandboxItemEvent {
  itemId: string;
  timing: ItemScriptTiming;
  instanceId: string;
  /** The Item Instance as it stood before the event, which `instance` reads once it is gone. */
  was?: SandboxItemInstance;
  args: ItemEventArgs;
}

/** The fields on an Item Instance entry; none takes a write. */
const ITEM_INSTANCE_KEYS = ['id', 'category', 'item', 'owner', 'location', 'quantity', 'equipped', 'slot', 'hidden', 'unidentified', 'uses', 'state'] as const;

// The prelude's reader of the Item Instances at one owner or location, which entity and location entries call.
const ITEMS_AT = '__formamorphItemsAt';
// The entry of an event's Item Instance that is gone, which `instance` reads.
const GONE_INSTANCE = '__formamorphGoneInstance';

/** The fields of an `items` entry, in the order its keys list them; `give` is left out of the keys. */
const ITEM_FIELDS = ['id', 'category', 'name', 'unidentifiedName', 'unidentifiedDescription', 'placeholders', 'instances', 'give'] as const;
const ITEM_VERBS = ['give'] as const;

/** An item under the code name `items` reads it by. */
type NamedItem = [string, SandboxItem];

/** Each item under its code name, the later of two sharing one winning, in the order `items` lists them. */
const namedItems = (items: readonly SandboxItem[]): NamedItem[] => [...new Map(items.map((item) => [item.name, item]))];

/** Each location under its code name, the later of two sharing one winning, as `locations` keys them. */
const namedLocations = (locations: readonly SandboxLocation[]): [string, SandboxLocation][] =>
  [...new Map(locations.filter((place) => hasEntityKey(place.name)).map((place) => [place.name, place]))];

/** The key an Item Instance's holder lists it under: `you`, `entity:<id>` or `location:<id>`. */
const whereKey = (where: ItemInstanceWhere): string => (where.kind === 'you' ? 'you' : `${where.kind}:${where.id}`);

/** The indexes, among the named items, of the items with an Item Instance at a holder key, ascending. */
type ItemHolders = (at: string) => number[];

/** The run's `ItemHolders`, its index built on the first call. */
function itemHolders(named: readonly NamedItem[]): ItemHolders {
  let byKey: Map<string, number[]> | undefined;
  return (at) => {
    if (!byKey) {
      byKey = new Map();
      for (const [index, [, item]] of named.entries()) {
        for (const { where } of item.instances) {
          const list = byKey.get(whereKey(where)) ?? [];
          if (list[list.length - 1] !== index) list.push(index);
          byKey.set(whereKey(where), list);
        }
      }
    }
    return byKey.get(at) ?? [];
  };
}

/** `names` in the order an object lists them as keys: array indexes ascending, then the rest as given. */
const keyOrder = (names: readonly string[]): string[] => {
  const isIndex = (name: string) => /^(0|[1-9]\d*)$/.test(name) && Number(name) < 2 ** 32 - 1;
  return [...names.filter(isIndex).sort((a, b) => Number(a) - Number(b)), ...names.filter((name) => !isIndex(name))];
};

/** How an item event's `args` reads `target`, `from` and `to`: the entry each names, found on the host (Q17). */
type ItemArgHit = ['persona'] | ['items', string, number] | ['entities' | 'locations', string];

/**
 * The `items` prelude, after the entity, location and dictionary preludes. Each Item Instance has one entry, which
 * `items[x].instances`, an entity's `items` and a location's `items` share. A verb lists an inventory write; a
 * target names an entity, the persona or a location by entry or by name. An unknown target is listed and thrown,
 * as `location.move` does. With `event`, `self` takes the event's item entry, and `instance` and `args` exist.
 *
 * Each item loads on its first read (Q1); the event's own item is eager, as `self` and `instance` read it. A holder's
 * `items` loads only the items its holder holds, and the target tables load on the first verb that names one (Q21).
 */
const itemsPrelude = (
  items: readonly SandboxItem[], named: readonly NamedItem[], { byName, persona }: KeyedEntities, { locations }: SandboxPlaces,
  { indexOf }: FlatPlaceholderMap, event: SandboxItemEvent | undefined, reads: HostReads,
): string => {
  const you: ItemInstanceWhere = { kind: 'you' };
  const whereOf = (entity: SandboxEntity): ItemInstanceWhere | null =>
    (holdsForPlayer(entity, persona) ? you : entity.id ? { kind: 'entity', id: entity.id } : null);
  const nameById = new Map([...byName].flatMap(([name, entity]) => (entity.id && !isPlayed(entity, persona) ? [[entity.id, name]] : [])));
  const personaName = hasEntityKey(persona.name) && byName.get(persona.name) === persona ? persona.name : '';
  const placeName = new Map(locations.map((place) => [place.id, place.name]));
  const ownerName = (where: ItemInstanceWhere) =>
    (where.kind === 'you' ? personaName : where.kind === 'entity' ? nameById.get(where.id) ?? '' : '');
  const instanceData = (item: SandboxItem, instance: SandboxItemInstance) => ({
    id: instance.id, category: 'itemInstance', item: item.name, owner: ownerName(instance.where), location: instance.where.kind === 'location' ? placeName.get(instance.where.id) ?? '' : '',
    quantity: instance.quantity, equipped: instance.equipped, slot: instance.slot, occupies: instance.occupies, allowed: instance.allowed, hidden: instance.hidden, unidentified: instance.unidentified === true, uses: instance.uses ?? null, state: instance.state ?? null,
    at: whereKey(instance.where),
  });
  const itemData = ([name, item]: NamedItem) => ({
    id: item.id, path: `${memberPath('items', name)}.`, ph: ownerIndex(indexOf, item.placeholders),
    instances: item.instances.map((instance) => instanceData(item, instance)),
    unidentifiedName: item.unidentifiedName, unidentifiedDescription: item.unidentifiedDescription,
  });
  // By id first: an entry names its target by id. By name for a target written as text.
  const targets = () => ({
    ids: Object.fromEntries([
      ...(persona.id ? [[persona.id, you]] : []),
      ...[...byName.values()].flatMap((entity) => { const where = whereOf(entity); return where && entity.id ? [[entity.id, where]] : []; }),
      ...locations.map((place) => [place.id, { kind: 'location', id: place.id }]),
    ]),
    names: Object.fromEntries([
      ...[...byName].flatMap(([name, entity]) => { const where = whereOf(entity); return where ? [[name, where]] : []; }),
      ...locations.map((place) => [place.name, { kind: 'location', id: place.id }]),
    ]),
  });
  // Each arg a side or a target names, found here as a listing of the map would find it, so no listing runs.
  const hitOf = (key: string, value: unknown): ItemArgHit | null => {
    if (!value) return null;
    if (key === 'target') {
      const byItemName = new Map(named);
      for (const name of keyOrder([...byItemName.keys()])) {
        const at = byItemName.get(name)!.instances.findIndex((instance) => instance.id === value);
        if (at >= 0) return ['items', name, at];
      }
      return null;
    }
    if (key !== 'from' && key !== 'to') return null;
    const side = value as { kind?: unknown; id?: unknown };
    if (side.kind === 'you') return ['persona'];
    if (side.kind === 'entity') {
      const name = keyOrder([...byName.keys()]).find((entity) => (byName.get(entity)!.id ?? '') === side.id);
      return name === undefined ? null : ['entities', name];
    }
    const places = new Map(namedLocations(locations));
    const name = keyOrder([...places.keys()]).find((place) => places.get(place)!.id === side.id);
    return name === undefined ? null : ['locations', name];
  };
  const eventAt = event ? named.findIndex(([, item]) => item.id === event.itemId) : -1;
  const slots = lazyEntrySlots(reads, named, itemData);
  const args = event && itemArgsAt(event.timing, event.args);
  const spec = {
    items: named.map((pair, at) => [pair[0], at === eventAt ? itemData(pair) : slots.slots[at], ITEM_VERBS, null]),
    all: slots.all,
    targets: reads.deferred(targets),
    was: event?.was ? instanceData(items.find((item) => item.id === event.itemId) ?? { id: '', name: '', instances: [] }, event.was) : null,
  };
  return [
    `const [items, ${ITEMS_AT}, ${GONE_INSTANCE}] = ((spec, lock, note, writes, view, read, entryMap) => {`,
    `  const fail = (message) => {`,
    `    writes.unknown.push(message);`,
    `    throw new Error(message);`,
    `  };`,
    `  const verb = (target, path, name, call) => ${B}.define(target, name, { get: () => call, set: () => note(path + name) });`,
    `  let tables = null;`,
    `  const lookup = () => tables || (tables = read(spec.targets));`,
    `  const whereOf = (to, call) => {`,
    `    const id = to && typeof to === 'object' && typeof to.id === 'string' ? to.id : '';`,
    `    const hit = id ? lookup().ids[id] : typeof to === 'string' ? lookup().names[to] : undefined;`,
    `    return hit || fail(call + ' needs an entity, the persona or a location the game has, not ' + (typeof to === 'string' ? '"' + to + '"' : String(to && to.name !== undefined ? '"' + to.name + '"' : to)));`,
    `  };`,
    `  const count = (value, call) => {`,
    `    if (value === undefined) return {};`,
    `    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) throw new TypeError(call + ' needs a whole number above 0');`,
    `    return { quantity: value };`,
    `  };`,
    `  const instanceEntry = (data, path) => {`,
    `    const out = lock({ ${ITEM_INSTANCE_KEYS.map((field) => `${field}: data.${field}`).join(', ')} }, ${JSON.stringify(ITEM_INSTANCE_KEYS)}, path, note);`,
    `    const instanceId = data.id;`,
    `    const op = (kind, extra = {}) => { writes.inventory.push({ kind, instanceId, ...extra }); };`,
    `    verb(out, path, 'lose', (quantity) => op('lose', count(quantity, path + 'lose')));`,
    `    verb(out, path, 'moveTo', (to, quantity) => op('transfer', { to: whereOf(to, path + 'moveTo'), ...count(quantity, path + 'moveTo') }));`,
    // A name outside the rule goes through as given, and the validator refuses it.
    `    verb(out, path, 'equip', (slot) => {`,
    `      if (slot === undefined) return op('equip');`,
    `      if (typeof slot !== 'string') throw new TypeError(path + 'equip needs a slot name');`,
    `      const hit = data.allowed.find((entry) => entry.name === slot);`,
    `      op('equip', { slotId: hit ? hit.id : slot });`,
    `    });`,
    `    verb(out, path, 'unequip', () => op('unequip'));`,
    `    verb(out, path, 'use', () => op('use'));`,
    `    verb(out, path, 'reveal', (quantity) => op('reveal', count(quantity, path + 'reveal')));`,
    `    verb(out, path, 'setUses', (uses) => {`,
    `      if (typeof uses !== 'number' || !Number.isFinite(uses) || uses < 0) throw new TypeError(path + 'setUses needs a number, 0 or more');`,
    `      op('setUses', { uses });`,
    `    });`,
    `    verb(out, path, 'setState', (state) => {`,
    `      if (typeof state !== 'string') throw new TypeError(path + 'setState needs a string');`,
    `      op('change', { state });`,
    `    });`,
    // The instance's own override, which beats its item's rules (Q49).
    `    const mediaKey = 't:' + instanceId;`,
    `    ${B}.define(out, 'image', {`,
    `      enumerable: true, get: () => ${MEDIA}.get([mediaKey], 'image'),`,
    `      set: (next) => ${MEDIA}.set(mediaKey, { kind: 'item', id: instanceId }, 'image', next),`,
    `    });`,
    `    ${B}.define(out, 'layers', { enumerable: true, value: ${MEDIA}.layers([mediaKey], { kind: 'item', id: instanceId }, ${MEDIA}.parent(path)) });`,
    `    return ${B}.freeze(out);`,
    `  };`,
    `  const fields = ${JSON.stringify(ITEM_FIELDS)};`,
    `  const index = ${B}.create(null);`,
    `  ${B}.each(spec.items, (item, at) => { index[item[0]] = at; });`,
    // Each loaded item's instances by index, as `[entry, data]`, which a holder's `items` lists from.
    `  const loaded = [];`,
    `  const noRows = () => [];`,
    `  const build = (key, data, unknown, reserved) => {`,
    `    const path = unknown ? (/^[A-Za-z_$][\\w$]*$/.test(key) ? 'items.' + key : 'items[' + JSON.stringify(key) + ']') + '.' : data.path;`,
    `    const rows = ${B}.map(data.instances, (instance, at) => [instanceEntry(instance, path + 'instances[' + at + '].'), instance]);`,
    `    if (!unknown) loaded[index[key]] = rows;`,
    `    const out = lock({ id: data.id, category: 'item', name: unknown ? '' : key, unidentifiedName: data.unidentifiedName || '', unidentifiedDescription: data.unidentifiedDescription || '', placeholders: view(data.ph, ['item', key], unknown, reserved.scan), instances: ${B}.freeze(${B}.map(rows, (row) => row[0])) }, ${JSON.stringify(ITEM_FIELDS.filter((field) => !(ITEM_VERBS as readonly string[]).includes(field)))}, path, note);`,
    // An unknown name reads as a blank entry, whose give stops the script.
    `    verb(out, path, 'give', (to, quantity) => {`,
    `      if (unknown) fail('The world has no item named "' + key + '"');`,
    `      writes.inventory.push({ kind: 'gain', itemId: data.id, to: whereOf(to, path + 'give'), quantity: count(quantity, path + 'give').quantity || 1 });`,
    `    });`,
    `    return [${B}.freeze(out), noRows, ${JSON.stringify(ITEM_VERBS)}, (${FORWARD_SETTERS})(out, fields)];`,
    `  };`,
    // Each item keeps its place among the owners' empty placeholder maps, loaded or not.
    `  const scanAt = ${OWNER_RESERVE}(spec.items.length);`,
    `  const reserve = (key, unknown, at) => ({ scan: at >= 0 ? scanAt(at) : ${OWNER_RESERVE}(1)(0) });`,
    `  const blank = { id: '', path: '', ph: -1, instances: [], unidentifiedName: '', unidentifiedDescription: '' };`,
    `  const items = entryMap(fields, spec.items, blank, build, { reserve, all: spec.all })[0];`,
    `  const none = ${B}.freeze([]);`,
    `  const lists = ${B}.create(null);`,
    // The Item Instances at one holder, in item order then instance order; with a slot name, only the equipped ones that occupy it.
    // \`holding\` is the list itself or, for the current place, the host slot that holds it.
    `  const at = (key, holding, slot) => {`,
    `    const rows = [];`,
    `    ${B}.each((typeof holding === 'number' ? read(holding) : holding) || [], (i) => {`,
    `      if (!loaded[i]) void items[spec.items[i][0]].instances;`,
    `      ${B}.each(loaded[i], (row) => { if (row[1].at === key) ${B}.push(rows, row); });`,
    `    });`,
    `    if (slot === undefined) return lists[key] || (lists[key] = rows.length ? ${B}.freeze(${B}.map(rows, (row) => row[0])) : none);`,
    `    return ${B}.freeze(${B}.map(${B}.filter(rows, (row) => row[1].equipped && ${B}.includes(row[1].occupies || [], slot)), (row) => row[0]));`,
    `  };`,
    `  const gone = spec.was ? instanceEntry(spec.was, 'instance.') : null;`,
    `  return [items, at, gone];`,
    `})(JSON.parse(${JSON.stringify(JSON.stringify(spec))}), ${LOCK_FIELDS}, ${LOOSE_NOTE}, ${WORLD_WRITES}, ${OWNER_VIEW}, ${HOST_READ}, ${ENTRY_MAP});`,
    ...(event && args ? [
      // `self` is declared before the entries exist, so it takes the item entry's fields here.
      `const [instance, args] = ((self, entry, event, define, gone) => {`,
      `  if (entry) for (const key of Reflect.ownKeys(entry)) define(self, key, Object.getOwnPropertyDescriptor(entry, key));`,
      `  Object.freeze(self);`,
      // A target that is gone reads as null; a side reads the persona, or the entity or location entry with its id.
      `  const pick = (hit) => (hit[0] === 'persona' ? persona : hit[0] === 'items' ? items[hit[1]].instances[hit[2]] : (hit[0] === 'entities' ? entities : locations)[hit[1]]);`,
      `  const out = {};`,
      `  for (const [key, value] of Object.entries(event.args)) {`,
      `    out[key] = key === 'target' || key === 'from' || key === 'to' ? (event.hits[key] ? pick(event.hits[key]) : null)`,
      `      : value && typeof value === 'object' ? Object.freeze(value) : value;`,
      `  }`,
      `  return [(entry && entry.instances.find((e) => e.id === event.instanceId)) || gone, Object.freeze(out)];`,
      `})(self, items[${JSON.stringify(eventAt < 0 ? '' : named[eventAt][0])}], ${JSON.stringify({
        instanceId: event.instanceId, args, hits: Object.fromEntries(Object.entries(args).map(([key, value]) => [key, hitOf(key, value)])),
      })}, Object.defineProperty, ${GONE_INSTANCE});`,
    ] : []),
  ].join('\n');
};

/** One Effect as `effects` lists it, under the name code reads it by. */
export interface SandboxEffect {
  id: string;
  name: string;
  description: string;
  tags: readonly string[];
}

/** One Effect a holder holds, as its `effects` lists it. */
export type SandboxHeldEffect = HeldEffectRow;

// The readers an entity entry's `effects` and `removeEffects` call, which the effects prelude binds.
const EFFECTS_AT = '__formamorphEffectsAt';
const REMOVE_EFFECTS = '__formamorphRemoveEffects';

/** The fields of an `effects` entry, then its verbs. */
export const EFFECT_ENTRY_FIELDS = ['id', 'category', 'name', 'description', 'tags'] as const;
export const EFFECT_VERBS = ['apply', 'remove'] as const;

/**
 * The `effects` prelude, after the entity prelude. A verb lists an Effect write, which lands through the Effect
 * settle when the turn ends; a read shows the copies held when the run began. A holder is an entity entry, the
 * persona or an entity's name. An unknown Effect name is a blank entry whose verbs stop the script.
 */
const effectsPrelude = (
  effects: readonly SandboxEffect[], held: Readonly<Record<string, readonly SandboxHeldEffect[]>>, { byName, persona }: KeyedEntities, reads: HostReads,
  ownerIsPlayer: boolean,
): string => {
  const you: SlotOwner = { kind: 'you' };
  const holderOf = (entity: SandboxEntity): SlotOwner | null => (holdsForPlayer(entity, persona) ? you : entity.id ? { kind: 'entity', id: entity.id } : null);
  const named = [...new Map(effects.map((effect) => [effect.name, effect]))];
  const slots = lazyEntrySlots(reads, named, ([name, { id, description, tags }]) => ({ id, description, tags, path: `${memberPath('effects', name)}.` }));
  const spec = {
    effects: named.map(([name], at) => [name, slots.slots[at], EFFECT_VERBS, null]),
    all: slots.all,
    held,
    holders: reads.deferred(() => ({
      ids: Object.fromEntries([
        ...(persona.id ? [[persona.id, you]] : []),
        ...[...byName.values()].flatMap((entity) => { const holder = holderOf(entity); return holder && entity.id ? [[entity.id, holder]] : []; }),
      ]),
      names: Object.fromEntries([...byName].flatMap(([name, entity]) => { const holder = holderOf(entity); return holder ? [[name, holder]] : []; })),
    })),
  };
  return [
    `const [effects, ${EFFECTS_AT}, ${REMOVE_EFFECTS}] = ((spec, lock, note, writes, read, entryMap) => {`,
    `  const fail = (message) => {`,
    `    writes.unknown.push(message);`,
    `    throw new Error(message);`,
    `  };`,
    `  const own = (target, key) => Object.prototype.hasOwnProperty.call(target, key);`,
    `  const verb = (target, path, name, call) => ${B}.define(target, name, { enumerable: true, get: () => call, set: () => note(path + name) });`,
    // Each call keeps its place among the script's item calls.
    `  const push = (write) => { writes.effects.push({ ...write, itemCallsBefore: writes.inventory.length }); };`,
    `  let holders = null;`,
    `  const lookup = () => holders || (holders = read(spec.holders));`,
    // With no persona played, the blank `persona` is the player, and so is the `owner` of a copy the player holds.
    `  const holderOf = (value, call) => {`,
    `    if (value && (value === persona || (${ownerIsPlayer} && value === owner)) && !value.id) return { kind: 'you' };`,
    `    const id = value && typeof value === 'object' && typeof value.id === 'string' ? value.id : '';`,
    `    const hit = id ? (own(lookup().ids, id) ? lookup().ids[id] : undefined) : typeof value === 'string' ? (own(lookup().names, value) ? lookup().names[value] : undefined) : undefined;`,
    `    return hit || fail(call + ' needs an entity or the persona the game has, not ' + (typeof value === 'string' ? '"' + value + '"' : String(value && value.name !== undefined ? '"' + value.name + '"' : value)));`,
    `  };`,
    `  const durationOf = (hours, call) => {`,
    `    if (hours === undefined) return {};`,
    `    if (hours === 'permanent') return { duration: { kind: 'permanent' } };`,
    `    if (hours === 'instant') return { duration: { kind: 'instant' } };`,
    `    if (typeof hours !== 'number' || !${B}.isFinite(hours) || hours <= 0) throw new TypeError(call + ' needs a number of hours above 0, "instant" or "permanent"');`,
    `    return { duration: { kind: 'time', hours } };`,
    `  };`,
    `  const APPLY_OPTIONS = ['hours', 'power', 'from'];`,
    // The second argument is a duration, or { hours, power, from }.
    `  const applyFields = (how, call) => {`,
    `    if (how === null || typeof how !== 'object') return durationOf(how, call);`,
    `    ${B}.each(${B}.keys(how), (key) => { if (!${B}.includes(APPLY_OPTIONS, key)) throw new TypeError(call + ' takes hours, power and from, not ' + key); });`,
    `    const power = how.power;`,
    `    if (power !== undefined && (typeof power !== 'number' || !${B}.isFinite(power) || power <= 0)) throw new TypeError(call + ' needs a power above 0');`,
    `    return { ...durationOf(how.hours, call), ...(power !== undefined && { power }), ...(how.from !== undefined && { from: holderOf(how.from, call) }) };`,
    `  };`,
    `  const fields = ${JSON.stringify([...EFFECT_ENTRY_FIELDS, ...EFFECT_VERBS])};`,
    `  const noRows = () => [];`,
    `  const build = (key, data, unknown) => {`,
    `    const path = unknown ? (/^[A-Za-z_$][\\w$]*$/.test(key) ? 'effects.' + key : 'effects[' + JSON.stringify(key) + ']') + '.' : data.path;`,
    `    const tags = ${B}.freeze(${B}.map(data.tags, (tag) => tag));`,
    `    const out = lock({ id: data.id, category: 'effect', name: unknown ? '' : key, description: data.description, tags }, ${JSON.stringify(EFFECT_ENTRY_FIELDS)}, path, note);`,
    `    const known = () => { if (unknown) fail('The world has no Effect named "' + key + '"'); };`,
    `    verb(out, path, 'apply', (who, how) => {`,
    `      known();`,
    `      push({ kind: 'apply', effectId: data.id, holder: holderOf(who, path + 'apply'), ...applyFields(how, path + 'apply') });`,
    `    });`,
    `    verb(out, path, 'remove', (who) => {`,
    `      known();`,
    `      push({ kind: 'remove', effectId: data.id, holder: holderOf(who, path + 'remove') });`,
    `    });`,
    `    return [${B}.freeze(out), noRows, ${JSON.stringify(EFFECT_VERBS)}, (${FORWARD_SETTERS})(out, fields)];`,
    `  };`,
    `  const table = entryMap(fields, spec.effects, { id: '', description: '', tags: [] }, build, { all: spec.all })[0];`,
    `  const lists = ${B}.create(null);`,
    `  const row = (one) => ${B}.freeze({ name: one.name, tags: ${B}.freeze(${B}.map(one.tags, (tag) => tag)), hoursLeft: one.hoursLeft, copies: one.copies });`,
    `  const at = (key) => lists[key] || (lists[key] = ${B}.freeze(${B}.map(own(spec.held, key) ? spec.held[key] : [], row)));`,
    `  const remove = (who, tag) => {`,
    `    if (who.unknown || (!who.played && !who.id)) fail('The game has no entity named "' + who.name + '"');`,
    `    if (typeof tag !== 'string' || !tag.trim()) throw new TypeError((who.played ? 'persona' : 'entities.' + who.name) + '.removeEffects needs a tag');`,
    `    push({ kind: 'removeTag', tag, holder: who.played ? { kind: 'you' } : { kind: 'entity', id: who.id } });`,
    `  };`,
    `  return [table, at, remove];`,
    `})(JSON.parse(${JSON.stringify(JSON.stringify(spec))}), ${LOCK_FIELDS}, ${LOOSE_NOTE}, ${WORLD_WRITES}, ${HOST_READ}, ${ENTRY_MAP});`,
  ].join('\n');
};

/** An Effect script's `self`: the `effects` entry of the Effect `effectId` names, verbs included. None when it has none. */
const selfEffectPrelude = (effects: readonly SandboxEffect[], effectId: string | undefined): string[] => {
  const name = effectId === undefined ? undefined : effects.find((effect) => effect.id === effectId)?.name;
  if (name === undefined) return [];
  return [
    `((self, entry, define) => {`,
    `  for (const key of Reflect.ownKeys(entry)) define(self, key, Object.getOwnPropertyDescriptor(entry, key));`,
    `  Object.freeze(self);`,
    `})(self, effects[${JSON.stringify(name)}], Object.defineProperty);`,
  ];
};

/** One Skill as `skills` lists it, under the name code reads it by. */
export interface SandboxSkill {
  id: string;
  name: string;
  description: string;
}

/** One Skill a holder holds, as its `skills` lists it. */
export interface SandboxHeldSkill {
  name: string;
  usable: boolean;
  /** Hours of cooldown left; null when it is ready. */
  hoursLeft: number | null;
}

/** A Skill script's use: the Skill `self` reads, and what `args` holds. */
export interface SandboxSkillUse {
  skillId: string;
  args: SkillUseArgs;
}

// The reader an entity entry's `skills` calls, which the skills prelude binds.
const SKILLS_AT = '__formamorphSkillsAt';

/** The fields of a `skills` entry. */
export const SKILL_ENTRY_FIELDS = ['id', 'category', 'name', 'description'] as const;

/** The `skills` prelude, after the entity prelude. An unknown Skill name is a blank entry. */
const skillsPrelude = (
  skills: readonly SandboxSkill[], held: () => Readonly<Record<string, readonly SandboxHeldSkill[]>>, reads: HostReads,
): string => {
  const named = [...new Map(skills.map((skill) => [skill.name, skill]))];
  const slots = lazyEntrySlots(reads, named, ([name, { id, description }]) => ({ id, description, path: `${memberPath('skills', name)}.` }));
  const spec = { skills: named.map(([name], at) => [name, slots.slots[at], [], null]), all: slots.all, held: reads.deferred(held) };
  return [
    `const [skills, ${SKILLS_AT}] = ((spec, lock, note, read, entryMap) => {`,
    `  const own = (target, key) => Object.prototype.hasOwnProperty.call(target, key);`,
    `  const fields = ${JSON.stringify(SKILL_ENTRY_FIELDS)};`,
    `  const noRows = () => [];`,
    `  const build = (key, data, unknown) => {`,
    `    const path = unknown ? (/^[A-Za-z_$][\\w$]*$/.test(key) ? 'skills.' + key : 'skills[' + JSON.stringify(key) + ']') + '.' : data.path;`,
    `    const out = lock({ id: data.id, category: 'skill', name: unknown ? '' : key, description: data.description }, fields, path, note);`,
    `    return [${B}.freeze(out), noRows, [], (${FORWARD_SETTERS})(out, fields)];`,
    `  };`,
    `  const table = entryMap(fields, spec.skills, { id: '', description: '' }, build, { all: spec.all })[0];`,
    `  let held = null;`,
    `  const lists = ${B}.create(null);`,
    `  const row = (one) => ${B}.freeze({ name: one.name, usable: one.usable, hoursLeft: one.hoursLeft });`,
    `  const at = (key) => {`,
    `    if (lists[key]) return lists[key];`,
    `    held = held || read(spec.held);`,
    `    return (lists[key] = ${B}.freeze(${B}.map(own(held, key) ? held[key] : [], row)));`,
    `  };`,
    `  return [table, at];`,
    `})(JSON.parse(${JSON.stringify(JSON.stringify(spec))}), ${LOCK_FIELDS}, ${LOOSE_NOTE}, ${HOST_READ}, ${ENTRY_MAP});`,
  ].join('\n');
};

/** A Skill script's `self` and `args`: the `skills` entry of the Skill used, then the use, each target as its own entry.
 *  A target with no entry is left out. */
const selfSkillPrelude = (
  skills: readonly SandboxSkill[], { byName }: KeyedEntities, use: SandboxSkillUse | undefined, ownerId: string | undefined,
): string[] => {
  if (!use) return [];
  const name = skills.find((skill) => skill.id === use.skillId)?.name;
  const nameById = new Map([...byName].map(([key, entity]) => [entity.id, key]));
  const { by, hit } = use.args;
  // Null is the persona. False is the owner, which has an entry even when a later entity takes its name.
  const targets = use.args.targets.flatMap<string | null | false>((target) => (target.kind === 'you' ? [null] : target.id === ownerId ? [false] : nameById.get(target.id) ?? []));
  return [
    `const args = ((self, entry, use, define, freeze) => {`,
    `  if (entry) for (const key of Reflect.ownKeys(entry)) define(self, key, Object.getOwnPropertyDescriptor(entry, key));`,
    `  freeze(self);`,
    `  return freeze({ by: use.by, targets: freeze(use.targets.map((name) => (name === null ? persona : name === false ? owner : entities[name]))), hit: use.hit });`,
    `})(self, ${name === undefined ? 'null' : `skills[${JSON.stringify(name)}]`}, JSON.parse(${JSON.stringify(JSON.stringify({ by, targets, hit }))}), Object.defineProperty, Object.freeze);`,
  ];
};

/** One Currency as `currencies` lists it, under the name code reads it by. */
export interface SandboxCurrency {
  id: string;
  name: string;
  kind: CurrencyBacking['kind'];
}

/** One `pay` call of a run, settled or refused. */
export interface ScriptPayment {
  currencyId: string;
  payer: SlotOwner | null;
  payee: SlotOwner | null;
  amount: number | string;
  paid: boolean;
  reason: string;
}

/** What the running script has written so far that money reads: its inventory writes, in order, and each stat's value. */
export interface OwnRunWrites {
  ops: readonly InventoryOp[];
  stats: readonly { ownerId: string | null; id: string; value: number }[];
}

/** A run's money, held by the host: calls answer in the run, and the settled payments come back once as writes. */
export interface SandboxMoney {
  /** The run's own writes so far, which every read and payment after this call counts. */
  ownWrites: (own: OwnRunWrites) => void;
  /** What the owner holds in the Currency, or null when the owner is untracked. */
  balance: (currencyId: string, owner: SlotOwner) => number | null;
  /** Settles a payment over the run's own state. A null payer is income and a null payee leaves the world. */
  pay: (currencyId: string, payer: SlotOwner | null, payee: SlotOwner | null, price: number | string) => { paid: boolean; reason: string };
  /** Every `pay` call, then the Item ops and each stat's final value and net change the settled payments leave. `ownerId` is null for a Global Stat. */
  settled: () => { ops: InventoryOp[]; payments: ScriptPayment[]; stats: { ownerId: string | null; write: StatWrite; delta: number; min: number; max: number }[] };
}

// The host hook `balance` and `pay` call. The prelude takes it and deletes the global before user code runs.
const MONEY_HOOK = '__formamorphMoney';

/** The fields of a `currencies` entry, then its verbs, which its keys leave out. */
const CURRENCY_FIELDS = ['id', 'category', 'name', 'kind'] as const;
const CURRENCY_VERBS = ['balance', 'pay'] as const;

/** The `currencies` prelude: `balance` and a run's `pay` ask the host, and a read-only run's `pay` stops it. An unknown name is a blank entry that stops the script. */
const currenciesPrelude = (
  currencies: readonly SandboxCurrency[], { byName, persona }: KeyedEntities, readOnly: boolean, ownWrites: string, reads: HostReads,
): string => {
  const you: SlotOwner = { kind: 'you' };
  const partyOf = (entity: SandboxEntity): SlotOwner | null => (holdsForPlayer(entity, persona) ? you : entity.id ? { kind: 'entity', id: entity.id } : null);
  const named = [...new Map(currencies.map((currency) => [currency.name, currency]))];
  // Each Currency loads on its first read (Q1); the party tables on the first call that names a party (Q21).
  const slots = lazyEntrySlots(reads, named, ([name, { id, kind }]) => ({ id, kind, path: `${memberPath('currencies', name)}.` }));
  const spec = {
    currencies: named.map(([name], at) => [name, slots.slots[at], CURRENCY_VERBS, null]),
    all: slots.all,
    parties: reads.deferred(() => ({
      ids: Object.fromEntries([
        ...(persona.id ? [[persona.id, you]] : []),
        ...[...byName.values()].flatMap((entity) => { const party = partyOf(entity); return party && entity.id ? [[entity.id, party]] : []; }),
      ]),
      names: Object.fromEntries([...byName].flatMap(([name, entity]) => { const party = partyOf(entity); return party ? [[name, party]] : []; })),
    })),
  };
  return [
    `const currencies = ((spec, lock, note, writes, hook, read, entryMap) => {`,
    `  const fail = (message) => {`,
    `    writes.unknown.push(message);`,
    `    throw new Error(message);`,
    `  };`,
    `  const own = (target, key) => Object.prototype.hasOwnProperty.call(target, key);`,
    `  const verb = (target, path, name, call) => ${B}.define(target, name, { get: () => call, set: () => note(path + name) });`,
    `  let parties = null;`,
    `  const lookup = () => parties || (parties = read(spec.parties));`,
    // With no persona played, a blank `persona` or `owner` is the player, who has no money.
    `  const isBlankParty = (value) => !!value && !value.id && (value === persona || value === owner${readOnly ? ` || value === ${READ_ONLY_VIEW_OF}(persona, 'persona')` : ''});`,
    `  const partyOf = (value, call, none) => {`,
    `    if (none && (value === null || value === undefined)) return null;`,
    `    if (isBlankParty(value)) return { kind: 'you' };`,
    `    const id = value && typeof value === 'object' && typeof value.id === 'string' ? value.id : '';`,
    `    const hit = id ? (own(lookup().ids, id) ? lookup().ids[id] : undefined) : typeof value === 'string' ? (own(lookup().names, value) ? lookup().names[value] : undefined) : undefined;`,
    `    return hit || fail(call + ' needs an entity or the persona the game has, not ' + (typeof value === 'string' ? '"' + value + '"' : String(value && value.name !== undefined ? '"' + value.name + '"' : value)));`,
    `  };`,
    `  const ask = (...args) => JSON.parse(hook(JSON.stringify({ own: [${ownWrites}, writes.inventory], args })));`,
    `  const fields = ${JSON.stringify([...CURRENCY_FIELDS, ...CURRENCY_VERBS])};`,
    `  const noRows = () => [];`,
    `  const build = (key, data, unknown) => {`,
    `    const path = unknown ? (/^[A-Za-z_$][\\w$]*$/.test(key) ? 'currencies.' + key : 'currencies[' + JSON.stringify(key) + ']') + '.' : data.path;`,
    `    const out = lock({ id: data.id, category: 'currency', name: unknown ? '' : key, kind: data.kind }, ${JSON.stringify(CURRENCY_FIELDS)}, path, note);`,
    `    verb(out, path, 'balance', (owner) => {`,
    `      if (unknown) fail('The world has no Currency named "' + key + '"');`,
    `      return ask('balance', data.id, partyOf(owner, path + 'balance', false));`,
    `    });`,
    ...(readOnly ? [
      `    verb(out, path, 'pay', () => fail(path + 'pay isn’t available in a Tool script'));`,
    ] : [
      `    verb(out, path, 'pay', (payer, payee, amount) => {`,
      `      if (unknown) fail('The world has no Currency named "' + key + '"');`,
      `      if (typeof amount !== 'string' && (typeof amount !== 'number' || !Number.isFinite(amount))) throw new TypeError(path + 'pay needs an amount, a number or a text price');`,
      `      const result = ask('pay', data.id, partyOf(payer, path + 'pay', true), partyOf(payee, path + 'pay', true), amount);`,
      `      return Object.freeze({ paid: result.paid, reason: result.reason });`,
      `    });`,
    ]),
    `    return [${B}.freeze(out), noRows, ${JSON.stringify(CURRENCY_VERBS)}, (${FORWARD_SETTERS})(out, fields)];`,
    `  };`,
    `  return entryMap(fields, spec.currencies, { id: '', kind: 'name' }, build, { all: spec.all })[0];`,
    `})(JSON.parse(${JSON.stringify(JSON.stringify(spec))}), ${LOCK_FIELDS}, ${LOOSE_NOTE}, ${WORLD_WRITES}, globalThis.${MONEY_HOOK}, ${HOST_READ}, ${ENTRY_MAP});`,
    `delete globalThis.${MONEY_HOOK};`,
  ].join('\n');
};

/** One row of a read-only entry map's reader: the name code used, whether no entry has it, what the entry's
 *  own map reported, and the read-only fields the run wrote. */
interface EntryWriteRow {
  name: string;
  unknown: boolean;
  mapRows: unknown;
  fields: unknown;
  /** The tag the entry was built with; null when none. */
  tag: unknown;
}

/** The rows of a read-only entry map's reader; a malformed row is skipped. */
const entryWriteRows = (rows: unknown): EntryWriteRow[] =>
  (Array.isArray(rows) ? rows : []).flatMap((row) => (Array.isArray(row) && typeof row[0] === 'string'
    ? [{ name: row[0], unknown: row[1] === true, mapRows: row[2], fields: row[3], tag: row[4] ?? null }] : []));

/** The rows in a read-only entry map's dump. */
const readEntryWriteRows = (dump: string): EntryWriteRow[] => entryWriteRows(JSON.parse(dump));

/** What the run wrote through `dictionaries`: the entry fields it set, the ones through a name no entry has and
 *  the read-only fields, as code spelled them; or why the run fails. */
function readDictionaryWrites(
  dump: string, dictionaries: readonly SandboxDictionary[],
): { writes: PathedLoreWrite[]; unknown: string[]; readOnly: string[] } | { error: string } {
  const books = namedBooks(dictionaries);
  const writes: PathedLoreWrite[] = [];
  const unknown: string[] = [];
  const readOnly: string[] = [];
  for (const { name, unknown: stray, fields, mapRows } of readEntryWriteRows(dump)) {
    const path = memberPath('dictionaries', name);
    readOnly.push(...readOnlyPaths(path, fields));
    const book = stray ? undefined : books.get(name);
    const [entryRows, assigned] = Array.isArray(mapRows) ? mapRows : [];
    const bookPath = `${path}.${DICTIONARY_WRITABLE_FIELD}`;
    for (const value of Array.isArray(assigned) ? assigned : []) {
      if (typeof value !== 'boolean') return { error: `${bookPath} must be true or false` };
      if (book?.id) writes.push({ book: book.id, field: DICTIONARY_WRITABLE_FIELD, value, path: bookPath });
      else if (!unknown.includes(bookPath)) unknown.push(bookPath);
    }
    const entries = namedEntries(book?.entries ?? []);
    for (const row of entryWriteRows(entryRows)) {
      const entryPath = memberPath(`${path}.entries`, row.name);
      readOnly.push(...readOnlyPaths(entryPath, row.fields));
      const entry = row.unknown ? undefined : entries.get(row.name);
      for (const pair of Array.isArray(row.mapRows) ? row.mapRows : []) {
        const [field, value] = Array.isArray(pair) ? pair : [];
        if (!isLoreField(field)) continue;
        if (typeof value !== 'boolean') return { error: `${entryPath}.${field} must be true or false` };
        if (book?.id && entry) writes.push({ book: book.id, entry: entry.id, field, value, path: `${entryPath}.${field}` });
        else if (!unknown.includes(`${entryPath}.${field}`)) unknown.push(`${entryPath}.${field}`);
      }
    }
  }
  return { writes, unknown, readOnly };
}

const isLoreField = (field: unknown): field is LoreWrite['field'] =>
  (DICTIONARY_ENTRY_WRITABLE_FIELDS as readonly unknown[]).includes(field);


/** The global World Options sit under in code. */
export const OPTIONS_GLOBAL = 'options';

/** An Option's value as code reads it: a choice's value name, a boolean, or a number. */
export function optionCodeValue(option: ValuedWorldOption, values: WorldOptionValues | undefined): WorldOptionValueOf {
  const value = optionValue(option, values);
  return option.type === 'choice' ? option.values.find((v) => v.id === value)?.name ?? '' : value;
}

/** `options` as code reads it: each valued Option's value by its name, a later name winning. */
export const optionsCodeMap = (options: readonly WorldOption[], values: WorldOptionValues | undefined): Record<string, WorldOptionValueOf> =>
  Object.fromEntries(valuedOptions(options).map((option) => [option.name, optionCodeValue(option, values)]));

/** The value code left on one Option, as the Option holds it, or the error that fails the run. A number snaps
 *  onto the Option's step inside its bounds. */
function optionWriteOf(option: ValuedWorldOption, written: unknown): { value: WorldOptionValueOf } | { error: string } {
  const path = memberPath(OPTIONS_GLOBAL, option.name);
  switch (option.type) {
    case 'choice': {
      const value = typeof written === 'string' ? option.values.find((v) => v.name === written) : undefined;
      return value ? { value: value.id } : { error: `${path} must be one of ${option.values.map((v) => JSON.stringify(v.name)).join(', ')}` };
    }
    case 'boolean': return typeof written === 'boolean' ? { value: written } : { error: `${path} must be true or false` };
    case 'number':
      return typeof written === 'number' && Number.isFinite(written) ? { value: snapNumber(option, written) } : { error: `${path} must be a finite number` };
  }
}

/** The World Option writes in `dump`, the run-end `options` map, against the map the run read. A changed value is
 *  a write, or read-only in a run that takes none; a write to an unknown name is ignored. */
function readOptionWrites(
  dump: string, options: readonly WorldOption[], values: WorldOptionValues | undefined, writable: boolean,
): { writes: OptionWrite[]; unknown: string[]; readOnly: string[] } | { error: string } {
  const end: unknown = JSON.parse(dump);
  if (!end || typeof end !== 'object' || Array.isArray(end)) return { writes: [], unknown: [], readOnly: [] };
  const read = optionsCodeMap(options, values);
  const byName = new Map(valuedOptions(options).map((option) => [option.name, option]));
  const writes: OptionWrite[] = [];
  const unknown: string[] = [];
  const readOnly: string[] = [];
  for (const [name, written] of Object.entries(end)) {
    if (Object.is(written, read[name])) continue;
    const option = byName.get(name);
    if (!option) {
      unknown.push(memberPath(OPTIONS_GLOBAL, name));
      continue;
    }
    if (!writable) {
      readOnly.push(memberPath(OPTIONS_GLOBAL, name));
      continue;
    }
    const write = optionWriteOf(option, written);
    if ('error' in write) return write;
    writes.push({ id: option.id, value: write.value });
  }
  const order = new Map(options.map((option, i) => [option.id, i]));
  return { writes: writes.sort((a, b) => order.get(a.id)! - order.get(b.id)!), unknown, readOnly };
}


/** How code names an entity's trait map. */
export const entityTraitsPath = (entity: string) => `${entityPath(entity)}.traits`;

/** How code named the trait map a row of entity writes came through. */
export const traitWritesPath = (row: Pick<EntityTraitWrites, 'entity' | 'owner'>) =>
  (row.owner ? 'owner.traits' : entityTraitsPath(row.entity));


/** A reader's rows, split into those naming an entry and the names no entry has. */
function splitWriteRows(rows: unknown, entries: readonly { name: string }[]): { known: [string, ...unknown[]][]; unknown: string[] } {
  const names = new Set(entries.map((entry) => entry.name));
  const known: [string, ...unknown[]][] = [];
  const unknown: string[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row) || typeof row[0] !== 'string') continue;
    if (names.has(row[0])) known.push(row as [string, ...unknown[]]);
    else unknown.push(row[0]);
  }
  return { known, unknown };
}

/** The switches in the reader's dump, one per assigned `enabled`. A name no trait has is dropped; a switch
 *  holds true or false, and anything else fails the run. */
function readTraitWrites(
  rows: unknown,
  entries: readonly SandboxTrait[],
  /** How code names the map, for the error. */
  root: string,
): { writes: TraitWrite[]; unknown: string[]; acquired: string[]; readOnly: string[] } | { error: string } {
  const { known, unknown } = splitWriteRows(rows, entries);
  const writes: TraitWrite[] = [];
  const acquired: string[] = [];
  const readOnly: string[] = [];
  for (const [name, enabled, assigned, acquiredWritten, fields] of known) {
    if (acquiredWritten === true) acquired.push(name);
    readOnly.push(...readOnlyPaths(memberPath(root, name), fields));
    if (assigned !== true) continue;
    if (typeof enabled !== 'boolean') return { error: `${memberPath(root, name)}.enabled must be true or false` };
    writes.push({ name, enabled });
  }
  return { writes, unknown, acquired, readOnly };
}

/** What the run did to each entity's traits, from the `entities` reader's dump. A row through an unknown
 *  entity names the entity, not its traits. */
function readEntityWrites(
  dump: string,
  { byName, persona }: KeyedEntities,
  place: OwnerPlace,
): { writes: EntityTraitWrites[]; unknown: string[]; readOnly: string[] } | { error: string } {
  const writes: EntityTraitWrites[] = [];
  const unknown: string[] = [];
  const readOnly: string[] = [];
  for (const { name, unknown: isUnknown, mapRows: rows, fields, tag } of readEntryWriteRows(dump)) {
    const own = tag === OWN_OWNER_TAG;
    readOnly.push(...readOnlyPaths(own ? 'owner' : isUnknown ? memberPath('entities', name) : entityPath(name), fields));
    // A blank entry has no traits, so any trait row through it is a switch on an entity that is not there.
    if (isUnknown) {
      if (Array.isArray(rows) && rows.length) unknown.push(name);
      continue;
    }
    const entity = own ? (place.kind === 'own' ? place.entity ?? EMPTY_PERSONA : undefined) : name ? byName.get(name) : persona;
    if (!entity) continue;
    const row = own ? { entity: '', owner: true as const } : { entity: name };
    const read = readTraitWrites(rows, entity.traits, traitWritesPath(row));
    if ('error' in read) return read;
    readOnly.push(...read.readOnly);
    if (!read.writes.length && !read.unknown.length && !read.acquired.length) continue;
    writes.push({
      ...row,
      ...(read.writes.length ? { traits: read.writes } : {}),
      ...(read.unknown.length ? { unknownTraits: read.unknown } : {}),
      ...(read.acquired.length ? { acquiredWrites: read.acquired } : {}),
    });
  }
  return { writes, unknown, readOnly };
}

/** The root a prelude path leads with: '' for the world's own map. */
const pathRoot = (root: string): PlaceholderPathRoot | undefined =>
  (root === 'entity' || root === 'item' || root === 'dictionary' || root === 'persona' || root === 'owner' ? root : undefined);

/** The paths in a reader's list: each a list of names; anything else is skipped. */
const pathsIn = (rows: unknown): string[][] =>
  (Array.isArray(rows) ? rows : []).filter((path): path is string[] => Array.isArray(path) && path.every((step) => typeof step === 'string'));

/** One written item as text: a string, or a finite number spelled out. Anything else is not text. */
const writtenText = (value: unknown): string | null => (typeof value === 'string' ? value
  : typeof value === 'number' && Number.isFinite(value) ? String(value) : null);

/**
 * The writes in the reader's dump, keyed by node index. A path no placeholder answers is reported rather
 * than applied. A write carries the type its entry's `value` reads: an entry that reads one text takes text,
 * and an entry that reads a list takes a list, with one text pinning a one-item list. Anything else fails
 * the run.
 */
function readPlaceholderWrites(
  dump: string,
  nodes: readonly SandboxPlaceholderNode[],
): { writes: PlaceholderWrite[]; unknown: string[]; unknownOwned: string[]; readOnly: string[] } | { error: string } {
  const parsed: unknown = JSON.parse(dump);
  const [rows, missed, readOnlyRows, missedOwners] = Array.isArray(parsed) ? parsed : [];
  const writes: PlaceholderWrite[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row) || typeof row[0] !== 'number') continue;
    const node = nodes[row[0]];
    if (!node?.entry) continue;
    const { id } = node.entry;
    const { path } = node;
    const named = placeholderPathExpression(path, node.ownedBy);
    if (row[1] === 'unpin') { writes.push({ id, path, unpin: true }); continue; }
    if (!Array.isArray(node.entry.value)) {
      const text = writtenText(row[2]);
      if (text === null) return { error: `${named}.value must be text` };
      writes.push({ id, path, value: text });
      continue;
    }
    const items: string[] = [];
    for (const item of Array.isArray(row[2]) ? row[2] : [row[2]]) {
      const text = writtenText(item);
      if (text === null) return { error: `${named}.value must be a list of text` };
      items.push(text);
    }
    writes.push({ id, path, value: items });
  }
  // Each path the prelude reports leads with its root: '' for the world's own map, else the owner kind.
  const label = ([, ...segments]: string[]) => placeholderPathLabel(segments);
  const unknown = pathsIn(missed).map(label);
  const unknownOwned = pathsIn(missedOwners).map(label);
  const readOnly = pathsIn(readOnlyRows).map(([root, ...segments]) => placeholderPathExpression(segments, pathRoot(root)));
  return { writes, unknown, unknownOwned, readOnly };
}

const failure = (what: string, kind: StatCodeFailure): StatCodeResult => ({
  value: null,
  error: `Error: ${what}\nStack: No stack trace available`,
  kind,
});
const nonNumberFailure = (what: string) => failure(what, 'non-number');

/** What one run reads beyond the stats: the clock, the turn's inputs, and the two maps. Each part left out
 *  reads as its default: a flat hour, an untouched turn, an empty map. */
export interface StatCodeRunOptions {
  clock?: StatClock;
  /** Each stat's turn inputs by stat id. */
  readings?: Readonly<Record<string, StatTurnInputs>>;
  /** Absent, `turn` reads an empty action at turn 0. */
  turn?: SandboxTurn;
  /** `turn.choices` takes the write: an After the AI script's, with choices on (Q21). A change elsewhere is dropped. */
  choicesWritable?: boolean;
  /** The world's Options, which `options` reads and writes by name. Absent, `options` is empty. */
  worldOptions?: readonly WorldOption[];
  /** The playthrough's Option values. Absent, each Option's default. */
  optionValues?: WorldOptionValues;
  /** The live stat-enabled map. A stat set false here reads `enabled: false`. */
  enabled?: Readonly<Record<string, boolean>>;
  /** The map's top-level keys, in authored order. Absent, the map is empty. */
  placeholders?: readonly SandboxPlaceholderNode[];
  traits?: readonly SandboxTrait[];
  /** The entities in play, in play order. */
  entities?: readonly SandboxEntity[];
  /** Absent, `persona` is the empty entry. */
  persona?: SandboxEntity;
  /** The entity that owns the running stat, its stats with their own turn inputs. Absent, `owner` is the empty
   *  entry and the stat is a global stat. */
  owner?: SandboxEntity;
  /** Every dictionary, in authored order. */
  dictionaries?: readonly SandboxDictionary[];
  /** Resolves an entry's `value` when code reads it (Q54). Absent, a value reads as authored. */
  resolveEntryValue?: (value: string) => string;
  /** Absent outside During AI Output, where `narration` and `player` do not exist. */
  narration?: NarrationInput;
  /** A trait script's own trait: `self` reads its entry, read-only. Only with no `currentStat`. */
  selfTrait?: SandboxTrait;
  /** The trait a When a Trait Switches run fires on, as it stands after the switch. Absent in every other
   *  timing, where `trait` does not exist. */
  switchedTrait?: SwitchedTrait;
  /** Who answers `player.*`. Absent, the game's prompt store does. */
  prompts?: ScriptPromptHost;
  /** What `location` reads and what `location.move` can name. Absent, the run knows none. */
  places?: SandboxPlaces;
  /** The entities play discovered, which an unknown entry's `diary` can name beside `entities`. */
  discovered?: readonly SandboxPlace[];
  /** A World Tool run's call arguments, which `args` reads frozen. Absent, `args` is empty, or an item event's. */
  args?: Readonly<Record<string, unknown>>;
  /** The editor's run, which has no discovered cast: a `diary` on an entity the cast lacks is listed in `maybeDiary`, not
   *  thrown (Q46). Play leaves it off, so an unknown name fails. */
  openCast?: boolean;
  /** The Memory panel's live rows, oldest first. Absent, `memories` is empty. */
  memories?: readonly SandboxMemory[];
  /** The player's notes. Absent, `notes` is empty. */
  notes?: string;
  /** A user Tool's run: the surface without writes (Q24, Q44). Every field is read-only, a write is listed in
   *  `readOnlyWrites`, and no verb, `self`, `owner`, `discover` or `player` exists. */
  readOnly?: boolean;
  /** The four 32-bit words that seed `Math.random` for the run. Absent, they come from `crypto.getRandomValues`. */
  randomSeed?: readonly number[];
  /** The world's items with their Item Instances in play. Absent, `items` is empty. */
  items?: readonly SandboxItem[];
  /** An item script's event: `self` reads the item's entry, `instance` its Item Instance and `args` its side fields. */
  itemEvent?: SandboxItemEvent;
  /** The world's Currencies, which `currencies` lists. Absent, it lists none. */
  currencies?: readonly SandboxCurrency[];
  /** The world's Effects, which `effects` lists. Absent, it lists none. */
  effects?: readonly SandboxEffect[];
  /** The Effects each holder holds, by `you` or `entity:<id>`, which a holder's `effects` reads. Absent, none holds one. */
  heldEffects?: Readonly<Record<string, readonly SandboxHeldEffect[]>>;
  /** An Effect script's Effect, by id: `self` reads its `effects` entry. */
  selfEffect?: string;
  /** The world's Skills, which `skills` lists. Absent, it lists none. */
  skills?: readonly SandboxSkill[];
  /** The Skills each holder holds, by `you` or `entity:<id>`, which a holder's `skills` reads. Absent, none holds one. */
  heldSkills?: () => Readonly<Record<string, readonly SandboxHeldSkill[]>>;
  /** A Skill script's use: `self` reads the Skill's entry and `args` the use. */
  skillUse?: SandboxSkillUse;
  /** `owner` is the player, so an Effect verb takes it as the persona even when no persona is played. A Skill script's
   *  `owner` is then the persona's own entry. */
  ownerIsPlayer?: boolean;
  /** The state `currencies` reads and settles over. Absent, a call on an entry reads as untracked and refuses a payment. */
  money?: ScriptMoneyState;
  /** The world's Bodies, which `body` reads and a `body` assignment can name. Absent, no name is a Body. */
  bodies?: readonly SandboxBodyDef[];
  /** What the media members read and name. Absent, they read null and no name is an entry. */
  media?: SandboxMedia;
  /** What `world.weather` reads and can be set to. Absent, Weather is off: it reads null and a set fails. */
  weather?: SandboxWeather;
  /** What `opening` reads. Absent, it reads null. */
  opening?: SandboxOpening | null;
}

/** A Media List entry as scripts see it. */
export type ScriptMediaEntry = { id: string; name: string; kind: Exclude<MediaEntry['kind'], 'mask'> };

/** What the media members read: each entry's name, the overrides in force, each owner's media with none, and each
 *  Generic entity's Generic Entity Instances. */
export interface SandboxMedia {
  /** Every entry but the Masks, which no script reads. */
  entries: readonly ScriptMediaEntry[];
  overrides: MediaOverrides;
  /** The entries each owner shows with no override (Q52), keyed as overrides are. Built on the first read. */
  defaults: () => Omit<MediaOverrides, 'instances'>;
  /** Generic entity id → its Generic Entity Instances in Start order. Absent ⇒ none. */
  instances?: Readonly<Record<string, readonly { id: string; locationId?: string }[]>>;
  /** The drawable Layered Images' Layers, which `layers` names. Absent ⇒ none. */
  layered?: readonly SandboxLayeredImage[];
  /** Per subject, keyed as overrides are (`e:`, `l:`, `t:`): Layered Image id → Layer id → the image entry id its
   *  rules show, or null. Built on the subject's first `layers` read. */
  layerRules?: Readonly<Record<string, () => Record<string, Record<string, string | null>>>>;
}

/** One Layered Image as `layers` reads it. */
export interface SandboxLayeredImage {
  id: string;
  layers: readonly { id: string; name: string; opacity: number; tint?: string; variants: readonly string[] }[];
}

type FlatMap<T> = Record<string, T>;

/** Keys `entities`, `instances`, `locations` and `items` maps as the media prelude reads them. */
function flatKeys(
  { entities, instances, locations, items }: { entities?: FlatMap<unknown>; instances?: FlatMap<FlatMap<unknown>>; locations?: FlatMap<unknown>; items?: FlatMap<unknown> },
  copy: (value: unknown) => unknown,
): Record<string, unknown> {
  return {
    ...Object.fromEntries(Object.entries(entities ?? {}).map(([id, row]) => [`e:${id}`, copy(row)])),
    ...Object.fromEntries(Object.entries(instances ?? {}).flatMap(([id, starts]) =>
      Object.entries(starts).map(([startId, row]) => [`i:${id}:${startId}`, copy(row)]))),
    ...Object.fromEntries(Object.entries(locations ?? {}).map(([id, row]) => [`l:${id}`, copy(row)])),
    ...Object.fromEntries(Object.entries(items ?? {}).map(([id, row]) => [`t:${id}`, copy(row)])),
  };
}

/** Overrides keyed as the media prelude reads them: `e:<entity>`, `i:<entity>:<start>`, `l:<location>`, `t:<instance>`, `w`. */
function flatMedia({ entities, instances, locations, items, music }: Omit<MediaOverrides, 'layers'>): Record<string, unknown> {
  return {
    ...flatKeys({ entities, instances, locations, items }, (row) => (typeof row === 'string' ? { image: row } : { ...(row as object) })),
    ...(music ? { w: { music } } : {}),
  };
}

// The prelude's media reader and writer, which entity, location, item and `world` entries call.
const MEDIA = '__formamorphMedia';

/** The media prelude, after the world prelude, and `world`. `get(keys, field)` reads the first override in force
 *  along `keys`, else what the last key shows with none; `set` checks the name and lists the write, which reads
 *  back in the run; `image(name)` is the id `set` would write. A name of the wrong kind is a missing name (Q53). */
const mediaPrelude = (media: SandboxMedia | undefined, reads: HostReads, weather: SandboxWeather | undefined, layerReads: boolean): string => {
  const entries = media?.entries ?? [];
  const byName: Record<ScriptMediaEntry['kind'], Record<string, string>> = { image: {}, sound: {}, layered: {} };
  for (const { id, name, kind } of entries) byName[kind][name] ??= id;
  const spec = {
    entries: Object.fromEntries(entries.map(({ id, name, kind }) => [id, { name, kind }])), byName, kinds: MEDIA_MEMBER_KIND,
    overrides: flatMedia(media?.overrides ?? {}), defaults: media ? reads.deferred(() => flatMedia(media.defaults())) : -1,
    layered: Object.fromEntries((media?.layered ?? []).map((entry) => [entry.id, entry.layers])),
    layerHeld: flatKeys(media?.overrides.layers ?? {}, (settings) => settings),
    // Every slot builds when the run ships, so the rules' picks build only for code that can read them.
    layerRules: !layerReads ? {} : Object.fromEntries(Object.entries(media?.layerRules ?? {}).map(([key, build]) => [key, reads.deferred(build)])),
  };
  return [
    `const ${MEDIA} = ((spec, writes, read) => {`,
    `  const own = (map, key) => Object.prototype.hasOwnProperty.call(map, key);`,
    `  const fail = (message) => {`,
    `    writes.unknown.push(message);`,
    `    throw new Error(message);`,
    `  };`,
    `  const held = spec.overrides;`,
    `  let shown = null;`,
    `  const fallback = (key, field) => {`,
    `    if (!shown) shown = spec.defaults < 0 ? {} : read(spec.defaults);`,
    `    return own(shown, key) ? shown[key][field] : undefined;`,
    `  };`,
    // An image member also takes a Layered Image (Q24).
    `  const fits = (kind, wanted) => kind === wanted || (wanted === 'image' && kind === 'layered');`,
    `  const live = (id, kind) => typeof id === 'string' && own(spec.entries, id) && fits(spec.entries[id].kind, kind);`,
    `  const nameOf = (id, kind) => (live(id, kind) ? spec.entries[id].name : null);`,
    `  const idOf = (keys, field) => {`,
    `    const kind = spec.kinds[field];`,
    `    for (const key of keys) {`,
    `      const id = own(held, key) ? held[key][field] : undefined;`,
    `      if (live(id, kind)) return id;`,
    `    }`,
    `    const id = fallback(keys[keys.length - 1], field);`,
    `    return live(id, kind) ? id : null;`,
    `  };`,
    `  const get = (keys, field) => nameOf(idOf(keys, field), spec.kinds[field]);`,
    `  const named = (kind, name) => (typeof name !== 'string' ? undefined : own(spec.byName[kind], name) ? spec.byName[kind][name]`,
    `    : kind === 'image' && own(spec.byName.layered, name) ? spec.byName.layered[name] : undefined);`,
    `  const set = (key, owner, field, target) => {`,
    `    const kind = spec.kinds[field];`,
    `    const id = target === null ? null : named(kind, target);`,
    `    if (id === undefined) fail('The world has no ' + kind + ' named "' + String(target) + '"');`,
    `    const row = own(held, key) ? held[key] : (held[key] = {});`,
    `    if (id === null) delete row[field];`,
    `    else row[field] = id;`,
    `    writes.media.push({ owner, field, mediaId: id });`,
    `  };`,
    `  const image = (name) => (own(spec.byName.image, name) ? spec.byName.image[name] : fail('The world has no image named "' + name + '"'));`,
    // Layer settings by subject key, Layered Image id and Layer id; `keys` run from the subject's own to the
    // entity-wide, and the last key reads the rules (Q31).
    `  const layerHeld = spec.layerHeld;`,
    `  const rules = {};`,
    `  const rulePick = (key, entryId, layerId) => {`,
    `    if (!own(spec.layerRules, key)) return null;`,
    `    if (!own(rules, key)) rules[key] = read(spec.layerRules[key]) || {};`,
    `    const byLayer = own(rules[key], entryId) ? rules[key][entryId] : null;`,
    `    return byLayer && own(byLayer, layerId) ? byLayer[layerId] : null;`,
    `  };`,
    `  const settingOf = (key, entryId, layerId) => (own(layerHeld, key) && own(layerHeld[key], entryId) && own(layerHeld[key][entryId], layerId)`,
    `    ? layerHeld[key][entryId][layerId] : null);`,
    `  const setting = (keys, entryId, layerId, field, valid) => {`,
    `    let out;`,
    `    ${B}.each(keys, (key) => {`,
    `      const held = out === undefined ? settingOf(key, entryId, layerId) : null;`,
    `      if (held && own(held, field) && valid(held[field])) out = held[field];`,
    `    });`,
    `    return out;`,
    `  };`,
      // Captured before the script runs, which can replace String and RegExp methods.
  `  const TINT = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;`,
  `  const { test } = RegExp.prototype;`,
  `  const { slice, toLowerCase } = String.prototype;`,
  `  const isTint = (text) => ${B}.apply(test, TINT, [text]);`,
  `  const parent = (path) => ${B}.apply(slice, path, [0, -1]);`,
    `  const layerView = (keys, owner, entryId, layer, path) => {`,
    `    const write = (field, value) => {`,
    `      const key = keys[0];`,
    `      const byEntry = own(layerHeld, key) ? layerHeld[key] : (layerHeld[key] = {});`,
    `      const byLayer = own(byEntry, entryId) ? byEntry[entryId] : (byEntry[entryId] = {});`,
    `      const row = own(byLayer, layer.id) ? byLayer[layer.id] : (byLayer[layer.id] = {});`,
    `      if (value === null) delete row[field];`,
    `      else row[field] = value;`,
    `      writes.media.push({ owner, entryId, layerId: layer.id, field, value });`,
    `    };`,
    // A set Variant the Layer no longer holds reads as unset (Q32).
    `    const holds = (id) => ${B}.includes(layer.variants, id) && live(id, 'image');`,
    `    const out = {};`,
    `    ${B}.define(out, 'variant', {`,
    `      enumerable: true,`,
    `      get: () => nameOf(setting(keys, entryId, layer.id, 'variant', holds) ?? rulePick(keys[keys.length - 1], entryId, layer.id), 'image'),`,
    `      set: (next) => {`,
    `        if (next === null) return write('variant', null);`,
    `        let id;`,
    `        ${B}.each(layer.variants, (one) => { if (id === undefined && nameOf(one, 'image') === next) id = one; });`,
    `        if (id === undefined) fail('The Layer "' + layer.name + '" has no image named "' + String(next) + '"');`,
    `        write('variant', id);`,
    `      },`,
    `    });`,
    `    ${B}.define(out, 'opacity', {`,
    `      enumerable: true,`,
    `      get: () => setting(keys, entryId, layer.id, 'opacity', (v) => typeof v === 'number') ?? layer.opacity,`,
    `      set: (next) => {`,
    `        if (next !== null && (typeof next !== 'number' || !(next >= 0 && next <= 1))) throw new TypeError(path + '.opacity must be a number from 0 to 1, not ' + ${B}.stringify(next));`,
    `        write('opacity', next);`,
    `      },`,
    `    });`,
    `    ${B}.define(out, 'tint', {`,
    `      enumerable: true,`,
    `      get: () => setting(keys, entryId, layer.id, 'tint', (v) => typeof v === 'string') ?? layer.tint ?? null,`,
    `      set: (next) => {`,
    `        if (next !== null && (typeof next !== 'string' || !isTint(next))) throw new TypeError(path + '.tint must be a color like "#ff8800", not ' + ${B}.stringify(next));`,
    // Stored as lowercase `#rrggbb`, the form the Layer's own tint takes (Q34).
    `        const hex = next === null ? null : next.length === 4 ? '#' + next[1] + next[1] + next[2] + next[2] + next[3] + next[3] : next;`,
    `        write('tint', hex === null ? null : ${B}.apply(toLowerCase, hex, []));`,
    `      },`,
    `    });`,
    `    return ${B}.freeze(out);`,
    `  };`,
    // `layers` names the Layers of the Layered Image the subject shows now, a same-run `image` write included (Q31).
    `  const layers = (keys, owner, path) => {`,
  `    const layerPath = (name) => path + '.layers[' + ${B}.stringify(name) + ']';`,
    `    const shownEntry = () => {`,
    `      const id = idOf(keys, 'image');`,
    `      return id !== null && own(spec.layered, id) ? id : null;`,
    `    };`,
    `    const layerOf = (entryId, name) => {`,
    `      let found = null;`,
    `      ${B}.each(spec.layered[entryId], (layer) => { if (found === null && layer.name === name) found = layer; });`,
    `      return found;`,
    `    };`,
    `    return new ${B}.Proxy(${B}.create(null), {`,
    `      get: (_, name) => {`,
    `        if (typeof name !== 'string' || name === 'toJSON') return undefined;`,
    `        const entryId = shownEntry();`,
    `        if (entryId === null) fail(path + ' shows no Layered Image, so it has no Layer "' + name + '"');`,
    `        const layer = layerOf(entryId, name);`,
    `        if (!layer) fail('The Layered Image "' + spec.entries[entryId].name + '" has no Layer "' + name + '"');`,
    `        return layerView(keys, owner, entryId, layer, layerPath(name));`,
    `      },`,
    `      set: (_, name) => { throw new TypeError(path + '.layers[' + ${B}.stringify(String(name)) + '] cannot be assigned'); },`,
    `      has: (_, name) => { const entryId = shownEntry(); return typeof name === 'string' && entryId !== null && !!layerOf(entryId, name); },`,
    `      ownKeys: () => { const entryId = shownEntry(); const names = []; if (entryId !== null) ${B}.each(spec.layered[entryId], (layer) => { ${B}.push(names, layer.name); }); return names; },`,
    `      getOwnPropertyDescriptor: (_, name) => {`,
    `        const entryId = shownEntry();`,
    `        const layer = typeof name === 'string' && entryId !== null ? layerOf(entryId, name) : null;`,
    `        return layer ? { enumerable: true, configurable: true, value: layerView(keys, owner, entryId, layer, layerPath(name)) } : undefined;`,
    `      },`,
    `    });`,
    `  };`,
    `  return { get, set, fail, image, layers, parent };`,
    `})(JSON.parse(${JSON.stringify(JSON.stringify(spec))}), ${WORLD_WRITES}, ${HOST_READ});`,
    // `weather` reads what the run set last, else the World Weather; null while Weather is off.
    `const world = ((weather, writes) => ${B}.freeze(${B}.define(${B}.define({}, 'music', {`,
    `  enumerable: true, get: () => ${MEDIA}.get(['w'], 'music'), set: (next) => ${MEDIA}.set('w', { kind: 'world' }, 'music', next),`,
    `}), 'weather', {`,
    `  enumerable: true,`,
    `  get: () => (weather ? (writes.weather === null ? weather.current : writes.weather) : null),`,
    `  set: (next) => {`,
    `    if (!weather) ${MEDIA}.fail('Weather is off in this world, so world.weather cannot be set');`,
    `    if (typeof next !== 'string' || !${B}.includes(weather.allowed, next)) {`,
    `      ${MEDIA}.fail('This world does not allow the weather ' + ${B}.stringify(next) + '. It allows ' + ${B}.map(weather.allowed, (kind) => '"' + kind + '"').join(', '));`,
    `    }`,
    `    writes.weather = next;`,
    `  },`,
    `})))(${JSON.stringify(weather ?? null)}, ${WORLD_WRITES});`,
  ].join('\n');
};

const WORLD_WRITES = '__formamorphWorldWrites';
const ENTITY_WRITE = '__formamorphEntityWrite';
const ADVANCE_CLOCK = '__formamorphAdvanceClock';

const MOVE_TURN = '__formamorphMoveTurn';

/** JS source of a run's world writes before any write. */
const EMPTY_WORLD_WRITES = '{ location: null, minutes: 0, advanced: false, weather: null, discover: [], memory: [], pins: [], namedWrites: [], diary: [], entities: [], memoryWrites: [], inventory: [], bodies: [], effects: [], media: [], unknown: [], maybe: [], unknownMemories: [] }';

/** The globals a read-only run reads through its view, the surface of a user Tool (Q24). */
const READ_ONLY_GLOBALS = [
  'entities', 'persona', 'locations', 'location', 'memories', 'clock', 'turn', 'opening', 'stats', 'traits', 'placeholders', 'dictionaries', 'items', 'effects', 'skills', 'options', 'world',
] as const;

const READ_ONLY_VIEW_OF = '__formamorphReadOnlyView';

/**
 * JS source of `(note) => view`: `view(value, path)` reads `value` with its own function members left out, and a
 * write through it calls `note(path)` and changes nothing. An object keeps one view, so `present` holds the very
 * entries `entities` holds; an array reads as a frozen copy of its items' views.
 */
const READ_ONLY_VIEW = `(note) => {
  const { create, freeze, getPrototypeOf } = Object;
  const { apply, ownKeys, getOwnPropertyDescriptor } = Reflect;
  const { isArray } = Array;
  const { stringify } = JSON;
  const { map, filter } = Array.prototype;
  const { hasOwnProperty } = Object.prototype;
  const views = new WeakMap();
  const hidden = (source, key) => apply(hasOwnProperty, source, [key]) && typeof source[key] === 'function';
  const step = (path, key) => /^[A-Za-z_$][\\w$]*$/.test(key) ? path + '.' + key : path + '[' + stringify(key) + ']';
  const view = (source, path) => {
    if (source === null || typeof source !== 'object') return source;
    const known = views.get(source);
    if (known) return known;
    if (isArray(source)) {
      const items = freeze(apply(map, source, [(item, at) => view(item, path + '[' + at + ']')]));
      views.set(source, items);
      return items;
    }
    const read = (key) => (typeof key !== 'string' ? source[key] : hidden(source, key) ? undefined : view(source[key], step(path, key)));
    const drop = (key) => { if (typeof key === 'string') note(step(path, key)); return true; };
    const out = new Proxy(create(null), {
      get: (target, key) => read(key),
      has: (target, key) => key in source && !hidden(source, key),
      ownKeys: () => apply(filter, ownKeys(source), [(key) => !hidden(source, key)]),
      getOwnPropertyDescriptor: (target, key) => {
        const found = getOwnPropertyDescriptor(source, key);
        return found && !hidden(source, key) ? { value: read(key), writable: false, enumerable: found.enumerable, configurable: true } : undefined;
      },
      getPrototypeOf: () => getPrototypeOf(source),
      set: (target, key) => drop(key),
      defineProperty: (target, key) => drop(key),
      deleteProperty: (target, key) => drop(key),
    });
    views.set(source, out);
    return out;
  };
  return view;
}`;

/** The program's names a read-only run hides from its code: the globals its surface lacks, and the prelude's hooks. */
const HIDDEN_GLOBALS = [
  'self', 'owner', 'discover', MOVE_TURN, ADVANCE_CLOCK, ENTITY_WRITE, WORLD_WRITES, SELF_ASSIGNED, STRINGIFY, READ_ONLY_VIEW_OF,
] as const;

/** `code` as a read-only run runs it: the hidden names shadowed, each surface global and `args` read through its
 *  view. The inner function lets code declare a name the outer one shadows. */
const readOnlyCode = (code: string, kept: ReadonlySet<string> | null): string => {
  const viewed = [...READ_ONLY_GLOBALS, 'args'];
  // A global the diet dropped is one the code never names.
  const present = (name: string) => { const group = groupOfGlobal(name); return !kept || !group || kept.has(group); };
  return [
    `return (function (${[...HIDDEN_GLOBALS, ...viewed].join(', ')}) {`,
    `  return (function () {`,
    code,
    `  })();`,
    `})(${[...HIDDEN_GLOBALS.map(() => 'undefined'), ...viewed.map((name) => (present(name) ? `${READ_ONLY_VIEW_OF}(${name}, '${name}')` : 'undefined'))].join(', ')});`,
  ].join('\n');
};

/** JS source that reseeds `Math.random` with sfc32 from `seed`: QuickJS seeds from the clock, so runs in one
 *  millisecond would repeat it. */
const reseedRandom = (seed: readonly number[]): string => [
  `((m, a, b, c, d) => { m.random = () => { const t = (a + b + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9);`,
  '  b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0; return (t >>> 0) / 2 ** 32; };',
  `  for (let i = 0; i < 15; i++) m.random(); })(Math, ${seed.join(', ')});`,
].join('\n');

/** The prelude of `discover`, `memories`, the hooks `location.move` and `clock.advance` call and the hook an entity
 *  entry's writes call. An unknown location or entity is listed as well as thrown, so a script that catches the
 *  throw still fails. An unknown entry's diary finds its key in `cast` by id, else by name; in an `openCast` run a
 *  miss is listed as a maybe instead. `memories` is frozen: its own writes land at commit and never read back. A
 *  string key that is no list member reads a memory by name. */
const worldPrelude = (
  { locations, location }: SandboxPlaces, cast: readonly SandboxPlace[], openCast: boolean, memories: readonly SandboxMemory[], reads: HostReads,
  bodies: readonly SandboxBodyDef[],
): string => [
  `const [${MOVE_TURN}, discover, memories, ${ADVANCE_CLOCK}, ${ENTITY_WRITE}, ${WORLD_WRITES}] = ((places, cast, open, rows, lockEntry, note, bodies) => {`,
  `  const writes = ${EMPTY_WORLD_WRITES};`,
  `  const fail = (message) => {`,
  `    writes.unknown.push(message);`,
  `    throw new Error(message);`,
  `  };`,
  `  const find = (kind, list, target) => {`,
  `    const hit = typeof target === 'string' ? list.find((place) => place.id === target) || list.find((place) => place.name === target) : undefined;`,
  `    return hit ? hit.id : fail('The world has no ' + kind + ' named "' + String(target) + '"');`,
  `  };`,
  `  const entityWrite = (who, kind, target) => {`,
  `    const diary = kind === 'diary';`,
  `    const listed = diary && who.unknown ? cast.find((place) => place.id === who.name) || cast.find((place) => place.name === who.name) : undefined;`,
  `    if (listed) return void writes.diary.push({ entity: listed.id, line: line('diary', target) });`,
  `    if (diary && open && who.unknown) {`,
  `      line('diary', target);`,
  `      if (!writes.maybe.includes(who.name)) writes.maybe.push(who.name);`,
  `      return;`,
  `    }`,
  `    if (who.unknown) fail('The game has no entity named "' + who.name + '"');`,
  `    if (who.played && kind === 'meet') return;`,
  // The first Body of a name wins; null is no Body. The id comes back so the entry can read the Body it set.
  `    if (kind === 'body') {`,
  `      const owner = who.played ? '' : who.id;`,
  `      if (!who.played && !owner) fail('The game has no entity named "' + who.name + '"');`,
  `      const hit = target === null ? null : typeof target === 'string' ? bodies.find((body) => body.name === target) : undefined;`,
  `      if (hit === undefined) fail('The world has no Body named "' + String(target) + '"');`,
  `      writes.bodies.push({ owner, pick: hit === null ? { kind: 'none' } : { kind: 'body', id: hit.id } });`,
  `      return hit === null ? null : hit.id;`,
  `    }`,
  `    if (who.played) fail(!diary ? 'The persona moves with the player' : who.name ? 'The game has no entity named "' + who.name + '"' : 'The persona has no diary');`,
  `    const entity = who.id || who.name;`,
  `    if (diary) writes.diary.push({ entity, line: line('diary', target) });`,
  `    else writes.entities.push(kind === 'move' ? { entity, kind, location: find('location', places.locations, target) } : { entity, kind });`,
  `  };`,
  `  const move = (target) => { writes.location = find('location', places.locations, target); };`,
  `  const text = (value) => (typeof value === 'string' ? value.trim() : '');`,
  `  const discover = (name, description) => {`,
  `    if (!text(name)) throw new TypeError('discover needs a name as text');`,
  `    if (description !== undefined && !text(description)) throw new TypeError('discover needs a description as text');`,
  `    const entry = description === undefined ? { name: text(name) } : { name: text(name), description: text(description) };`,
  `    const at = writes.discover.findIndex((known) => known.name === entry.name);`,
  `    if (at < 0) writes.discover.push(entry);`,
  `    else if (entry.description !== undefined) writes.discover[at] = entry;`,
  `  };`,
  `  const advance = (minutes) => {`,
  `    if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) {`,
  `      throw new TypeError('clock.advance needs a finite number of minutes, 0 or more');`,
  `    }`,
  `    writes.minutes += minutes;`,
  `    writes.advanced = true;`,
  `  };`,
  `  const line = (call, value) => {`,
  `    if (!text(value)) throw new TypeError(call + ' needs a line as text');`,
  `    return text(value);`,
  `  };`,
  `  const verb = (target, path, name, call) => Object.defineProperty(target, name, { get: () => call, set: () => note(path + name) });`,
  `  const memories = rows.map((row, at) => {`,
  `    const { id, custom, name } = row;`,
  `    const path = 'memories[' + at + '].';`,
  `    const entry = lockEntry(row, ['text'], path, note);`,
  // A verdict on a Custom line changes nothing, so it is listed as a dropped write (Q15).
  `    const verdict = (kind) => () => (custom ? note(path + kind + '()') : void writes.memoryWrites.push({ id, kind }));`,
  `    verb(entry, path, 'pin', verdict('pin'));`,
  `    verb(entry, path, 'forget', verdict('forget'));`,
  // A named memory's edit and removal are named writes, resolved by name at commit, so they rewind with the turn (Q11).
  `    verb(entry, path, 'edit', (value) => {`,
  `      const edited = line(path + 'edit', value);`,
  `      if (name) writes.namedWrites.push({ name, text: edited });`,
  `      else writes.memoryWrites.push({ id, kind: 'edit', text: edited, custom });`,
  `    });`,
  `    verb(entry, path, 'remove', () => { if (name) writes.namedWrites.push({ name, remove: true }); else writes.memoryWrites.push({ id, kind: 'remove' }); });`,
  `    return Object.freeze(entry);`,
  `  });`,
  `  const listVerb = (name, call) => verb(memories, 'memories.', name, call);`,
  `  listVerb('append', (value) => { writes.memory.push(line('memories.append', value)); });`,
  // A digit-only key is a list index, so no name can take one.
  `  const isIndex = (key) => /^\\d+$/.test(key);`,
  `  const nameKey = (name) => name.trim().toLowerCase();`,
  `  const blanks = Object.create(null);`,
  // An unknown name reads as a blank entry whose verbs are ignored and listed (Q12).
  `  const blank = (key) => {`,
  `    const path = 'memories[' + JSON.stringify(key) + '].';`,
  `    const entry = lockEntry({ id: '', category: 'memory', turn: 0, timestamp: 0, day: 0, daypart: '', text: '', name: '', custom: false, kept: false, inContext: false, pinned: false, forgotten: false }, [], path, note);`,
  `    const ignored = () => { if (!writes.unknownMemories.includes(key)) writes.unknownMemories.push(key); };`,
  `    for (const kind of ['pin', 'forget', 'edit', 'remove']) verb(entry, path, kind, ignored);`,
  `    return Object.freeze(entry);`,
  `  };`,
  `  const byName = (key) => list.find((entry) => entry.name && nameKey(entry.name) === nameKey(key)) || blanks[key] || (blanks[key] = blank(key));`,
  `  listVerb('pin', (...args) => {`,
  `    if (args.length < 2) return void writes.pins.push(line('memories.pin', args[0]));`,
  `    const [name, value] = args;`,
  `    if (!text(name)) throw new TypeError('memories.pin needs a name as text');`,
  // A list member's name would read the member, never the memory (Q6).
  `    if (text(name) in list || isIndex(text(name))) throw new TypeError('memories.pin cannot use the name "' + text(name) + '", a member of memories');`,
  `    writes.namedWrites.push({ name: text(name), text: line('memories.pin', value) });`,
  `  });`,
  `  const list = Object.freeze(memories);`,
  `  const named = new Proxy(list, {`,
  `    get: (target, key) => (typeof key !== 'string' || key in target || isIndex(key) ? target[key] : byName(key)),`,
  `  });`,
  `  return [move, Object.freeze(discover), named, advance, entityWrite, writes];`,
  `})(${JSON.stringify({ locations: locations.map(({ id, name }) => ({ id, name })), location })}, ${JSON.stringify(cast)}, ${openCast},`,
  `  JSON.parse(${JSON.stringify(JSON.stringify(memories.map((row) => memoryData(row, reads))))}), ${LOCK_ENTRY}, ${LOOSE_NOTE},`,
  `  JSON.parse(${JSON.stringify(JSON.stringify(bodies.map(({ id, name }) => ({ id, name }))))}));`,
].join('\n');

const NO_PLACES: SandboxPlaces = { locations: [], location: null };

/** A turn reply with nothing in it: the narration and choices of a turn not yet told. Spread it; never push to it. */
export const EMPTY_REPLY: { narration: string; choices: string[] } = { narration: '', choices: [] };

const NO_TURN: SandboxTurn = { action: '', number: 0, ...EMPTY_REPLY };

/** The prelude's reader of `turn.choices` at run end: JSON with null for each item that isn't text, or null for no list. */
const CHOICES_AT_END = '__formamorphChoicesAtEnd';

/** `turn.choices` at run end: the list the run read, or what the scripts left, which is any value until checked. */
type ChoicesAtEnd = { changed: false } | { changed: true; end: unknown };

function choicesAtEnd(start: readonly string[], dump: string | null): ChoicesAtEnd {
  const end: unknown = dump === null ? null : JSON.parse(dump);
  return Array.isArray(end) && sameChoices(end, start) ? { changed: false } : { changed: true, end };
}

/** Whether `list` is text items with no blank one (Q13). */
const isTextList = (list: unknown): list is string[] =>
  Array.isArray(list) && list.every((item) => typeof item === 'string' && item.trim() !== '');

/** Who an unknown entry's diary can name: every entity but the persona, by id, else by name, then the discovered. */
const diaryCast = (entities: readonly SandboxEntity[], persona: SandboxEntity, discovered: readonly SandboxPlace[]): SandboxPlace[] => [
  ...entities
    .filter((entity) => entity !== persona && !(persona.id && entity.id === persona.id) && hasEntityKey(entity.name))
    .map((entity) => ({ id: entity.id || entity.name, name: entity.name })),
  ...discovered,
];

/** Where the entities stand: the name each one's `location` reads, and who each location's `present` lists. */
interface Standing {
  nameOf(entity: SandboxEntity, played: boolean): string;
  /** Whether `present` starts with the persona, and the `entities` keys that follow it. */
  presentAt(locationId: string): { persona: boolean; keys: string[] };
}

/** Where `keyed` stand among `places`. A follower and the persona stand where the player does; an entity with no
 *  position stands at every location it lists. */
function standingOf({ locations, location: here }: SandboxPlaces, { byName, persona }: KeyedEntities): Standing {
  const nameById = new Map(locations.map((place) => [place.id, place.name]));
  const standsAt = (entity: SandboxEntity, locationId: string) => {
    if (entity.following) return here?.id === locationId;
    return entity.locationId ? entity.locationId === locationId : !!entity.locationIds?.includes(locationId);
  };
  return {
    nameOf: (entity, isPersona) => {
      // The empty persona is no entity, so it stands nowhere.
      if (isPersona) return entity.id ? here?.name ?? '' : '';
      if (entity.following) return here?.name ?? '';
      return entity.locationId ? nameById.get(entity.locationId) ?? '' : '';
    },
    presentAt: (locationId) => ({
      persona: !!persona.id && here?.id === locationId,
      keys: [...byName].filter(([, entity]) => !isPlayed(entity, persona) && standsAt(entity, locationId)).map(([name]) => name),
    }),
  };
}

/** The link fields of a location entry, in the order its slots hold them. */
const LINK_FIELDS = ['parent', 'children', 'exits'] as const satisfies readonly (keyof SandboxLocationLinks)[];

const NO_LINKS: SandboxLocationLinks = { parent: '', children: [], exits: [] };

/** The fields of a `locations` entry, in the order its keys list them. */
const LOCATION_FIELDS = ['id', 'category', 'name', 'description', 'summary', 'starting', 'present', ...LINK_FIELDS, 'items', ...MEDIA_NAME_MEMBERS.location, 'layers'] as const;

/** The `locations` and `location` prelude, after the entities prelude: `present` holds its entries. The later of
 *  two locations sharing a name wins the key. Each `locations` entry loads on its first read (Q1); `location` is
 *  eager (Q21). */
const locationsPrelude = ({ locations, location: here }: SandboxPlaces, standing: Standing, reads: HostReads, heldBy: ItemHolders): string => {
  // One build per location, shared by its entry and `location`, on the first read of any link field.
  const linkSlots = new Map<SandboxLocation, number[]>();
  const slotsOf = (place: SandboxLocation): number[] => {
    let slots = linkSlots.get(place);
    if (!slots) {
      let built: SandboxLocationLinks | undefined;
      const { links = () => NO_LINKS } = place;
      linkSlots.set(place, slots = LINK_FIELDS.map((field) => reads.deferred(() => (built ??= links())[field])));
    }
    return slots;
  };
  // `holding` is a slot for the eager current place, so its run builds no holder index unless code reads its items (Q3).
  const data = (place: SandboxLocation, prefix: string, eager = false) => {
    const holding = () => (place.id ? heldBy(`location:${place.id}`) : []);
    return {
      id: place.id, name: place.name, description: reads.text(place.description), summary: reads.text(place.summary), starting: !!place.starting,
      ...standing.presentAt(place.id), links: slotsOf(place), prefix, holding: eager ? reads.deferred(holding) : holding(),
    };
  };
  const current = here ? locations.find((place) => place.id === here.id) ?? here : null;
  const blank = { ...data({ id: '', name: '' }, ''), persona: false, keys: [] };
  const named = namedLocations(locations);
  const slots = lazyEntrySlots(reads, named, ([name, place]) => data(place, `${memberPath('locations', name)}.`));
  const spec = {
    locations: named.map(([name], at) => [name, slots.slots[at], [], null]),
    all: slots.all,
    here: current ? data(current, 'location.', true) : { ...blank, prefix: 'location.' },
    blank,
  };
  return [
    `const [locations, location] = ((spec, move, lockEntry, note, entities, persona, entryMap) => {`,
    `  const freeze = (value) => {`,
    `    if (value && typeof value === 'object' && !Object.isFrozen(value)) for (const item of Object.values(Object.freeze(value))) freeze(item);`,
    `    return value;`,
    `  };`,
    `  const reported = (value, path) => {`,
    `    const out = {};`,
    `    for (const [field, held] of Object.entries(value)) {`,
    `      Object.defineProperty(out, field, { enumerable: true, get: () => held, set: () => note(path + field) });`,
    `    }`,
    `    return Object.freeze(out);`,
    `  };`,
    // Each exit reports a write to its own fields.
    `  const linkValue = (field, value, prefix) => (field === 'exits'`,
    `    ? Object.freeze(value.map((exit, at) => reported(exit, prefix + 'exits[' + at + '].'))) : freeze(value));`,
    `  const linked = (target, slots, prefix) => {`,
    `    ${B}.each(${JSON.stringify(LINK_FIELDS)}, (field, at) => {`,
    // Built once, so `exits[0]` reads the same entry each time.
    `      let cached;`,
    `      ${B}.define(target, field, {`,
    `        enumerable: true, get: () => (cached ??= linkValue(field, ${HOST_READ}(slots[at]), prefix)), set: () => note(prefix + field),`,
    `      });`,
    `    });`,
    `    return target;`,
    `  };`,
    `  const entry = (data, extra) => {`,
    `    const present = [];`,
    `    if (data.persona) ${B}.push(present, persona);`,
    `    ${B}.each(data.keys, (key) => { ${B}.push(present, entities[key]); });`,
    `    const out = { id: data.id, category: 'location', name: data.name, description: data.description, summary: data.summary, starting: data.starting, present: ${B}.freeze(present) };`,
    `    const read = linked(lockEntry(out, ['description', 'summary'], data.prefix, note), data.links, data.prefix);`,
    `    ${B}.define(read, 'items', { enumerable: true, get: () => ${ITEMS_AT}('location:' + data.id, data.holding), set: () => note(data.prefix + 'items') });`,
    `    const mediaKey = 'l:' + data.id;`,
    `    ${B}.each(${JSON.stringify(MEDIA_NAME_MEMBERS.location)}, (field) => {`,
    `      ${B}.define(read, field, {`,
    `        enumerable: true, get: () => (data.id ? ${MEDIA}.get([mediaKey], field) : null),`,
    `        set: (next) => {`,
    `          if (!data.id) ${MEDIA}.fail('The world has no location named "' + (data.key || data.name) + '"');`,
    `          ${MEDIA}.set(mediaKey, { kind: 'location', id: data.id }, field, next);`,
    `        },`,
    `      });`,
    `    });`,
    `    let layerMap = null;`,
    `    ${B}.define(read, 'layers', { enumerable: true, get: () => layerMap || (layerMap = ${MEDIA}.layers([mediaKey], { kind: 'location', id: data.id }, ${MEDIA}.parent(data.prefix))) });`,
    `    ${B}.each(${B}.keys(extra), (field) => {`,
    `      const held = extra[field];`,
    `      ${B}.define(read, field, { enumerable: true, get: () => held, set: () => note(data.prefix + field) });`,
    `    });`,
    `    return ${B}.freeze(read);`,
    `  };`,
    // A lazy entry's every write goes through the built entry, whose setters report or apply it.
    `  const fields = ${JSON.stringify(LOCATION_FIELDS)};`,
    `  const noRows = () => [];`,
    `  const build = (key, data, unknown) => {`,
    `    const read = entry(unknown ? { ...data, key, prefix: (/^[A-Za-z_$][\\w$]*$/.test(key) ? 'locations.' + key : 'locations[' + JSON.stringify(key) + ']') + '.' } : data, {});`,
    `    return [read, noRows, [], (${FORWARD_SETTERS})(read, fields)];`,
    `  };`,
    `  const locations = entryMap(fields, spec.locations, spec.blank, build, { all: spec.all })[0];`,
    `  return [locations, entry(spec.here, { move })];`,
    `})(JSON.parse(${JSON.stringify(JSON.stringify(spec))}), ${MOVE_TURN}, ${LOCK_ENTRY}, ${LOOSE_NOTE}, entities, persona, ${ENTRY_MAP});`,
  ].join('\n');
};

/** JS source of the `opening` global, after the entity and location preludes: frozen, every field read-only, its
 *  `owner` the very entry `persona`, `entities` or `locations` holds. */
const openingPrelude = (opening: SandboxOpening | null, keyed: KeyedEntities, { locations }: SandboxPlaces): string => {
  if (!opening) return 'const opening = null;';
  const { owner, ...fields } = opening;
  const entityName = owner?.category === 'entity' && [...keyed.byName].find(([, entity]) => entity.id === owner.id)?.[0];
  const locationName = owner?.category === 'location' && namedLocations(locations).find(([, place]) => place.id === owner.id)?.[0];
  const ownerEntry = owner?.category === 'entity' && keyed.persona.id === owner.id ? 'persona'
    : entityName ? `entities[${JSON.stringify(entityName)}]`
      : locationName ? `locations[${JSON.stringify(locationName)}]` : 'null';
  const entry = { category: 'opening', ...fields };
  return `const opening = Object.freeze((${LOCK_FIELDS})(Object.assign(${JSON.stringify(entry)}, { owner: ${ownerEntry} }), `
    + `${JSON.stringify([...Object.keys(entry), 'owner'])}, 'opening.', ${LOOSE_NOTE}));`;
};

/** The world writes a run's dump holds, or the error of the first unknown name it named. */
function readWorldWrites(dump: string): { writes?: WorldWrites; maybeDiary?: string[]; unknownMemories?: string[]; media?: MediaWrite[] } | { error: string } {
  const parsed: unknown = JSON.parse(dump);
  if (!parsed || typeof parsed !== 'object') return {};
  const { location, minutes, advanced, weather, discover, memory, pins, namedWrites, diary, entities, memoryWrites, inventory, bodies, effects, media, unknown, maybe, unknownMemories } = parsed as {
    location: string | null; minutes: number; advanced: boolean; weather: WeatherKind | null; discover: DiscoverWrite[]; memory: string[]; pins: string[]; namedWrites: NamedWrite[];
    diary: DiaryWrite[]; entities: EntityCodeWrite[]; memoryWrites: MemoryWrite[]; inventory: InventoryOp[]; bodies: BodyWrite[]; effects: EffectCodeWrite[]; media: MediaWrite[];
    unknown: string[]; maybe: string[]; unknownMemories: string[];
  };
  if (unknown.length) return { error: unknown[0] };
  const writes: WorldWrites = {
    ...(location === null ? {} : { location }),
    ...(advanced ? { minutes } : {}),
    ...(weather === null ? {} : { weather }),
    ...(discover.length ? { discover } : {}),
    ...(memory.length ? { memory } : {}),
    ...(pins.length ? { pins } : {}),
    ...(namedWrites.length ? { namedWrites } : {}),
    ...(diary.length ? { diary } : {}),
    ...(entities.length ? { entities } : {}),
    ...(memoryWrites.length ? { memoryWrites } : {}),
    ...(inventory.length ? { inventory } : {}),
    ...(bodies.length ? { bodies } : {}),
    ...(effects.length ? { effects } : {}),
  };
  return {
    ...(Object.keys(writes).length ? { writes } : {}),
    ...(maybe.length ? { maybeDiary: maybe } : {}),
    ...(unknownMemories.length ? { unknownMemories } : {}),
    ...(media.length ? { media } : {}),
  };
}

/** `player.show` over `send`, which takes its checked request. A bad name or option fails the run (Q19). */
const SHOW_CALL = [
  `((send, stringify, isArray, media) => {`,
  `  const choice = (opts, key, allowed, fallback) => {`,
  `    const value = opts[key] === undefined ? fallback : opts[key];`,
  `    if (!allowed.includes(value)) media.fail('player.show ' + key + ' must be ' + allowed.map((one) => '"' + one + '"').join(', ') + ', not ' + stringify(value));`,
  `    return value;`,
  `  };`,
  `  return (name, opts) => {`,
  `    if (typeof name !== 'string') throw new TypeError('player.show needs an image name as text');`,
  `    if (opts !== undefined && (opts === null || typeof opts !== 'object' || isArray(opts))) throw new TypeError('player.show options must be an object');`,
  `    const set = opts || {};`,
  `    const mediaId = media.image(name);`,
  `    const size = choice(set, 'size', ${JSON.stringify(SHOW_SIZES)}, 'medium');`,
  `    send({ kind: 'show', name, mediaId, size, wrap: choice(set, 'wrap', ${JSON.stringify(SHOW_WRAPS)}, 'block') });`,
  `  };`,
  `})`,
].join('\n');

// The host function a During AI Output `player.show` reports to, with its request as JSON. It answers nothing.
const SHOW_HOOK = '__formamorphShow';

/** The `player` object of a During AI Output run: `show` reports at once, and every other call throws, since a
 *  sentence cannot wait on a dialog (Q5). */
const OUTPUT_PLAYER = [
  `const player = ((report, stringify, isArray, media) => {`,
  `  const refuse = (call) => () => { throw new Error('player.' + call + " can't run in ${FIXED_SCRIPT_TIMING_NAMES.output}"); };`,
  `  return Object.freeze({`,
  `    tell: refuse('tell'), toast: refuse('toast'),`,
  `    show: ${SHOW_CALL}((request) => { report(stringify(request)); }, stringify, isArray, media),`,
  `    confirm: refuse('confirm'), ask: refuse('ask'), input: refuse('input'),`,
  `  });`,
  `})(globalThis.${SHOW_HOOK}, JSON.stringify, Array.isArray, ${MEDIA});`,
  `delete globalThis.${SHOW_HOOK};`,
].join('\n');

// The host function a prompt calls with its request as JSON; it answers with the answer as JSON, or throws.
// The prelude takes it and deletes the global before user code runs.
const PROMPT_HOOK = '__formamorphPrompt';
// The host function a tell, toast or show reports to with its request as JSON, at every Timing; it answers nothing.
const NOTICE_HOOK = '__formamorphNotice';

/** The `player` prelude, after the media prelude. Each call checks its arguments in the VM and sends the host labels
 *  only: `ask` answers with option indexes, so a value never leaves the VM. A bad `show` fails the run (Q19).
 *  `oneWay` is the sync engine's, where a prompt throws. */
const playerPrelude = (oneWay: boolean): string => [
  `const player = ((prompt, notice, stringify, parse, isArray, media) => {`,
  `  const report = (request) => { notice(stringify(request)); };`,
  oneWay
    ? `  const call = (request) => { throw new Error('player.' + request.kind + ' needs the async engine'); };`
    : `  const call = (request) => parse(prompt(stringify(request)));`,
  `  const text = (name, what, value) => {`,
  `    if (typeof value !== 'string') throw new TypeError('player.' + name + ' needs ' + what + ' as text');`,
  `    return value;`,
  `  };`,
  `  const option = (item) => {`,
  `    if (typeof item === 'string') return { label: item, value: item };`,
  `    if (item !== null && typeof item === 'object' && typeof item.label === 'string' && 'value' in item) return { label: item.label, value: item.value };`,
  `    throw new TypeError('player.ask options must be text or { label, value }');`,
  `  };`,
  `  return Object.freeze({`,
  `    tell: (message) => { report({ kind: 'tell', text: text('tell', 'a message', message) }); },`,
  `    toast: (message) => { report({ kind: 'toast', text: text('toast', 'a message', message) }); },`,
  `    show: ${SHOW_CALL}(report, stringify, isArray, media),`,
  `    confirm: (question) => call({ kind: 'confirm', question: text('confirm', 'a question', question) }),`,
  `    ask: (question, options, settings) => {`,
  `      const list = isArray(options) ? options.map(option) : [];`,
  `      if (!list.length) throw new TypeError('player.ask needs at least one option');`,
  `      const multiple = !!(settings && settings.multiple);`,
  `      const picked = call({ kind: 'ask', question: text('ask', 'a question', question), options: list.map((o) => o.label), multiple });`,
  `      return multiple ? picked.map((at) => list[at].value) : picked === null ? null : list[picked].value;`,
  `    },`,
  `    input: (question, placeholder) => call({`,
  `      kind: 'input', question: text('input', 'a question', question),`,
  `      ...(placeholder === undefined ? {} : { placeholder: text('input', 'a placeholder', placeholder) }),`,
  `    }),`,
  `  });`,
  `})(globalThis.${PROMPT_HOOK}, globalThis.${NOTICE_HOOK}, JSON.stringify, JSON.parse, Array.isArray, ${MEDIA});`,
  `delete globalThis.${PROMPT_HOOK};`,
  `delete globalThis.${NOTICE_HOOK};`,
].join('\n');

/** One prelude group of a run's program. */
const seg = (name: string, ...sources: string[]): PreludeSegment => ({ name, source: sources.join('\n') });

/** What a dropped group leaves for the groups that always run: the writers the wrapper calls, and the world
 *  hooks `clock` takes. One line each. */
const DIET_STUBS: Readonly<Partial<Record<DroppableGroup, string>>> = {
  placeholders: `const ${PLACEHOLDER_WRITES} = () => undefined;`,
  traits: `const ${TRAIT_WRITES} = () => undefined;`,
  entities: `const ${ENTITY_WRITES} = () => undefined, ${ENTITY_STAT_WRITES} = () => undefined;`,
  dictionaries: `const ${DICTIONARY_WRITES} = () => undefined;`,
  world: `const [${MOVE_TURN}, discover, memories, ${ADVANCE_CLOCK}, ${ENTITY_WRITE}, ${WORLD_WRITES}] = [null, null, null, null, null, ${EMPTY_WORLD_WRITES}];`,
};

const EMPTY_PERSONA: SandboxEntity = { name: '', traits: [] };

const NO_HELD_SKILLS = () => ({});

/** The shape a world script's run marshals in place of a stat, for the blank entries a write may add. */
const NO_SELF_STAT: Stat = { id: '', name: '', type: 'number', description: '', min: 0, max: 0, value: 0, regen: 0, descriptors: [] };

/** Run a script's untrusted `code` in an isolated QuickJS (WASM) VM over the world `stats`, `self`, the turn
 *  inputs, the clock, `placeholders`, `traits`, `entities`, `persona`, `owner` and `dictionaries`. A number
 *  return or a `self.value` write sets the value; a `self.min`, `self.max` or `self.regen` write sets that
 *  bound; a write to any other stat, through `stats`, `owner.stats`, `entities[x].stats` or `persona.stats`,
 *  sets that stat's field the same way; a `traits.<name>.enabled` write switches that trait, and an
 *  `entities.<entity>.traits.<name>.enabled` write that entity's own; a failure discards every write. Of two
 *  placeholders, traits or entities sharing a name, the later one is the entry. */
export const executeStatCode = async (
  code: string,
  stats: Stat[],
  /** Null for a world or trait script: `self` is empty or the trait's entry, and a return value or a `self`
   *  write is ignored. */
  currentStat: Stat | null,
  {
    clock, readings, turn = NO_TURN, choicesWritable = false, worldOptions = [], optionValues, enabled, placeholders = [], traits = [], entities = [], persona = EMPTY_PERSONA, owner,
    dictionaries = [], resolveEntryValue, narration, selfTrait, switchedTrait, prompts = scriptPrompts, places = NO_PLACES, discovered = [], args,
    openCast = false, memories = [], notes = '', readOnly = false, items = [], itemEvent, bodies = [], randomSeed,
    currencies = [], money, media, weather, opening = null, effects = [], heldEffects = {}, selfEffect, skills = [], heldSkills = NO_HELD_SKILLS, skillUse, ownerIsPlayer = false,
  }: StatCodeRunOptions = {},
): Promise<StatCodeResult> => {
  // If code is empty, return null (use the manually set value)
  if (!code || code.trim() === '') {
    return { value: null, error: null };
  }

  try {
    const keyed = keyedEntities(entities, persona);
    const named = namedItems(items);
    const heldBy = itemHolders(named);
    const place: OwnerPlace = skillUse && ownerIsPlayer && !owner ? { kind: 'persona' } : ownerPlace(keyed, owner);
    const standing = standingOf(places, keyed);
    // Only a script that may wait on an answer takes the async engine (Q45, Q18). During AI Output's `player` is
    // the stub that throws (Q14); a read-only run has none.
    const playerRun = !narration && !readOnly && namesPlayer(code);
    const engine: SandboxEngine = playerRun && runsOnAsyncEngine(code) ? 'async' : 'sync';
    const oneWay = playerRun && engine === 'sync';
    const selfEffectSource = selfEffectPrelude(effects, selfEffect);
    const selfSkillSource = selfSkillPrelude(skills, keyed, skillUse, owner?.id);
    const present = [
      ...(playerRun ? ['player'] : []), ...(narration ? ['narration'] : []), ...(selfEffectSource.length ? ['selfEffect'] : []), ...(selfSkillSource.length ? ['selfSkill'] : []),
    ];
    const forced: DroppableGroup[] = itemEvent ? ['items'] : [];
    const ownerOnly = ownerOnlyReach(code, present, forced);
    const kept = ownerOnly?.kept ?? keptGroups(code, present, forced);
    // Owner-only reach maps only what the code reads: the owner's root, the top level, and the books when kept (Q8, Q9).
    const ownerEntity = place.kind === 'entity' ? keyed.byName.get(place.name) : place.kind === 'persona' ? persona : place.entity ?? undefined;
    const placeholderMap = ownerOnly
      ? flattenPlaceholderMap(ownerOnly.topPlaceholders ? placeholders : [], [
        ...(ownerOnly.ownerPlaceholders ? [ownerEntity?.placeholders] : []),
        ...(ownerOnly.kept.has('dictionaries') ? dictionaries.map((book) => book.placeholders) : []),
      ])
      : flattenPlaceholderMap(placeholders, [
        ...entities.map((entity) => entity.placeholders), persona.placeholders, owner?.placeholders,
        ...dictionaries.map((book) => book.placeholders), ...items.map((item) => item.placeholders),
      ]);
    const keeps = (group: DroppableGroup) => !kept || kept.has(group);
    // `self` is the current stat's own entry: in `owner.stats` for an entity's stat, else in `stats`. A stat
    // in neither, or one that loses its name, stands alone.
    const self = currentStat ?? NO_SELF_STAT;
    const ownIndex = currentStat ? owner?.stats?.stats.findIndex((stat) => stat.id === self.id) ?? -1 : -1;
    const worldIndex = !currentStat || ownIndex >= 0 ? -1 : stats.findIndex((stat) => stat.id === self.id);
    const selfName = self.name || '';
    // Only the stats a map can carry are marshaled: those the code can reach, and those named like `self`, which
    // decide whether `self` is the map's entry.
    const reach = statReach(code);
    const keptStats = reach ? stats.filter((stat) => (worldIndex >= 0 && (stat.name || '') === selfName) || reach(stat.name || '')) : stats;
    const keptOwnerStats = !owner?.stats ? [] : keepsOwnerStats(kept) ? owner.stats.stats
      : owner.stats.stats.filter((stat) => ownIndex >= 0 && (stat.name || '') === selfName);
    const statsData = marshalStats({ stats: keptStats, readings, enabled });
    const statCandidates = keyedStatEntries(statsData);
    const ownerStatsData = owner?.stats ? marshalStats({ ...owner.stats, stats: keptOwnerStats }) : [];
    const ownerStatCandidates = keyedStatEntries(ownerStatsData);
    // Each entity's keyed stat entries, marshaled once for the prelude and the reader.
    const entityStatEntries = new Map<SandboxEntity, StatEntry[]>();
    const statEntriesOf = (entity: SandboxEntity): StatEntry[] => {
      const known = entityStatEntries.get(entity);
      if (known) return known;
      const entries = keyedStatEntries(entity.stats ? marshalStats(entity.stats) : []);
      entityStatEntries.set(entity, entries);
      return entries;
    };
    const ownStats = owner?.stats?.stats ?? [];
    const selfData = ownIndex >= 0 ? ownerStatsData[keptOwnerStats.indexOf(ownStats[ownIndex])]
      : worldIndex >= 0 ? statsData[keptStats.indexOf(stats[worldIndex])]
        : marshalStat(self, readings?.[self.id], enabled?.[self.id] !== false);
    // The sandbox variable of the map `self` is an entry of.
    const selfMap = ownIndex >= 0 ? (ownerStatCandidates.includes(selfData) ? OWNER_STATS : null)
      : worldIndex >= 0 && statCandidates.includes(selfData) ? 'stats' : null;
    // A world script's `self` is an empty object; its slots read as undefined so nothing writes back.
    const selfRead = (field: string) => (currentStat ? `self.${field}` : 'undefined');
    const selfNameIn = (map: typeof OWNER_STATS | 'stats') => (selfMap === map ? selfData.name : null);
    // A trait script's `self` is its trait's entry; a world script's is an empty object.
    const selfTraitSource = selfTrait ? JSON.stringify(Object.values(traitData([selfTrait]))[0]) : '{}';
    const blankStat = blankStatEntry(selfData);
    // The entries each map carries, which its write reader reads against.
    const keyedStats = reach ? statCandidates.filter((entry) => entry.name === selfNameIn('stats') || reach(entry.name)) : statCandidates;
    const keyedOwnerStats = keepsOwnerStats(kept) ? ownerStatCandidates : ownerStatCandidates.filter((entry) => entry.name === selfNameIn(OWNER_STATS));
    const statOwnerOf = (entity: SandboxEntity | undefined): StatOwnerEntry | undefined =>
      entity && { ...(entity.id !== undefined && { id: entity.id }), entries: statEntriesOf(entity) };
    const reads = hostReads();
    const readsOf = (group: DroppableGroup): HostReads => (keeps(group) ? reads : droppedReads());
    // Set when the player closed a prompt. The call throws in the VM, but a script may catch it, so the run
    // reads this and fails as canceled whatever the program then did (Q15).
    let canceled = false;
    const slim = (entries: readonly StatWriteEntry[]): StatWriteEntry[] => entries.map(({ id, name, value, enabled }) => ({ id, name, value, enabled }));
    // A dropped group's hook stays out, as its prelude would have deleted it.
    const state: Record<string, ShippedState> = {
      ...(keeps('placeholders') && {
        [ROLL_HOOK]: { rule: 'roll', state: { draws: JSON.stringify(placeholderMap.nodes.map((node): RollDraw | null => node.entry?.draw ?? null)) } },
      }),
      ...(keeps('currencies') && {
        [MONEY_HOOK]: {
          rule: 'money',
          state: {
            ...(money && { money }), readOnly,
            own: {
              stats: slim(keyedStats), ownerStats: slim(keyedOwnerStats), ownerId: owner?.id ?? null, selfStatId: currentStat?.id ?? null,
              entities: [['', keyed.persona] as const, ...keyed.byName].flatMap(([key, entity]) => {
                const entry = statOwnerOf(entity);
                return entry ? [[key, { ...entry, entries: slim(entry.entries) }] as const] : [];
              }),
            },
          },
        },
      }),
    };
    const notify: Record<string, (message: string) => void> = {
      // A During AI Output show waits on nothing, so the sync engine hands it to the host and runs on.
      ...(narration && { [SHOW_HOOK]: (request) => { void prompts.prompt(JSON.parse(request) as ScriptPromptRequest); } }),
      ...(playerRun && {
        [NOTICE_HOOK]: (request) => { void Promise.resolve(prompts.prompt(JSON.parse(request) as ScriptPromptRequest)).catch(() => undefined); },
      }),
    };
    const roundTrips: Record<string, (request: string) => Promise<SandboxAnswer>> = engine === 'sync' ? {} : {
      [PROMPT_HOOK]: async (text) => {
        // The prelude built the request from checked arguments, so it is one of the kinds.
        const request = JSON.parse(text) as ScriptPromptRequest;
        const waited = import.meta.env.DEV ? sliceRecorder.waitCall() : undefined;
        try {
          const answer: unknown = await prompts.prompt(request);
          return JSON.stringify(answer ?? null);
        } catch (error) {
          if (isPromptCanceled(error)) canceled = true;
          return { error: { name: 'Error', message: error instanceof Error ? error.message : String(error) } };
        } finally {
          waited?.();
        }
      },
    };

    // The stat data rides in as JSON literals (JSON is valid JS expression syntax); console.log and the hooks
    // in `hooks` are the only functions from outside the VM. The user code runs as a function body so `return` works, with
    // the readers' names shadowed as its parameters; the program's completion value pairs what it returned
    // with what `self`'s writable fields hold afterwards, then what it did to `placeholders`, `traits` and
    // the entities' traits.
    const segments = [
      seg('head', reseedRandom(randomSeed ?? [...crypto.getRandomValues(new Uint32Array(4))]), `const ${STRINGIFY} = JSON.stringify;`),
      seg('builtins', BUILT_INS_PRELUDE),
      seg('hostRead', HOST_READ_PRELUDE),
      seg('entryMap', ENTRY_MAP_PRELUDE),
      seg('stats',
        `const ${SELF_ASSIGNED} = [];`,
        statsPrelude({
          root: 'stats', reader: STAT_WRITES, entries: keyedStats, blank: blankStat, selfName: selfNameIn('stats'),
        }),
        statsPrelude({
          root: OWNER_STATS, reader: OWNER_STAT_WRITES, entries: keyedOwnerStats, blank: blankStat, selfName: selfNameIn(OWNER_STATS),
        }),
        `const ${LOOSE_WRITES} = [];`,
        `const ${LOOSE_NOTE} = (path) => (${ADD_ONCE})(${LOOSE_WRITES}, path);`,
        `const self = ${!currentStat ? selfTraitSource : selfMap ? `${selfMap}[${JSON.stringify(selfData.name)}]` : JSON.stringify(selfData)};`,
        ...(selfMap || !currentStat ? [] : [`(${LOCK_STAT})(self, ${SELF_ASSIGNED}, (path) => ${LOOSE_NOTE}('self.' + path));`]),
        ...(!currentStat && selfTrait ? [`Object.freeze((${LOCK_FIELDS})(self, Object.keys(self), 'self.', ${LOOSE_NOTE}));`] : [])),
      seg('world', worldPrelude(places, diaryCast(entities, persona, discovered), openCast, memories, readsOf('world'), bodies)),
      seg('media', mediaPrelude(media, readsOf('media'), weather, readsLayers(code))),
      seg('clock',
      `const clock = ((lock, advance) => {`,
      `  const clock = ${JSON.stringify(clockObject(clock))};`,
      `  Object.freeze(lock(clock.previous, ['day', 'daypart', 'hour', 'minute'], 'clock.previous.', ${LOOSE_NOTE}));`,
      `  lock(clock, Object.keys(clock), 'clock.', ${LOOSE_NOTE});`,
      `  Object.defineProperty(clock, 'advance', { value: advance, enumerable: true });`,
      `  return Object.freeze(clock);`,
      `})(${LOCK_FIELDS}, ${ADVANCE_CLOCK});`,
      // `choices` is a plain array at every timing: the run end reads it back, and a change is the write (Q12).
      `const turn = ((entry, choices) => Object.freeze(Object.defineProperty(entry, 'choices', {`,
      `  enumerable: true, get: () => choices, set: (next) => { choices = next; },`,
      `})))((${LOCK_FIELDS})(${JSON.stringify({ action: turn.action, number: turn.number, narration: turn.narration })}, ['action', 'number', 'narration'], 'turn.', ${LOOSE_NOTE}),`,
      `  ${JSON.stringify(turn.choices)});`,
      // A plain object: the run end reads it back, and each changed value is a write.
      `const ${OPTIONS_GLOBAL} = ${JSON.stringify(optionsCodeMap(worldOptions, optionValues))};`,
      `const ${CHOICES_AT_END} = ((isArray, stringify) => (list) => {`,
      `  if (!isArray(list)) return null;`,
      `  const out = [];`,
      `  for (let i = 0; i < list.length; i += 1) out[i] = typeof list[i] === 'string' ? list[i] : null;`,
      `  return stringify(out);`,
      `})(Array.isArray, JSON.stringify);`),
      ...(narration ? [seg('narration',
        // `sent` and `buffered` freeze, so code can neither swap nor grow them.
        `const narration = Object.seal((${LOCK_FIELDS})(((entry) => (Object.freeze(entry.sent), Object.freeze(entry.buffered), entry))(`,
        `  ${JSON.stringify({ sentence: narration.sentence, full: narration.full, index: narration.index, sent: narration.sent, buffered: narration.buffered })}),`,
        `  ['full', 'index', 'sent', 'buffered'], 'narration.', ${LOOSE_NOTE}));`,
        OUTPUT_PLAYER)] : []),
      ...(switchedTrait ? [seg('trait',
        `const trait = ((entry) => Object.freeze((${LOCK_FIELDS})(entry, Object.keys(entry), 'trait.', ${LOOSE_NOTE})))(`,
        `  ${JSON.stringify({ ...Object.values(traitData([switchedTrait]))[0], owner: switchedTrait.owner })});`)] : []),
      ...(playerRun ? [seg('player', playerPrelude(oneWay))] : []),
      // A JSON string parsed in the VM, so a `__proto__` argument stays a plain key.
      // An item run's `args` comes with its event, and a Skill run's with its use.
      ...(itemEvent || skillUse ? [] : [seg('args', `const args = Object.freeze(JSON.parse(${JSON.stringify(JSON.stringify(args ?? {}))}));`)]),
      seg('placeholders', placeholdersPrelude(placeholderMap, readsOf('placeholders'))),
      seg('traits', trackedMapPrelude({ ...TRAIT_MAP, root: 'traits', reader: TRAIT_WRITES, data: traitData(traits) })),
      seg('entities', entitiesPrelude(
        keyed, placeholderMap, blankStat, place, statEntriesOf, standing, readsOf('entities'), bodies, instanceRowsOf(media, places), heldBy, !!ownerOnly,
      )),
      seg('locations', locationsPrelude(places, standing, readsOf('locations'), heldBy)),
      seg('opening', openingPrelude(opening, keyed, places)),
      seg('dictionaries', dictionariesPrelude(dictionaries, placeholderMap, readsOf('dictionaries'), resolveEntryValue)),
      seg('items', itemsPrelude(items, named, keyed, places, placeholderMap, itemEvent, readsOf('items'))),
      seg('currencies', currenciesPrelude(
        currencies, keyed, readOnly,
        `${STAT_WRITES}(), ${OWNER_STAT_WRITES}(), ${ENTITY_STAT_WRITES}(), ${currentStat ? `${SELF_ASSIGNED}.includes('value') ? self.value : null` : 'null'}`,
        readsOf('currencies'),
      )),
      seg('effects', effectsPrelude(effects, heldEffects, keyed, readsOf('effects'), ownerIsPlayer)),
      seg('skills', skillsPrelude(skills, heldSkills, readsOf('skills'))),
      ...(selfEffectSource.length ? [seg('selfEffect', ...selfEffectSource)] : []),
      ...(selfSkillSource.length ? [seg('selfSkill', ...selfSkillSource)] : []),
      // An accessor, so `notes = x` drops and lists the write as a locked field does.
      seg('notes', `Object.defineProperty(globalThis, 'notes', { enumerable: true, get: () => ${JSON.stringify(notes)}, set: () => ${LOOSE_NOTE}('notes') });`,
        ...(readOnly ? [`const ${READ_ONLY_VIEW_OF} = (${READ_ONLY_VIEW})(${LOOSE_NOTE});`] : [])),
      seg('wrapper', `[(function(${PLACEHOLDER_WRITES}, ${TRAIT_WRITES}, ${ENTITY_WRITES}, ${STAT_WRITES}, ${LOOSE_WRITES}, ${LOOSE_NOTE}, ${DICTIONARY_WRITES}, ${OWNER_VIEW}, ${OWNER_STATS}, ${OWNER_STAT_WRITES}, ${ENTITY_STAT_WRITES}, ${HOST_READ}, ${OWNER_RESERVE}, ${ENTRY_MAP}, ${BUILT_INS}) {`,
      readOnly ? readOnlyCode(code, kept) : code,
      `})(), ${selfRead('value')}, ${CODE_BOUND_FIELDS.map(selfRead).join(', ')}, ${PLACEHOLDER_WRITES}(), ${TRAIT_WRITES}(), ${ENTITY_WRITES}(),`,
      `  ${STAT_WRITES}(), ${DICTIONARY_WRITES}(), ${STRINGIFY}(${SELF_ASSIGNED}), ${OWNER_STAT_WRITES}(), ${STRINGIFY}(${LOOSE_WRITES}),`,
      `  ${ENTITY_STAT_WRITES}(), ${narration ? 'narration.sentence' : 'undefined'}, ${STRINGIFY}(${WORLD_WRITES}), ${selfRead('hidden')},`,
      `  ${CHOICES_AT_END}(turn.choices), ${STRINGIFY}(${OPTIONS_GLOBAL})];`),
    ];
    const program = dietProgram(segments, kept, DIET_STUBS);

    if (import.meta.env.DEV) sliceRecorder.program(program.length);
    const hooks: SandboxHooks = { state, data: { [HOST_READ_HOOK]: reads.ship() }, notify, roundTrips };
    const { completion, consoleOutput, timedOut, settled: hookStates } = await runInSandbox({ program, engine, hooks });
    if (canceled) return { value: null, error: 'The player closed the prompt', kind: 'canceled' };
    if (!completion.ok) {
      const dumped = completion.error as { name?: string; message?: string; stack?: string } | string;
      const err = typeof dumped === 'object' && dumped !== null ? dumped : { message: String(dumped) };
      // The interrupt handler surfaces as an "interrupted" InternalError — report it as the timeout.
      if (timedOut || (err.name === 'InternalError' && /interrupted/i.test(err.message || ''))) {
        return { value: null, error: 'Execution timed out', kind: 'timeout' };
      }
      return {
        value: null,
        error: `Error: ${err.message}\nStack: ${err.stack || 'No stack trace available'}`,
        kind: 'throw'
      };
    }

    // Each slot keeps its typeof: a JSON dump would turn `undefined` and `NaN` into `null` and erase the difference.
    const completed = completion.value.type === 'object' ? completion.value.items ?? [] : [];
    const slotAt = (index: number): SandboxValue => completed[index] ?? { type: 'undefined' };
    const readSlot = (index: number): { type: string; number: number; text: string; flag: boolean } => {
      const slot = slotAt(index);
      return {
        type: slot.type, number: slot.type === 'number' ? slot.number : NaN, text: slot.type === 'string' ? slot.text : '',
        flag: slot.type === 'boolean' && slot.flag,
      };
    };
    const returned = readSlot(0);
    const written = readSlot(1);
    const replyOf = (): string | null => {
      const slot = slotAt(0);
      if (slot.type === 'string') return slot.text;
      const value: unknown = slot.type === 'undefined' ? undefined : slot.type === 'number' ? slot.number : slot.type === 'boolean' ? slot.flag : slot.dump;
      return value === undefined || value === null ? null : JSON.stringify(value) ?? null;
    };
    const boundSlots = CODE_BOUND_FIELDS.map((field, i) => [field, readSlot(2 + i)] as const);
    const readDump = (index: number): string => {
      const slot = slotAt(index);
      return slot.type === 'string' ? slot.text : '[]';
    };
    const writesDump = readDump(2 + CODE_BOUND_FIELDS.length);
    const traitsDump = readDump(3 + CODE_BOUND_FIELDS.length);
    const entitiesDump = readDump(4 + CODE_BOUND_FIELDS.length);
    const statsDump = readDump(5 + CODE_BOUND_FIELDS.length);
    const dictionariesDump = readDump(6 + CODE_BOUND_FIELDS.length);
    const selfAssigned: unknown = JSON.parse(readDump(7 + CODE_BOUND_FIELDS.length));
    const ownerStatsDump = readDump(8 + CODE_BOUND_FIELDS.length);
    const loose: unknown = JSON.parse(readDump(9 + CODE_BOUND_FIELDS.length));
    const entityStatsDump = readDump(10 + CODE_BOUND_FIELDS.length);
    const assignedSentence = readSlot(11 + CODE_BOUND_FIELDS.length);
    const worldWrites = readWorldWrites(readDump(12 + CODE_BOUND_FIELDS.length));
    const selfHidden = readSlot(13 + CODE_BOUND_FIELDS.length);
    const choicesDump = readSlot(14 + CODE_BOUND_FIELDS.length);
    const optionsDump = readDump(15 + CODE_BOUND_FIELDS.length);

    if (consoleOutput.trim()) {
      console.log('Console output:', consoleOutput);
    }

    // During AI Output, a returned string is the sentence.
    const returnsSentence = !!narration && returned.type === 'string';
    if (narration && assignedSentence.type !== 'string') return failure('narration.sentence must be a string', 'bad-write');
    const sentence = narration && (returnsSentence ? returned.text : assignedSentence.text);
    if ('error' in worldWrites) return failure(worldWrites.error, 'throw');
    const endChoices = choicesAtEnd(turn.choices, choicesDump.type === 'string' ? choicesDump.text : null);
    let choices: string[] | undefined;
    if (endChoices.changed && choicesWritable) {
      if (!isTextList(endChoices.end)) return failure('turn.choices must be a list of text with no blank item', 'bad-write');
      choices = endChoices.end;
    }
    if (currentStat && !returnsSentence && returned.type !== 'number' && returned.type !== 'undefined') {
      return nonNumberFailure('Code must return a number or nothing');
    }
    if (currentStat && !returnsSentence && returned.type === 'undefined' && written.type !== 'number') {
      return nonNumberFailure('self.value must be a number');
    }
    // A bound the code assigned is a write, changed or not; one it left alone keeps the pipeline's result.
    const wroteSelf = (field: string) => !!currentStat && Array.isArray(selfAssigned) && selfAssigned.includes(field);
    const bounds: CodeBounds = {};
    for (const [field, slot] of currentStat ? boundSlots : []) {
      if (!wroteSelf(field) && slot.type === 'number' && Object.is(slot.number, selfData[field])) continue;
      if (!Number.isFinite(slot.number)) return nonNumberFailure(`self.${field} must be a finite number`);
      bounds[field] = slot.number;
    }
    // `hidden` is a write whenever it was assigned, as a bound is.
    if (wroteSelf('hidden') && selfHidden.type !== 'boolean') return failure('self.hidden must be true or false', 'bad-write');
    const hidden = wroteSelf('hidden') ? { hidden: selfHidden.flag } : {};
    const statWrites = readStatWrites(JSON.parse(statsDump), keyedStats, 'stats');
    if ('error' in statWrites) return failure(statWrites.error, statWrites.kind);
    const ownerStatWrites = readStatWrites(JSON.parse(ownerStatsDump), keyedOwnerStats, 'owner.stats');
    if ('error' in ownerStatWrites) return failure(ownerStatWrites.error, ownerStatWrites.kind);
    const entityStatWrites = readEntityStatWrites(entityStatsDump, (key) => statOwnerOf(key ? keyed.byName.get(key) : keyed.persona));
    if ('error' in entityStatWrites) return failure(entityStatWrites.error, entityStatWrites.kind);
    const codeRows: OwnerStatWrites[] = [
      ...(owner && ownerStatWrites.writes.length ? [{ ownerId: owner.id ?? '', writes: ownerStatWrites.writes }] : []),
      ...entityStatWrites.owners,
    ];
    // A payment lands after the code's own writes and adds its net change to the value code wrote to the same stat.
    const paid = hookStates[MONEY_HOOK] as MoneySettled | undefined;
    const codeValue = (ownerId: string | null, id: string) => (ownerId === null ? statWrites.writes : codeRows.filter((row) => row.ownerId === ownerId).flatMap((row) => row.writes))
      .findLast((write) => write.id === id && write.value !== undefined)?.value;
    const paidWrite = ({ ownerId, write, delta, min, max }: NonNullable<typeof paid>['stats'][number]): StatWrite => {
      const written = codeValue(ownerId, write.id);
      return written === undefined ? write : { ...write, value: clamp(written, min, max) + delta };
    };
    const paidRows = (paid?.stats ?? []).filter(({ ownerId }) => ownerId !== null)
      .map((row): OwnerStatWrites => ({ ownerId: row.ownerId ?? '', writes: [paidWrite(row)] }));
    const paidGlobal = (paid?.stats ?? []).flatMap((row) => (row.ownerId === null ? [paidWrite(row)] : []));
    const ownerRows: OwnerStatWrites[] = [...codeRows, ...paidRows];
    const globalWrites = [...statWrites.writes, ...paidGlobal];
    const inventoryWrites = paid?.ops.length
      ? { ...worldWrites.writes, inventory: [...worldWrites.writes?.inventory ?? [], ...paid.ops] } : worldWrites.writes;
    const placeholderWrites = readPlaceholderWrites(writesDump, placeholderMap.nodes);
    if ('error' in placeholderWrites) return failure(placeholderWrites.error, 'bad-write');
    const traitWrites = readTraitWrites(JSON.parse(traitsDump), traits, 'traits');
    if ('error' in traitWrites) return failure(traitWrites.error, 'bad-write');
    const entityWrites = readEntityWrites(entitiesDump, keyed, place);
    if ('error' in entityWrites) return failure(entityWrites.error, 'bad-write');
    const loreWrites = readDictionaryWrites(dictionariesDump, dictionaries);
    if ('error' in loreWrites) return failure(loreWrites.error, 'bad-write');
    const optionWrites = readOptionWrites(optionsDump, worldOptions, optionValues, !readOnly);
    if ('error' in optionWrites) return failure(optionWrites.error, 'bad-write');
    const unknownStatWrites = [...statWrites.unknown, ...ownerStatWrites.unknown, ...entityStatWrites.unknown];
    const disabledStatWrites = [...statWrites.disabled, ...ownerStatWrites.disabled, ...entityStatWrites.disabled];
    const readOnlyWrites = [
      ...statWrites.readOnly,
      ...ownerStatWrites.readOnly,
      ...entityStatWrites.readOnly,
      ...(Array.isArray(loose) ? loose : []).filter((path): path is string => typeof path === 'string'),
      ...placeholderWrites.readOnly,
      ...traitWrites.readOnly,
      ...entityWrites.readOnly,
      ...loreWrites.readOnly,
      ...optionWrites.readOnly,
      ...(endChoices.changed && !choicesWritable ? ['turn.choices'] : []),
    ];

    const settled = (value: number | null): StatCodeResult => ({
      value,
      error: null,
      ...(Object.keys(bounds).length ? { bounds } : {}),
      ...hidden,
      ...(globalWrites.length ? { statWrites: globalWrites } : {}),
      ...(ownerRows.length ? { ownerStatWrites: ownerRows } : {}),
      ...(unknownStatWrites.length ? { unknownStatWrites } : {}),
      ...(disabledStatWrites.length ? { disabledStatWrites } : {}),
      ...(placeholderWrites.writes.length ? { placeholders: placeholderWrites.writes } : {}),
      ...(placeholderWrites.unknown.length ? { unknownPlaceholders: placeholderWrites.unknown } : {}),
      ...(placeholderWrites.unknownOwned.length ? { unknownOwnerPlaceholders: placeholderWrites.unknownOwned } : {}),
      ...(traitWrites.writes.length ? { traits: traitWrites.writes } : {}),
      ...(traitWrites.unknown.length ? { unknownTraits: traitWrites.unknown } : {}),
      ...(traitWrites.acquired.length ? { acquiredWrites: traitWrites.acquired } : {}),
      ...(entityWrites.writes.length ? { entities: entityWrites.writes } : {}),
      ...(entityWrites.unknown.length ? { unknownEntities: entityWrites.unknown } : {}),
      ...(loreWrites.writes.length ? { lore: loreWrites.writes } : {}),
      ...(loreWrites.unknown.length ? { unknownLore: loreWrites.unknown } : {}),
      ...(readOnlyWrites.length ? { readOnlyWrites } : {}),
      ...(choices ? { choices } : {}),
      ...(optionWrites.writes.length ? { optionWrites: optionWrites.writes } : {}),
      ...(optionWrites.unknown.length ? { unknownOptions: optionWrites.unknown } : {}),
      ...(sentence === undefined ? {} : { sentence }),
      ...(inventoryWrites ? { worldWrites: inventoryWrites } : {}),
      ...(paid?.payments.length ? { payments: paid.payments } : {}),
      ...(worldWrites.maybeDiary ? { maybeDiary: worldWrites.maybeDiary } : {}),
      ...(worldWrites.unknownMemories ? { unknownMemories: worldWrites.unknownMemories } : {}),
      ...(worldWrites.media ? { mediaWrites: worldWrites.media } : {}),
      ...(args ? { reply: replyOf() } : {}),
    });
    if (!currentStat || returnsSentence) return settled(null);
    if (returned.type === 'number') return settled(returned.number);
    return settled(Object.is(written.number, selfData.value) ? null : written.number);
  } catch (error) {
    // A failed sandbox is no Script's error: it stops the whole landing.
    if (isSandboxFailed(error)) throw error;
    console.error('Error in executeStatCode:', error);

    // Provide more detailed error information
    return {
      value: null,
      error: `Error: ${(error as Error).message}\nStack: ${(error as Error).stack || 'No stack trace available'}`,
      kind: 'throw'
    };
  }
};
