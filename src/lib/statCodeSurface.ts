/**
 * What stat code can actually reach: the names the QuickJS sandbox injects, the fields a marshalled stat
 * carries, and the built-ins the VM already has. `STAT_CODE_SURFACE` gathers them into the one list the
 * editor, completions, diagnostics and help text read, so none of them can drift apart.
 *
 * This module *describes* the sandbox; it never widens it. Adding a name here does not expose it — the
 * exposure lives in `statCodeExecutor`, and a name added here that the executor doesn't inject would be
 * caught by the drift guard beside this file.
 */

import { i18n } from '@/i18n/instance';
import {
  DELTA_SOURCES, DICTIONARY_ENTRY_WRITABLE_FIELDS, DICTIONARY_WRITABLE_FIELD, PLACEHOLDER_WRITABLE_FIELD, SELF_WRITABLE_FIELDS, TRAIT_WRITABLE_FIELD, type DeltaSource,
} from '@/lib/statCodeExecutor';
import { nearestName, readOnlyEntries, surfaceKnownNames, withAccess, type CodeSurface, type SurfaceEntry } from '@/lib/codeSurface';
import { STAT_CODE_GUIDE_LINKS } from '@/lib/codeGuideLinks';
import type { PlaceholderKindNoun } from '@/lib/placeholders';
import type { ItemScriptTiming, ScriptTiming } from '@/types';
import { isEffectTiming, isItemTiming } from '@/lib/scripts';
import { ITEM_ARGS_FIELDS, type ItemArgsField } from '@/lib/triggerArgs';

/** An object's members as its completion detail: `{ a, b }`. */
const shapeOf = (entries: readonly SurfaceEntry[]) => `{ ${entries.map((entry) => entry.name).join(', ')} }`;

/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- script API member names, JavaScript names and access ids; help text is in the catalog */
/** The fields on `clock.previous`: the story clock at the start of the turn. Read-only. */
export const CLOCK_PREVIOUS_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'day', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.clockPrevious.day.info); } },
  { name: 'daypart', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.clockPrevious.daypart.info); } },
  { name: 'hour', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.clockPrevious.hour.info); } },
  { name: 'minute', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.clockPrevious.minute.info); } },
]);

/** The members of `clock`: the story clock at the end of the turn, then `previous` for its start. Read-only. */
export const CLOCK_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'day', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.clock.day.info); } },
  { name: 'daypart', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.clock.daypart.info); } },
  { name: 'hour', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.clock.hour.info); } },
  { name: 'minute', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.clock.minute.info); } },
  { name: 'deltaHours', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.clock.deltaHours.info); } },
  { name: 'elapsedHours', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.clock.elapsedHours.info); } },
  { name: 'previous', detail: shapeOf(CLOCK_PREVIOUS_FIELDS), get info() { return i18n.t(($) => $.game.statCodeSurface.clock.previous.info); } },
  { name: 'advance', detail: '(minutes) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.clock.advance.info); } },
]);

/** The members of `turn`: the player's action and the turn number. Read-only. */
export const TURN_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'action', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.turn.action.info); } },
  { name: 'number', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.turn.number.info); } },
  { name: 'narration', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.turn.narration.info); } },
  { name: 'choices', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.turn.choices.info); } },
]);

/** The members of `opening`: the opening that started the playthrough. Read-only. */
export const OPENING_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.category.info); } },
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.id.info); } },
  { name: 'name', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.name.info); } },
  { name: 'owner', detail: 'object | null', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.owner.info); } },
  { name: 'kind', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.kind.info); } },
  { name: 'self', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.self.info); } },
  { name: 'time', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.time.info); } },
  { name: 'weather', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.weather.info); } },
  { name: 'text', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.opening.text.info); } },
]);

/** `turn`'s members in an After the AI script, where `choices` takes a write (Q21). */
export const AFTER_TURN_MEMBERS: readonly SurfaceEntry[] = withAccess(TURN_MEMBERS, ['choices'], 'writable');


/** The members of one entry in `locations`. Only `image` and `ambience` take a write. */
export const LOCATION_ENTRY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.name.info); } },
  { name: 'description', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.description.info); } },
  { name: 'summary', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.summary.info); } },
  { name: 'starting', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.starting.info); } },
  { name: 'present', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.present.info); } },
  { name: 'parent', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.parent.info); } },
  { name: 'children', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.children.info); } },
  { name: 'exits', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.exits.info); } },
  { name: 'items', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.locationEntry.items.info); } },
  { name: 'image', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.locationImage); } },
  { name: 'ambience', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.locationAmbience); } },
  { name: 'layers', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.layers); } },
], ['image', 'ambience'], 'writable');

/** The members of one entry in a location's `exits`. */
export const LOCATION_EXIT_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationExit.name.info); } },
  { name: 'hint', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationExit.hint.info); } },
  { name: 'distance', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.locationExit.distance.info); } },
  { name: 'oneWay', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.locationExit.oneWay.info); } },
]);

/** The members of `location`: the fields of a `locations` entry for the turn's location, and the move. */
export const LOCATION_MEMBERS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.location.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.location.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.location.name.info); } },
  { name: 'description', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.location.description.info); } },
  { name: 'summary', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.location.summary.info); } },
  { name: 'starting', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.location.starting.info); } },
  { name: 'present', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.location.present.info); } },
  { name: 'parent', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.location.parent.info); } },
  { name: 'children', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.location.children.info); } },
  { name: 'exits', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.location.exits.info); } },
  { name: 'items', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.location.items.info); } },
  { name: 'image', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.locationImage); } },
  { name: 'ambience', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.locationAmbience); } },
  { name: 'layers', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.layers); } },
  { name: 'move', detail: '(nameOrId) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.location.move.info); } },
], ['image', 'ambience'], 'writable');

