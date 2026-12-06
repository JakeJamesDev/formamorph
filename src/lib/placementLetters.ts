import { i18n } from '@/i18n/instance';
import type {
  Connection, Dictionary, DictionaryEntry, Entity, EntityGroup, GameLocation, Item, Placeholder, Stat, Trait, TraitGroup, WorldOverview,
} from '@/types';
import { itemTexts } from './itemTexts';
import { entitiesInTreeOrder } from './entityGroupTree';
import { locationRows } from './locationTree';
import { connectionHints } from './connectionEditing';
import {
  decodePlaceholderToken, hasPlaceholders, lonePlaceholderToken, parsePlaceholderText, PLACEHOLDER_PATH_SEPARATOR,
} from './placeholders';
import type { PlaceholderSegment, PlaceholderToken } from './placeholders';
import { allPlaceholders, type PlaceholderOwners } from './placeholderHomes';
import { builtinLabel } from './builtinPlaceholders';
import { qualifiedPlaceholderName } from './placeholderTree';
import { sortedDescriptors } from './statDescriptorGeometry';
import { inAuthoredOrder, traitOrderIndex } from './traitEffects';
import { entityTexts as entityTextFields } from './entityTexts';
import { memoByRecord } from './memoByRecord';
import { openingTexts } from './openings';
import { overviewTexts } from './overviewTexts';

/**
 * Placement letters — how a placed chip reads on an editor surface.
 *
 * Two Unique chips of one placeholder are two different rolls, and a name is the only thing that tells them
 * apart before play. Each Unique placement gets a letter from its position in the document: A, B, … Z, AA,
 * one sequence per placeholder. The letter is derived at render and never stored, so removing or moving a
 * placement renumbers the ones after it — it is a disambiguator, not an identity. A World chip is every
 * other World chip of its placeholder, so it takes no letter.
 *
 * An author label set on the chip replaces the default text outright.
 */

/** Placement id → letter, for every Unique placement an index covers. */
export type PlacementLetters = ReadonlyMap<string, string>;

export const EMPTY_LETTERS: PlacementLetters = new Map();

/** The letter for a 0-based position: A … Z, AA … AZ, BA … */
export function placementLetter(index: number): string {
  let out = '';
  for (let n = index; n >= 0; n = Math.floor(n / 26) - 1) {
    out = String.fromCharCode(65 + (n % 26)) + out;
  }
  return out;
}

/**
 * Letter every Unique placement in `texts`, in the order the texts run and the chips sit in them. Letters
 * count per placeholder id. A placement seen twice keeps the letter of its first appearance, since both
 * chips share one roll.
 */
export function placementLetters(texts: Iterable<string>): PlacementLetters {
  return lettersOf([uniquePlacements(texts)]);
}

/** A Unique placement: its placement id and its placeholder id. */
type Placement = readonly [placementId: string, placeholderId: string];

/** The Unique placements in `texts`, in the order the texts run and the chips sit in them. */
function uniquePlacements(texts: Iterable<string>): Placement[] {
  const out: Placement[] = [];
  for (const text of texts) {
    if (!text || !hasPlaceholders(text)) continue;
    for (const seg of parsePlaceholderText(text)) {
      if (seg.type !== 'variable') continue;
      const token = decodePlaceholderToken(seg.token);
      if (token?.mode === 'unique') out.push([token.placementId, token.id]);
    }
  }
  return out;
}

function lettersOf(runs: Iterable<readonly Placement[]>): PlacementLetters {
  const letters = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const run of runs) {
    for (const [placementId, placeholderId] of run) {
      if (letters.has(placementId)) continue;
      const n = counts.get(placeholderId) ?? 0;
      counts.set(placeholderId, n + 1);
      letters.set(placementId, placementLetter(n));
    }
  }
  return letters;
}

/** `texts` read as placements, once per record. */
const cachedPlacements = <T extends object>(texts: (record: T) => string[]) =>
  memoByRecord((record: T) => uniquePlacements(texts(record)));

/** True when two indexes letter the same placements the same way — what lets a memo keep its instance. */
export function sameLetters(a: PlacementLetters, b: PlacementLetters): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [id, letter] of a) if (b.get(id) !== letter) return false;
  return true;
}

