/**
 * The Authoring Tour's step registry: the one place a step is defined.
 *
 * A step points at one field through its `data-tour-anchor`, completes on the authored world, and fills its
 * example through the same setter the field's panel uses, so a Use Example edit is an ordinary edit.
 */
import type { WORLD_EDITOR_TABS } from '@/views/worldEditorTabs';
import type { LocationPanelTab } from '@/views/locationPanelTabs';
import type { EntityPanelTab } from '@/views/entityPanelTabs';
import type { TraitPanelTab } from '@/views/traitPanelTabs';
import type {
  Connection, DictionaryEntry, Entity, GalleryLink, GameLocation, MediaList, Stat, Trait, WorldOverview, World,
} from '@/types';
import { i18n } from '@/i18n/instance';
import { hasValue } from '@/lib/editorMode';
import { fixedEnglish } from '@/lib/fixedEnglish';
import {
  NEW_ENTITY_NAME, NEW_LOCATION_NAME, NEW_STAT_NAME, NEW_TRAIT_NAME, NEW_WORLD_NAME, entityRootCount, newEntity,
  newLocation, newStat, newTrait, traitRootCount, withDefaultDescriptors,
} from '@/lib/blankWorld';
import { blankDictionaryEntry } from '@/lib/dictionaryTree';
import { parseKeywords } from '@/lib/dictionaryUtils';
import { entityImages } from '@/lib/entityImages';
import { locationImages } from '@/lib/locationImages';
import { namedPlacesOf, presenceOf, withMembership } from '@/lib/entityPlaces';
import { isGeneric, isUnique, withFirstStartPlace, withGenericStart } from '@/lib/entityKind';
import { randomUUID } from '@/lib/uuid';
import { createConnection, legFrom, withHint } from '@/lib/connectionEditing';
import { connectionLegs, isTwoWay, travelEnds } from '@/lib/locationGraph';
import { followRename } from '@/lib/statDescriptors';
import { EDITOR_MODE_TUTORIAL_ID, markTutorialSeen } from '@/lib/tutorials';
import type { InPlaySpec, ReaderSpec } from './inPlay';
import { loadTourImage, type TourImage } from './tourImages';
import { editGallery } from '@/lib/mediaGallery';
import { COVER_SUBJECT, coverData, linkSingle, storedCover } from '@/lib/mediaImages';

/** The world as the editor holds it while the tour reads it. */
export type TourWorld = Omit<World, 'id' | 'version'>;

/** The items the tour creates and then follows by id. */
export type TourItem = 'location' | 'secondLocation' | 'entity' | 'stat' | 'trait' | 'entry';

/** The ids of the items this world's tour created. */
export type TourItems = Partial<Record<TourItem, string>>;

/** The ids of every item of a kind, in the world's own order. */
const ITEM_IDS: Record<TourItem, (world: TourWorld) => string[]> = {
  location: (world) => (world.locations ?? []).map((l) => l.id),
  secondLocation: (world) => (world.locations ?? []).map((l) => l.id),
  entity: (world) => (world.entities ?? []).map((e) => e.id),
  stat: (world) => (world.stats ?? []).map((s) => s.id),
  trait: (world) => (world.traits ?? []).map((t) => t.id),
  entry: (world) => (world.dictionaries ?? []).flatMap((b) => b.entries.map((e) => e.id)),
};

export const TOUR_ITEM_KINDS = Object.keys(ITEM_IDS) as TourItem[];

export function tourItemIds(world: TourWorld, item: TourItem): string[] {
  return ITEM_IDS[item](world);
}

/** The tour item's id while the world still holds it. */
export function liveTourItem(world: TourWorld, items: TourItems, item: TourItem): string | null {
  const id = items[item];
  return id && tourItemIds(world, item).includes(id) ? id : null;
}

/** The editor setters a step's example writes through. */
export interface TourEditApi {
  updateWorldOverview: (updates: Partial<WorldOverview>) => void;
  addLocation: (location: GameLocation) => void;
  updateLocation: (location: GameLocation) => void;
  addConnection: (connection: Connection) => void;
  updateConnection: (connection: Connection) => void;
  /** Opens the Connection's row on the location panel's Connections tab. */
  openConnection: (id: string) => void;
  addEntity: (entity: Entity) => void;
  updateEntity: (entity: Entity) => void;
  /** Gives the stat its default descriptors, as the world does for every added stat. */
  addStat: (stat: Omit<Stat, 'descriptors'>) => void;
  updateStat: (stat: Stat) => void;
  addTrait: (trait: Trait) => void;
  updateTrait: (trait: Trait) => void;
  addDictionaryEntry: (bookId: string, entry: DictionaryEntry) => void;
  updateDictionaryEntry: (entry: DictionaryEntry) => void;
  /** Adds entries to the world's Media List. */
  addMedia: (entries: MediaList) => void;
}

