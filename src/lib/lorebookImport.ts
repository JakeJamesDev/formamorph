import { randomUUID } from "@/lib/uuid";
import type { Dictionary, DictionaryEntry } from '@/types';
import { CHARACTER_NAME, canonicalImportedText } from './builtinPlaceholders';
import { escapeRegExp } from './utils';
import type { ImportReport } from './importReport';
import { i18n } from '@/i18n/instance';

/**
 * Convert an open-format lorebook into a Formamorph dictionary ("book"), or return `null` if `raw` isn't a
 * recognizable lorebook. Grounded in the Character Card V3 spec (MIT © 2024 Kwaroran — see
 * THIRD-PARTY-NOTICES.md), which documents the `Lorebook` entry shape. Also tolerates SillyTavern's World
 * Info export, whose `entries` is an object map with legacy field names (`key`/`keysecondary`/`disable`…).
 * Entry settings resolve as SillyTavern's `convertCharacterBook` reads them: `extensions` first, then the
 * top level. Agnai, NovelAI and RisuAI books are first mapped to World Info entries, as SillyTavern's
 * `convertAgnaiMemoryBook`, `convertNovelLorebook` and `convertRisuLorebook` map them.
 *
 * Not covered in v1 (documented limitations): token-budget trimming, and full V3 decorator semantics beyond
 * stripping leading `@@…` decorator lines from content.
 */

type RawEntry = Record<string, unknown>;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Read a keyword list from either an array (spec) or a comma-separated string (some ST fields). */
function asKeywordList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

/** SillyTavern's numeric positions. */
const ST_AT_DEPTH = 4;
const ST_OUTLET = 7;
const ST_BACKGROUND = new Set([0, 5, 6]); // before char, example messages top and bottom

/** A numeric position (ST) wins over the V3 `before_char`/`after_char` string. */
function readPosition(numeric: unknown, text: unknown): { position?: 'before' | 'after'; outlet: boolean } {
  if (typeof numeric === 'number') {
    return { position: ST_BACKGROUND.has(numeric) ? 'before' : 'after', outlet: numeric === ST_OUTLET };
  }
  if (typeof text === 'string') return { position: text.startsWith('before') ? 'before' : 'after', outlet: false };
  return { outlet: false };
}