const present = (texts: Array<string | undefined>): string[] => texts.filter((t): t is string => !!t);

/** The world slices a letter walk reads. Every one is optional: world JSON is hand-editable and arrives
 *  from third-party tools, and the walk runs inside the editor's render. */
export interface PlacementWorld {
  entities?: Entity[];
  entityGroups?: EntityGroup[];
  items?: Item[];
  locations?: GameLocation[];
  connections?: Connection[];
  traits?: Trait[];
  traitGroups?: TraitGroup[];
  stats?: Stat[];
  dictionaries?: Dictionary[];
  worldOverview?: WorldOverview;
  placeholders?: Placeholder[];
}

const entityTexts = (e: Entity) => present(entityTextFields(e));
const itemFieldTexts = (i: Item) => present(itemTexts(i));
const locationTexts = (l: GameLocation) => present([l.name, l.playerDescription, l.aiDescription, l.aiSummary, l.description, l.imageTags, ...openingTexts(l)]);
const traitTexts = (t: Trait | TraitGroup) => present([t.name, t.playerDescription, t.aiDescription]);
/** Bands run by threshold, the order the player meets them in, whatever order the author listed them. */
const statTexts = (s: Stat) => present([s.name, s.description, ...sortedDescriptors(s).map((d) => d.description)]);
const entryFieldTexts = (en: DictionaryEntry) => present([en.name, ...(en.key ?? []), ...(en.secondaryKeys ?? []), en.value]);
const entryTexts = (b: Dictionary) => (b.entries ?? []).flatMap(entryFieldTexts);
const valueTexts = (placeholders: Placeholder[] | undefined) => (placeholders ?? []).flatMap((p) => (p.values ?? []).map((v) => v.text));

/**
 * Every chip-bearing text of a world in document order: entities as their tree lists them, items, locations,
 * the connections' Travel Hints, traits as their tree lists them, then trait groups, stats, dictionaries,
 * the overview's prompt fields, and last the placeholders' own values. The same fields the gameplay priming pass rolls across, so every chip that can roll in play
 * can carry a letter — and the letters run down the editor's lists, so `(A)` is always above `(B)`.
 */
export function worldPlacementTexts(world: PlacementWorld): string[] {
  const ov = world.worldOverview;
  const traits = world.traits ?? [];
  return [
    ...entitiesInTreeOrder(world.entityGroups ?? [], world.entities ?? []).flatMap(entityTexts),
    ...(world.items ?? []).flatMap(itemFieldTexts),
    ...locationRows(world.locations ?? []).flatMap((row) => locationTexts(row.location)),
    ...(world.connections ?? []).flatMap(connectionHints),
    ...inAuthoredOrder(traits, traitOrderIndex(traits, world.traitGroups ?? [])).flatMap(traitTexts),
    ...(world.traitGroups ?? []).flatMap(traitTexts),
    ...(world.stats ?? []).flatMap(statTexts),
    ...(world.dictionaries ?? []).flatMap(entryTexts),
    ...present(overviewTexts(ov)),
    ...valueTexts(allPlaceholders(world)),
  ];
}

/** A library character's texts: its own fields, then the values it carries. */
export function entityPlacementTexts(entity: Entity): string[] {
  return [...entityTexts(entity), ...valueTexts(entity.placeholders)];
}

/** A library book's texts: its entries, then the values it carries. */
export function dictionaryPlacementTexts(book: Dictionary): string[] {
  return [...entryTexts(book), ...valueTexts(book.placeholders)];
}

const entityPlacements = cachedPlacements(entityTexts);
const itemPlacements = cachedPlacements(itemFieldTexts);
const locationPlacements = cachedPlacements(locationTexts);
const connectionPlacements = cachedPlacements(connectionHints);
const traitPlacements = cachedPlacements(traitTexts);
const statPlacements = cachedPlacements(statTexts);
const entryPlacements = cachedPlacements(entryFieldTexts);
const overviewPlacements = cachedPlacements((ov: WorldOverview) => present(overviewTexts(ov)));
const valuePlacements = cachedPlacements((p: Placeholder) => (p.values ?? []).map((v) => v.text));

/** The letter index of a whole world — what every surface inside the World Editor reads. The same walk as
 *  {@link worldPlacementTexts}, record by record. */