export interface TourStep {
  id: string;
  /** Null for a step that points at the editor's header, which shows on every tab. */
  tab: (typeof WORLD_EDITOR_TABS)[number]['value'] | null;
  /** The `data-tour-anchor` value on the field's wrapper. */
  anchor: string;
  /** The tour item the step acts on, or null for a world-level field. */
  item: TourItem | null;
  /** The item panel's tab that holds the field, when it is not the panel's first tab. */
  panelTab?: LocationPanelTab | EntityPanelTab | TraitPanelTab;
  /** The title in English, which the surface labels and the help prompt read. */
  title: string;
  /** The title as the author reads it. */
  heading: () => string;
  body: () => string;
  isComplete: (world: TourWorld, items: TourItems) => boolean;
  /**
   * Makes the step's item the way its Add button does, and returns its id. Only an add step has it: the step
   * completes once a new item exists, and the tour's dev route replays it.
   */
  add?: (api: TourEditApi, world: TourWorld) => string;
  /** Fills the field with the example world's value through its panel's own setter. Async for a bundled picture. */
  useExample?: (api: TourEditApi, world: TourWorld, items: TourItems) => void | Promise<void>;
  /** Completes a step that offers no example, the way the author's own click does, for the dev route's replay. */
  replay?: (api: TourEditApi, world: TourWorld, items: TourItems) => void;
  /** Runs each time the step becomes current. */
  onReach?: () => void;
  /** What In Game shows for this step. */
  inPlay: InPlaySpec;
}

/** The In Game slice of a step that points at no field, such as an ending step. */
// eslint-disable-next-line no-restricted-syntax -- surface id
export const NO_IN_PLAY: InPlaySpec = { sees: 'none', readers: [] };

/** Whether the author chose `name`: the untouched name the editor gave does not count. */
const isChosenName = (name: string | undefined, defaultName: string) => {
  const trimmed = (name ?? '').trim();
  return hasValue(trimmed) && trimmed !== defaultName;
};

/** An add step, pointing at its list's Add button. */
function addStep(
  fields: Omit<TourStep, 'anchor' | 'isComplete' | 'inPlay' | 'item'> & { item: TourItem; anchor?: string },
): TourStep {
  return {
    anchor: 'list-add',
    isComplete: (world, items) => liveTourItem(world, items, fields.item) !== null,
    inPlay: NO_IN_PLAY,
    ...fields,
  };
}

/** Adds a location the way the Locations tab's Add button does. */
function addLocationItem(api: TourEditApi): string {
  const id = randomUUID();
  api.addLocation(newLocation(id));
  return id;
}

type LocationItem = 'location' | 'secondLocation';

const tourLocation = (world: TourWorld, items: TourItems, item: LocationItem) =>
  (world.locations ?? []).find((l) => l.id === items[item]);

/** An example picture brought in as the image slot's Import does: placed into the list under `subject`, linked by id. */
async function importExample(world: TourWorld, image: TourImage, subject: string): Promise<{ links: GalleryLink[]; added: MediaList }> {
  return editGallery([], world.worldOverview.mediaList, [{ data: await loadTourImage(image) }], subject);
}

/** Writes the record's links first, so the History Step is the record's, then adds the entries they need. */
function linkExample(api: TourEditApi, example: { added: MediaList }, write: () => void) {
  write();
  if (Object.keys(example.added).length) api.addMedia(example.added);
}

function patchLocation(
  api: TourEditApi, world: TourWorld, items: TourItems, item: LocationItem, patch: Partial<GameLocation>,
) {
  const location = tourLocation(world, items, item);
  if (location) api.updateLocation({ ...location, ...patch });
}

/** Adds an entity the way the Entities tab's Add button does. */
function addEntityItem(api: TourEditApi, world: TourWorld): string {
  const id = randomUUID();
  api.addEntity(newEntity(id, entityRootCount(world)));
  return id;
}

export const tourEntity = (world: TourWorld, items: TourItems) =>
  (world.entities ?? []).find((e) => e.id === items.entity);

function patchEntity(api: TourEditApi, world: TourWorld, items: TourItems, patch: Partial<Entity>) {
  const entity = tourEntity(world, items);
  if (entity) api.updateEntity({ ...entity, ...patch });
}

/** Where the tour entity begins or a routine row takes it: its Presence without Can Also Go. Empty with no tour entity. */
export function tourEntityPresence(world: TourWorld, items: TourItems): readonly string[] {
  const entity = tourEntity(world, items);
  if (!entity) return [];
  const { places } = presenceOf(entity, { locations: world.locations ?? [], connections: world.connections ?? [] });
  return places.filter((p) => p.reasons.some((reason) => reason.kind !== 'traversable')).map((p) => p.place);
}

/** The tour locations the tour entity is in, the first location first. */
export function tourEntityPlaces(world: TourWorld, items: TourItems): string[] {
  const at = new Set(tourEntityPresence(world, items));
  // eslint-disable-next-line i18next/no-literal-string -- tour item ids
  return (['location', 'secondLocation'] as const)
    .map((item) => liveTourItem(world, items, item))
    .filter((id): id is string => !!id && at.has(id));
}

/** Adds a stat the way the Stats tab's Add button does. */
function addStatItem(api: TourEditApi): string {
  const id = randomUUID();
  api.addStat(newStat(id));
  return id;
}

export const tourStat = (world: TourWorld, items: TourItems) =>
  (world.stats ?? []).find((s) => s.id === items.stat);

function patchStat(api: TourEditApi, world: TourWorld, items: TourItems, patch: Partial<Stat>) {
  const stat = tourStat(world, items);
  if (stat) api.updateStat({ ...stat, ...patch });
}

/** Adds a trait the way the Traits tab's Add button does. */
function addTraitItem(api: TourEditApi, world: TourWorld): string {
  const id = randomUUID();
  api.addTrait(newTrait(id, traitRootCount(world)));
  return id;
}

const tourTrait = (world: TourWorld, items: TourItems) =>
  (world.traits ?? []).find((t) => t.id === items.trait);

function patchTrait(api: TourEditApi, world: TourWorld, items: TourItems, patch: Partial<Trait>) {
  const trait = tourTrait(world, items);
  if (trait) api.updateTrait({ ...trait, ...patch });
}