/** A `/pattern/flags` key parsed as SillyTavern's `parseRegexFromString` does, or null for a plain key. */
function parseRegexKey(key: string): { pattern: string; flags: string } | null {
  const match = /^\/([\w\W]+?)\/([gimsuy]*)$/.exec(key);
  if (!match || /(^|[^\\])\//.test(match[1])) return null;
  const pattern = match[1].replaceAll('\\/', '/');
  try { new RegExp(pattern, match[2]); } catch { return null; }
  return { pattern, flags: match[2] };
}

const isOn = (v: unknown) => v === true;
const isNonBlank = (v: unknown) => typeof v === 'string' && v.trim() !== '';
const isNonZero = (v: unknown) => typeof v === 'number' && v !== 0;

/** Unapplied settings by card-book name; `camel` is the World Info spelling. */
/* eslint-disable no-restricted-syntax -- SillyTavern setting names, shown as the card names them */
const UNAPPLIED: { name: string; camel: string; reported: (v: unknown) => boolean }[] = [
  { name: 'group', camel: 'group', reported: isNonBlank },
  { name: 'outlet_name', camel: 'outletName', reported: isNonBlank },
  { name: 'automation_id', camel: 'automationId', reported: isNonBlank },
  { name: 'group_override', camel: 'groupOverride', reported: isOn },
  { name: 'prevent_recursion', camel: 'preventRecursion', reported: isOn },
  { name: 'delay_until_recursion', camel: 'delayUntilRecursion', reported: (v) => v === true || (typeof v === 'number' && v > 0) },
  { name: 'ignore_budget', camel: 'ignoreBudget', reported: isOn },
  { name: 'vectorized', camel: 'vectorized', reported: isOn },
  { name: 'group_weight', camel: 'groupWeight', reported: (v) => typeof v === 'number' && v !== 100 },
  { name: 'use_group_scoring', camel: 'useGroupScoring', reported: isOn },
  { name: 'sticky', camel: 'sticky', reported: isNonZero },
  { name: 'cooldown', camel: 'cooldown', reported: isNonZero },
  { name: 'delay', camel: 'delay', reported: isNonZero },
  { name: 'triggers', camel: 'triggers', reported: (v) => Array.isArray(v) && v.length > 0 },
  { name: 'match_persona_description', camel: 'matchPersonaDescription', reported: isOn },
  { name: 'match_character_description', camel: 'matchCharacterDescription', reported: isOn },
  { name: 'match_character_personality', camel: 'matchCharacterPersonality', reported: isOn },
  { name: 'match_character_depth_prompt', camel: 'matchCharacterDepthPrompt', reported: isOn },
  { name: 'match_scenario', camel: 'matchScenario', reported: isOn },
  { name: 'match_creator_notes', camel: 'matchCreatorNotes', reported: isOn },
];
/* eslint-enable no-restricted-syntax */

/** Strip leading V3 decorator lines (`@@position`, `@@depth`, …) from content; their semantics aren't applied. */
function stripDecorators(content: string): string {
  const lines = content.split('\n');
  let i = 0;
  while (i < lines.length && lines[i].trimStart().startsWith('@@')) i++;
  return lines.slice(i).join('\n').replace(/^\n+/, '');
}

function firstNumber(...values: unknown[]): number | undefined {
  for (const v of values) if (typeof v === 'number' && Number.isFinite(v)) return v;
  return undefined;
}

interface ConvertedEntry {
  entry: DictionaryEntry;
  unapplied: string[];
  outlet: boolean;
}

/** Convert one lorebook entry to a `DictionaryEntry`, honoring book-level scan/recursion defaults. */
function convertEntry(
  raw: RawEntry, book: { scanDepth?: number; recursive?: boolean }, character?: string,
): ConvertedEntry | null {
  const ext = isRecord(raw.extensions) ? raw.extensions : {};
  /** A setting from `extensions`, then the top level under its card-book or World Info spelling. */
  const read = (name: string, camel = name): unknown => ext[name] ?? raw[name] ?? raw[camel];

  const rawKeys = asKeywordList(raw.keys ?? raw.key);
  const canonical = canonicalImportedText(
    stripDecorators(typeof raw.content === 'string' ? raw.content : typeof raw.value === 'string' ? raw.value : ''),
  );
  // split/join, so a `$` in the name is never read as a replacement pattern.
  const value = character ? canonical.split(CHARACTER_NAME.token).join(character) : canonical;
  const constant = raw.constant === true;
  // Drop pure noise, but keep a keyless "always inject" (constant) entry.
  if (!value && rawKeys.length === 0 && !constant) return null;

  const name =
    (typeof raw.name === 'string' && raw.name) ||
    (typeof raw.comment === 'string' && raw.comment) ||
    rawKeys[0] || i18n.t(($) => $.game.lorebookImport.importedEntry);
  const unapplied: string[] = [];
  const { position, outlet } = readPosition(ext.position ?? (typeof raw.position === 'number' ? raw.position : undefined), raw.position);
  // spec uses `enabled`; ST uses `disable` (inverted). An outlet entry has no place to render.
  const enabled = !outlet && (raw.enabled != null ? raw.enabled === true : raw.disable != null ? !raw.disable : true);

  // `use_regex` is never read: ST writes it on every export. Regex is on only when every primary key is `/…/`.
  const primaryRegex = rawKeys.map(parseRegexKey);
  const useRegex = rawKeys.length > 0 && primaryRegex.every((r) => r !== null);
  const secondaryRaw = raw.selective !== false ? asKeywordList(raw.secondary_keys ?? raw.keysecondary) : [];
  let keys = rawKeys;
  let secondary = secondaryRaw;
  let caseSensitive = read('case_sensitive', 'caseSensitive') === true;
  if (useRegex) {
    const secondaryRegex = secondaryRaw.map(parseRegexKey);
    const regexFlags = [...primaryRegex, ...secondaryRegex].flatMap((r) => (r ? [r.flags] : []));
    keys = primaryRegex.map((r) => r!.pattern);
    secondary = secondaryRaw.map((key, i) => secondaryRegex[i]?.pattern ?? escapeRegExp(key));
    // Under regex, each key's flags set its case, as in ST.
    caseSensitive = !regexFlags.every((flags) => flags.includes('i'));
    if (regexFlags.some((flags) => /[msu]/.test(flags))) unapplied.push(i18n.t(($) => $.game.lorebookImport.regexFlags));
  }

  const matchWholeWords = read('match_whole_words', 'matchWholeWords') === true;
  const scanDepth = firstNumber(read('scan_depth', 'scanDepth'), book.scanDepth);
  const priority = firstNumber(raw.priority, raw.insertion_order, raw.order);
  // book-level recursive_scanning enables recursion; an ST entry can opt out via exclude_recursion.
  const recursive = book.recursive === true && read('exclude_recursion', 'excludeRecursion') !== true;

  // ST defaults useProbability to true when absent.
  /* eslint-disable i18next/no-literal-string -- SillyTavern setting names, shown as the card names them */
  const probability = read('probability');
  if (read('useProbability') !== false && typeof probability === 'number' && probability !== 100) unapplied.push('probability');
  for (const { name: setting, camel, reported } of UNAPPLIED) if (reported(read(setting, camel))) unapplied.push(setting);
  const atDepth = (ext.position ?? raw.position) === ST_AT_DEPTH;
  if (atDepth) {
    unapplied.push('depth');
    const role = read('role');
    if (typeof role === 'number' && role !== 0) unapplied.push('role');
  }
  /* eslint-enable i18next/no-literal-string */

  const entry: DictionaryEntry = { id: randomUUID(), name, key: keys, value };
  if (secondary.length) {
    entry.secondaryKeys = secondary;
    // ST `selectiveLogic`: 0 AND_ANY (default), 1 NOT_ALL, 2 NOT_ANY, 3 AND_ALL → our exclude/all flags.
    const logic = read('selectiveLogic');
    if (logic === 1) { entry.secondaryExclude = true; entry.secondaryAll = true; }
    else if (logic === 2) { entry.secondaryExclude = true; }
    else if (logic === 3) { entry.secondaryAll = true; }
  }
  if (constant) entry.constant = true;
  if (!enabled) entry.enabled = false;
  if (useRegex) entry.useRegex = true;
  if (matchWholeWords) entry.matchWholeWords = true;
  if (caseSensitive) entry.caseSensitive = true;
  if (recursive) entry.recursive = true;
  if (position) entry.position = position;
  if (scanDepth != null) entry.scanDepth = scanDepth;
  if (priority != null) entry.priority = priority;
  if (isRecord(raw.extensions)) entry.extensions = raw.extensions;
  return { entry, unapplied, outlet };
}

/** A lorebook's entries and the book-level values the conversion reads. */
interface SourceBook {
  list: RawEntry[];
  name?: unknown;
  description?: unknown;
  scanDepth?: unknown;
  recursive?: boolean;
}

const records = (v: unknown): RawEntry[] => (Array.isArray(v) ? v.filter(isRecord) : []);

/** SillyTavern puts every entry of the three foreign formats before the character. */
const ST_BEFORE_CHAR = 0;

function fromNovel(book: Record<string, unknown>): SourceBook {
  return {
    list: records(book.entries).map((e) => ({
      position: ST_BEFORE_CHAR,
      key: e.keys,
      comment: e.displayName,
      content: e.text,
      selective: false,
      order: (isRecord(e.contextConfig) ? e.contextConfig.budgetPriority : undefined) ?? 0,
      disable: !e.enabled,
    })),
  };
}

function fromAgnai(book: Record<string, unknown>): SourceBook {
  return {
    name: book.name,
    description: book.description,
    list: records(book.entries).map((e) => ({
      position: ST_BEFORE_CHAR,
      key: e.keywords,
      comment: e.name,
      content: e.entry,
      selective: false,
      order: e.weight,
      disable: !e.enabled,
    })),
  };
}

function fromRisu(book: Record<string, unknown>): SourceBook {
  return {
    list: records(book.data).map((e) => ({
      position: ST_BEFORE_CHAR,
      key: e.key,
      keysecondary: e.secondkey,
      comment: e.comment,
      content: e.content,
      constant: e.alwaysActive,
      selective: e.selective,
      order: e.insertorder,
      // Only a chance below 100 is a loss.
      probability: typeof e.activationPercent === 'number' ? Math.min(e.activationPercent, 100) : undefined,
    })),
  };
}

/** The converter for another app's format, in SillyTavern's detection order. */
function foreignReader(book: Record<string, unknown>) {
  if (book.lorebookVersion !== undefined) return fromNovel;
  if (book.kind === 'memory') return fromAgnai;
  if (book.type === 'risu') return fromRisu;
  return null;
}

/** The first candidate in another app's format, converted. */
function readForeignBook(candidates: (Record<string, unknown> | undefined)[]): SourceBook | null {
  for (const c of candidates) {
    const reader = c && foreignReader(c);
    if (reader) return reader(c);
  }
  return null;
}

/** The first candidate with World Info or card-book `entries`. */
function readGenericBook(candidates: (Record<string, unknown> | undefined)[]): SourceBook | null {
  for (const c of candidates) {
    const list = entryArray(c);
    if (c && list) {
      return { list, name: c.name, description: c.description, scanDepth: c.scan_depth, recursive: c.recursive_scanning === true };
    }
  }
  return null;
}

/** The `entries` collection from a lorebook object as an array, or `null` if absent/empty-shaped. */
function entryArray(source: Record<string, unknown> | undefined): RawEntry[] | null {
  const raw = source?.entries;
  if (Array.isArray(raw)) return raw.filter((e): e is RawEntry => !!e && typeof e === 'object');
  if (raw && typeof raw === 'object') {
    return Object.values(raw as Record<string, unknown>).filter((e): e is RawEntry => !!e && typeof e === 'object');
  }
  return null;
}

export interface LorebookOptions {
  /** The book's name when the file gives none. */
  fallbackName?: string;
  /** The name of the card that embeds the book, written in place of the char macro. */
  character?: string;
}

/** What a lorebook import gives. */
export interface LorebookImport {
  book: Dictionary;
  report: ImportReport;
}

/** The one lorebook entry point: bare lorebook files and card-embedded books both import through it. */
export function importLorebook(raw: unknown, options: LorebookOptions = {}): LorebookImport | null {
  return convertLorebook(raw, options);
}

function convertLorebook(raw: unknown, { fallbackName, character }: LorebookOptions): LorebookImport | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const data = (obj.data && typeof obj.data === 'object' ? obj.data : undefined) as Record<string, unknown> | undefined;
  const asObj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined);

  const embedded = [asObj(data?.character_book), asObj(obj.character_book)];
  // Foreign checks run first: a NovelAI book also has `entries`, which the generic path would take.
  // The generic candidates are a card's embedded book, a `{spec:'lorebook_v3',data}`, or a raw book.
  const source = readForeignBook([obj, ...embedded])
    ?? readGenericBook([embedded[0], data, embedded[1], obj]);
  if (!source) return null;

  const bookDefaults = { scanDepth: firstNumber(source.scanDepth), recursive: source.recursive };
  const converted = source.list.map((e) => convertEntry(e, bookDefaults, character)).filter((e): e is ConvertedEntry => e !== null);
  if (converted.length === 0) return null;
  const entries = converted.map((c) => c.entry);
  // Order by imported insertion order (then priority) so injection order roughly matches the source.
  entries.sort((a, b) => (a.priority ?? Number.MAX_SAFE_INTEGER) - (b.priority ?? Number.MAX_SAFE_INTEGER));

  const name =
    (typeof source.name === 'string' && source.name) ||
    (typeof data?.name === 'string' && data.name) ||
    fallbackName || i18n.t(($) => $.game.lorebookImport.importedDictionary);
  const description = typeof source.description === 'string' && source.description ? source.description : undefined;

  const report: ImportReport = {
    droppedFields: [],
    unappliedSettings: [...new Set(converted.flatMap((c) => c.unapplied))],
    outletEntries: converted.filter((c) => c.outlet).map((c) => c.entry.name),
  };
  return { book: { id: randomUUID(), name, enabled: true, ...(description ? { description } : {}), entries }, report };
}