export function worldPlacementLetters(world: PlacementWorld): PlacementLetters {
  const ov = world.worldOverview;
  const traits = world.traits ?? [];
  return lettersOf([
    ...entitiesInTreeOrder(world.entityGroups ?? [], world.entities ?? []).map(entityPlacements),
    ...(world.items ?? []).map(itemPlacements),
    ...locationRows(world.locations ?? []).map((row) => locationPlacements(row.location)),
    ...(world.connections ?? []).map(connectionPlacements),
    ...inAuthoredOrder(traits, traitOrderIndex(traits, world.traitGroups ?? [])).map(traitPlacements),
    ...(world.traitGroups ?? []).map(traitPlacements),
    ...(world.stats ?? []).map(statPlacements),
    ...(world.dictionaries ?? []).flatMap((b) => (b.entries ?? []).map(entryPlacements)),
    ov ? overviewPlacements(ov) : [],
    ...allPlaceholders(world).map(valuePlacements),
  ]);
}
/** The letter index of a library character, which is its own document. */
export const entityPlacementLetters = (entity: Entity): PlacementLetters => placementLetters(entityPlacementTexts(entity));
/** The letter index of a library book, which is its own document. */
export const dictionaryPlacementLetters = (book: Dictionary): PlacementLetters => placementLetters(dictionaryPlacementTexts(book));

/** What a chip whose placeholder is gone reads as on a text surface. */
const MISSING = '?';

/**
 * The text one placement reads as: its author label if set; else `Name (A)` for a Unique chip with a letter,
 * `Name (Unique)` for one without, and plain `Name` for a World chip.
 */
export function placementDisplayName(token: PlaceholderToken, name: string, letters: PlacementLetters = EMPTY_LETTERS): string {
  if (token.label) return token.label;
  if (token.mode !== 'unique') return name;
  const letter = letters.get(token.placementId);
  // A Unique chip no index letters: a field outside any walk, or a bare test.
  return letter === undefined ? i18n.t(($) => $.game.placementLetters.unlettered, { name }) : `${name} (${letter})`;
}

/** What joins an owner's name to a scoped placeholder's: `Molly › Eyes`. One mark for every nesting, so
 *  it is the path separator itself and not a second glyph an author has to learn. */
export const OWNER_NAME_SEPARATOR = PLACEHOLDER_PATH_SEPARATOR;

/** Every mark a query may spell a separator with, plus the runs of space around one. */
const SEPARATOR_RUN = /[.>›\s]+/g;

/**
 * `text` with every separator run folded to one bare `›`, so a query typed `keeper.mood`,
 * `keeper mood`, or `keeper>mood` matches a label that reads `Keeper › Mood`. Case is left alone, and
 * the fold changes length, so it answers whether a reading holds a query and never where.
 */
export function foldSeparators(text: string): string {
  return text.replace(SEPARATOR_RUN, OWNER_NAME_SEPARATOR.trim());
}

/** How a chip name is read: whose surface reads it, and who owns what. */
export interface ChipNameOptions {
  /** Whose surface the name is read on: a placeholder (its own value list) or an entity or book (its
   *  fields). Drops the owner chain a placeholder's own panel already gives, and the owner prefix of a
   *  placeholder scoped to that owner, or to the owner of that placeholder. */
  relativeTo?: string | null;
  missing?: string;
  /** Who owns each scoped placeholder, so a chip aimed at one reads `Molly › Eyes` away from Molly. Absent,
   *  nothing is prefixed. */
  owners?: PlaceholderOwners;
  /** The document's letters, for an owner whose own name holds a Unique chip. */
  letters?: PlacementLetters;
}

/**
 * The `Molly › ` an owner puts before its scoped placeholder's name, or `''` where the placeholder is shared,
 * no owner index is given, or the surface reading it belongs to that owner already (`relativeTo` is the
 * owner, or a placeholder of the owner's). The owner's own name is read by the plain rule, so a chip in
 * it never prefixes itself.
 */