/** Adds an entry the way the top book's Add entry button does. The editor always holds at least one book. */
function addEntryItem(api: TourEditApi, world: TourWorld): string {
  const entry = blankDictionaryEntry();
  const book = world.dictionaries?.[0];
  if (book) api.addDictionaryEntry(book.id, entry);
  return entry.id;
}

/** The dictionary entry the tour created, in whichever book it now sits. */
export function tourEntry(world: TourWorld, items: TourItems): DictionaryEntry | undefined {
  if (!items.entry) return undefined;
  for (const book of world.dictionaries ?? []) {
    const entry = book.entries.find((e) => e.id === items.entry);
    if (entry) return entry;
  }
  return undefined;
}

function patchEntry(api: TourEditApi, world: TourWorld, items: TourItems, patch: Partial<DictionaryEntry>) {
  const entry = tourEntry(world, items);
  if (entry) api.updateDictionaryEntry({ ...entry, ...patch });
}

/** The Connection between the two tour locations, in either direction. */
export function tourConnection(world: TourWorld, items: TourItems): Connection | undefined {
  const { location, secondLocation } = items;
  if (!location || !secondLocation) return undefined;
  return (world.connections ?? []).find((c) => (c.a === location && c.b === secondLocation)
    || (c.a === secondLocation && c.b === location));
}

/** Where the tour Connection’s in-game lens stands: the start of its one leg when one-way, else the first
 *  tour location. */
export function tourConnectionStart(world: TourWorld, items: TourItems): string | null {
  const connection = tourConnection(world, items);
  return connection && !isTwoWay(connection) ? travelEnds(connection)[0] : items.location ?? null;
}

/** The Travel Hint the destinations block shows from where the tour Connection's lens stands. */
function tourConnectionHint(world: TourWorld, items: TourItems): string {
  const connection = tourConnection(world, items);
  const start = tourConnectionStart(world, items);
  return connection && start ? connection[legFrom(connection, start)]?.hint ?? '' : '';
}

/** The record with the example hint on every leg it has. */
const withExampleHint = (connection: Connection): Connection =>
  connectionLegs(connection).reduce((next, { key }) => withHint(next, key, travelHintExample()), connection);

/** The steps that close the tour. They stay after every tab step. */
const endingSteps: readonly TourStep[] = [
  {
    id: 'editor-mode',
    tab: null,
    anchor: 'editor-mode',
    item: null,
    title: fixedEnglish('More Fields in Advanced'),
    heading: () => i18n.t(($) => $.help.tour.steps.editorMode.title),
    body: () => i18n.t(($) => $.help.tour.steps.editorMode.body),
    isComplete: () => true,
    // This step explains the switch, so the switch's own one-time note has nothing left to say.
    onReach: () => markTutorialSeen(EDITOR_MODE_TUTORIAL_ID),
    inPlay: NO_IN_PLAY,
  },
  {
    id: 'play',
    tab: null,
    anchor: 'test-bench',
    item: null,
    title: fixedEnglish('Play Your World'),
    heading: () => i18n.t(($) => $.help.tour.steps.play.title),
    body: () => i18n.t(($) => $.help.tour.steps.play.body),
    isComplete: () => true,
    inPlay: NO_IN_PLAY,
  },
];

// The example world's text, read in the UI Language when the author clicks Use Example (Q8).
const BRINEWELL = {
  get name() { return i18n.t(($) => $.help.tour.examples.world.name); },
  get aiDescription() { return i18n.t(($) => $.help.tour.examples.world.aiDescription); },
};
const TIDEWELL = {
  get name() { return i18n.t(($) => $.help.tour.examples.tidewell.name); },
  get playerDescription() { return i18n.t(($) => $.help.tour.examples.tidewell.playerDescription); },
  get aiDescription() { return i18n.t(($) => $.help.tour.examples.tidewell.aiDescription); },
};
const SALT_LANTERN = {
  get name() { return i18n.t(($) => $.help.tour.examples.saltLantern.name); },
  get playerDescription() { return i18n.t(($) => $.help.tour.examples.saltLantern.playerDescription); },
  get aiDescription() { return i18n.t(($) => $.help.tour.examples.saltLantern.aiDescription); },
};
const travelHintExample = () => i18n.t(($) => $.help.tour.examples.travelHint);
const MAREN = {
  get name() { return i18n.t(($) => $.help.tour.examples.maren.name); },
  get pronouns() { return i18n.t(($) => $.help.tour.examples.maren.pronouns); },
  get playerDescription() { return i18n.t(($) => $.help.tour.examples.maren.playerDescription); },
  get aiDescription() { return i18n.t(($) => $.help.tour.examples.maren.aiDescription); },
};

const SEA_CHANGE = {
  get name() { return i18n.t(($) => $.help.tour.examples.seaChange.name); },
  min: 0,
  max: 100,
  value: 0,
  get description() { return i18n.t(($) => $.help.tour.examples.seaChange.description); },
};