/** The members of `world`. */
export const WORLD_MEMBERS: readonly SurfaceEntry[] = withAccess([
  { name: 'music', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.world.music.info); } },
  { name: 'weather', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.world.weather.info); } },
], ['music', 'weather'], 'writable');

/** The verbs on `memories`: a line appended to this turn, and a pinned line, named or not. */
export const MEMORY_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'append', detail: '(line) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.memories.append.info); } },
  { name: 'pin', detail: '(nameOrLine, line?) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.memories.pin.info); } },
]);

/** The members of one entry in `memories`: its read-only fields, then the Memory Manager's verbs. */
export const MEMORY_ENTRY_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.category.info); } },
  { name: 'turn', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.turn.info); } },
  { name: 'timestamp', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.timestamp.info); } },
  { name: 'day', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.day.info); } },
  { name: 'daypart', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.daypart.info); } },
  { name: 'text', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.text.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.name.info); } },
  { name: 'custom', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.custom.info); } },
  { name: 'kept', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.kept.info); } },
  { name: 'inContext', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.inContext.info); } },
  { name: 'pinned', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.pinned.info); } },
  { name: 'forgotten', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.forgotten.info); } },
  { name: 'pin', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.pin.info); } },
  { name: 'forget', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.forget.info); } },
  { name: 'edit', detail: '(text) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.edit.info); } },
  { name: 'remove', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.memoryEntry.remove.info); } },
]);

/** The fields of the clock object that `path` names, or null when `path` is no clock object. */
export function clockFieldsAt(path: string): readonly SurfaceEntry[] | null {
  if (path === 'clock') return CLOCK_MEMBERS;
  return path === 'clock.previous' ? CLOCK_PREVIOUS_FIELDS : null;
}

/** Every name the sandbox injects into the program, in the order an author meets them. */
export const SANDBOX_GLOBALS: readonly SurfaceEntry[] = [
  { name: 'self', detail: 'Stat', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.self.info); } },
  { name: 'owner', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.owner.info); } },
  { name: 'stats', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.stats.info); } },
  { name: 'clock', detail: shapeOf(CLOCK_MEMBERS), get info() { return i18n.t(($) => $.game.statCodeSurface.globals.clock.info); }, access: 'readOnly' },
  { name: 'turn', detail: shapeOf(TURN_MEMBERS), get info() { return i18n.t(($) => $.game.statCodeSurface.globals.turn.info); }, access: 'readOnly' },
  {
    name: 'opening', detail: `${shapeOf(OPENING_MEMBERS)} | null`, access: 'readOnly',
    get info() { return i18n.t(($) => $.game.statCodeSurface.globals.opening.info); },
  },
  { name: 'locations', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.locations.info); } },
  { name: 'location', detail: shapeOf(LOCATION_MEMBERS), get info() { return i18n.t(($) => $.game.statCodeSurface.globals.location.info); }, access: 'readOnly' },
  { name: 'discover', detail: '(name, description?) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.discover.info); } },
  {
    name: 'memories', detail: 'array', access: 'readOnly',
    get info() { return i18n.t(($) => $.game.statCodeSurface.globals.memories.info); },
  },
  { name: 'notes', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.notes.info); }, access: 'readOnly' },
  { name: 'placeholders', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.placeholders.info); } },
  { name: 'traits', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.traits.info); } },
  { name: 'entities', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.entities.info); } },
  { name: 'persona', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.persona.info); } },
  { name: 'dictionaries', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.dictionaries.info); } },
  { name: 'items', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.items.info); } },
  { name: 'currencies', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.currencies.info); } },
  { name: 'effects', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.effects.info); } },
  { name: 'skills', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.skills.info); } },
  {
    name: 'options', detail: 'object',
    get info() { return i18n.t(($) => $.game.statCodeSurface.globals.options.info); },
  },
  { name: 'world', detail: shapeOf(WORLD_MEMBERS), get info() { return i18n.t(($) => $.game.statCodeSurface.globals.world.info); }, access: 'readOnly' },
  { name: 'console', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.console.info); } },
];

/** The fields on every member of `delta`. */
export const DELTA_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'value', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.deltaFields.value.info); } },
  { name: 'min', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.deltaFields.min.info); } },
  { name: 'max', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.deltaFields.max.info); } },
  { name: 'regen', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.deltaFields.regen.info); } },
]);

/** What each change source means. Keyed off the executor's own list, as the clock is. */
const DELTA_SOURCE_INFO: Record<DeltaSource, SurfaceEntry> = {
  ai: { name: 'ai', detail: shapeOf(DELTA_FIELDS), get info() { return i18n.t(($) => $.game.statCodeSurface.delta.ai.info); } },
  regen: { name: 'regen', detail: shapeOf(DELTA_FIELDS), get info() { return i18n.t(($) => $.game.statCodeSurface.delta.regen.info); } },
};

/** The members of a stat's `delta`: one per change source, then their sum and what applied. */
export const DELTA_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  ...DELTA_SOURCES.map((source) => DELTA_SOURCE_INFO[source]),
  { name: 'total', detail: shapeOf(DELTA_FIELDS), get info() { return i18n.t(($) => $.game.statCodeSurface.delta.total.info); } },
  { name: 'actual', detail: shapeOf(DELTA_FIELDS), get info() { return i18n.t(($) => $.game.statCodeSurface.delta.actual.info); } },
]);

