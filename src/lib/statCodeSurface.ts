/**
 * What stat code can actually reach: the names the QuickJS sandbox injects, the fields a marshalled stat
 * carries, and the built-ins the VM already has. `STAT_CODE_SURFACE` gathers them into the one list the
 * editor, completions, diagnostics and help text read, so none of them can drift apart.
 *
 * This module *describes* the sandbox; it never widens it. Adding a name here does not expose it — the
 * exposure lives in `statCodeExecutor`, and a name added here that the executor doesn't inject would be
 * caught by the drift guard beside this file.
 */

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

/** The fields on `clock.previous`: the story clock at the start of the turn. Read-only. */
export const CLOCK_PREVIOUS_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'day', detail: 'number', info: 'Day number at the start of this turn' },
  { name: 'daypart', detail: 'string', info: 'Time of day at the start of this turn' },
  { name: 'hour', detail: 'number', info: 'Hour of the day at the start of this turn, from 0' },
  { name: 'minute', detail: 'number', info: 'Minute of the hour at the start of this turn, 0 to 59' },
]);

/** The members of `clock`: the story clock at the end of the turn, then `previous` for its start. Read-only. */
export const CLOCK_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'day', detail: 'number', info: 'Day number at the end of this turn' },
  { name: 'daypart', detail: 'string', info: 'Time of day at the end of this turn: night, dawn, morning, midday, afternoon or evening' },
  { name: 'hour', detail: 'number', info: 'Hour of the day at the end of this turn, from 0' },
  { name: 'minute', detail: 'number', info: 'Minute of the hour at the end of this turn, 0 to 59' },
  { name: 'deltaHours', detail: 'number', info: 'Story hours this turn consumed' },
  { name: 'elapsedHours', detail: 'number', info: 'Total story hours at the end of this turn' },
  { name: 'previous', detail: shapeOf(CLOCK_PREVIOUS_FIELDS), info: 'Clock at the start of this turn, with day, daypart, hour and minute' },
  { name: 'advance', detail: '(minutes) => void', info: 'Sets how long this turn takes, in story minutes, in place of the AI’s measure. Calls in one turn add up. The clock reads the same for the rest of the script.' },
]);

/** The members of `turn`: the player's action and the turn number. Read-only. */
export const TURN_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'action', detail: 'string', info: 'The player’s action this turn, OOC brackets included. On the opening turn, it’s the opening the AI gets. It’s empty on an Opening Narration and between turns.' },
  { name: 'number', detail: 'number', info: 'Turn number on the scale of memories[].turn: 1 on the opening turn, 0 before it. Between turns, the last turn that ended.' },
  { name: 'narration', detail: 'string', info: 'The page the player sees this turn, with During AI Output rewrites applied. It’s empty until After the AI. Between turns, the last turn’s page.' },
  { name: 'choices', detail: 'string[]', info: 'The choices the player sees this turn, in order. It’s empty until After the AI, and when choices are off. Between turns, the last turn’s choices.' },
]);

/** The members of `opening`: the opening that started the playthrough. Read-only. */
export const OPENING_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'category', detail: 'string', info: 'Always "opening", the kind of entry this is' },
  { name: 'id', detail: 'string', info: 'Unique id of the opening within its owner’s list' },
  { name: 'name', detail: 'string | null', info: 'Name of the opening, or null when it has none' },
  { name: 'owner', detail: 'object | null', info: 'The entities or locations entry the opening belongs to, or null for one of the world’s own. Its category tells which.' },
  { name: 'kind', detail: 'string', info: '"action" for an Opening Action, "narration" for an Opening Narration' },
  { name: 'self', detail: 'boolean', info: 'True for a Self Opening, written for playing as its owner' },
  { name: 'time', detail: 'string | null', info: 'The opening’s Time, or null when it uses the world’s Default Time' },
  { name: 'weather', detail: 'string | null', info: 'The opening’s Weather, or null when it uses the world’s Default Weather' },
  { name: 'text', detail: 'string', info: 'Text of the opening, its placeholders filled in as the player saw it' },
]);

/** `turn`'s members in an After the AI script, where `choices` takes a write (Q21). */
export const AFTER_TURN_MEMBERS: readonly SurfaceEntry[] = withAccess(TURN_MEMBERS, ['choices'], 'writable');

const LOCATION_IMAGE_INFO = 'Name of the image the location shows first, or null; assign an image’s name to show it';
const LAYERS_INFO = 'The Layers of the Layered Image it shows, by name; each has a variant, opacity and tint';
const LOCATION_AMBIENCE_INFO = 'Name of the sound the location plays as ambience, or null; assign a sound’s name to play it';

/** The members of one entry in `locations`. Only `image` and `ambience` take a write. */
export const LOCATION_ENTRY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the location' },
  { name: 'category', detail: 'string', info: 'Always "location", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the location' },
  { name: 'description', detail: 'string', info: 'Full AI description of the location, its placeholders filled in' },
  { name: 'summary', detail: 'string', info: 'Short AI summary of the location, its placeholders filled in' },
  { name: 'starting', detail: 'boolean', info: 'True when the game can start at the location' },
  { name: 'present', detail: 'array', info: 'The entities at the location, each an entry of entities, the persona first when the player is there' },
  { name: 'parent', detail: 'string', info: 'Code name of the location this one is inside, or empty at the top level' },
  { name: 'children', detail: 'string[]', info: 'Code names of the locations inside this one, in the order the editor lists them' },
  { name: 'exits', detail: 'array', info: 'The direct ways out of the location, each exit with a code name, travel hint, distance and direction' },
  { name: 'items', detail: 'array', info: 'The Item Instances lying at the location, each with the fields of an Item Instance entry' },
  { name: 'image', detail: 'string | null', info: LOCATION_IMAGE_INFO },
  { name: 'ambience', detail: 'string | null', info: LOCATION_AMBIENCE_INFO },
  { name: 'layers', detail: 'object', info: LAYERS_INFO },
], ['image', 'ambience'], 'writable');

/** The members of one entry in a location's `exits`. */
export const LOCATION_EXIT_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'name', detail: 'string', info: 'Code name of the location the exit leads to, a key of locations' },
  { name: 'hint', detail: 'string', info: 'Travel hint of the Connection the exit takes, its placeholders filled in, or empty when it has none' },
  { name: 'distance', detail: 'string', info: 'far when the exit takes a Far Connection, else nearby' },
  { name: 'oneWay', detail: 'boolean', info: 'True when the exit takes a Connection that runs this way only' },
]);