const overviewSteps: readonly TourStep[] = [
  {
    id: 'world-name',
    tab: 'overview',
    anchor: 'world-name',
    item: null,
    title: fixedEnglish('World Name'),
    heading: () => i18n.t(($) => $.help.tour.steps.worldName.title),
    body: () => i18n.t(($) => $.help.tour.steps.worldName.body),
    isComplete: (world) => isChosenName(world.worldOverview.name, NEW_WORLD_NAME),
    useExample: (api) => api.updateWorldOverview({ name: BRINEWELL.name }),
    inPlay: { sees: 'libraryCard', readers: [{ prompt: 'Narration Prompt', reads: 'world' }] },
  },
  {
    id: 'world-ai-description',
    tab: 'overview',
    anchor: 'world-ai-description',
    item: null,
    title: fixedEnglish('AI-Facing Description'),
    heading: () => i18n.t(($) => $.help.tour.steps.worldAiDescription.title),
    body: () => i18n.t(($) => $.help.tour.steps.worldAiDescription.body),
    isComplete: (world) => hasValue((world.worldOverview.systemPrompt ?? '').trim()),
    useExample: (api) => api.updateWorldOverview({ systemPrompt: BRINEWELL.aiDescription }),
    inPlay: {
      sees: 'libraryCard',
      playerHidden: true,
      readers: [{
        prompt: 'Narration Prompt', reads: 'world', authorText: (world) => world.worldOverview.systemPrompt ?? '',
      }],
    },
  },
  {
    id: 'world-thumbnail',
    tab: 'overview',
    anchor: 'world-thumbnail',
    item: null,
    title: fixedEnglish('Thumbnail'),
    heading: () => i18n.t(($) => $.help.tour.steps.worldThumbnail.title),
    body: () => i18n.t(($) => $.help.tour.steps.worldThumbnail.body),
    isComplete: (world) => !!coverData(world.worldOverview),
    useExample: async (api, world) => {
      const example = linkSingle(world.worldOverview.mediaList, { data: await loadTourImage('brinewell') }, COVER_SUBJECT);
      linkExample(api, example, () => api.updateWorldOverview({ thumbnail: storedCover(example.link) }));
    },
    inPlay: { sees: 'libraryCard', readers: [{ prompt: 'Narration Prompt', reads: 'world' }] },
  },
];

const locationSteps: readonly TourStep[] = [
  addStep({
    id: 'add-location',
    tab: 'locations',
    item: 'location',
    title: fixedEnglish('Add a Location'),
    heading: () => i18n.t(($) => $.help.tour.steps.addLocation.title),
    body: () => i18n.t(($) => $.help.tour.steps.addLocation.body),
    add: addLocationItem,
  }),
  {
    id: 'location-name',
    tab: 'locations',
    anchor: 'location-name',
    item: 'location',
    title: fixedEnglish('Location Name'),
    heading: () => i18n.t(($) => $.help.tour.steps.locationName.title),
    body: () => i18n.t(($) => $.help.tour.steps.locationName.body),
    isComplete: (world, items) => isChosenName(tourLocation(world, items, 'location')?.name, NEW_LOCATION_NAME),
    useExample: (api, world, items) => patchLocation(api, world, items, 'location', { name: TIDEWELL.name }),
    inPlay: {
      sees: 'locationTab',
      readers: [{
        prompt: 'Narration Prompt', reads: 'location',
        authorText: (world, items) => tourLocation(world, items, 'location')?.name ?? '',
      }],
    },
  },
  {
    id: 'location-player-description',
    tab: 'locations',
    anchor: 'location-player-description',
    item: 'location',
    title: fixedEnglish('Player-Facing Description'),
    heading: () => i18n.t(($) => $.help.tour.steps.locationPlayerDescription.title),
    body: () => i18n.t(($) => $.help.tour.steps.locationPlayerDescription.body),
    isComplete: (world, items) => hasValue((tourLocation(world, items, 'location')?.playerDescription ?? '').trim()),
    useExample: (api, world, items) => patchLocation(api, world, items, 'location', {
      playerDescription: TIDEWELL.playerDescription,
    }),
    inPlay: { sees: 'locationTab', readers: [{ prompt: 'Narration Prompt', reads: 'location' }] },
  },
  {
    id: 'location-ai-description',
    tab: 'locations',
    anchor: 'location-ai-description',
    item: 'location',
    title: fixedEnglish('AI-Facing Description'),
    heading: () => i18n.t(($) => $.help.tour.steps.locationAiDescription.title),
    body: () => i18n.t(($) => $.help.tour.steps.locationAiDescription.body),
    isComplete: (world, items) => hasValue((tourLocation(world, items, 'location')?.aiDescription ?? '').trim()),
    useExample: (api, world, items) => patchLocation(api, world, items, 'location', {
      aiDescription: TIDEWELL.aiDescription,
    }),
    inPlay: {
      sees: 'locationTab',
      playerHidden: true,
      readers: [{
        prompt: 'Narration Prompt', reads: 'location',
        authorText: (world, items) => tourLocation(world, items, 'location')?.aiDescription ?? '',
      }],
    },
  },
  {
    id: 'location-image',
    tab: 'locations',
    anchor: 'location-image',
    item: 'location',
    panelTab: 'media',
    title: fixedEnglish('Background Image'),
    heading: () => i18n.t(($) => $.help.tour.steps.locationImage.title),
    body: () => i18n.t(($) => $.help.tour.steps.locationImage.body),
    isComplete: (world, items) => locationImages(tourLocation(world, items, 'location'), world.worldOverview.mediaList).length > 0,
    useExample: async (api, world, items) => {
      const example = await importExample(world, 'tidewell', tourLocation(world, items, 'location')?.name ?? '');
      linkExample(api, example, () => patchLocation(api, world, items, 'location', { images: example.links }));
    },
    inPlay: { sees: 'locationTab', readers: [{ prompt: 'Narration Prompt', reads: 'location' }] },
  },
  {
    id: 'location-starting',
    tab: 'locations',
    anchor: 'location-starting',
    item: 'location',
    title: fixedEnglish('Starting Location'),
    heading: () => i18n.t(($) => $.help.tour.steps.locationStarting.title),
    body: () => i18n.t(($) => $.help.tour.steps.locationStarting.body),
    isComplete: (world, items) => !!tourLocation(world, items, 'location')?.isStarting,
    replay: (api, world, items) => patchLocation(api, world, items, 'location', { isStarting: true }),
    inPlay: { sees: 'startsHere', readers: [{ prompt: 'Narration Prompt', reads: 'location' }] },
  },
  addStep({
    id: 'add-second-location',
    tab: 'locations',
    item: 'secondLocation',
    title: fixedEnglish('Add a Second Location'),
    heading: () => i18n.t(($) => $.help.tour.steps.addSecondLocation.title),
    body: () => i18n.t(($) => $.help.tour.steps.addSecondLocation.body),
    add: addLocationItem,
  }),
  {
    id: 'second-location-name',
    tab: 'locations',
    anchor: 'location-name',
    item: 'secondLocation',
    title: fixedEnglish('Second Location Name'),
    heading: () => i18n.t(($) => $.help.tour.steps.secondLocationName.title),
    body: () => i18n.t(($) => $.help.tour.steps.secondLocationName.body),
    isComplete: (world, items) => isChosenName(tourLocation(world, items, 'secondLocation')?.name, NEW_LOCATION_NAME),
    useExample: async (api, world, items) => {
      const example = await importExample(world, 'saltLantern', SALT_LANTERN.name);
      linkExample(api, example, () => patchLocation(api, world, items, 'secondLocation', {
        name: SALT_LANTERN.name,
        playerDescription: SALT_LANTERN.playerDescription,
        aiDescription: SALT_LANTERN.aiDescription,
        images: example.links,
      }));
    },
    inPlay: {
      sees: 'locationTab',
      scene: 'secondLocation',
      readers: [{
        prompt: 'Narration Prompt', reads: 'location',
        authorText: (world, items) => tourLocation(world, items, 'secondLocation')?.name ?? '',
      }],
    },
  },
  {
    id: 'location-connection',
    tab: 'locations',
    anchor: 'location-connections',
    item: 'secondLocation',
    panelTab: 'connections',
    title: fixedEnglish('Connection'),
    heading: () => i18n.t(($) => $.help.tour.steps.locationConnection.title),
    body: () => i18n.t(($) => $.help.tour.steps.locationConnection.body),
    isComplete: (world, items) => !!tourConnection(world, items),
    useExample: (api, world, items) => {
      const existing = tourConnection(world, items);
      if (existing) {
        api.updateConnection(withExampleHint(existing));
        api.openConnection(existing.id);
      } else if (items.location && items.secondLocation) {
        const made = withExampleHint(createConnection(items.secondLocation, items.location));
        api.addConnection(made);
        api.openConnection(made.id);
      }
    },
    inPlay: {
      sees: 'locationTab',
      scene: 'connection',
      readers: [{
        prompt: 'Location Change Prompt', reads: 'destinations',
        authorText: tourConnectionHint,
      }],
    },
  },
];