/** The fields on a stat object inside `stats`, `self` included. Anything else is `undefined`. */
export const STAT_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.name.info); } },
  { name: 'type', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.type.info); } },
  { name: 'description', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.description.info); } },
  { name: 'enabled', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.enabled.info); } },
  { name: 'min', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.min.info); } },
  { name: 'max', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.max.info); } },
  { name: 'value', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.value.info); } },
  { name: 'regen', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.regen.info); } },
  { name: 'hidden', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.hidden.info); } },
  { name: 'descriptor', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.descriptor.info); } },
  { name: 'previous', detail: 'Stat', get info() { return i18n.t(($) => $.game.statCodeSurface.stat.previous.info); } },
  { name: 'delta', detail: shapeOf(DELTA_MEMBERS), get info() { return i18n.t(($) => $.game.statCodeSurface.stat.delta.info); } },
], SELF_WRITABLE_FIELDS, 'writable');

export { DICTIONARY_ENTRY_WRITABLE_FIELDS, DICTIONARY_WRITABLE_FIELD, PLACEHOLDER_WRITABLE_FIELD, SELF_WRITABLE_FIELDS, TRAIT_WRITABLE_FIELD } from '@/lib/statCodeExecutor';

/** The fields on a stat's `previous`: the whole stat at the start of this turn. Read-only. */
export const PREVIOUS_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.name.info); } },
  { name: 'type', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.type.info); } },
  { name: 'description', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.description.info); } },
  { name: 'min', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.min.info); } },
  { name: 'max', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.max.info); } },
  { name: 'value', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.value.info); } },
  { name: 'regen', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.regen.info); } },
  { name: 'hidden', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.hidden.info); } },
  { name: 'descriptor', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.statPrevious.descriptor.info); } },
]);

/**
 * The members of one entry in `placeholders`. An Object's `value` holds every value that applies rather than
 * one text, and its `pin` therefore takes a list. The kind is authored, so completions can state the type
 * per entry.
 */
export function placeholderEntryFields(kind: PlaceholderKindNoun): readonly SurfaceEntry[] {
  const list = kind === 'Object';
  return withAccess([
    { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.id.info); } },
    { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.name.info); } },
    list
      ? { name: 'value', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.valueList.info); } }
      : { name: 'value', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.value.info); } },
    { name: 'values', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.values.info); } },
    { name: 'text', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.text.info); } },
    { name: 'roll', detail: '() => string', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.roll.info); } },
    list
      ? { name: 'pin', detail: '(list) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.pinList.info); } }
      : { name: 'pin', detail: '(text) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.pin.info); } },
    { name: 'unpin', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.placeholderEntry.unpin.info); } },
  ], [PLACEHOLDER_WRITABLE_FIELD], 'afterRun');
}

/** The members of one entry in `traits` and in an entity's `traits`. */
export const TRAIT_ENTRY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'enabled', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.enabled.info); } },
  { name: 'acquired', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.acquired.info); } },
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.name.info); } },
  { name: 'mode', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.mode.info); } },
  { name: 'available', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.available.info); } },
  { name: 'group', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.group.info); } },
  { name: 'playerToggle', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.traitEntry.playerToggle.info); } },
], [TRAIT_WRITABLE_FIELD], 'afterRun');

/** The members of an owner entry that are maps. Their own entries carry the access. */
const OWNER_MAPS = ['traits', 'placeholders', 'stats'];


/** The members of one entry in an entity's `instances`. Only `image` and `sound` take a write. */
export const GENERIC_INSTANCE_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.genericInstance.id.info); } },
  { name: 'location', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.genericInstance.location.info); } },
  { name: 'image', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.genericInstance.image.info); } },
  { name: 'sound', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.genericInstance.sound.info); } },
  { name: 'layers', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.genericInstance.layers.info); } },
], ['image', 'sound'], 'writable');


/** The members of `persona`. The members are read-only except `body`; a trait switches through its own `enabled`, and a
 *  stats entry takes writes to its value, min, max, regen and hidden while its identity fields stay read-only. */
export const PERSONA_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.name.info); } },
  { name: 'type', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.type.info); } },
  { name: 'pronouns', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.pronouns.info); } },
  { name: 'inScene', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.inScene.info); } },
  { name: 'met', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.met.info); } },
  { name: 'location', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.location.info); } },
  { name: 'following', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.following.info); } },
  { name: 'waiting', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.waiting.info); } },
  { name: 'kind', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.kind.info); } },
  { name: 'action', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.action.info); } },
  { name: 'held', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.held.info); } },
  { name: 'knownIn', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.knownIn.info); } },
  { name: 'knownInPlaces', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.knownInPlaces.info); } },
  { name: 'description', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.description.info); } },
  { name: 'summary', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.summary.info); } },
  { name: 'aliases', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.aliases.info); } },
  { name: 'traits', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.traits.info); } },
  { name: 'placeholders', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.placeholders.info); } },
  { name: 'stats', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.stats.info); } },
  { name: 'items', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.persona.items.info); } },
  { name: 'effects', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.heldEffects); } },
  { name: 'skills', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.heldSkills); } },
  { name: 'body', detail: 'object | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.body); } },
  { name: 'image', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.entityImage); } },
  { name: 'sound', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.entitySound); } },
  { name: 'layers', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.layers); } },
  { name: 'instances', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.instances); } },
  { name: 'removeEffects', detail: '(tag) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.removeEffects); } },
], ['body', 'image', 'sound'], 'writable', OWNER_MAPS);