/** The members of `location`: the fields of a `locations` entry for the turn's location, and the move. */
export const LOCATION_MEMBERS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the location the turn is at, or empty in a world with no location' },
  { name: 'category', detail: 'string', info: 'Always "location", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the location the turn is at, or empty in a world with no location' },
  { name: 'description', detail: 'string', info: 'Full AI description of the location the turn is at, its placeholders filled in' },
  { name: 'summary', detail: 'string', info: 'Short AI summary of the location the turn is at, its placeholders filled in' },
  { name: 'starting', detail: 'boolean', info: 'True when the game can start at the location the turn is at' },
  { name: 'present', detail: 'array', info: 'The entities at the turn’s location, the persona first, or none in a world with no location' },
  { name: 'parent', detail: 'string', info: 'Code name of the location the turn’s location is inside, or empty at the top level' },
  { name: 'children', detail: 'string[]', info: 'Code names of the locations inside the turn’s location, in the order the editor lists them' },
  { name: 'exits', detail: 'array', info: 'The direct ways out of the turn’s location, each exit with a code name, travel hint, distance and direction' },
  { name: 'items', detail: 'array', info: 'The Item Instances lying at the turn’s location, each with the fields of an Item Instance entry' },
  { name: 'image', detail: 'string | null', info: LOCATION_IMAGE_INFO },
  { name: 'ambience', detail: 'string | null', info: LOCATION_AMBIENCE_INFO },
  { name: 'layers', detail: 'object', info: LAYERS_INFO },
  { name: 'move', detail: '(nameOrId) => void', info: 'Moves the turn to a location of the world, in place of the AI’s move. A name the world has no location for stops the script with an error.' },
], ['image', 'ambience'], 'writable');

/** The members of `world`. */
export const WORLD_MEMBERS: readonly SurfaceEntry[] = withAccess([
  { name: 'music', detail: 'string | null', info: 'Name of the sound playing as the world’s music, or null; assign a sound’s name to play it' },
  { name: 'weather', detail: 'string', info: 'The World Weather: "clear", "rain", "snow", "storm", "blizzard", "hail", "fog", "sandstorm", "ashfall", "fallingLeaves" or "brightSun". Assign an allowed kind to change it; the change applies when the turn ends.' },
], ['music', 'weather'], 'writable');

/** The verbs on `memories`: a line appended to this turn, and a pinned line, named or not. */
export const MEMORY_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'append', detail: '(line) => void', info: 'Adds a line to this turn’s memory, after the AI’s summary. Recall finds it on later turns when it fits, and it isn’t sent with every request.' },
  { name: 'pin', detail: '(nameOrLine, line?) => void', info: 'Adds a memory that’s sent with every request, listed under Custom as in the Memory Manager. The memory limit never removes it. With a name and a line, it overwrites the text of the memory with that name, or adds one. Read it on a later turn with memories["Name"].' },
]);

/** The members of one entry in `memories`: its read-only fields, then the Memory Manager's verbs. */
export const MEMORY_ENTRY_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', info: 'Unique id of the memory' },
  { name: 'category', detail: 'string', info: 'Always "memory", the kind of entry this is' },
  { name: 'turn', detail: 'number', info: 'Turn number of the memory, from 1, or the turn before it was added for a Custom memory' },
  { name: 'timestamp', detail: 'number', info: 'Total story hours at the end of that turn, on the scale of clock.elapsedHours' },
  { name: 'day', detail: 'number', info: 'Day number at the end of that turn' },
  { name: 'daypart', detail: 'string', info: 'Time of day at the end of that turn: night, dawn, morning, midday, afternoon or evening' },
  { name: 'text', detail: 'string', info: 'Text of the memory as the Memory panel shows it, edits included' },
  { name: 'name', detail: 'string', info: 'Name a script pinned the memory under with memories.pin(name, line), or empty' },
  { name: 'custom', detail: 'boolean', info: 'True for a memory listed under Custom: one the player wrote or a script pinned' },
  { name: 'kept', detail: 'boolean', info: 'True when the story keeps the memory, though recall can still leave it out of a turn' },
  { name: 'inContext', detail: 'boolean', info: 'True when the memory went to the AI on the last turn' },
  { name: 'pinned', detail: 'boolean', info: 'True when the memory is pinned to stay' },
  { name: 'forgotten', detail: 'boolean', info: 'True when the memory is pinned to go' },
  { name: 'pin', detail: '() => void', info: 'Pins the memory to stay when the turn ends, as Pin This Memory in the Memory Manager does. On a Custom memory the call is ignored, and the run lists it.' },
  { name: 'forget', detail: '() => void', info: 'Pins the memory to go when the turn ends, as Forget This Memory in the Memory Manager does. On a Custom memory the call is ignored, and the run lists it.' },
  { name: 'edit', detail: '(text) => void', info: 'Rewrites the memory when the turn ends, as an edit in the Memory Manager does. A summary keeps its original and stays pinned, and on a named memory the edit rewinds with its turn.' },
  { name: 'remove', detail: '() => void', info: 'Erases the memory when the turn ends, as Delete This Memory in the Memory Manager does. You can restore it there, and on a named memory the removal rewinds with its turn.' },
]);

/** The fields of the clock object that `path` names, or null when `path` is no clock object. */
export function clockFieldsAt(path: string): readonly SurfaceEntry[] | null {
  if (path === 'clock') return CLOCK_MEMBERS;
  return path === 'clock.previous' ? CLOCK_PREVIOUS_FIELDS : null;
}

/** Every name the sandbox injects into the program, in the order an author meets them. */
export const SANDBOX_GLOBALS: readonly SurfaceEntry[] = [
  { name: 'self', detail: 'Stat', info: 'The stat this code belongs to. Assign to self.value to set its value.' },
  { name: 'owner', detail: 'object', info: 'The entity that owns this stat, with the fields of an entities entry, or empty in a global stat. A Blueprint stat’s script runs once for each owner. Use owner.stats["Two Words"] for a name with a space.' },
  { name: 'stats', detail: 'object', info: 'The global stats by name, in every script. An entity’s own stats are on owner.stats. Use stats["Two Words"] for a name with a space.' },
  { name: 'clock', detail: shapeOf(CLOCK_MEMBERS), info: 'The story clock', access: 'readOnly' },
  { name: 'turn', detail: shapeOf(TURN_MEMBERS), info: 'The player’s action, the turn number, and the turn’s page and choices. Test Code and the Test Bench read a sample turn 2, with a page and choices in After the AI. An At Game Start script reads the opening at turn 1.', access: 'readOnly' },
  {
    name: 'opening', detail: `${shapeOf(OPENING_MEMBERS)} | null`, access: 'readOnly',
    info: 'The opening that started this playthrough, on every turn. It’s null when the game started without one of your openings, or that opening was deleted. Test Code and the Test Bench read the opening picked beside them, None at first.',
  },
  { name: 'locations', detail: 'object', info: 'Every location in the world by name, with the entities at each. Use locations["Two Words"] for a name with a space.' },
  { name: 'location', detail: shapeOf(LOCATION_MEMBERS), info: 'The location the turn is at, with the fields of a locations entry. Call location.move to move it.', access: 'readOnly' },
  { name: 'discover', detail: '(name, description?) => void', info: 'Adds a new entity to the turn, described by the AI unless you pass a description. A name an entity already has is ignored.' },
  {
    name: 'memories', detail: 'array', access: 'readOnly',
    info: 'The story’s memories as the Memory panel lists them, oldest first, or empty in Test Code and the Test Bench. Each entry has its id, turn, day, daypart, text, name, Custom flag and pins. Call memories.append or memories.pin to add one. Use memories["Name"] for a memory pinned under a name.',
  },
  { name: 'notes', detail: 'string', info: 'The player’s notes. It’s empty in Test Code and the Test Bench.', access: 'readOnly' },
  { name: 'placeholders', detail: 'object', info: 'The world’s own placeholders by name. An entity’s or a dictionary’s are on its entry. Use placeholders["Two Words"] for a name with a space.' },
  { name: 'traits', detail: 'object', info: 'Every trait in the world by name. Use traits["Two Words"] for a name with a space.' },
  { name: 'entities', detail: 'object', info: 'Every entity in the game by name, with its own traits, placeholders and stats. Use entities["Two Words"] for a name with a space.' },
  { name: 'persona', detail: 'object', info: 'The entity the player plays, with its own traits, placeholders and stats. Empty when the player plays no entity.' },
  { name: 'dictionaries', detail: 'object', info: 'Every dictionary in the game by name, with its own placeholders. A dictionary the player turned off isn’t listed. Use dictionaries["Two Words"] for a name with a space.' },
  { name: 'items', detail: 'object', info: 'Every item in the world by name, with its own placeholders and every Item Instance of it. Call items.Lamp.give to give one. Use items["Two Words"] for a name with a space.' },
  { name: 'currencies', detail: 'object', info: 'Every Currency in the world by name. Call currencies.Gold.balance to read what an owner has, and currencies.Gold.pay to move money. Use currencies["Two Words"] for a name with a space.' },
  { name: 'effects', detail: 'object', info: 'Every Effect in the world by name. Call effects.Poisoned.apply to give one to an entity or the persona, and effects.Poisoned.remove to end it. Use effects["Two Words"] for a name with a space.' },
  {
    name: 'options', detail: 'object',
    info: 'Every World Option by name, hidden ones included. A Choice reads its value’s name, an On or Off reads true or false, and a Number reads its number. Set one to change it. Use options["Two Words"] for a name with a space.',
  },
  { name: 'world', detail: shapeOf(WORLD_MEMBERS), info: 'The world’s music and weather. Assign world.music or world.weather to change it.', access: 'readOnly' },
  { name: 'console', detail: 'object', info: 'Only console.log. Output shows in the browser console.' },
];

