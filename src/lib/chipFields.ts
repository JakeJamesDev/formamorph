// The Chip Fields: every authored text field that accepts Placeholder Chips, declared once per record kind.
// Also where each record kind holds Pins.
// Imports stay light, so readers of one record join no cycle. The whole-world walk is in chipWorld.ts.

import { sortedDescriptors } from './statDescriptorGeometry';
import type {
  Connection, Dictionary, DictionaryEntry, Entity, GameLocation, Item, Placeholder, PlaceholderPin, Stat, StatGroup, StatLink,
  Trait, TraitGroup, TraitLink, WorldOverview,
} from '@/types';

/** A dot path: `*` is every item, `*bands` in threshold order. A `snapshot` is not a use, but rewrites move it. */
export interface ChipFieldPath {
  path: string;
  snapshot?: string;
}

const fields = (...paths: string[]): ChipFieldPath[] => paths.map((path) => ({ path }));
/** An Override stored as `{ value, blueprint }` under `at`. */
const override = (at: string, inside = ''): ChipFieldPath => ({ path: `${at}.value${inside}`, snapshot: `${at}.blueprint${inside}` });

/** Each record kind's Chip Fields, in editor order. */
export const CHIP_FIELDS = {
  entity: fields('name', 'strangerName', 'aliases.*', 'strangerDescription', 'playerDescription', 'aiDescription',
    'aiSummary', 'imageTags', 'pronouns', 'relationships.*.label', 'openings.*.text'),
  item: fields('name', 'unidentifiedName', 'playerDescription', 'unidentifiedDescription', 'aiDescription',
    'aiSummary', 'imageTags'),
  // `description` is the old field play still shows while the newer one is empty.
  location: fields('name', 'playerDescription', 'aiDescription', 'aiSummary', 'description', 'lockedText',
    'imageTags', 'openings.*.text'),
  connection: fields('aToB.hint', 'bToA.hint'),
  trait: fields('name', 'playerDescription', 'aiDescription'),
  traitGroup: fields('name', 'playerDescription', 'aiDescription'),
  stat: fields('name', 'description', 'descriptors.*bands.description'),
  statGroup: fields('name', 'aiDescription'),
  statLink: [override('overrides.*.description'), override('overrides.*.descriptors', '.*bands.description')],
  entry: fields('name', 'key.*', 'secondaryKeys.*', 'value'),
  overview: fields('systemPrompt', 'readme', 'introReadme', 'openings.*.text', 'promptOverrides.systemPrompt',
    'promptOverrides.choicesPrompt', 'promptOverrides.statUpdatesPrompt'),
  placeholder: fields('values.*.text'),
  copy: [override('valueOverrides.*.text')],
} satisfies Record<string, ChipFieldPath[]>;

export type ChipRecordKind = keyof typeof CHIP_FIELDS;

export interface ChipRecords {
  entity: Entity;
  item: Item;
  location: GameLocation;
  connection: Connection;
  trait: Trait;
  traitGroup: TraitGroup;
  stat: Stat;
  statGroup: StatGroup;
  statLink: StatLink;
  entry: DictionaryEntry;
  overview: WorldOverview;
  placeholder: Placeholder;
  copy: Placeholder;
}

/** The records an entity holds that have Chip Fields of their own, in the order its panel lists them. */
export const ENTITY_OWNS = [
  ['traits', 'trait'], ['traitGroups', 'traitGroup'], ['stats', 'stat'], ['statLinks', 'statLink'], ['statGroups', 'statGroup'],
] as const;

/** Dotted list paths a caller passes to `takesChips`: written inline, the lint reads them as UI text. */
export const LIST_PATHS = { openings: 'openings.*.text', secondaryKeys: 'secondaryKeys.*', values: 'values.*.text' } as const;

/** True when the field at `path` takes Chips on this record. A regex entry's keyword boxes take none. */
export function takesChips<K extends ChipRecordKind>(kind: K, path: string, record?: ChipRecords[K]): boolean {
  if (kind === 'entry' && (record as DictionaryEntry | undefined)?.useRegex && /^(key|secondaryKeys)\./.test(path)) return false;
  return CHIP_FIELDS[kind].some((field) => field.path === path);
}