export function ownerPrefix(
  id: string, placeholders: readonly Placeholder[],
  { relativeTo, owners, letters = EMPTY_LETTERS }: Pick<ChipNameOptions, 'relativeTo' | 'owners' | 'letters'> = {},
): string {
  const owner = owners?.get(id);
  if (!owner) return '';
  if (relativeTo && (owner.id === relativeTo || owners?.get(relativeTo)?.id === owner.id)) return '';
  return `${labelPlaceholders(owner.name, placeholders, { letters })}${OWNER_NAME_SEPARATOR}`;
}

/** A placeholder as a plain-text list names it: its owner prefix and its qualified name, chips read by
 *  name — `Molly › Eyes`, `Molly › Northern`, or `?` for one the world no longer has. `relativeTo` drops
 *  what the reading surface already supplies, so Molly's own panel reads `Eyes`. */
export function placeholderDisplayName(
  id: string, placeholders: readonly Placeholder[], { relativeTo, owners, letters }: ChipNameOptions = {},
): string {
  const qualified = qualifiedPlaceholderName(placeholders, id, relativeTo);
  if (qualified == null) return MISSING;
  return `${ownerPrefix(id, placeholders, { relativeTo, owners, letters })}${labelPlaceholders(qualified, placeholders, { letters, owners })}`;
}

/**
 * A chip's name as every surface spells it: the owner prefix where one applies, the qualified root, then
 * each path step, so `Molly › Hair` and a root `Hair` never read alike. `null` when the root placeholder is
 * gone; a gone step reads as `missing`.
 */
export function chipPathName(
  token: PlaceholderToken,
  placeholders: readonly Placeholder[],
  { relativeTo, missing = MISSING, owners, letters }: ChipNameOptions = {},
): string | null {
  const root = qualifiedPlaceholderName(placeholders, token.id, relativeTo);
  if (root == null) return null;
  const segLabel = (seg: PlaceholderSegment) =>
    (seg.kind === 'slot' ? seg.name : placeholders.find((p) => p.id === seg.ref)?.name ?? missing);
  const prefix = ownerPrefix(token.id, placeholders, { relativeTo, owners, letters });
  return [`${prefix}${root}`, ...(token.path ?? []).map(segLabel)].join(PLACEHOLDER_PATH_SEPARATOR);
}

/**
 * Authored text with every chip replaced by what it is called, for the plain-text surfaces that show a name:
 * dropdowns, the canvas, modal titles, filenames, cards and listings. A chip that is the whole text reads
 * bare — `Town Name (A)` — and one inside prose keeps braces so the name stays visibly a chip:
 * `The {Town Name (A)} Inn`. A chip whose placeholder is gone reads `?`, plus its label if it has one. With
 * `owners`, a chip aimed at a scoped placeholder reads `Molly › Eyes`: a plain-text surface has no field to
 * be inside of.
 *
 * Deliberately never draws or describes values: a row shows what a thing is called, and its values live in
 * the tooltip. Text with no chips costs one regex test.
 */
export function labelPlaceholders(
  text: string, placeholders: readonly Placeholder[] = [], options: ChipNameOptions = {},
): string {
  if (!text || !hasPlaceholders(text)) return text;
  const letters = options.letters ?? EMPTY_LETTERS;
  const lone = lonePlaceholderToken(text);
  return parsePlaceholderText(text).map((seg) => {
    if (seg.type === 'text') return seg.value;
    const token = decodePlaceholderToken(seg.token);
    const builtin = builtinLabel(seg.token);
    if (builtin) return seg.token === text ? builtin : `{${builtin}}`;
    if (!token) return '';
    const name = chipPathName(token, placeholders, options);
    const shown = name == null
      ? (token.label ? `${MISSING} ${token.label}` : MISSING)
      : placementDisplayName(token, name, letters);
    return seg.token === lone ? shown : `{${shown}}`;
  }).join('');
}

/** The placeholder names behind the chips in `text`, so a search for a placeholder finds a chip that reads
 *  as its author label. Gone placeholders contribute nothing. */
export function chipPlaceholderNames(
  text: string, placeholders: readonly Placeholder[], options: ChipNameOptions = {},
): string[] {
  if (!text || !hasPlaceholders(text)) return [];
  return parsePlaceholderText(text).flatMap((seg) => {
    if (seg.type === 'text') return [];
    const token = decodePlaceholderToken(seg.token);
    const name = token && chipPathName(token, placeholders, options);
    return name == null ? [] : [name];
  });
}