const entitySteps: readonly TourStep[] = [
  addStep({
    id: 'add-entity',
    tab: 'entities',
    item: 'entity',
    title: fixedEnglish('Add an Entity'),
    heading: () => i18n.t(($) => $.help.tour.steps.addEntity.title),
    body: () => i18n.t(($) => $.help.tour.steps.addEntity.body),
    add: addEntityItem,
  }),
  {
    id: 'entity-name',
    tab: 'entities',
    anchor: 'entity-name',
    item: 'entity',
    panelTab: 'profile',
    title: fixedEnglish('Entity Name'),
    heading: () => i18n.t(($) => $.help.tour.steps.entityName.title),
    body: () => i18n.t(($) => $.help.tour.steps.entityName.body),
    isComplete: (world, items) => isChosenName(tourEntity(world, items)?.name, NEW_ENTITY_NAME),
    useExample: (api, world, items) => patchEntity(api, world, items, { name: MAREN.name }),
    inPlay: {
      sees: 'entityRowAndCard',
      scene: 'entity',
      readers: [{
        prompt: 'Narration Prompt', reads: 'entities', authorText: (world, items) => tourEntity(world, items)?.name ?? '',
      }],
    },
  },
  {
    id: 'entity-locations',
    tab: 'entities',
    anchor: 'entity-locations',
    item: 'entity',
    panelTab: 'presence',
    title: fixedEnglish('Presence'),
    heading: () => i18n.t(($) => $.help.tour.steps.entityLocations.title),
    body: () => i18n.t(($) => $.help.tour.steps.entityLocations.body),
    isComplete: (world, items) => tourEntityPlaces(world, items).length > 0,
    useExample: (api, world, items) => {
      const entity = tourEntity(world, items);
      const place = liveTourItem(world, items, 'location');
      if (!entity || !place) return;
      // A Unique entity starts there; a Generic entity gains a Start there.
      api.updateEntity(isUnique(entity) ? withFirstStartPlace(entity, place, randomUUID)
        : isGeneric(entity) ? withGenericStart(entity, place, randomUUID)
        : withMembership(entity, [...namedPlacesOf(entity), place]));
    },
    inPlay: {
      sees: 'entityRowAndCard',
      scene: 'entity',
      readers: [{
        prompt: 'Narration Prompt', reads: 'entities', authorText: (world, items) => tourEntity(world, items)?.name ?? '',
      }],
    },
  },
  {
    id: 'entity-pronouns',
    tab: 'entities',
    anchor: 'entity-pronouns',
    item: 'entity',
    panelTab: 'profile',
    title: fixedEnglish('Pronouns'),
    heading: () => i18n.t(($) => $.help.tour.steps.entityPronouns.title),
    body: () => i18n.t(($) => $.help.tour.steps.entityPronouns.body),
    isComplete: (world, items) => hasValue((tourEntity(world, items)?.pronouns ?? '').trim()),
    useExample: (api, world, items) => patchEntity(api, world, items, { pronouns: MAREN.pronouns }),
    inPlay: {
      sees: 'entityCard',
      playerHidden: true,
      scene: 'entity',
      readers: [{
        prompt: 'Narration Prompt', reads: 'entities',
        authorText: (world, items) => tourEntity(world, items)?.pronouns ?? '',
      }],
    },
  },
  {
    id: 'entity-image',
    tab: 'entities',
    anchor: 'entity-image',
    item: 'entity',
    panelTab: 'profile',
    title: fixedEnglish('Image'),
    heading: () => i18n.t(($) => $.help.tour.steps.entityImage.title),
    body: () => i18n.t(($) => $.help.tour.steps.entityImage.body),
    isComplete: (world, items) => entityImages(tourEntity(world, items), world.worldOverview.mediaList).length > 0,
    useExample: async (api, world, items) => {
      const example = await importExample(world, 'maren', tourEntity(world, items)?.name ?? '');
      linkExample(api, example, () => patchEntity(api, world, items, { images: example.links }));
    },
    inPlay: { sees: 'entityCard', scene: 'entity', readers: [{ prompt: 'Narration Prompt', reads: 'entities' }] },
  },
  {
    id: 'entity-player-description',
    tab: 'entities',
    anchor: 'entity-player-description',
    item: 'entity',
    panelTab: 'descriptions',
    title: fixedEnglish('Player-Facing Description'),
    heading: () => i18n.t(($) => $.help.tour.steps.entityPlayerDescription.title),
    body: () => i18n.t(($) => $.help.tour.steps.entityPlayerDescription.body),
    isComplete: (world, items) => hasValue((tourEntity(world, items)?.playerDescription ?? '').trim()),
    useExample: (api, world, items) => patchEntity(api, world, items, {
      playerDescription: MAREN.playerDescription,
    }),
    inPlay: { sees: 'entityCard', scene: 'entity', readers: [{ prompt: 'Narration Prompt', reads: 'entities' }] },
  },
  {
    id: 'entity-ai-description',
    tab: 'entities',
    anchor: 'entity-ai-description',
    item: 'entity',
    panelTab: 'descriptions',
    title: fixedEnglish('AI-Facing Description'),
    heading: () => i18n.t(($) => $.help.tour.steps.entityAiDescription.title),
    body: () => i18n.t(($) => $.help.tour.steps.entityAiDescription.body),
    isComplete: (world, items) => hasValue((tourEntity(world, items)?.aiDescription ?? '').trim()),
    useExample: (api, world, items) => patchEntity(api, world, items, { aiDescription: MAREN.aiDescription }),
    inPlay: {
      sees: 'entityCard',
      playerHidden: true,
      scene: 'entity',
      readers: [{
        prompt: 'Narration Prompt', reads: 'entities',
        authorText: (world, items) => tourEntity(world, items)?.aiDescription ?? '',
      }],
    },
  },
];

