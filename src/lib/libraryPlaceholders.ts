import { readChipTexts } from './chipFields';
import { carriedPlaceholders } from './placeholderHomes';
import { allPinTexts } from './placeholderPins';
import { primeRolls, resolveEntityText, resolvePlaceholders, weightedPick, type PlaceholderPick } from './placeholders';
import type { ResolvedPersona } from './persona';
import type { Dictionary, Entity, Placeholder, PlaceholderRolls } from '@/types';

/** Library content a playthrough holds beside the world: the library persona, an added character, a picked
 *  library book. Each brings its own pool. */
export type LibraryCarrier = Entity | Dictionary;

const isBook = (item: LibraryCarrier): item is Dictionary => 'entries' in item;

/** Every text a book places chips in. */
const bookTexts = (book: Dictionary): string[] => book.entries.flatMap((en) => readChipTexts('entry', en));

/** Every text a library item places chips in. */
const carrierTexts = (item: LibraryCarrier): string[] =>
  (isBook(item) ? bookTexts(item) : readChipTexts('entity', item));

/** The session's Placeholder Set: the world's list, then each library item's pool, the first copy of an id
 *  winning. The world list comes back as itself when the items add nothing. */
export function libraryPlaceholderSet(world: Placeholder[], items: readonly (LibraryCarrier | null | undefined)[]): Placeholder[] {
  const held = new Set(world.map((p) => p.id));
  const added: Placeholder[] = [];
  for (const item of items) {
    if (!item) continue;
    for (const p of carriedPlaceholders(item)) {
      if (held.has(p.id)) continue;
      held.add(p.id);
      added.push(p);
    }
  }
  return added.length ? [...world, ...added] : world;
}

/** The rolls with every Wildcard the items' text places drawn from `set`. Existing rolls are kept, so an item
 *  set a second time reads the values it read the first time. The same rolls come back when nothing is drawn. */
export function primeLibraryRolls(
  set: Placeholder[],
  items: readonly LibraryCarrier[],
  rolls: PlaceholderRolls,
  pick: PlaceholderPick = weightedPick,
): PlaceholderRolls {
  const pinTexts = allPinTexts({ entities: items.filter((item): item is Entity => !isBook(item)), placeholders: set });
  const next = primeRolls(set, [...items.flatMap(carrierTexts), ...Object.values(pinTexts).flat()], rolls, pick, pinTexts);
  const added = Object.keys(next.world ?? {}).length + Object.keys(next.unique ?? {}).length
    - Object.keys(rolls.world ?? {}).length - Object.keys(rolls.unique ?? {}).length;
  return added > 0 ? next : rolls;
}

/** What a new game's first draw knows before React renders it into state. */
export interface OpeningOverrides {
  extraPins?: Record<string, string>;
  /** The persona chosen at entry. Absent, the persona in state is named. */
  persona?: ResolvedPersona | null;
  /** The rolls drawn for that persona and the added items, which state does not hold yet. */
  rolls?: PlaceholderRolls;
  /** The characters and library books added at entry, whose placeholders state does not hold yet. */
  libraryAdditions?: readonly LibraryCarrier[];
  /** The entity whose opening this is, which the Entity Name chip names. Absent or null for the world's. */
  owner?: Entity | null;
}

/** An opening's text with its chips resolved over the session, `pins` and the persona's name, under the entry's overrides. */
export function resolveOpeningText(
  text: string, session: { placeholders: Placeholder[]; rolls: PlaceholderRolls }, pins: Record<string, string>,
  personaName: string | null, over: OpeningOverrides = {},
): string {
  const withPins = { ...pins, ...over.extraPins };
  const set = libraryPlaceholderSet(session.placeholders, [
    over.persona?.source === 'library' ? over.persona.entity : null, ...over.libraryAdditions ?? [],
  ]);
  const withRolls = over.rolls ?? session.rolls;
  const name = over.persona === undefined
    ? personaName
    : over.persona && resolvePlaceholders(over.persona.entity.name, { placeholders: set, rolls: withRolls, pins: withPins });
  return resolveEntityText(over.owner ?? null, text, { placeholders: set, rolls: withRolls, pins: withPins, player: { name, kind: 'opening' } });
}
