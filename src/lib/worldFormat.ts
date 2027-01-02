/**
 * The world detector: the lowest world format whose shape a raw world uses. One entry per release that broke
 * the reader of the release before it; the evidence for each is the spec's world format table. Signals read
 * raw JSON of any age, before `migrateWorld`, so each one tests only the new shape its release wrote.
 */

import { codeOnly } from './codeOnly';

/** What one walk of a raw world collects for the signals. */
export interface WorldShape {
  /** Every object in the tree, with the key that holds it (an array item takes its array's key). */
  objects: Array<{ key: string; value: Record<string, unknown> }>;
  /** Every Condition: the object items of a Requirement's `all` list. */
  conditions: Record<string, unknown>[];
  /** Every script and stat-code text. */
  code: string[];
  /** Whether authored text holds the Player Name macro. */
  userMacro: boolean;
  /** Whether authored text holds the Character Name macro. */
  charMacro: boolean;
  overview: Record<string, unknown>;
}

export interface WorldSignal {
  /** What the release wrote, in a few words. */
  name: string;
  test: (shape: WorldShape) => boolean;
}

export interface WorldFormatEntry {
  format: number;
  /** The first release that reads this format. */
  release: string;
  signals: WorldSignal[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const USER_MACRO = /\{\{\s*user\s*\}\}/i;
const CHAR_MACRO = /\{\{\s*char\s*\}\}/i;
// eslint-disable-next-line no-restricted-syntax -- world field names
const CODE_KEYS = new Set(['code', 'beforeCode']);

/** One walk of a raw tree for the signals. `raw` is a world, or a record placed where a world holds it. */
export function readShape(raw: Record<string, unknown>): WorldShape {
  const shape: WorldShape = { objects: [], conditions: [], code: [], userMacro: false, charMacro: false, overview: isRecord(raw.worldOverview) ? raw.worldOverview : {} };
  const stack: Array<[string, unknown]> = [['', raw]];
  while (stack.length) {
    const [key, value] = stack.pop()!;
    if (typeof value === 'string') {
      if (CODE_KEYS.has(key)) shape.code.push(value);
      else if (!value.startsWith('data:')) {
        if (!shape.userMacro && USER_MACRO.test(value)) shape.userMacro = true;
        if (!shape.charMacro && CHAR_MACRO.test(value)) shape.charMacro = true;
      }
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (key === 'all' && isRecord(item)) shape.conditions.push(item);
        stack.push([key, item]);
      }
    } else if (isRecord(value)) {
      shape.objects.push({ key, value });
      for (const [k, v] of Object.entries(value)) stack.push([k, v]);
    }
  }
  return shape;
}

const someObject = (shape: WorldShape, test: (value: Record<string, unknown>, key: string) => boolean) =>
  shape.objects.some(({ key, value }) => test(value, key));
const someCondition = (shape: WorldShape, test: (c: Record<string, unknown>) => boolean) => shape.conditions.some(test);
const conditionKind = (...kinds: string[]) => (shape: WorldShape) => someCondition(shape, (c) => kinds.includes(c.kind as string));
const COMMENTS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;
const someCode = (pattern: RegExp) => (shape: WorldShape) => shape.code.some((text) => pattern.test(text.replace(COMMENTS, '')));
/** An entry that holds Skills, by one of the names every script has. */
const HOLDER = /(?<![.\w$])(?:owner|persona|args\s*\??\.\s*targets\s*(?:\?\.\s*)?\[[^\]]*\]|entities\s*(?:\??\.\s*[^\s.?[\]()]+|(?:\?\.\s*)?\[[^\]]*\]))/.source;
/** A holder's own list, read by path or taken out by name. */
const HELD_SKILLS_READ = new RegExp(String.raw`${HOLDER}\s*\??\.\s*skills\b|\{[^{}]*(?<![.\w$])skills\b[^{}]*\}\s*=\s*${HOLDER}(?!\s*[.[?]|[\w$])`);
/** `skills` as code reads the world's table. */
const SKILLS_READ = /(?<![.\w$])skills\s*(?:\?\.\s*)?[.[]|\bObject\s*\.\s*(?:keys|values|entries)\s*\(\s*skills\s*\)/;
/** A `skills` the script makes itself: a declaration, a plain write, or a parameter. */
const OWN_SKILLS = /\b(?:const|let|var)\b(?:(?!\b(?:of|in)\b)(?:[^=;\n]|(?<=[,{[]\s*)\n))*(?<![.\w$])skills\b|(?<![.\w$])skills\s*=(?!=)|(?<!\bObject\s*\.\s*(?:keys|values|entries)\s*)\([^()]*(?<![.\w$])skills\s*[,)=}\]](?:[^()]*\))?\s*(?:=>|\{)/;
const readsSkills = (text: string): boolean => {
  if (!text.includes('skills')) return false;
  const code = codeOnly(text);
  return HELD_SKILLS_READ.test(code) || (SKILLS_READ.test(code) && !OWN_SKILLS.test(code));
};
const listOf = (record: Record<string, unknown>, key: string): unknown[] => (Array.isArray(record[key]) ? record[key] as unknown[] : []);
/** The lists a placeholder sits in: a world's or record's own, and an off-world record's carried shared ones. */
// eslint-disable-next-line no-restricted-syntax -- world field names
const PLACEHOLDER_KEYS = new Set(['placeholders', 'sharedPlaceholders']);
const nonEmpty = (v: unknown) => Array.isArray(v) && v.length > 0;
/** An Item Effects or Skill Effects chip in a custom prompt, with or without its note. An older app sends its tag as text. */
const EFFECTS_CHIP = /<(?:ITEM|SKILL) EFFECTS[|>]/;
/** A chip whose Prepend or Append holds a double quote. An older app sends the whole tag as text. */
const QUOTED_AFFIX = /\|(?:pre|post)json="/;
const somePrompt = (prompts: unknown, pattern: RegExp): boolean =>
  isRecord(prompts) && Object.values(prompts).some((text) => typeof text === 'string' && pattern.test(text));

/** Every world format, oldest first. Format 1 is the shape v2.17.0 reads and has no signal. */
/* eslint-disable no-restricted-syntax -- world format signal ids, matched by name */
export const WORLD_FORMATS: readonly WorldFormatEntry[] = [
  { format: 1, release: '2.17.0', signals: [] },
  {
    format: 2,
    release: '2.19.0',
    signals: [
      { name: 'stat code on the by-name sandbox', test: someCode(/\bself\b|\bstats\s*\[\s*['"`]|\bstats\.(?!find\b|filter\b|map\b|forEach\b|some\b|every\b|reduce\b|length\b)[A-Za-z_$]|\bplaceholders\b|\btraits\b/) },
    ],
  },
  {
    format: 3,
    release: '3.0.0',
    signals: [
      { name: 'Openings list', test: (s) => nonEmpty(s.overview.openings) || someObject(s, (o, key) => key === 'entities' && nonEmpty(o.openings)) },
      { name: 'Player Name macro', test: (s) => s.userMacro },
    ],
  },
  {
    format: 4,
    release: '3.1.0',
    signals: [
      { name: 'Connection legs', test: (s) => someObject(s, (o, key) => key === 'connections' && (typeof o.a === 'string' || typeof o.b === 'string' || 'aToB' in o || 'bToA' in o)) },
      { name: 'persona setting split', test: (s) => s.overview.allowedPersonas === 'world' || 'startPersona' in s.overview },
      { name: 'trait pick counts', test: (s) => someObject(s, (o, key) => key === 'traitGroups' && ('maxPicks' in o || 'minPicks' in o)) },
      { name: 'Blueprints', test: (s) => someObject(s, (o, key) => ((key === 'traitGroups' || key === 'placeholderGroups') && o.system === 'blueprints') || (PLACEHOLDER_KEYS.has(key) && typeof o.blueprintId === 'string')) },
      { name: 'Character Name macro', test: (s) => s.charMacro },
    ],
  },
  {
    format: 5,
    release: '3.2.0',
    signals: [{ name: 'stat code routes', test: someCode(/\b(clock|entities|dictionaries|persona)\s*[.[]/) }],
  },
  {
    format: 6,
    release: '3.2.3',
    signals: [{ name: 'requirement rows', test: (s) => someObject(s, (o) => listOf(o, 'requires').some((row) => isRecord(row) && Array.isArray(row.all) && !('kind' in row))) }],
  },
  {
    format: 7,
    release: '3.3.0',
    signals: [
      { name: 'entity gallery objects', test: (s) => someObject(s, (o, key) => key === 'entities' && listOf(o, 'images').some(isRecord)) },
      { name: 'Condition owner key', test: (s) => someCondition(s, (c) => 'owner' in c) },
      { name: 'stat Condition', test: conditionKind('stat') },
      { name: 'Blueprints stats', test: (s) => someObject(s, (o, key) => key === 'statGroups' && o.system === 'blueprints') },
    ],
  },
  {
    format: 8,
    release: '3.3.1',
    signals: [
      { name: 'stat scripts', test: (s) => someObject(s, (o, key) => key === 'stats' && Array.isArray(o.scripts)) },
      { name: 'stat link scripts', test: (s) => someObject(s, (o, key) => key === 'statLinks' && isRecord(o.overrides) && Object.values(o.overrides).some((side) => isRecord(side) && 'scripts' in side)) },
    ],
  },
  {
    format: 9,
    release: '3.4.0',
    signals: [{ name: 'script API names', test: someCode(/\bmemories\s*\.|\.diary\s*\(|\bplayer\s*\.\s*input\b/) }],
  },
  {
    format: 10,
    release: '3.5.0',
    signals: [
      { name: 'time Condition', test: conditionKind('time') },
      { name: 'location galleries', test: (s) => someObject(s, (o, key) => key === 'locations' && nonEmpty(o.images)) },
      { name: 'Avatar store', test: (s) => 'vrmStore' in s.overview || 'legacyVrmFallback' in s.overview || someObject(s, (o, key) => key === 'entities' && 'vrmPick' in o) },
    ],
  },
  {
    format: 11,
    release: '3.6.0',
    signals: [{ name: 'item Condition', test: (s) => someCondition(s, (c) => c.kind === 'item' && (c.status === 'owned' || c.status === 'equipped')) }],
  },
  {
    format: 12,
    release: '3.7.0',
    signals: [
      { name: 'stat binding objects', test: (s) => someObject(s, (o) => listOf(o, 'morphBindings').some(isRecord)) },
      { name: 'entity kinds', test: (s) => someObject(s, (o, key) => key === 'entities' && (o.kind === 'generic' || o.kind === 'unique' || Array.isArray(o.starts))) },
    ],
  },
  {
    format: 13,
    release: '3.8.0',
    signals: [
      { name: 'Media List links', test: (s) => someObject(s, (o) => typeof o.mediaId === 'string') },
      { name: 'Routines', test: (s) => someObject(s, (o, key) => key === 'entities' && nonEmpty(o.routines)) },
      { name: 'option Condition', test: conditionKind('option') },
      { name: 'script API renames', test: someCode(/\bmemories\s*\.\s*append\b|\bitems\s*(?:\.\s*[A-Za-z_$][\w$]*|\[[^\]]*\])\s*\.\s*instances\b/) },
    ],
  },
  {
    format: 14,
    release: '3.9.0',
    signals: [
      { name: 'weather and opening Conditions', test: conditionKind('weather', 'opening') },
      { name: 'Not on a time Condition', test: (s) => someCondition(s, (c) => c.kind === 'time' && c.not === true) },
      { name: 'Layered Images and masks', test: (s) => {
        const list = s.overview.mediaList;
        const entries = isRecord(list) ? Object.values(list) : [];
        return entries.some((e) => isRecord(e) && (e.kind === 'layered' || e.kind === 'mask')) || someObject(s, (o, key) => key === 'images' && 'layered' in o);
      } },
    ],
  },
  {
    format: 15,
    release: '3.10.0',
    signals: [
      { name: 'Effects', test: (s) => someObject(s, (o, key) => key === '' && nonEmpty(o.effects)) },
      { name: 'Item Modifier Rows', test: (s) => someObject(s, (o, key) => key === 'items' && nonEmpty(o.modifiers)) },
      { name: 'Trait Modifier Rows', test: (s) => someObject(s, (o, key) => (key === 'traits' || key === 'globalTraits') && Array.isArray(o.modifiers)) },
      { name: 'Option Modifier Rows', test: (s) => someObject(s, (o, key) => key === 'options' && (nonEmpty(o.onModifiers) || nonEmpty(o.offModifiers)
        || listOf(o, 'values').some((value) => isRecord(value) && nonEmpty(value.modifiers)))) },
      { name: 'stat Enabled gate', test: (s) => someObject(s, (o, key) => (key === 'stats' && nonEmpty(o.enabledWhen))
        || (key === 'statLinks' && isRecord(o.overrides) && Object.values(o.overrides).some((side) => isRecord(side) && 'enabledWhen' in side))) },
    ],
  },
  {
    format: 16,
    release: '3.13.0',
    signals: [
      { name: 'Skills', test: (s) => someObject(s, (o, key) => key === '' && nonEmpty(o.skills)) },
      { name: 'entity Skills', test: (s) => someObject(s, (o, key) => key === 'entities' && nonEmpty(o.skills)) },
      // A row's array is `modifiers`, or a side of a Link's override; only a Grant Skill row holds this pair.
      { name: 'Grant Skill Rows', test: (s) => someObject(s, (o) => o.kind === 'skill' && typeof o.skillId === 'string') },
      { name: 'script Skill reads', test: (s) => s.code.some(readsSkills) },
      { name: 'effects chips', test: (s) => somePrompt(s.overview.promptOverrides, EFFECTS_CHIP) },
      { name: 'quoted chip affixes', test: (s) => somePrompt(s.overview.promptOverrides, QUOTED_AFFIX) },
    ],
  },
];
/* eslint-enable no-restricted-syntax */

/** The world signal `name` of world format `format`; throws when there is none, so a rename cannot drop it. */
export function worldSignal(format: number, name: string): WorldSignal {
  const signal = WORLD_FORMATS.find((entry) => entry.format === format)?.signals.find((s) => s.name === name);
  if (!signal) throw new Error(`World format ${format} has no signal "${name}".`);
  return signal;
}

/** The highest world format this app reads. */
export const WORLD_FORMAT = WORLD_FORMATS[WORLD_FORMATS.length - 1].format;

/** The lowest world format whose shape `raw` uses. Content with no signal is format 1. */
export function detectWorldFormat(raw: unknown): number {
  if (!isRecord(raw)) return 1;
  const shape = readShape(raw);
  for (let i = WORLD_FORMATS.length - 1; i > 0; i--) {
    if (WORLD_FORMATS[i].signals.some((signal) => signal.test(shape))) return WORLD_FORMATS[i].format;
  }
  return 1;
}
