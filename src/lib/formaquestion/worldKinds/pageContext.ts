/** What a page builder reads besides its own item: the world, its names and its text reader. */
import { withEffectiveCopies } from '@/lib/blueprints';
import { presenceReader, type PlacesWorld } from '@/lib/entityPlaces';
import { LIBRARY_EDITOR_SHOWS, type LibraryEditorField } from '@/lib/libraryEditorShows';
import { allPlaceholders, placeholderOwners, type PlaceholderOwners } from '@/lib/placeholderHomes';
import type { PinEditorWorld } from '@/lib/placeholderPins';
import { qualifiedPlaceholderName } from '@/lib/placeholderTree';
import { chipText } from '@/lib/placeholders';
import { PLAYER_START } from '@/lib/playerStart';
import type { BodyPick, Entity, Placeholder, Stat, Trait } from '@/types';
import type { WorldItemKind, WorldSource } from '../helpWorldSource';
import { parentWeightedIds } from '../ownedPlaceholders';
import { conditionLines, NOT_IN_LIBRARY_ITEM, type ConditionLines } from './conditionFields';
import { lines } from './pageText';
import type { WorldIndexInput } from './worldLists';

export { NOT_IN_LIBRARY_ITEM };

/** The help prompt's copy of the editor's name for `PLAYER_START`; a test pins it to the English catalog text. */
export const PLAYER_START_LABEL = "Player's Starting Location";

/** One item's page of a World Index. */
export interface WorldPage {
  source: WorldSource;
  /** The owner names above the item in its pick line. */
  trail: string[];
  markdown: string;
  /** The top of the page above its first tab: the title, the kind and the owner. Absent on a page with no tabs. */
  top?: string;
}

/** A page as its kind writes it, chips as tokens. */
export interface PageDraft {
  id: string;
  name: string;
  trail?: string[];
  /** The kind and owner line under the title, on a page that groups its facts under tabs. */
  kindLine?: string;
  /** The page under its title and kind line. */
  body: string;
}

/** How a World Index reads its world. */
export interface PageOptions {
  /** The world is a library editor's one-item world: a part outside it reads as not in this library item. */
  library?: boolean;
}

export interface PageContext {
  world: WorldIndexInput;
  /** True in a library editor's one-item world. */
  library: boolean;
  /** False for a field that the page's library editor does not show. */
  shows(field: LibraryEditorField): boolean;
  statName(id: string, own?: readonly Stat[]): string;
  traitName(id: string): string;
  effectName(id: string): string;
  skillName(id: string): string;
  bodyName(pick: BodyPick | undefined): string;
  conditions: ConditionLines;
  /** The entity that owns this trait or stat; undefined for a world one. */
  entityHolding(owned: Trait | Stat): Entity | undefined;
  locationName(id: string): string;
  /** A location's name, or the Routine tab's name for the Start place that resolves to where the player begins. */
  placeName(id: string): string;
  /** The places and links an entity's Presence reads. */
  placesWorld: PlacesWorld;
  /** Each entity's Presence in `placesWorld`, worked out once per build. */
  presence: ReturnType<typeof presenceReader>;
  /** Authored text with its chips as names. */
  text(value: string | undefined): string;
  /** Every placeholder of the world, each Copy with the values it reads. */
  placeholders: readonly Placeholder[];
  /** The entity, item or dictionary that holds each scoped placeholder. */
  placeholderOwners: PlaceholderOwners;
  /** A placeholder's path, such as "Look › Eyes". */
  placeholderName(id: string): string;
  /** The path, with the owner of a scoped one: "Eyes of Mara". */
  placeholderLabel(id: string): string;
  /** The world as the pin sources read it, every Copy with the values it reads. */
  pinWorld: PinEditorWorld;
  /** The ids of the placeholders whose draw weights a parent overrides. */
  parentWeighted: ReadonlySet<string>;
  /** The finished page of one item. */
  page(worldKind: WorldItemKind, draft: PageDraft): WorldPage;
}