/** The fields on every member of `delta`. */
export const DELTA_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'value', detail: 'number', info: 'Amount the value changed by' },
  { name: 'min', detail: 'number', info: 'Amount the lower bound changed by' },
  { name: 'max', detail: 'number', info: 'Amount the upper bound changed by' },
  { name: 'regen', detail: 'number', info: 'Amount regen per story hour changed by' },
]);

/** What each change source means. Keyed off the executor's own list, as the clock is. */
const DELTA_SOURCE_INFO: Record<DeltaSource, SurfaceEntry> = {
  ai: { name: 'ai', detail: shapeOf(DELTA_FIELDS), info: 'Amount the AI asked for this turn, before flags and the range' },
  regen: { name: 'regen', detail: shapeOf(DELTA_FIELDS), info: 'What regen did this turn, after clamping. Only value changes.' },
};

/** The members of a stat's `delta`: one per change source, then their sum and what applied. */
export const DELTA_MEMBERS: readonly SurfaceEntry[] = readOnlyEntries([
  ...DELTA_SOURCES.map((source) => DELTA_SOURCE_INFO[source]),
  { name: 'total', detail: shapeOf(DELTA_FIELDS), info: 'Sum of every source: what this turn asked of the stat, before flags and the range' },
  { name: 'actual', detail: shapeOf(DELTA_FIELDS), info: 'Current values minus previous' },
]);

/** The fields on a stat object inside `stats`, `self` included. Anything else is `undefined`. */
export const STAT_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the stat' },
  { name: 'category', detail: 'string', info: 'Always "stat", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name: the authored name, with each placeholder chip replaced by that placeholder’s name' },
  { name: 'type', detail: 'string', info: 'number, percentage or another type the stat was given' },
  { name: 'description', detail: 'string', info: 'Description text of the stat' },
  { name: 'enabled', detail: 'boolean', info: 'True when the stat is on. False when a trait switched it off, or for an unknown name.' },
  { name: 'min', detail: 'number', info: 'Lower bound that results are clamped to' },
  { name: 'max', detail: 'number', info: 'Upper bound that results are clamped to' },
  { name: 'value', detail: 'number', info: 'Current value, with this turn’s AI change and regen applied' },
  { name: 'regen', detail: 'number', info: 'Regen per story hour, with traits applied' },
  { name: 'hidden', detail: 'boolean', info: 'True when the stat is hidden from the player. The AI still reads it. Set it to hide or show the stat.' },
  { name: 'descriptor', detail: 'string', info: 'Text of the band the value falls in, with chips filled in, as the AI reads it. It’s empty when no band applies.' },
  { name: 'previous', detail: 'Stat', info: 'The whole stat at the start of this turn' },
  { name: 'delta', detail: shapeOf(DELTA_MEMBERS), info: 'Every change this turn made to the stat, by source' },
], SELF_WRITABLE_FIELDS, 'writable');

export { DICTIONARY_ENTRY_WRITABLE_FIELDS, DICTIONARY_WRITABLE_FIELD, PLACEHOLDER_WRITABLE_FIELD, SELF_WRITABLE_FIELDS, TRAIT_WRITABLE_FIELD } from '@/lib/statCodeExecutor';

/** The fields on a stat's `previous`: the whole stat at the start of this turn. Read-only. */
export const PREVIOUS_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', info: 'Unique id at the start of this turn' },
  { name: 'category', detail: 'string', info: 'Always "stat", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name at the start of this turn' },
  { name: 'type', detail: 'string', info: 'number, percentage or another type the stat was given, at the start of this turn' },
  { name: 'description', detail: 'string', info: 'Description text at the start of this turn' },
  { name: 'min', detail: 'number', info: 'Lower bound at the start of this turn, with traits and code writes applied' },
  { name: 'max', detail: 'number', info: 'Upper bound at the start of this turn, with traits and code writes applied' },
  { name: 'value', detail: 'number', info: 'Value at the start of this turn' },
  { name: 'regen', detail: 'number', info: 'Regen per story hour at the start of this turn, with traits applied' },
  { name: 'hidden', detail: 'boolean', info: 'True when the stat is hidden from the player, at the start of this turn' },
  { name: 'descriptor', detail: 'string', info: 'Text of the band the value fell in at the start of this turn' },
]);

/**
 * The members of one entry in `placeholders`. An Object's `value` holds every value that applies rather than
 * one text, and its `pin` therefore takes a list. The kind is authored, so completions can state the type
 * per entry.
 */
export function placeholderEntryFields(kind: PlaceholderKindNoun): readonly SurfaceEntry[] {
  const list = kind === 'Object';
  return withAccess([
    { name: 'id', detail: 'string', info: 'Unique id of the placeholder' },
    { name: 'name', detail: 'string', info: 'Code name of the placeholder' },
    list
      ? { name: 'value', detail: 'string[]', info: 'Current values as a list, with pins applied' }
      : { name: 'value', detail: 'string', info: 'Text the placeholder reads as now, with pins applied' },
    { name: 'values', detail: 'string[]', info: 'Every value the author wrote, in order, as text. Values with weight 0 are included.' },
    { name: 'text', detail: 'string', info: 'What the prompt sees for this placeholder. A list joins with ", ".' },
    { name: 'roll', detail: '() => string', info: 'Draws one value with the author’s weights. The draw doesn’t persist.' },
    list
      ? { name: 'pin', detail: '(list) => void', info: 'Pins the placeholder to a list of text, after this run. One text pins a one-item list.' }
      : { name: 'pin', detail: '(text) => void', info: 'Pins the placeholder to any text, after this run' },
    { name: 'unpin', detail: '() => void', info: 'Clears the pin that code set, after this run. The next pin in rank applies, or the rolled value when none is left.' },
  ], [PLACEHOLDER_WRITABLE_FIELD], 'afterRun');
}