/** The members of one entry in `entities`, and of `owner`. The members are read-only; a trait switches through
 *  its own `enabled`, and a stats entry takes writes to its value, min, max, regen and hidden while its identity fields
 *  stay read-only. */
export const ENTITY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.name.info); } },
  { name: 'type', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.type.info); } },
  { name: 'pronouns', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.pronouns.info); } },
  { name: 'inScene', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.inScene.info); } },
  { name: 'met', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.met.info); } },
  { name: 'location', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.location.info); } },
  { name: 'following', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.following.info); } },
  { name: 'waiting', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.waiting.info); } },
  { name: 'kind', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.kind.info); } },
  { name: 'action', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.action.info); } },
  { name: 'held', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.held.info); } },
  { name: 'knownIn', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.knownIn.info); } },
  { name: 'knownInPlaces', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.knownInPlaces.info); } },
  { name: 'description', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.description.info); } },
  { name: 'summary', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.summary.info); } },
  { name: 'aliases', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.aliases.info); } },
  { name: 'traits', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.traits.info); } },
  { name: 'placeholders', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.placeholders.info); } },
  { name: 'stats', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.stats.info); } },
  { name: 'items', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.items.info); } },
  { name: 'effects', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.heldEffects); } },
  { name: 'skills', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.heldSkills); } },
  { name: 'body', detail: 'object | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.body); } },
  { name: 'image', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.entityImage); } },
  { name: 'sound', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.entitySound); } },
  { name: 'layers', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.layers); } },
  { name: 'instances', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.instances); } },
  { name: 'move', detail: '(nameOrId) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.move.info); } },
  { name: 'follow', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.follow.info); } },
  { name: 'unfollow', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.unfollow.info); } },
  { name: 'meet', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.meet.info); } },
  { name: 'diary', detail: '(line) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.entity.diary.info); } },
  { name: 'removeEffects', detail: '(tag) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.removeEffects); } },
], ['body', 'image', 'sound'], 'writable', OWNER_MAPS);

/** The members of one Item Instance, in `items[x].instances`, an entity's `items` or a location's `items`. Only `image`
 *  takes a write; a verb's change applies when the script ends. */
export const ITEM_INSTANCE_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.category.info); } },
  { name: 'item', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.item.info); } },
  { name: 'owner', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.owner.info); } },
  { name: 'location', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.location.info); } },
  { name: 'quantity', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.quantity.info); } },
  { name: 'equipped', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.equipped.info); } },
  { name: 'slot', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.slot.info); } },
  { name: 'hidden', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.hidden.info); } },
  { name: 'unidentified', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.unidentified.info); } },
  { name: 'uses', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.uses.info); } },
  { name: 'state', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.state.info); } },
  { name: 'image', detail: 'string | null', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.image.info); } },
  { name: 'layers', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.layers); } },
  { name: 'lose', detail: '(quantity?) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.lose.info); } },
  { name: 'moveTo', detail: '(to, quantity?) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.moveTo.info); } },
  { name: 'equip', detail: '(slot?) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.equip.info); } },
  { name: 'unequip', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.unequip.info); } },
  { name: 'use', detail: '() => void', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.use.info); } },
  { name: 'reveal', detail: '(quantity?) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.reveal.info); } },
  { name: 'setUses', detail: '(uses) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.setUses.info); } },
  { name: 'setState', detail: '(state) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.itemInstance.setState.info); } },
], ['image'], 'writable');

/** The members of one entry in `items`, and of an item script's `self`. */
export const ITEM_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.item.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.item.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.item.name.info); } },
  { name: 'unidentifiedName', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.item.unidentifiedName.info); } },
  { name: 'unidentifiedDescription', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.item.unidentifiedDescription.info); } },
  { name: 'placeholders', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.item.placeholders.info); } },
  { name: 'instances', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.item.instances.info); } },
  { name: 'give', detail: '(to, quantity?) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.item.give.info); } },
], ['placeholders']);

/** The members of one entry in `currencies`. The fields are read-only; a settled payment lands when the script ends. */
export const CURRENCY_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.currency.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.currency.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.currency.name.info); } },
  { name: 'kind', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.currency.kind.info); } },
  { name: 'balance', detail: '(owner) => number | null', get info() { return i18n.t(($) => $.game.statCodeSurface.currency.balance.info); }, keptOnReadOnly: true },
  { name: 'pay', detail: '(payer, payee, amount) => { paid, reason }', get info() { return i18n.t(($) => $.game.statCodeSurface.currency.pay.info); } },
]);

/** The members of one entry in `effects`. The fields are read-only; a verb's change applies when the script ends. */
export const EFFECT_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.effect.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.effect.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.effect.name.info); } },
  { name: 'description', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.effect.description.info); } },
  { name: 'tags', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.effect.tags.info); } },
  { name: 'apply', detail: '(to, hours? | { hours?, power?, from? }) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.effect.apply.info); } },
  { name: 'remove', detail: '(from) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.effect.remove.info); } },
]);

/** The members of one entry in `skills`, and of a Skill script's `self`. */
export const SKILL_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.skill.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.skill.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.skill.name.info); } },
  { name: 'description', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.skill.description.info); } },
]);

/** The members of one entry in a dictionary's `entries`. Only `enabled` and `constant` take a write. */
export const DICTIONARY_ENTRY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionaryEntry.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionaryEntry.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionaryEntry.name.info); } },
  { name: 'keys', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionaryEntry.keys.info); } },
  { name: 'value', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionaryEntry.value.info); } },
  { name: 'enabled', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionaryEntry.enabled.info); } },
  { name: 'constant', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionaryEntry.constant.info); } },
], DICTIONARY_ENTRY_WRITABLE_FIELDS, 'writable');