/** The tour stat's `field`, as a reader marks it. */
const statField = (field: (stat: Stat) => string) => (world: TourWorld, items: TourItems) => {
  const stat = tourStat(world, items);
  return stat ? field(stat) : '';
};

const statSteps: readonly TourStep[] = [
  addStep({
    id: 'add-stat',
    tab: 'stats',
    item: 'stat',
    title: fixedEnglish('Add a Stat'),
    heading: () => i18n.t(($) => $.help.tour.steps.addStat.title),
    body: () => i18n.t(($) => $.help.tour.steps.addStat.body),
    add: addStatItem,
  }),
  {
    id: 'stat-name',
    tab: 'stats',
    anchor: 'stat-name',
    item: 'stat',
    title: fixedEnglish('Stat Name'),
    heading: () => i18n.t(($) => $.help.tour.steps.statName.title),
    body: () => i18n.t(($) => $.help.tour.steps.statName.body),
    isComplete: (world, items) => isChosenName(tourStat(world, items)?.name, NEW_STAT_NAME),
    useExample: (api, world, items) => patchStat(api, world, items, {
      name: SEA_CHANGE.name, min: SEA_CHANGE.min, max: SEA_CHANGE.max, value: SEA_CHANGE.value,
    }),
    inPlay: {
      sees: 'statRow',
      readers: [
        { prompt: 'Narration Prompt', reads: 'statsChip', authorText: statField((stat) => stat.name) },
        { prompt: 'Stat Updates Prompt', reads: 'statsChip', authorText: statField((stat) => stat.name) },
      ],
    },
  },
  {
    id: 'stat-description',
    tab: 'stats',
    anchor: 'stat-description',
    item: 'stat',
    title: fixedEnglish('Description'),
    heading: () => i18n.t(($) => $.help.tour.steps.statDescription.title),
    body: () => i18n.t(($) => $.help.tour.steps.statDescription.body),
    isComplete: (world, items) => hasValue((tourStat(world, items)?.description ?? '').trim()),
    useExample: (api, world, items) => patchStat(api, world, items, { description: SEA_CHANGE.description }),
    inPlay: {
      sees: 'statRow',
      playerHidden: true,
      readers: [
        { prompt: 'Narration Prompt', reads: 'statsChip' },
        { prompt: 'Stat Updates Prompt', reads: 'statsChip', authorText: statField((stat) => stat.description ?? '') },
      ],
    },
  },
];