/** Where a record kind holds a Pin list. `keepEmpty`: an Override's empty list still overrides. */
interface PinPath {
  path: string;
  keepEmpty?: boolean;
}

const overridePins = (inside: string, list = ''): PinPath[] =>
  ['value', 'blueprint'].map((side) => ({ path: `overrides.*.${inside}.${side}${list}`, keepEmpty: !list }));

const PIN_FIELDS = {
  location: [{ path: 'placeholderPins' }],
  trait: [{ path: 'placeholderPins' }],
  traitLink: overridePins('placeholderPins'),
  stat: [{ path: 'descriptors.*.placeholderPins' }],
  statLink: overridePins('descriptors', '.*.placeholderPins'),
  placeholder: [{ path: 'values.*.pins' }],
} satisfies Record<string, PinPath[]>;

/** The records an entity holds that have Pins. */
const ENTITY_PINNERS = [['traits', 'trait'], ['traitLinks', 'traitLink'], ['stats', 'stat'], ['statLinks', 'statLink']] as const;

export type PinRecordKind = ChipRecordKind | 'traitLink';
export interface PinRecords extends ChipRecords {
  traitLink: TraitLink;
}

const splitAll = <K extends string, F extends { path: string; snapshot?: string }>(table: Record<K, readonly F[]>) =>
  Object.fromEntries(Object.entries<readonly F[]>(table).map(([kind, list]) => [kind, list.map((field) => (
    { ...field, steps: field.path.split('.'), snapshotSteps: field.snapshot?.split('.') }
  ))])) as Record<K, (F & { steps: string[]; snapshotSteps?: string[] })[]>;

const SPLIT = splitAll<ChipRecordKind, ChipFieldPath>(CHIP_FIELDS);
const PIN_SPLIT: Partial<Record<PinRecordKind, (PinPath & { steps: string[] })[]>> = splitAll<keyof typeof PIN_FIELDS, PinPath>(PIN_FIELDS);

// World JSON is hand-editable, so a path with no value reads as empty.
function visit(value: unknown, path: readonly string[], at: number, leaf: (found: unknown) => void): void {
  if (at === path.length) {
    leaf(value);
    return;
  }
  if (value === null || typeof value !== 'object') return;
  const step = path[at];
  if (step === '*') for (const each of Object.values(value)) visit(each, path, at + 1, leaf);
  else if (step === '*bands') {
    for (const band of sortedDescriptors({ descriptors: Object.values(value) })) visit(band, path, at + 1, leaf);
  } else visit((value as Record<string, unknown>)[step], path, at + 1, leaf);
}

/** `value` with `leaf` over what `path` reaches, sharing what did not change. A leaf of `undefined` drops its key. */
function rewrite(value: unknown, path: readonly string[], at: number, leaf: (found: unknown) => unknown): unknown {
  if (at === path.length) return leaf(value);
  if (value === null || typeof value !== 'object') return value;
  const step = path[at];
  if (step === '*' || step === '*bands') {
    let changed = false;
    const each = (child: unknown) => {
      const next = rewrite(child, path, at + 1, leaf);
      if (next !== child) changed = true;
      return next;
    };
    const next = Array.isArray(value) ? value.map(each)
      : Object.fromEntries(Object.entries(value).map(([key, child]) => [key, each(child)]));
    return changed ? next : value;
  }
  const child = (value as Record<string, unknown>)[step];
  const next = rewrite(child, path, at + 1, leaf);
  if (next === child) return value;
  const out: Record<string, unknown> = { ...(value as Record<string, unknown>), [step]: next };
  if (next === undefined) delete out[step];
  return out;
}

/** `record` with `each` over every record that `owns` lists under it. */
function mapOwned<T extends object, K extends string>(
  record: T, owns: readonly (readonly [string, K])[], each: (kind: K, owned: never) => unknown,
): T {
  let out = record;
  for (const [key, kind] of owns) {
    const list = (record as Record<string, unknown>)[key] as unknown[] | undefined;
    if (!list) continue;
    const next = list.map((owned) => each(kind, owned as never));
    if (next.some((owned, i) => owned !== list[i])) out = { ...out, [key]: next };
  }
  return out;
}