/** The members of one entry in `dictionaries`. Only `enabled` takes a write. */
export const DICTIONARY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionary.id.info); } },
  { name: 'category', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionary.category.info); } },
  { name: 'name', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionary.name.info); } },
  { name: 'enabled', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionary.enabled.info); } },
  { name: 'entries', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionary.entries.info); } },
  { name: 'placeholders', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.dictionary.placeholders.info); } },
], [DICTIONARY_WRITABLE_FIELD], 'writable', [...OWNER_MAPS, 'entries']);

/** Built-ins the VM already has. Listed so a reference to one isn't flagged, and so completions offer the
 *  handful that scripts use rather than everything a JS engine defines. */
export const SANDBOX_BUILTINS: readonly SurfaceEntry[] = [
  { name: 'Math', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.math.info); } },
  { name: 'JSON', detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.json.info); } },
  { name: 'Number', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.number.info); } },
  { name: 'String', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.string.info); } },
  { name: 'Boolean', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.boolean.info); } },
  { name: 'Array', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.array.info); } },
  { name: 'Object', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.object.info); } },
  { name: 'Date', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.date.info); } },
  { name: 'parseInt', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.parseInt.info); } },
  { name: 'parseFloat', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.parseFloat.info); } },
  { name: 'isNaN', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.isNaN.info); } },
  { name: 'isFinite', detail: 'function', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.isFinite.info); } },
  { name: 'NaN', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.nan.info); } },
  { name: 'Infinity', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.infinity.info); } },
  { name: 'undefined', detail: 'undefined', get info() { return i18n.t(($) => $.game.statCodeSurface.builtins.undefined.info); } },
];

/**
 * The static members worth offering after each object-shaped built-in. Everything listed is something
 * QuickJS provides; the lists are trimmed to what a script plausibly uses, so the popup teaches
 * the sandbox rather than reciting a JavaScript reference.
 *
 * A built-in present here with an empty list offers nothing — which is still the point, because it stops
 * the caret falling through to a list of stat fields that were never there.
 *
 * A Map rather than an object so a lookup keyed on whatever the author typed can't reach a prototype
 * member. Its keys are the object-shaped half of `SANDBOX_BUILTINS`, and the guard beside this file holds
 * the two together.
 */
export const BUILTIN_MEMBERS: ReadonlyMap<string, readonly SurfaceEntry[]> = new Map(Object.entries({
  Math: [
    { name: 'min', detail: '(...n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.min.info); } },
    { name: 'max', detail: '(...n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.max.info); } },
    { name: 'round', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.round.info); } },
    { name: 'floor', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.floor.info); } },
    { name: 'ceil', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.ceil.info); } },
    { name: 'trunc', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.trunc.info); } },
    { name: 'abs', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.abs.info); } },
    { name: 'sign', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.sign.info); } },
    { name: 'pow', detail: '(n, exp) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.pow.info); } },
    { name: 'sqrt', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.sqrt.info); } },
    { name: 'hypot', detail: '(...n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.hypot.info); } },
    { name: 'log', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.log.info); } },
    { name: 'exp', detail: '(n) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.exp.info); } },
    { name: 'random', detail: '() => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.random.info); } },
    { name: 'PI', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.pi.info); } },
    { name: 'E', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.math.e.info); } },
  ],
  JSON: [
    { name: 'parse', detail: '(text) => any', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.json.parse.info); } },
    { name: 'stringify', detail: '(value) => string', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.json.stringify.info); } },
  ],
  Object: [
    { name: 'keys', detail: '(obj) => string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.object.keys.info); } },
    { name: 'values', detail: '(obj) => any[]', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.object.values.info); } },
    { name: 'entries', detail: '(obj) => any[][]', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.object.entries.info); } },
    { name: 'assign', detail: '(target, ...src) => obj', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.object.assign.info); } },
    { name: 'fromEntries', detail: '(pairs) => obj', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.object.fromEntries.info); } },
    { name: 'freeze', detail: '(obj) => obj', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.object.freeze.info); } },
  ],
  Number: [
    { name: 'isFinite', detail: '(n) => boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.number.isFinite.info); } },
    { name: 'isInteger', detail: '(n) => boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.number.isInteger.info); } },
    { name: 'isNaN', detail: '(n) => boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.number.isNaN.info); } },
    { name: 'parseFloat', detail: '(text) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.number.parseFloat.info); } },
    { name: 'parseInt', detail: '(text) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.number.parseInt.info); } },
    { name: 'EPSILON', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.number.epsilon.info); } },
    { name: 'MAX_SAFE_INTEGER', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.number.maxSafeInteger.info); } },
    { name: 'MIN_SAFE_INTEGER', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.number.minSafeInteger.info); } },
  ],
  Array: [
    { name: 'isArray', detail: '(value) => boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.array.isArray.info); } },
    { name: 'from', detail: '(value, fn?) => any[]', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.array.from.info); } },
    { name: 'of', detail: '(...items) => any[]', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.array.of.info); } },
  ],
  String: [
    { name: 'fromCharCode', detail: '(...codes) => string', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.string.fromCharCode.info); } },
    { name: 'raw', detail: '(strings, ...v) => string', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.string.raw.info); } },
  ],
  Boolean: [],
  Date: [
    { name: 'now', detail: '() => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.date.now.info); } },
    { name: 'parse', detail: '(text) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.date.parse.info); } },
    { name: 'UTC', detail: '(y, m, ...) => number', get info() { return i18n.t(($) => $.game.statCodeSurface.builtinMembers.date.utc.info); } },
  ],
}));