const TIDE_TOUCHED = {
  get name() { return i18n.t(($) => $.help.tour.examples.tideTouched.name); },
  get playerDescription() { return i18n.t(($) => $.help.tour.examples.tideTouched.playerDescription); },
  get aiDescription() { return i18n.t(($) => $.help.tour.examples.tideTouched.aiDescription); },
  seaChange: 15,
};

/** The traits block as narration reads it once a player picks the tour trait, marking the field `field` picks. */
function traitReader(field: (trait: Trait) => string): ReaderSpec {
  return {
    prompt: 'Narration Prompt',
    reads: 'traits',
    authorText: (world, items) => {
      const trait = tourTrait(world, items);
      return trait ? field(trait) : '';
    },
  };
}

const traitSteps: readonly TourStep[] = [
  addStep({
    id: 'add-trait',
    tab: 'traits',
    item: 'trait',
    title: fixedEnglish('Add a Trait'),
    heading: () => i18n.t(($) => $.help.tour.steps.addTrait.title),
    body: () => i18n.t(($) => $.help.tour.steps.addTrait.body),
    add: addTraitItem,
  }),
  {
    id: 'trait-name',
    tab: 'traits',
    anchor: 'trait-name',
    item: 'trait',
    panelTab: 'details',
    title: fixedEnglish('Name and Player-Facing Description'),
    heading: () => i18n.t(($) => $.help.tour.steps.traitName.title),
    body: () => i18n.t(($) => $.help.tour.steps.traitName.body),
    isComplete: (world, items) => {
      const trait = tourTrait(world, items);
      return !!trait && isChosenName(trait.name, NEW_TRAIT_NAME) && hasValue((trait.playerDescription ?? '').trim());
    },
    useExample: (api, world, items) => patchTrait(api, world, items, {
      name: TIDE_TOUCHED.name, playerDescription: TIDE_TOUCHED.playerDescription,
    }),
    inPlay: { sees: 'setupTraits', picksTrait: true, readers: [traitReader((trait) => trait.name)] },
  },
  {
    id: 'trait-ai-description',
    tab: 'traits',
    anchor: 'trait-ai-description',
    item: 'trait',
    panelTab: 'details',
    title: fixedEnglish('AI-Facing Description'),
    heading: () => i18n.t(($) => $.help.tour.steps.traitAiDescription.title),
    body: () => i18n.t(($) => $.help.tour.steps.traitAiDescription.body),
    isComplete: (world, items) => hasValue((tourTrait(world, items)?.aiDescription ?? '').trim()),
    useExample: (api, world, items) => patchTrait(api, world, items, { aiDescription: TIDE_TOUCHED.aiDescription }),
    inPlay: {
      sees: 'setupTraits', playerHidden: true, picksTrait: true, readers: [traitReader((trait) => trait.aiDescription ?? '')],
    },
  },
  {
    id: 'trait-stat-change',
    tab: 'traits',
    anchor: 'trait-stat-changes',
    item: 'trait',
    panelTab: 'stats',
    title: fixedEnglish('Stat Change'),
    heading: () => i18n.t(($) => $.help.tour.steps.traitStatChange.title),
    body: () => i18n.t(($) => $.help.tour.steps.traitStatChange.body),
    isComplete: (world, items) => {
      const stat = liveTourItem(world, items, 'stat');
      return !!stat && !!tourTrait(world, items)?.modifiers.some((row) => row.kind === 'stat' && row.statId === stat);
    },
    useExample: (api, world, items) => {
      const trait = tourTrait(world, items);
      const stat = liveTourItem(world, items, 'stat');
      if (!trait || !stat) return;
      const at = trait.modifiers.findIndex((row) => row.kind === 'stat' && row.statId === stat);
      // eslint-disable-next-line i18next/no-literal-string -- modifier kind and facet ids
      const row = { id: trait.modifiers[at]?.id ?? randomUUID(), kind: 'stat' as const, statId: stat, facet: 'value' as const, amount: TIDE_TOUCHED.seaChange };
      api.updateTrait({
        ...trait,
        modifiers: at < 0 ? [...trait.modifiers, row] : trait.modifiers.map((old, i) => (i === at ? row : old)),
      });
    },
    // The traits block never lists stat changes, so it marks nothing here.
    inPlay: { sees: 'setupTraitsAndStat', picksTrait: true, readers: [traitReader(() => '')] },
  },
];

const DROWNED_BELL = {
  get name() { return i18n.t(($) => $.help.tour.examples.drownedBell.name); },
  get key() {
    return [i18n.t(($) => $.help.tour.examples.drownedBell.keywordShort), i18n.t(($) => $.help.tour.examples.drownedBell.keywordLong)];
  },
  get value() { return i18n.t(($) => $.help.tour.examples.drownedBell.value); },
};