/** One record's non-blank texts in editor order. `own` adds an entity's own traits, stats and groups. */
export function readChipTexts<K extends ChipRecordKind>(
  kind: K, record: ChipRecords[K], { own = true }: { own?: boolean } = {},
): string[] {
  const out: string[] = [];
  const add = (text: unknown) => {
    if (typeof text === 'string' && text) out.push(text);
  };
  for (const { steps } of SPLIT[kind]) visit(record, steps, 0, add);
  if (kind === 'entity' && own) {
    for (const [key, ownKind] of ENTITY_OWNS) {
      for (const each of (record as Entity)[key] ?? []) out.push(...readChipTexts(ownKind, each as ChipRecords[typeof ownKind]));
    }
  }
  return out;
}

/** Every text a book's entries place Chips in. */
export const bookTexts = (book: Dictionary): string[] => (book.entries ?? []).flatMap((entry) => readChipTexts('entry', entry));

/** Every text a character or a book places Chips in, a character's own records included. */
export const carrierTexts = (item: Entity | Dictionary): string[] =>
  ('entries' in item ? bookTexts(item) : readChipTexts('entity', item));

/** The record with `map` over each non-blank text, snapshots included. The same object when nothing changes. */
export function mapChipTexts<K extends ChipRecordKind, T extends ChipRecords[K]>(
  kind: K, record: T, map: (text: string) => string, { own = true }: { own?: boolean } = {},
): T {
  const leaf = (text: unknown) => (typeof text === 'string' && text ? map(text) : text);
  let out: unknown = record;
  for (const { steps, snapshotSteps } of SPLIT[kind]) {
    out = rewrite(out, steps, 0, leaf);
    if (snapshotSteps) out = rewrite(out, snapshotSteps, 0, leaf);
  }
  if (kind !== 'entity' || !own) return out as T;
  return mapOwned(out as T & Entity, ENTITY_OWNS, (ownKind, each) => mapChipTexts(ownKind, each, map));
}

/** Every Pin a record holds, Override snapshots included. `own` adds those of an entity's own records. */
export function readPins<K extends PinRecordKind>(
  kind: K, record: PinRecords[K], { own = true }: { own?: boolean } = {},
): PlaceholderPin[] {
  const out: PlaceholderPin[] = [];
  for (const { steps } of PIN_SPLIT[kind] ?? []) {
    visit(record, steps, 0, (list) => { if (Array.isArray(list)) out.push(...(list as PlaceholderPin[])); });
  }
  if (kind === 'entity' && own) {
    for (const [key, ownKind] of ENTITY_PINNERS) {
      for (const each of (record as Entity)[key] ?? []) out.push(...readPins(ownKind, each as PinRecords[typeof ownKind]));
    }
  }
  return out;
}

/** The record with `map` over each Pin list. `map` returns the list itself when nothing moves. */
export function mapPins<K extends PinRecordKind, T extends PinRecords[K]>(
  kind: K, record: T, map: (pins: PlaceholderPin[]) => PlaceholderPin[], { own = true }: { own?: boolean } = {},
): T {
  let out: unknown = record;
  for (const { steps, keepEmpty } of PIN_SPLIT[kind] ?? []) {
    out = rewrite(out, steps, 0, (list) => {
      if (!Array.isArray(list)) return list;
      const next = map(list as PlaceholderPin[]);
      return next === list || next.length || keepEmpty ? next : undefined;
    });
  }
  if (kind !== 'entity' || !own) return out as T;
  return mapOwned(out as T & Entity, ENTITY_PINNERS, (ownKind, each) => mapPins(ownKind, each, map));
}

/** A placeholder's own texts: its values, then what it rewords on a blueprint's. */
export const placeholderValueTexts = (placeholder: Placeholder): string[] =>
  [...readChipTexts('placeholder', placeholder), ...readChipTexts('copy', placeholder)];