// Each field is named, not spread: the fields are optional there, so a spread would hide a slice the input lacks.
// Each Copy reads through its Blueprint, so its line holds the values the game uses.
const placeholdersOf = ({ placeholders, entities, entityGroups, items, dictionaries }: WorldIndexInput) =>
  withEffectiveCopies(allPlaceholders({ placeholders, entities, entityGroups, items, dictionaries }));

type TextReader = PageContext['text'];

// Live editor state can hold a part with no name yet.
const textReader = (placeholders: readonly Placeholder[]): TextReader => (value) => chipText(value ?? '', placeholders);

/** The world's text reader: placeholders as their chips, as the World Index shows them. */
export const worldTextOf = (world: WorldIndexInput): TextReader => textReader(placeholdersOf(world));

export function pageContextOf(world: WorldIndexInput, { library = false }: PageOptions = {}): PageContext {
  const placeholders = placeholdersOf(world);
  const text = textReader(placeholders);
  // A part the world does not hold was deleted; a library item may only lack it. Its id never shows.
  const absent = (kind: string) => (library ? `${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind} ${NOT_IN_LIBRARY_ITEM}` : `a deleted ${kind}`);
  const locationName = (id: string) => world.locations.find((location) => location.id === id)?.name ?? absent('location');
  const owners = placeholderOwners(world);
  const placeholderName = (id: string) => qualifiedPlaceholderName(placeholders, id) ?? 'A missing placeholder';
  const placesWorld = { locations: world.locations, connections: world.connections ?? [] };
  return {
    world,
    library,
    placesWorld,
    presence: presenceReader(placesWorld),
    shows: (field) => !library || LIBRARY_EDITOR_SHOWS[field],
    statName: (id, own = []) => ([...own, ...world.stats].find((stat) => stat.id === id)
      ?? world.entities.flatMap((entity) => entity.stats ?? []).find((stat) => stat.id === id))?.name ?? absent('stat'),
    traitName: (id) => world.traits.find((trait) => trait.id === id)?.name ?? world.entities.flatMap((entity) => entity.traits ?? []).find((trait) => trait.id === id)?.name ?? absent('trait'),
    effectName: (id) => world.effects?.find((effect) => effect.id === id)?.name ?? absent('effect'),
    skillName: (id) => world.skills?.find((skill) => skill.id === id)?.name ?? absent('Skill'),
    bodyName: (pick) => (!pick ? 'not set' : pick.kind === 'none' ? 'None' : world.bodies?.find((body) => body.id === pick.id)?.name ?? absent('body')),
    locationName,
    conditions: conditionLines(world, { library }),
    entityHolding: (owned) => world.entities.find((entity) => [...(entity.traits ?? []), ...(entity.stats ?? [])].some((held) => held === owned)),
    placeName: (id) => (id === PLAYER_START ? PLAYER_START_LABEL : locationName(id)),
    text,
    placeholders,
    parentWeighted: parentWeightedIds(placeholders),
    placeholderOwners: owners,
    placeholderName,
    placeholderLabel: (id) => `${placeholderName(id)}${owners.has(id) ? ` of ${owners.get(id)!.name}` : ''}`,
    pinWorld: {
      traits: world.traits, traitGroups: world.traitGroups, entities: world.entities, locations: world.locations, stats: world.stats,
      statGroups: world.statGroups, options: world.options, placeholders, placeholderGroups: world.placeholderGroups, placeholderOwners: owners,
    },
    // Chips become names here, so no page, title or source name can hold a token. Placeholder lines convert first, to cut by shown length.
    page: (worldKind, { id, name, trail = [], kindLine, body }) => {
      const title = `# ${name}`;
      return {
        source: { kind: 'world', worldKind, id, name: text(name) },
        trail: trail.map(text),
        markdown: text(lines(title, kindLine, body)),
        ...(kindLine && { top: text(lines(title, kindLine)) }),
      };
    },
  };
}