const dictionarySteps: readonly TourStep[] = [
  addStep({
    id: 'add-dictionary-entry',
    tab: 'dictionary',
    anchor: 'dictionary-add-entry',
    item: 'entry',
    title: fixedEnglish('Add a Dictionary Entry'),
    heading: () => i18n.t(($) => $.help.tour.steps.addDictionaryEntry.title),
    body: () => i18n.t(($) => $.help.tour.steps.addDictionaryEntry.body),
    add: addEntryItem,
  }),
  {
    id: 'dictionary-name-keywords',
    tab: 'dictionary',
    anchor: 'dictionary-name',
    item: 'entry',
    title: fixedEnglish('Name and Trigger Keywords'),
    heading: () => i18n.t(($) => $.help.tour.steps.dictionaryNameKeywords.title),
    body: () => i18n.t(($) => $.help.tour.steps.dictionaryNameKeywords.body),
    isComplete: (world, items) => {
      const entry = tourEntry(world, items);
      return !!entry && hasValue((entry.name ?? '').trim()) && parseKeywords(entry).length > 0;
    },
    useExample: (api, world, items) => patchEntry(api, world, items, { name: DROWNED_BELL.name, key: DROWNED_BELL.key }),
    inPlay: {
      sees: 'neverDictionary',
      readers: [{ prompt: 'Narration Prompt', reads: 'testLine', authorText: (world, items) => tourEntry(world, items)?.name ?? '' }],
    },
  },
  {
    id: 'dictionary-value',
    tab: 'dictionary',
    anchor: 'dictionary-value',
    item: 'entry',
    title: fixedEnglish('Value'),
    heading: () => i18n.t(($) => $.help.tour.steps.dictionaryValue.title),
    body: () => i18n.t(($) => $.help.tour.steps.dictionaryValue.body),
    isComplete: (world, items) => hasValue((tourEntry(world, items)?.value ?? '').trim()),
    useExample: (api, world, items) => patchEntry(api, world, items, { value: DROWNED_BELL.value }),
    inPlay: {
      sees: 'neverDictionary',
      readers: [{ prompt: 'Narration Prompt', reads: 'testLine', authorText: (world, items) => tourEntry(world, items)?.value ?? '' }],
    },
  },
];

export const TOUR_STEPS: readonly TourStep[] = [
  ...overviewSteps, ...locationSteps, ...entitySteps, ...statSteps, ...traitSteps, ...dictionarySteps,
  ...endingSteps,
];

/** The step with this id, or the first step for an id the registry no longer has. */
export function tourStepIndex(id: string | undefined): number {
  const at = TOUR_STEPS.findIndex((s) => s.id === id);
  return at < 0 ? 0 : at;
}

/** The add step that makes a tour item. */
export function addStepIndex(item: TourItem): number {
  return TOUR_STEPS.findIndex((s) => s.add && s.item === item);
}

/**
 * The world and tour items an author leaves who took every step before `index`: its Add, its Use Example,
 * or the click a step without an example asks for. The tour's dev route opens a mid-tour step this way.
 */
export async function replayTourSteps(world: TourWorld, index: number): Promise<{ world: TourWorld; items: TourItems }> {
  let draft = world;
  const items: TourItems = {};
  const replace = <T extends { id: string }>(list: T[] | undefined, next: T) =>
    (list ?? []).map((x) => (x.id === next.id ? next : x));
  const api: TourEditApi = {
    updateWorldOverview: (updates) => { draft = { ...draft, worldOverview: { ...draft.worldOverview, ...updates } }; },
    addMedia: (entries) => {
      draft = { ...draft, worldOverview: { ...draft.worldOverview, mediaList: { ...draft.worldOverview.mediaList, ...entries } } };
    },
    addLocation: (location) => { draft = { ...draft, locations: [...(draft.locations ?? []), location] }; },
    updateLocation: (location) => { draft = { ...draft, locations: replace(draft.locations, location) }; },
    addConnection: (connection) => { draft = { ...draft, connections: [...(draft.connections ?? []), connection] }; },
    updateConnection: (connection) => { draft = { ...draft, connections: replace(draft.connections, connection) }; },
    // A replay draws nothing, so it has no row to open.
    openConnection: () => {},
    addEntity: (entity) => { draft = { ...draft, entities: [...(draft.entities ?? []), entity] }; },
    updateEntity: (entity) => { draft = { ...draft, entities: replace(draft.entities, entity) }; },
    addStat: (stat) => { draft = { ...draft, stats: [...(draft.stats ?? []), withDefaultDescriptors(stat)] }; },
    updateStat: (stat) => {
      // The editor's own setter moves a default descriptor with a rename; the replay does the same.
      const before = (draft.stats ?? []).find((s) => s.id === stat.id);
      const next = before ? { ...stat, descriptors: followRename(before, stat) } : stat;
      draft = { ...draft, stats: replace(draft.stats, next) };
    },
    addTrait: (trait) => { draft = { ...draft, traits: [...(draft.traits ?? []), trait] }; },
    updateTrait: (trait) => { draft = { ...draft, traits: replace(draft.traits, trait) }; },
    addDictionaryEntry: (bookId, entry) => {
      draft = { ...draft, dictionaries: (draft.dictionaries ?? []).map((b) => (b.id === bookId ? { ...b, entries: [...b.entries, entry] } : b)) };
    },
    updateDictionaryEntry: (entry) => {
      draft = { ...draft, dictionaries: (draft.dictionaries ?? []).map((b) => ({ ...b, entries: replace(b.entries, entry) })) };
    },
  };
  for (const step of TOUR_STEPS.slice(0, index)) {
    if (step.add && step.item) items[step.item] = step.add(api, draft);
    // A picture that fails to load leaves its field empty; the route still opens at the step.
    try { await step.useExample?.(api, draft, items); } catch { /* replayed without that example */ }
    step.replay?.(api, draft, items);
  }
  return { world: draft, items };
}