/** Names a reference may use without being a typo, beyond the sandbox's own. Language-level things the
 *  grammar reports as variables, plus the errors QuickJS defines. */
export const LANGUAGE_NAMES: readonly string[] = [
  'this', 'arguments', 'globalThis', 'Error', 'TypeError', 'RangeError', 'SyntaxError',
  'ReferenceError', 'Symbol', 'Map', 'Set', 'Promise', 'RegExp', 'Function',
];
/* eslint-enable no-restricted-syntax, i18next/no-literal-string */

/** Stat code's whole surface, as the editor and its reader take it. */
export const STAT_CODE_SURFACE: CodeSurface = {
  kind: 'stat',
  globals: SANDBOX_GLOBALS,
  builtins: SANDBOX_BUILTINS,
  // eslint-disable-next-line no-restricted-syntax -- script global names as member map keys
  members: new Map([...BUILTIN_MEMBERS, ['location', LOCATION_MEMBERS], ['memories', MEMORY_MEMBERS], ['turn', TURN_MEMBERS], ['opening', OPENING_MEMBERS], ['world', WORLD_MEMBERS]]),
  languageNames: LANGUAGE_NAMES,
  // The Variable menu is the drill tree in `statCodeVariableTree`.
  missingReturn: true,
  statMaps: true,
  guide: STAT_CODE_GUIDE_LINKS,
};

/** A trait's own entry as its script's `self` reads it: no field takes a write. */
export const SELF_TRAIT_FIELDS: readonly SurfaceEntry[] = readOnlyEntries(TRAIT_ENTRY_FIELDS.map((entry) =>
  (entry.name === TRAIT_WRITABLE_FIELD ? { ...entry, get info() { return i18n.t(($) => $.game.statCodeSurface.selfTrait.enabled.info); } } : entry)));

/** A trait script's surface: stat code's, with `self` as the trait and nothing owed back. */
export const TRAIT_SCRIPT_SURFACE: CodeSurface = {
  ...STAT_CODE_SURFACE,
  kind: 'trait',
  globals: SANDBOX_GLOBALS.map((entry) => {
    if (entry.name === 'self') {
      // eslint-disable-next-line no-restricted-syntax -- a script global name
      return { name: 'self', detail: 'Trait', get info() { return i18n.t(($) => $.game.statCodeSurface.traitScript.self.info); }, access: 'readOnly' };
    }
    return entry.name === 'owner'
      ? { ...entry, get info() { return i18n.t(($) => $.game.statCodeSurface.traitScript.owner.info); } }
      : entry;
  }),
  missingReturn: false,
  // eslint-disable-next-line no-restricted-syntax -- a surface's self id
  selfIs: 'trait',
};

/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- script API member names, global names and access ids; help text is in the catalog */
/** The fields of `trait` in a When a Trait Switches script: the trait that switched, after the switch. */
export const SWITCHED_TRAIT_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  ...TRAIT_ENTRY_FIELDS.map((entry) => (entry.name === TRAIT_WRITABLE_FIELD
    ? { ...entry, get info() { return i18n.t(($) => $.game.statCodeSurface.switchedTrait.enabled.info); } } : entry)),
  { name: 'owner', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.switchedTrait.owner.info); } },
]);

/** `trait`, which only a When a Trait Switches script reads. */
export const SWITCHED_TRAIT_GLOBAL: SurfaceEntry = {
  name: 'trait', detail: 'Trait', access: 'readOnly',
  get info() { return i18n.t(($) => $.game.statCodeSurface.globals.trait.info); },
};

/** The fields of `narration` in a During AI Output script. Only `sentence` takes a write. */
export const NARRATION_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'sentence', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.narration.sentence.info); } },
  { name: 'sent', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.narration.sent.info); } },
  { name: 'buffered', detail: 'string[]', get info() { return i18n.t(($) => $.game.statCodeSurface.narration.buffered.info); } },
  { name: 'full', detail: 'string', get info() { return i18n.t(($) => $.game.statCodeSurface.narration.full.info); } },
  { name: 'index', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.narration.index.info); } },
], ['sentence'], 'writable');

/** `narration`, which only a During AI Output script reads. */
export const NARRATION_GLOBAL: SurfaceEntry = {
  name: 'narration', detail: shapeOf(NARRATION_FIELDS),
  get info() { return i18n.t(($) => $.game.statCodeSurface.globals.narration.info); },
};

/** `player.show`, the one call a During AI Output script can make. */
const SHOW_CALL_ENTRY: SurfaceEntry = {
  name: 'show', detail: "(name, { size, wrap }?) => void",
  get info() { return i18n.t(($) => $.game.statCodeSurface.player.show.info); },
};