/** The members of one entry in `traits` and in an entity's `traits`. */
export const TRAIT_ENTRY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'enabled', detail: 'boolean', info: 'True when the trait is held and on. Assign a boolean to switch the trait on or off.' },
  { name: 'acquired', detail: 'boolean', info: 'True when the trait is held, on or off' },
  { name: 'id', detail: 'string', info: 'Unique id of the trait' },
  { name: 'category', detail: 'string', info: 'Always "trait", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the trait' },
  { name: 'mode', detail: 'string', info: '"optional", "alwaysOn" or "hidden"' },
  { name: 'available', detail: 'boolean', info: 'True when the trait’s requirements hold for its owner now' },
  { name: 'group', detail: 'string', info: 'Code name of the trait’s group, or empty when it has none' },
  { name: 'playerToggle', detail: 'boolean', info: 'True when the player can switch the trait during the game' },
], [TRAIT_WRITABLE_FIELD], 'afterRun');

/** The members of an owner entry that are maps. Their own entries carry the access. */
const OWNER_MAPS = ['traits', 'placeholders', 'stats'];

const BODY_INFO = 'The Body in force, slots and equipped Item Instances included, or null; assign a Body name to set it';
const ENTITY_IMAGE_INFO = 'Name of the image the entity shows first, or null; assign an image’s name to show it';
const ENTITY_SOUND_INFO = 'Name of the sound the entity plays, or null; assign a sound’s name to play it';
const INSTANCES_INFO = 'A Generic entity’s copies, one per Start in order, each with its own image, sound and layers';

/** The members of one entry in an entity's `instances`. Only `image` and `sound` take a write. */
export const GENERIC_INSTANCE_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the Start this copy runs' },
  { name: 'location', detail: 'string', info: 'Code name of the location it stands at, or empty when it stands nowhere' },
  { name: 'image', detail: 'string | null', info: 'Name of the image this instance shows first, or null; an assigned name beats the entity’s own' },
  { name: 'sound', detail: 'string | null', info: 'Name of the sound this instance plays, or null; an assigned name beats the entity’s own' },
  { name: 'layers', detail: 'object', info: 'The Layers of the Layered Image this instance shows, by name; a value set here beats the entity’s own' },
], ['image', 'sound'], 'writable');

const HELD_EFFECTS_INFO = 'The Effects it has as the script starts, soonest end first, each with its name, tags, hoursLeft and copies';
const REMOVE_EFFECTS_INFO = 'Ends every Effect it has with this tag, in any letter case, when the script ends';

/** The members of `persona`. The members are read-only except `body`; a trait switches through its own `enabled`, and a
 *  stats entry takes writes to its value, min, max, regen and hidden while its identity fields stay read-only. */
export const PERSONA_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the persona entity, or empty when the player plays no entity' },
  { name: 'category', detail: 'string', info: 'Always "entity", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the persona, or empty when the player plays no entity' },
  { name: 'type', detail: 'string', info: 'Type text of the persona, or empty when it has none' },
  { name: 'pronouns', detail: 'string', info: 'Pronouns text of the persona, or empty when it has none' },
  { name: 'inScene', detail: 'boolean', info: 'True when the persona plays, false when the player plays no entity' },
  { name: 'met', detail: 'boolean', info: 'Always true for the persona' },
  { name: 'location', detail: 'string', info: 'Code name of the location the player is at, or empty in a world with no location' },
  { name: 'following', detail: 'boolean', info: 'Always false, since the persona moves with the player' },
  { name: 'waiting', detail: 'boolean', info: 'Always false, since the persona moves with the player' },
  { name: 'kind', detail: 'string', info: 'Always empty for the persona' },
  { name: 'action', detail: 'string', info: 'Always empty for the persona' },
  { name: 'held', detail: 'boolean', info: 'Always false for the persona' },
  { name: 'knownIn', detail: 'string', info: 'Always empty for the persona' },
  { name: 'knownInPlaces', detail: 'string[]', info: 'Always empty for the persona' },
  { name: 'description', detail: 'string', info: 'Full AI description of the persona, its placeholders filled in' },
  { name: 'summary', detail: 'string', info: 'Short AI summary of the persona, its placeholders filled in' },
  { name: 'aliases', detail: 'array', info: 'Other names of the persona, its placeholders filled in' },
  { name: 'traits', detail: 'object', info: 'The persona’s own traits by name, owned or linked. Use persona.traits["Two Words"] for a name with a space.' },
  { name: 'placeholders', detail: 'object', info: 'The persona’s own placeholders by name, or empty when the player plays no entity' },
  { name: 'stats', detail: 'object', info: 'The persona’s own stats by name, each a stats entry, or empty when the player plays no entity' },
  { name: 'items', detail: 'array', info: 'The Item Instances the player owns, carried and equipped, each with the fields of an Item Instance entry' },
  { name: 'effects', detail: 'array', info: HELD_EFFECTS_INFO },
  { name: 'body', detail: 'object | null', info: BODY_INFO },
  { name: 'image', detail: 'string | null', info: ENTITY_IMAGE_INFO },
  { name: 'sound', detail: 'string | null', info: ENTITY_SOUND_INFO },
  { name: 'layers', detail: 'object', info: LAYERS_INFO },
  { name: 'instances', detail: 'array', info: INSTANCES_INFO },
  { name: 'removeEffects', detail: '(tag) => void', info: REMOVE_EFFECTS_INFO },
], ['body', 'image', 'sound'], 'writable', OWNER_MAPS);

/** The members of one entry in `entities`, and of `owner`. The members are read-only; a trait switches through
 *  its own `enabled`, and a stats entry takes writes to its value, min, max, regen and hidden while its identity fields
 *  stay read-only. */
