// The Chip Fields: every authored text field that accepts Placeholder Chips, declared once per record kind.
// Imports stay light, so readers of one record join no cycle. The whole-world walk is in chipWorld.ts.

import { sortedDescriptors } from './statDescriptorGeometry';
import type {
  Connection, DictionaryEntry, Entity, GameLocation, Item, Placeholder, Stat, StatGroup, StatLink, Trait, TraitGroup,
  WorldOverview,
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

// World JSON is hand-editable, so a path with no value reads as empty.
function collect(value: unknown, path: readonly string[], at: number, out: string[]): void {
  if (at === path.length) {
    if (typeof value === 'string' && value) out.push(value);
    return;
  }
  if (value === null || typeof value !== 'object') return;
  const step = path[at];
  if (step === '*') for (const each of Object.values(value)) collect(each, path, at + 1, out);
  else if (step === '*bands') {
    for (const band of sortedDescriptors({ descriptors: Object.values(value) })) collect(band, path, at + 1, out);
  } else collect((value as Record<string, unknown>)[step], path, at + 1, out);
}

const SPLIT = Object.fromEntries(
  Object.entries(CHIP_FIELDS).map(([kind, list]) => [kind, list.map((field) => field.path.split('.'))]),
) as Record<ChipRecordKind, string[][]>;

/** One record's non-blank texts in editor order. `own` adds an entity's own traits, stats and groups. */
export function readChipTexts<K extends ChipRecordKind>(
  kind: K, record: ChipRecords[K], { own = true }: { own?: boolean } = {},
): string[] {
  const out: string[] = [];
  for (const path of SPLIT[kind]) collect(record, path, 0, out);
  if (kind === 'entity' && own) {
    for (const [key, ownKind] of ENTITY_OWNS) {
      for (const each of (record as Entity)[key] ?? []) out.push(...readChipTexts(ownKind, each as ChipRecords[typeof ownKind]));
    }
  }
  return out;
}

/** A placeholder's own texts: its values, then what it rewords on a blueprint's. */
export const placeholderValueTexts = (placeholder: Placeholder): string[] =>
  [...readChipTexts('placeholder', placeholder), ...readChipTexts('copy', placeholder)];