/** The calls on `player`, in the order the guide lists them. */
export const PLAYER_CALL_ENTRIES: readonly SurfaceEntry[] = [
  { name: 'tell', detail: '(text) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.player.tell.info); } },
  { name: 'toast', detail: '(text) => void', get info() { return i18n.t(($) => $.game.statCodeSurface.player.toast.info); } },
  SHOW_CALL_ENTRY,
  { name: 'confirm', detail: '(question) => boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.player.confirm.info); } },
  { name: 'ask', detail: '(question, options, { multiple }?) => any', get info() { return i18n.t(($) => $.game.statCodeSurface.player.ask.info); } },
  { name: 'input', detail: '(question, placeholder?) => string', get info() { return i18n.t(($) => $.game.statCodeSurface.player.input.info); } },
];

/** `player`, which every script reads except a During AI Output one. */
export const PLAYER_GLOBAL: SurfaceEntry = {
  name: 'player', detail: shapeOf(PLAYER_CALL_ENTRIES),
  get info() { return i18n.t(($) => $.game.statCodeSurface.globals.player.info); },
};

const OUTPUT_PLAYER_CALLS: readonly SurfaceEntry[] = [SHOW_CALL_ENTRY];

/** `player` in a During AI Output script: a sentence can't wait on the player, so only `show` runs (Q5). */
export const OUTPUT_PLAYER_GLOBAL: SurfaceEntry = {
  name: 'player', detail: shapeOf(OUTPUT_PLAYER_CALLS),
  get info() { return i18n.t(($) => $.game.statCodeSurface.globals.outputPlayer.info); },
};

/** The `args` fields an item event records, by name. The surface lists only the fields named here. */
const ITEM_ARGS_ENTRIES: Partial<Record<ItemArgsField, SurfaceEntry>> = {
  by: {
    name: 'by', detail: "'story' | 'player' | 'script' | 'rule'", access: 'readOnly',
    get info() { return i18n.t(($) => $.game.statCodeSurface.itemArgs.by.info); },
  },
  from: {
    name: 'from', detail: 'object | null', access: 'readOnly',
    get info() { return i18n.t(($) => $.game.statCodeSurface.itemArgs.from.info); },
  },
  to: {
    name: 'to', detail: 'object | null', access: 'readOnly',
    get info() { return i18n.t(($) => $.game.statCodeSurface.itemArgs.to.info); },
  },
  purchase: {
    name: 'purchase', detail: '{ price, currency } | null', access: 'readOnly',
    get info() { return i18n.t(($) => $.game.statCodeSurface.itemArgs.purchase.info); },
  },
  quantity: { name: 'quantity', detail: 'number', get info() { return i18n.t(($) => $.game.statCodeSurface.itemArgs.quantity.info); }, access: 'readOnly' },
  target: {
    name: 'target', detail: 'object | null', access: 'readOnly',
    get info() { return i18n.t(($) => $.game.statCodeSurface.itemArgs.target.info); },
  },
};

/** The `args` fields of an item timing, in the order `args` lists them. */
export const itemArgsMembers = (timing: ItemScriptTiming): SurfaceEntry[] =>
  ITEM_ARGS_FIELDS[timing].flatMap((field) => ITEM_ARGS_ENTRIES[field] ?? []);

const ITEM_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', get info() { return i18n.t(($) => $.game.statCodeSurface.shared.itemArgs); }, access: 'readOnly' };

/** The `args` fields a trait switch passes. */
const SWITCH_ARGS_MEMBERS: SurfaceEntry[] = [{
  name: 'by', detail: "'player' | 'script' | 'rule'", access: 'readOnly',
  get info() { return i18n.t(($) => $.game.statCodeSurface.switchArgs.by.info); },
}];
const SWITCH_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.switchArgs.info); }, access: 'readOnly' };
const EMPTY_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.emptyArgs.info); }, access: 'readOnly' };
const EACH_TURN_ARGS_MEMBERS: SurfaceEntry[] = [{
  name: 'minutes', detail: 'number', access: 'readOnly', get info() { return i18n.t(($) => $.game.statCodeSurface.eachTurnArgs.minutes.info); },
}];
const EACH_TURN_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.eachTurnArgs.info); }, access: 'readOnly' };
/** The `args` fields a Skill Use passes. */
const SKILL_ARGS_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'by', detail: "'story'", get info() { return i18n.t(($) => $.game.statCodeSurface.skillArgs.by.info); } },
  { name: 'targets', detail: 'array', get info() { return i18n.t(($) => $.game.statCodeSurface.skillArgs.targets.info); } },
  { name: 'hit', detail: 'boolean', get info() { return i18n.t(($) => $.game.statCodeSurface.skillArgs.hit.info); } },
]);
const SKILL_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', get info() { return i18n.t(($) => $.game.statCodeSurface.globals.skillArgs.info); }, access: 'readOnly' };

/** `instance`, which an item timing's script reads. */
export const INSTANCE_GLOBAL: SurfaceEntry = {
  name: 'instance', detail: shapeOf(ITEM_INSTANCE_FIELDS), access: 'readOnly',
  get info() { return i18n.t(($) => $.game.statCodeSurface.globals.instance.info); },
};

/** The calls of a surface's `player` when its timing holds only some of them; undefined for the full `player`. */
export const partialPlayerCalls = (surface: CodeSurface): readonly SurfaceEntry[] | undefined => {
  const calls = surface.members.get('player');
  return calls && calls !== PLAYER_CALL_ENTRIES ? calls : undefined;
};

/** The objects a timing hands its script, with their members: `narration` and a `player` with `show` alone in
 *  During AI Output, the full `player` elsewhere. */
const timingObjects = (timing: ScriptTiming): { global: SurfaceEntry; members: readonly SurfaceEntry[] }[] => (timing === 'output'
  ? [{ global: NARRATION_GLOBAL, members: NARRATION_FIELDS }, { global: OUTPUT_PLAYER_GLOBAL, members: OUTPUT_PLAYER_CALLS }]
  : [{ global: PLAYER_GLOBAL, members: PLAYER_CALL_ENTRIES }]);

/** A script box's surface: its home's, with the names its timing adds. `narration` is During AI Output's, with a
 *  `player` that holds `show` alone; every other timing gets the full `player`. `trait` is When a Trait Switches's. After the AI's `turn.choices` takes a write.
 *  `args` lists the timing's own fields, and an item timing adds `instance`. A Skill's When Used has no Item Instance. */