export const ENTITY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the entity' },
  { name: 'category', detail: 'string', info: 'Always "entity", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the entity' },
  { name: 'type', detail: 'string', info: 'Type text of the entity, or empty when it has none' },
  { name: 'pronouns', detail: 'string', info: 'Pronouns text of the entity, or empty when it has none' },
  { name: 'inScene', detail: 'boolean', info: 'True when the Entities tab lists the entity under In Scene' },
  { name: 'met', detail: 'boolean', info: 'True when the player has met the entity, so they see its name, and never false again' },
  { name: 'location', detail: 'string', info: 'Code name of its own location: the player’s for a follower, empty for a Generic entity or no position' },
  { name: 'following', detail: 'boolean', info: 'True when the entity follows the player' },
  { name: 'waiting', detail: 'boolean', info: 'True when the entity stopped following and waits where it stands' },
  { name: 'kind', detail: 'string', info: 'unique or generic, or empty when the entity has no kind, and unique for an entity the story added' },
  { name: 'action', detail: 'string', info: 'What its routine row does now: stay, wander or patrol, or empty with no row in force' },
  { name: 'held', detail: 'boolean', info: 'True when the narration or a script moved it off its routine, even with no action' },
  { name: 'knownIn', detail: 'string', info: 'Where the AI receives it while it’s not present: nowhere, nearby, or picked for the places in knownInPlaces' },
  { name: 'knownInPlaces', detail: 'string[]', info: 'Code names of the locations Known In picks, or empty unless knownIn is picked' },
  { name: 'description', detail: 'string', info: 'Full AI description of the entity, its placeholders filled in' },
  { name: 'summary', detail: 'string', info: 'Short AI summary of the entity, its placeholders filled in' },
  { name: 'aliases', detail: 'array', info: 'Other names of the entity, its placeholders filled in' },
  { name: 'traits', detail: 'object', info: 'The entity’s own traits by name, owned or linked. Use entities.Mira.traits["Two Words"] for a name with a space.' },
  { name: 'placeholders', detail: 'object', info: 'The entity’s own placeholders by name. Use entities.Mira.placeholders["Two Words"] for a name with a space.' },
  { name: 'stats', detail: 'object', info: 'The entity’s own stats by name, each with the fields of a stats entry. Entries take writes to value, min, max, regen and hidden. Use entities.Mira.stats["Two Words"] for a name with a space.' },
  { name: 'items', detail: 'array', info: 'The Item Instances the entity owns, carried and equipped, each with the fields of an Item Instance entry' },
  { name: 'effects', detail: 'array', info: HELD_EFFECTS_INFO },
  { name: 'body', detail: 'object | null', info: BODY_INFO },
  { name: 'image', detail: 'string | null', info: ENTITY_IMAGE_INFO },
  { name: 'sound', detail: 'string | null', info: ENTITY_SOUND_INFO },
  { name: 'layers', detail: 'object', info: LAYERS_INFO },
  { name: 'instances', detail: 'array', info: INSTANCES_INFO },
  { name: 'move', detail: '(nameOrId) => void', info: 'Moves a Unique entity to a location when the turn ends and ends a follow, for a while. A Generic entity ignores it, and a name the world has no location for stops the script with an error.' },
  { name: 'follow', detail: '() => void', info: 'Makes a Unique entity follow the player when the turn ends, past a locked row and Can Also Go. A Generic entity ignores it.' },
  { name: 'unfollow', detail: '() => void', info: 'Stops a Unique entity following or waiting when the turn ends, so it goes back to its usual places. A Generic entity ignores it.' },
  { name: 'meet', detail: '() => void', info: 'Makes the player meet the entity, so they see its name. Ignored when met is already true.' },
  { name: 'diary', detail: '(line) => void', info: 'Adds a line to the entity’s diary for this turn, after the AI’s entry. An entity the game doesn’t have stops the script with an error.' },
  { name: 'removeEffects', detail: '(tag) => void', info: REMOVE_EFFECTS_INFO },
], ['body', 'image', 'sound'], 'writable', OWNER_MAPS);

/** The members of one Item Instance, in `items[x].instances`, an entity's `items` or a location's `items`. Only `image`
 *  takes a write; a verb's change applies when the script ends. */
export const ITEM_INSTANCE_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the Item Instance' },
  { name: 'category', detail: 'string', info: 'Always "itemInstance", the kind of entry this is' },
  { name: 'item', detail: 'string', info: 'Code name of its item, a key of items' },
  { name: 'owner', detail: 'string', info: 'Code name of the entity that owns it, the persona included, or empty while it lies at a location' },
  { name: 'location', detail: 'string', info: 'Code name of the location it lies at, or empty while an entity owns it' },
  { name: 'quantity', detail: 'number', info: 'How many it holds' },
  { name: 'equipped', detail: 'boolean', info: 'True when it’s equipped' },
  { name: 'slot', detail: 'string', info: 'Name of the slot it’s equipped in, or empty when it’s carried. An All of item reads its first listed slot.' },
  { name: 'hidden', detail: 'boolean', info: 'True when the player can’t see it' },
  { name: 'unidentified', detail: 'boolean', info: 'True when the player sees its item’s unidentified face' },
  { name: 'uses', detail: 'number', info: 'Uses left, or null when its item has no Uses' },
  { name: 'state', detail: 'string', info: 'Its State word, or null when it has none' },
  { name: 'image', detail: 'string | null', info: 'Name of the image it shows, or null; assign an image’s name to show it' },
  { name: 'layers', detail: 'object', info: LAYERS_INFO },
  { name: 'lose', detail: '(quantity?) => void', info: 'Removes it, or the quantity you pass. Bound doesn’t stop a script.' },
  { name: 'moveTo', detail: '(to, quantity?) => void', info: 'Moves it, or the quantity you pass, to an entity, the persona or a location, by entry or by name' },
  { name: 'equip', detail: '(slot?) => void', info: 'Equips it in the slot you name, by name, or in the first free slot its item lists. Unequips the one equipped longest when the slot is full.' },
  { name: 'unequip', detail: '() => void', info: 'Unequips it. It stays owned.' },
  { name: 'use', detail: '() => void', info: 'Uses it once, as Use does' },
  { name: 'reveal', detail: '(quantity?) => void', info: 'Makes it visible to the player when it’s hidden, else identifies it when it’s unidentified. Acts on the quantity you pass, or all of it.' },
  { name: 'setUses', detail: '(uses) => void', info: 'Sets its uses left, from 0 up to its item’s Uses' },
  { name: 'setState', detail: '(state) => void', info: 'Sets its State word. An empty string clears it.' },
], ['image'], 'writable');

/** The members of one entry in `items`, and of an item script's `self`. */
export const ITEM_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', info: 'Unique id of the item' },
  { name: 'category', detail: 'string', info: 'Always "item", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the item' },
  { name: 'unidentifiedName', detail: 'string', info: 'Name the player sees on an unidentified Item Instance, or empty when blank' },
  { name: 'unidentifiedDescription', detail: 'string', info: 'Description the player sees on an unidentified Item Instance, or empty when blank' },
  { name: 'placeholders', detail: 'object', info: 'The item’s own placeholders by name. Use items.Lamp.placeholders["Two Words"] for a name with a space.' },
  { name: 'instances', detail: 'array', info: 'Every Item Instance of the item, each with the fields of an Item Instance entry' },
  { name: 'give', detail: '(to, quantity?) => void', info: 'Gives a new Item Instance to an entity, the persona or a location, by entry or by name' },
], ['placeholders']);

/** The members of one entry in `currencies`. The fields are read-only; a settled payment lands when the script ends. */
export const CURRENCY_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', info: 'Unique id of the Currency' },
  { name: 'category', detail: 'string', info: 'Always "currency", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the Currency' },
  { name: 'kind', detail: 'string', info: '"stat", "items" or "name": what backs the Currency' },
  { name: 'balance', detail: '(owner) => number | null', info: 'What an entity or the persona has, by entry or by name, or null when it has no balance. Counts every write so far, this script’s own included.', keptOnReadOnly: true },
  { name: 'pay', detail: '(payer, payee, amount) => { paid, reason }', info: 'Moves money as the game does, with change, and answers { paid, reason }. A null payer is income and a null payee takes the money out of the world.' },
]);

/** The members of one entry in `effects`. The fields are read-only; a verb's change applies when the script ends. */
export const EFFECT_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  { name: 'id', detail: 'string', info: 'Unique id of the Effect' },
  { name: 'category', detail: 'string', info: 'Always "effect", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the Effect' },
  { name: 'description', detail: 'string', info: 'Description of the Effect' },
  { name: 'tags', detail: 'string[]', info: 'Tags of the Effect, which removeEffects matches' },
  { name: 'apply', detail: '(to, hours? | { hours?, power?, from? }) => void', info: 'Gives the Effect to an entity or the persona for its own duration, the hours you pass, "instant" or "permanent". `power` multiplies its stat rows, and `from` names who applies it.' },
  { name: 'remove', detail: '(from) => void', info: 'Ends every copy of the Effect that an entity or the persona has, by entry or by name' },
]);

/** The members of one entry in a dictionary's `entries`. Only `enabled` and `constant` take a write. */
export const DICTIONARY_ENTRY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the entry' },
  { name: 'category', detail: 'string', info: 'Always "dictionaryEntry", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the entry' },
  { name: 'keys', detail: 'string[]', info: 'Trigger Keywords of the entry, where a match in a message activates it' },
  { name: 'value', detail: 'string', info: 'Value of the entry: the text the AI gets when the entry activates' },
  { name: 'enabled', detail: 'boolean', info: 'True when the entry is on and can activate' },
  { name: 'constant', detail: 'boolean', info: 'True when the AI gets the entry on every turn, with no keyword match' },
], DICTIONARY_ENTRY_WRITABLE_FIELDS, 'writable');

/** The members of one entry in `dictionaries`. Only `enabled` takes a write. */
export const DICTIONARY_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'id', detail: 'string', info: 'Unique id of the dictionary' },
  { name: 'category', detail: 'string', info: 'Always "dictionary", the kind of entry this is' },
  { name: 'name', detail: 'string', info: 'Code name of the dictionary' },
  { name: 'enabled', detail: 'boolean', info: 'True when the dictionary is on, so the AI can get its entries. A dictionary the player turned off is an unknown name.' },
  { name: 'entries', detail: 'object', info: 'The dictionary’s entries by name, each with id, category, name, keys, value, enabled and constant. It lists disabled entries too. Use dictionaries.Lore.entries["Two Words"] for a name with a space.' },
  { name: 'placeholders', detail: 'object', info: 'The dictionary’s own placeholders by name. Use dictionaries.Lore.placeholders["Two Words"] for a name with a space.' },
], [DICTIONARY_WRITABLE_FIELD], 'writable', [...OWNER_MAPS, 'entries']);

/** Built-ins the VM already has. Listed so a reference to one isn't flagged, and so completions offer the
 *  handful that scripts use rather than everything a JS engine defines. */
export const SANDBOX_BUILTINS: readonly SurfaceEntry[] = [
  { name: 'Math', detail: 'object', info: 'min, max, round, floor, abs, random and the rest' },
  { name: 'JSON', detail: 'object', info: 'parse and stringify' },
  { name: 'Number', detail: 'function', info: 'Converts a value to a number, with Number.isFinite and related functions on it' },
  { name: 'String', detail: 'function', info: 'Converts a value to a string' },
  { name: 'Boolean', detail: 'function', info: 'Converts a value to true or false' },
  { name: 'Array', detail: 'function', info: 'Array.isArray, Array.from' },
  { name: 'Object', detail: 'function', info: 'Object.keys, Object.values, Object.entries' },
  { name: 'Date', detail: 'function', info: 'Real-world clock. For story time, use clock.' },
  { name: 'parseInt', detail: 'function', info: 'Reads a whole number out of a string' },
  { name: 'parseFloat', detail: 'function', info: 'Reads a decimal number out of a string' },
  { name: 'isNaN', detail: 'function', info: 'True when a value isn’t a number' },
  { name: 'isFinite', detail: 'function', info: 'True when a value is a finite number' },
  { name: 'NaN', detail: 'number', info: 'The not-a-number value' },
  { name: 'Infinity', detail: 'number', info: 'Positive infinity' },
  { name: 'undefined', detail: 'undefined', info: 'The absent value' },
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
    { name: 'min', detail: '(...n) => number', info: 'Picks the smallest of its arguments' },
    { name: 'max', detail: '(...n) => number', info: 'Picks the largest of its arguments' },
    { name: 'round', detail: '(n) => number', info: 'Rounds to the nearest whole number, with halves rounding up' },
    { name: 'floor', detail: '(n) => number', info: 'Rounds down to a whole number' },
    { name: 'ceil', detail: '(n) => number', info: 'Rounds up to a whole number' },
    { name: 'trunc', detail: '(n) => number', info: 'Drops the fractional part, toward zero' },
    { name: 'abs', detail: '(n) => number', info: 'Finds the distance from zero, never negative' },
    { name: 'sign', detail: '(n) => number', info: 'Reads the sign as -1, 0 or 1' },
    { name: 'pow', detail: '(n, exp) => number', info: 'Raises the first argument to the second' },
    { name: 'sqrt', detail: '(n) => number', info: 'Takes the square root' },
    { name: 'hypot', detail: '(...n) => number', info: 'Takes the square root of the sum of the squares' },
    { name: 'log', detail: '(n) => number', info: 'Takes the natural logarithm' },
    { name: 'exp', detail: '(n) => number', info: 'Raises e to the given power' },
    { name: 'random', detail: '() => number', info: 'Draws a number from 0 up to but not including 1, reseeded each run' },
    { name: 'PI', detail: 'number', info: 'Ratio of a circle’s circumference to its diameter' },
    { name: 'E', detail: 'number', info: 'Base of the natural logarithm' },
  ],
  JSON: [
    { name: 'parse', detail: '(text) => any', info: 'Reads a value back out of JSON text' },
    { name: 'stringify', detail: '(value) => string', info: 'Writes a value as JSON text' },
  ],
  Object: [
    { name: 'keys', detail: '(obj) => string[]', info: 'Lists the object’s own property names' },
    { name: 'values', detail: '(obj) => any[]', info: 'Lists the object’s own property values' },
    { name: 'entries', detail: '(obj) => any[][]', info: 'Lists one [name, value] pair per own property' },
    { name: 'assign', detail: '(target, ...src) => obj', info: 'Copies properties onto the first object' },
    { name: 'fromEntries', detail: '(pairs) => obj', info: 'Builds an object from [name, value] pairs' },
    { name: 'freeze', detail: '(obj) => obj', info: 'Stops further changes to an object' },
  ],
  Number: [
    { name: 'isFinite', detail: '(n) => boolean', info: 'True when the value is a number and not infinite' },
    { name: 'isInteger', detail: '(n) => boolean', info: 'True when the value is a whole number' },
    { name: 'isNaN', detail: '(n) => boolean', info: 'True when the value is the not-a-number value' },
    { name: 'parseFloat', detail: '(text) => number', info: 'Reads a decimal number out of a string' },
    { name: 'parseInt', detail: '(text) => number', info: 'Reads a whole number out of a string' },
    { name: 'EPSILON', detail: 'number', info: 'Smallest gap between two representable numbers near 1' },
    { name: 'MAX_SAFE_INTEGER', detail: 'number', info: 'Largest whole number that stays exact' },
    { name: 'MIN_SAFE_INTEGER', detail: 'number', info: 'Smallest whole number that stays exact' },
  ],
  Array: [
    { name: 'isArray', detail: '(value) => boolean', info: 'True when the value is an array' },
    { name: 'from', detail: '(value, fn?) => any[]', info: 'Builds an array from anything list-shaped' },
    { name: 'of', detail: '(...items) => any[]', info: 'Builds an array from its arguments' },
  ],
  String: [
    { name: 'fromCharCode', detail: '(...codes) => string', info: 'Builds a string from character codes' },
    { name: 'raw', detail: '(strings, ...v) => string', info: 'Reads a template literal with its escapes as written' },
  ],
  Boolean: [],
  Date: [
    { name: 'now', detail: '() => number', info: 'Real-world milliseconds since 1970. The story clock is clock.elapsedHours.' },
    { name: 'parse', detail: '(text) => number', info: 'Reads a date string as milliseconds' },
    { name: 'UTC', detail: '(y, m, ...) => number', info: 'Converts a date given in UTC parts to milliseconds' },
  ],
}));