export const scriptSurface = (surface: CodeSurface, timing: ScriptTiming): CodeSurface => {
  const objects = timingObjects(timing);
  const skill = surface.kind === 'skill';
  const item = !skill && isItemTiming(timing);
  const switched = timing === 'switch';
  const eachTurn = isEffectTiming(timing);
  const args = skill ? SKILL_ARGS_MEMBERS : item ? itemArgsMembers(timing) : switched ? SWITCH_ARGS_MEMBERS : eachTurn ? EACH_TURN_ARGS_MEMBERS : [];
  const argsGlobal = skill ? SKILL_ARGS_GLOBAL : item ? ITEM_ARGS_GLOBAL : switched ? SWITCH_ARGS_GLOBAL : eachTurn ? EACH_TURN_ARGS_GLOBAL : EMPTY_ARGS_GLOBAL;
  return {
    ...surface,
    globals: [
      ...surface.globals, ...objects.map(({ global }) => global), ...(switched ? [SWITCHED_TRAIT_GLOBAL] : []),
      // Built field by field so `info` stays a getter.
      { name: argsGlobal.name, detail: args.length ? shapeOf(args) : '{}', access: argsGlobal.access, get info() { return argsGlobal.info; } },
      ...(item ? [INSTANCE_GLOBAL] : []),
    ],
    members: new Map([
      ...surface.members, ...objects.map(({ global, members }) => [global.name, members] as const), ['args', args],
      ...(item ? [['instance', ITEM_INSTANCE_FIELDS] as const] : []),
      ...(timing === 'after' ? [['turn', AFTER_TURN_MEMBERS] as const] : []),
    ]),
  };
};
/* eslint-enable no-restricted-syntax, i18next/no-literal-string */

/** A world script's surface: stat code's, with `self` and `owner` empty and nothing owed back (Q31). */
export const WORLD_SCRIPT_SURFACE: CodeSurface = {
  ...STAT_CODE_SURFACE,
  kind: 'world',
  globals: SANDBOX_GLOBALS.map((entry) => (entry.name === 'self' || entry.name === 'owner'
    ? { name: entry.name, detail: 'object', get info() { return i18n.t(($) => $.game.statCodeSurface.worldScript.selfOrOwner.info); }, access: 'readOnly' }
    : entry)),
  missingReturn: false,
  // eslint-disable-next-line no-restricted-syntax -- a surface's self id
  selfIs: 'empty',
};

/** An item script's surface: a world script's, with `self` as the item and `owner` as the Item Instance's owner (Q67). */
export const ITEM_SCRIPT_SURFACE: CodeSurface = {
  ...WORLD_SCRIPT_SURFACE,
  kind: 'item',
  globals: SANDBOX_GLOBALS.map((entry) => (entry.name === 'self'
    // eslint-disable-next-line no-restricted-syntax -- a script global name
    ? { name: 'self', detail: shapeOf(ITEM_FIELDS), get info() { return i18n.t(($) => $.game.statCodeSurface.itemScript.self.info); }, access: 'readOnly' }
    : entry.name === 'owner'
      ? { ...entry, get info() { return i18n.t(($) => $.game.statCodeSurface.itemScript.owner.info); } }
      : entry)),
};

/** An Effect script's surface: a world script's, with `self` as the Effect and `owner` as the character that has it (R28). */
export const EFFECT_SCRIPT_SURFACE: CodeSurface = {
  ...WORLD_SCRIPT_SURFACE,
  kind: 'effect',
  globals: SANDBOX_GLOBALS.map((entry) => (entry.name === 'self'
    // eslint-disable-next-line no-restricted-syntax -- a script global name
    ? { name: 'self', detail: shapeOf(EFFECT_FIELDS), get info() { return i18n.t(($) => $.game.statCodeSurface.effectScript.self.info); }, access: 'readOnly' }
    : entry.name === 'owner'
      ? { ...entry, get info() { return i18n.t(($) => $.game.statCodeSurface.effectScript.owner.info); } }
      : entry)),
};

/** A Skill script's surface: a world script's, with `self` as the Skill and `owner` as its user (Q19). */
export const SKILL_SCRIPT_SURFACE: CodeSurface = {
  ...WORLD_SCRIPT_SURFACE,
  kind: 'skill',
  globals: SANDBOX_GLOBALS.map((entry) => (entry.name === 'self'
    // eslint-disable-next-line no-restricted-syntax -- a script global name
    ? { name: 'self', detail: shapeOf(SKILL_FIELDS), get info() { return i18n.t(($) => $.game.statCodeSurface.skillScript.self.info); }, access: 'readOnly' }
    : entry.name === 'owner'
      ? { ...entry, get info() { return i18n.t(($) => $.game.statCodeSurface.skillScript.owner.info); } }
      : entry)),
};

/** Each home's surface, by the kind of home a script is on. */
export const SCRIPT_SURFACES = {
  stat: STAT_CODE_SURFACE, trait: TRAIT_SCRIPT_SURFACE, world: WORLD_SCRIPT_SURFACE, item: ITEM_SCRIPT_SURFACE, effect: EFFECT_SCRIPT_SURFACE,
  skill: SKILL_SCRIPT_SURFACE,
} as const;

/**
 * The stat-code name an unknown identifier was most likely meant to be, or null when nothing is close
 * enough to be worth suggesting. Case-insensitive, so `Stats` still points at `stats`.
 */
export function nearestSurfaceName(name: string, extra: readonly string[] = []): string | null {
  return nearestName(name, [...surfaceKnownNames(STAT_CODE_SURFACE), ...extra]);
}