/** Names a reference may use without being a typo, beyond the sandbox's own. Language-level things the
 *  grammar reports as variables, plus the errors QuickJS defines. */
export const LANGUAGE_NAMES: readonly string[] = [
  'this', 'arguments', 'globalThis', 'Error', 'TypeError', 'RangeError', 'SyntaxError',
  'ReferenceError', 'Symbol', 'Map', 'Set', 'Promise', 'RegExp', 'Function',
];

/** Stat code's whole surface, as the editor and its reader take it. */
export const STAT_CODE_SURFACE: CodeSurface = {
  kind: 'stat',
  label: 'a stat script',
  globals: SANDBOX_GLOBALS,
  builtins: SANDBOX_BUILTINS,
  members: new Map([...BUILTIN_MEMBERS, ['location', LOCATION_MEMBERS], ['memories', MEMORY_MEMBERS], ['turn', TURN_MEMBERS], ['opening', OPENING_MEMBERS], ['world', WORLD_MEMBERS]]),
  languageNames: LANGUAGE_NAMES,
  // The Variable menu is the drill tree in `statCodeVariableTree`.
  missingReturn: 'This script never returns a number or sets self.value. The stat keeps its value.',
  statMaps: true,
  guide: STAT_CODE_GUIDE_LINKS,
};

/** A trait's own entry as its script's `self` reads it: no field takes a write. */
export const SELF_TRAIT_FIELDS: readonly SurfaceEntry[] = readOnlyEntries(TRAIT_ENTRY_FIELDS.map((entry) =>
  (entry.name === TRAIT_WRITABLE_FIELD ? { ...entry, info: 'True when the trait is held and on' } : entry)));

/** A trait script's surface: stat code's, with `self` as the trait and nothing owed back. */
export const TRAIT_SCRIPT_SURFACE: CodeSurface = {
  ...STAT_CODE_SURFACE,
  kind: 'trait',
  label: 'a trait script',
  globals: SANDBOX_GLOBALS.map((entry) => {
    if (entry.name === 'self') {
      return { name: 'self', detail: 'Trait', info: 'The trait this script belongs to. Switch a trait through traits or owner.traits.', access: 'readOnly' };
    }
    return entry.name === 'owner'
      ? { ...entry, info: 'The entity this trait belongs to, with the fields of an entities entry. It’s empty for a global trait. Use owner.stats["Two Words"] for a name with a space.' }
      : entry;
  }),
  missingReturn: null,
  selfIs: 'trait',
};

/** The fields of `trait` in a When a Trait Switches script: the trait that switched, after the switch. */
export const SWITCHED_TRAIT_FIELDS: readonly SurfaceEntry[] = readOnlyEntries([
  ...TRAIT_ENTRY_FIELDS.map((entry) => (entry.name === TRAIT_WRITABLE_FIELD
    ? { ...entry, info: 'True when the switch turned the trait on. False when it turned it off.' } : entry)),
  { name: 'owner', detail: 'string', info: 'Code name of the entity the trait belongs to, or empty for a global trait' },
]);

/** `trait`, which only a When a Trait Switches script reads. */
export const SWITCHED_TRAIT_GLOBAL: SurfaceEntry = {
  name: 'trait', detail: 'Trait', access: 'readOnly',
  info: 'The trait that switched. Its enabled field tells you which way.',
};

/** The fields of `narration` in a During AI Output script. Only `sentence` takes a write. */
export const NARRATION_FIELDS: readonly SurfaceEntry[] = withAccess([
  { name: 'sentence', detail: 'string', info: 'The completed sentence this script runs on. Assign it, or return a string, to overwrite it.' },
  { name: 'sent', detail: 'string[]', info: 'The earlier sentences the reveal already released' },
  { name: 'buffered', detail: 'string[]', info: 'The complete sentences the reveal still has queued, whose scripts already ran' },
  { name: 'full', detail: 'string', info: 'Everything received so far, the sentence and the partial tail included' },
  { name: 'index', detail: 'number', info: 'The position of the sentence in the reply, from 0' },
], ['sentence'], 'writable');

/** `narration`, which only a During AI Output script reads. */
export const NARRATION_GLOBAL: SurfaceEntry = {
  name: 'narration', detail: shapeOf(NARRATION_FIELDS),
  info: 'The narration around the completed sentence this script runs on. Assign narration.sentence to overwrite the sentence.',
};

/** `player.show`, the one call a During AI Output script can make. */
const SHOW_CALL_ENTRY: SurfaceEntry = {
  name: 'show', detail: "(name, { size, wrap }?) => void",
  info: 'Shows a Media List image in the story. Before the AI and At Game Start put it above the narration. After the AI puts it below, and During AI Output after the sentence. Size is small, medium or large. In During AI Output, wrap is block, left or right. It persists with the turn, and the AI never gets it.',
};

/** The calls on `player`, in the order the guide lists them. */
export const PLAYER_CALL_ENTRIES: readonly SurfaceEntry[] = [
  { name: 'tell', detail: '(text) => void', info: 'Shows the player a message under the narration. It persists with the turn, and the AI never gets it.' },
  { name: 'toast', detail: '(text) => void', info: 'Shows the player a toast. It isn’t saved.' },
  SHOW_CALL_ENTRY,
  { name: 'confirm', detail: '(question) => boolean', info: 'Asks a yes or no question and waits for the answer' },
  { name: 'ask', detail: '(question, options, { multiple }?) => any', info: 'Asks the player to pick from text or { label, value } options, and waits. The result is the value picked, or a list with multiple.' },
  { name: 'input', detail: '(question, placeholder?) => string', info: 'Asks the player for typed text and waits for the answer' },
];

/** `player`, which every script reads except a During AI Output one. */
export const PLAYER_GLOBAL: SurfaceEntry = {
  name: 'player', detail: shapeOf(PLAYER_CALL_ENTRIES),
  info: 'The human playing, not the entity they play. Tell or ask them through its calls. A call that asks waits for the answer, with no await.',
};

const OUTPUT_PLAYER_CALLS: readonly SurfaceEntry[] = [SHOW_CALL_ENTRY];

/** `player` in a During AI Output script: a sentence can't wait on the player, so only `show` runs (Q5). */
export const OUTPUT_PLAYER_GLOBAL: SurfaceEntry = {
  name: 'player', detail: shapeOf(OUTPUT_PLAYER_CALLS),
  info: 'The human playing. In During AI Output, only player.show runs: the other calls can’t run while the narration streams.',
};

/** The `args` fields an item event records, by name. The surface lists only the fields named here. */
const ITEM_ARGS_ENTRIES: Partial<Record<ItemArgsField, SurfaceEntry>> = {
  by: {
    name: 'by', detail: "'story' | 'player' | 'script' | 'rule'", access: 'readOnly',
    info: 'What caused the event: the story, the player’s Inventory panel, a script’s write, or a rule such as a Becomes result or a forced unequip',
  },
  from: {
    name: 'from', detail: 'object | null', access: 'readOnly',
    info: 'Where the Item Instance came from: persona, an entity or a location. It’s null when the Item Instance is new.',
  },
  to: {
    name: 'to', detail: 'object | null', access: 'readOnly',
    info: 'Where the Item Instance went: persona, an entity or a location. It’s null when the Item Instance is gone for good.',
  },
  purchase: {
    name: 'purchase', detail: '{ price, currency } | null', access: 'readOnly',
    info: 'The buy that moved the Item Instance: the whole buy’s price in the Currency’s base unit, and the Currency’s name. Both are null when the buy moved no money. purchase is null when no one bought it.',
  },
  quantity: { name: 'quantity', detail: 'number', info: 'How many the event moved', access: 'readOnly' },
  target: {
    name: 'target', detail: 'object | null', access: 'readOnly',
    info: 'The Item Instance the use acted on, such as the lantern oil was poured into. It’s null when the use named none or that Item Instance is gone.',
  },
};

/** The `args` fields of an item timing, in the order `args` lists them. */
export const itemArgsMembers = (timing: ItemScriptTiming): SurfaceEntry[] =>
  ITEM_ARGS_FIELDS[timing].flatMap((field) => ITEM_ARGS_ENTRIES[field] ?? []);

const ITEM_ARGS_INFO = 'What the item event passed this script';
const ITEM_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', info: ITEM_ARGS_INFO, access: 'readOnly' };

/** The `args` fields a trait switch passes. */
const SWITCH_ARGS_MEMBERS: SurfaceEntry[] = [{
  name: 'by', detail: "'player' | 'script' | 'rule'", access: 'readOnly',
  info: 'What switched the trait: the player in the Traits tab, a script’s write, or a rule such as a gate or another trait turning it off',
}];
const SWITCH_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', info: 'What the trait switch passed this script', access: 'readOnly' };
const EMPTY_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', info: 'Empty in this timing', access: 'readOnly' };
const EACH_TURN_ARGS_MEMBERS: SurfaceEntry[] = [{
  name: 'minutes', detail: 'number', access: 'readOnly', info: 'Story minutes the turn took. A 3-hour rest reads 180.',
}];
const EACH_TURN_ARGS_GLOBAL: SurfaceEntry = { name: 'args', detail: '{}', info: 'What the turn passed this script', access: 'readOnly' };

/** `instance`, which an item timing's script reads. */
export const INSTANCE_GLOBAL: SurfaceEntry = {
  name: 'instance', detail: shapeOf(ITEM_INSTANCE_FIELDS), access: 'readOnly',
  info: 'The Item Instance the event happened to. Once it’s gone, it holds its fields from before the event.',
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
 *  `args` lists the timing's own fields, and an item timing adds `instance`. */
export const scriptSurface = (surface: CodeSurface, timing: ScriptTiming): CodeSurface => {
  const objects = timingObjects(timing);
  const item = isItemTiming(timing);
  const switched = timing === 'switch';
  const eachTurn = isEffectTiming(timing);
  const args = item ? itemArgsMembers(timing) : switched ? SWITCH_ARGS_MEMBERS : eachTurn ? EACH_TURN_ARGS_MEMBERS : [];
  const argsGlobal = item ? ITEM_ARGS_GLOBAL : switched ? SWITCH_ARGS_GLOBAL : eachTurn ? EACH_TURN_ARGS_GLOBAL : EMPTY_ARGS_GLOBAL;
  return {
    ...surface,
    globals: [
      ...surface.globals, ...objects.map(({ global }) => global), ...(switched ? [SWITCHED_TRAIT_GLOBAL] : []),
      { ...argsGlobal, detail: args.length ? shapeOf(args) : '{}' },
      ...(item ? [INSTANCE_GLOBAL] : []),
    ],
    members: new Map([
      ...surface.members, ...objects.map(({ global, members }) => [global.name, members] as const), ['args', args],
      ...(item ? [['instance', ITEM_INSTANCE_FIELDS] as const] : []),
      ...(timing === 'after' ? [['turn', AFTER_TURN_MEMBERS] as const] : []),
    ]),
  };
};

/** A world script's surface: stat code's, with `self` and `owner` empty and nothing owed back (Q31). */
export const WORLD_SCRIPT_SURFACE: CodeSurface = {
  ...STAT_CODE_SURFACE,
  kind: 'world',
  label: 'a world script',
  globals: SANDBOX_GLOBALS.map((entry) => (entry.name === 'self' || entry.name === 'owner'
    ? { name: entry.name, detail: 'object', info: 'Empty in a world script', access: 'readOnly' }
    : entry)),
  missingReturn: null,
  selfIs: 'empty',
};

/** An item script's surface: a world script's, with `self` as the item and `owner` as the Item Instance's owner (Q67). */
export const ITEM_SCRIPT_SURFACE: CodeSurface = {
  ...WORLD_SCRIPT_SURFACE,
  kind: 'item',
  label: 'an item script',
  globals: SANDBOX_GLOBALS.map((entry) => (entry.name === 'self'
    ? { name: 'self', detail: shapeOf(ITEM_FIELDS), info: 'The item this script belongs to, as its items entry', access: 'readOnly' }
    : entry.name === 'owner'
      ? { ...entry, info: 'The entity that owns the Item Instance, with the fields of an entities entry. It’s empty while the Item Instance lies at a location.' }
      : entry)),
};

/** An Effect script's surface: a world script's, with `self` as the Effect and `owner` as the character that has it (R28). */
export const EFFECT_SCRIPT_SURFACE: CodeSurface = {
  ...WORLD_SCRIPT_SURFACE,
  kind: 'effect',
  label: 'an Effect script',
  globals: SANDBOX_GLOBALS.map((entry) => (entry.name === 'self'
    ? { name: 'self', detail: shapeOf(EFFECT_FIELDS), info: 'The Effect this script belongs to, as its effects entry', access: 'readOnly' }
    : entry.name === 'owner'
      ? { ...entry, info: 'The entity or persona that has the Effect, with the fields of an entities entry' }
      : entry)),
};

/** Each home's surface, by the kind of home a script is on. */
export const SCRIPT_SURFACES = {
  stat: STAT_CODE_SURFACE, trait: TRAIT_SCRIPT_SURFACE, world: WORLD_SCRIPT_SURFACE, item: ITEM_SCRIPT_SURFACE, effect: EFFECT_SCRIPT_SURFACE,
} as const;

/**
 * The stat-code name an unknown identifier was most likely meant to be, or null when nothing is close
 * enough to be worth suggesting. Case-insensitive, so `Stats` still points at `stats`.
 */
export function nearestSurfaceName(name: string, extra: readonly string[] = []): string | null {
  return nearestName(name, [...surfaceKnownNames(STAT_CODE_SURFACE), ...extra]);
}
