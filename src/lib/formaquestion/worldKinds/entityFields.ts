/** How an entity reads on its page. */
import { isQuoteSwatch } from '@/lib/coref/speakerPalette';
import { isGeneric, isUnique } from '@/lib/entityKind';
import { galleryLinks } from '@/lib/entityImages';
import { presenceOf } from '@/lib/entityPlaces';
import { presenceLines, timeText } from '@/lib/locationPresenceReasons';
import { chancePercent } from '@/lib/routineTime';
import { ENTITY_PANEL_TABS, type EntityPanelTab } from '@/views/entityPanelTabs';
import type { Entity, EntityRoutine, EntityStart, PatrolStop, ScheduleAction, ScheduleRow, WanderPlace } from '@/types';
import { ownedPlaceholderLines } from '../ownedPlaceholders';
import { entityHost } from './conditionFields';
import { block, fact, flag, rows, rowText, text, variantText, word, type FieldTable, type RowTable, type VariantTables } from './fieldTable';
import { imageRules } from './imageRules';
import type { PageContext } from './pageContext';
import { field } from './pageText';
import { placesWorldOf } from './places';
import { skip, temporarySkip } from './skips';

const ID = skip('An id');

const WANDER_PLACE_FIELDS: RowTable<WanderPlace> = {
  place: ({ place }, page) => page.placeName(place),
  weight: ({ weight }) => `(weight ${weight})`,
};
const PATROL_STOP_FIELDS: RowTable<PatrolStop> = {
  place: ({ place }, page) => page.placeName(place),
  idle: ({ idle }) => `(idle ${idle} min)`,
};

const ACTION_FIELDS: VariantTables<ScheduleAction> = {
  away: { kind: () => 'is away' },
  stay: { kind: () => 'stays at', place: ({ place }, page) => page.placeName(place) },
  wander: {
    kind: () => 'wanders',
    places: ({ places }, page) => places.map((place) => rowText(WANDER_PLACE_FIELDS, place, page)).join(', '),
    idle: ({ idle }) => `· idle ${idle} min`,
  },
  patrol: { kind: () => 'patrols', stops: ({ stops }, page) => stops.map((stop) => rowText(PATROL_STOP_FIELDS, stop, page)).join(', ') },
};

const scheduleRowFields = (entity: Entity, start: EntityStart): RowTable<ScheduleRow> => ({
  id: ID,
  time: (row) => `  - ${timeText(row, start.schedule)}:`,
  action: (row, page) => variantText(ACTION_FIELDS, row.action, page),
  strict: (row) => (isUnique(entity) && row.strict ? '(Locked)' : undefined),
});

const startFields = (entity: Entity, starts: readonly EntityStart[]): RowTable<EntityStart> => ({
  id: ID,
  place: (start, page) => `- ${page.placeName(start.place)}`,
  weight: (start) => (isUnique(entity) && starts.length > 1 ? `, ${chancePercent(start.weight, starts.map((s) => s.weight))}% chance` : undefined),
  beginsFollowing: (start) => (isUnique(entity) && start.beginsFollowing ? ', Follows the Player' : undefined),
  schedule: (start, page) => start.schedule.map((row) => `\n${rowText(scheduleRowFields(entity, start), row, page)}`).join(''),
});

function startsBlock(entity: Entity, starts: readonly EntityStart[], page: PageContext): string | undefined {
  if (!starts.length) return undefined;
  const table = startFields(entity, starts);
  return `**Starts:**\n${starts.map((start) => rowText(table, start, page, '')).join('\n')}`;
}

// The Routine tab's name for a blank one; a test pins it to the English catalog.
export const routineDefaultName = (position: number): string => `Routine ${position}`;

const routineFields = (entity: Entity, index: number): RowTable<EntityRoutine> => ({
  id: ID,
  // A blank name reads as the Routine tab's default.
  name: ({ id, name }) => (id ? field('Routine', name.trim() || routineDefaultName(index + 1)) : undefined),
  requires: ({ id, requires }, page) => (id ? `**Requires:** ${page.conditions.rows(entityHost(entity), requires)}` : undefined),
  starts: ({ starts }, page) => startsBlock(entity, starts, page),
  traversable: ({ traversable = [] }, page) => {
    if (!isUnique(entity)) return undefined;
    if (traversable === 'anywhere') return field('Can Also Go', 'Anywhere');
    return field('Can Also Go', traversable.length ? `Only ${traversable.map(page.placeName).join(', ')}` : 'Only Listed Locations, none added');
  },
});

// An entity with no Routine yet reads as one blank Routine, as the Presence tab shows it, with no name or Requires.
const NO_ROUTINE: EntityRoutine = { id: '', name: '', starts: [] };
const routinesBlock = (entity: Entity, page: PageContext): string =>
  (entity.routines?.length ? entity.routines : [NO_ROUTINE])
    .map((routine, index) => rowText(routineFields(entity, index), routine, page, '\n\n')).join('\n\n');

// Each place the entity can be by its Presence, with the Presence tab's reasons; Anywhere stays on Can Also Go.
function placesField(entity: Entity, page: PageContext): string | undefined {
  const placesWorld = placesWorldOf(page);
  const { places } = presenceOf(entity, placesWorld);
  if (!isUnique(entity) && !isGeneric(entity)) return field('Locations', places.map((p) => page.locationName(p.place)).join(', '));
  const items = places.flatMap(({ place }) => presenceLines(place, [entity], placesWorld)
    .map((line) => `- ${page.locationName(place)}: ${line.reasons.join('; ')}`));
  return items.length ? `**Can Be At:**\n${items.join('\n')}` : undefined;
}

// The swatch's editor name is its key with a capital; a test pins that to the English catalog.
export const quoteColorName = (key: string): string => `${key[0].toUpperCase()}${key.slice(1)}`;

const OWN_PAGE = skip('Each has its own page');
const PROFILE = temporarySkip('10', 'The Profile facts');
const OPENINGS = temporarySkip('10', 'The openings and their weights');
const OFF_WORLD = skip('Carried only off-world, between a library and a world');

export const ENTITY_FIELDS: FieldTable<Entity, EntityPanelTab> = {
  tabs: ENTITY_PANEL_TABS,
  noFacts: {
    items: temporarySkip('10', 'The Body and starting items'),
    traits: temporarySkip('10', 'The linked traits'),
    stats: temporarySkip('10', 'The linked stats'),
    openings: OPENINGS,
  },
  fields: {
    id: ID,
    name: 'title',
    persona: flag('profile', 'Persona', (entity) => entity.persona),
    type: fact('profile', 'Type', (entity) => entity.type || undefined),
    pronouns: fact('profile', 'Pronouns', (entity) => entity.pronouns || undefined),
    aliases: fact('profile', 'Aliases', (entity) => entity.aliases?.join(', ') || undefined),
    quoteColor: fact('profile', 'Quote Color', ({ quoteColor }) => (isQuoteSwatch(quoteColor) ? quoteColorName(quoteColor) : undefined)),
    tags: block('profile', (entity) => field('Tags', entity.tags?.join(', '))),
    strangerName: PROFILE,
    relationships: PROFILE,
    vrmPick: temporarySkip('10', 'The Avatar pick'),
    personaOnly: temporarySkip('10', 'The persona role'),
    customPersona: temporarySkip('10', 'The persona role'),
    playerDescription: text('descriptions', 'Player Description', (entity) => entity.playerDescription),
    aiDescription: text('descriptions', 'AI Description', (entity) => entity.aiDescription),
    aiSummary: text('descriptions', 'AI Summary', (entity) => entity.aiSummary),
    strangerDescription: temporarySkip('10', 'The Stranger Description'),
    body: temporarySkip('10', 'The Body'),
    kind: word('presence', (entity) => (isUnique(entity) ? 'Unique' : isGeneric(entity) ? 'Generic' : undefined)),
    enabledWhen: block('presence', (entity, page) => `**Enabled:** ${page.conditions.rows(entityHost(entity), entity.enabledWhen)}`),
    // The table's entry for the field; the places themselves come from Entity Places.
    // eslint-disable-next-line formamorph/no-raw-entity-places
    locations: rows('presence', placesField),
    knownIn: block('presence', ({ knownIn }, page) =>
      (Array.isArray(knownIn) ? field('Known In', knownIn.map(page.locationName).join(', ')) : knownIn === 'nowhere' ? '**Known In:** nowhere' : undefined)),
    routines: rows('presence', routinesBlock),
    onMap: temporarySkip('10', 'When it shows on the map'),
    traits: OWN_PAGE,
    traitGroups: temporarySkip('11', 'The entity’s own trait groups'),
    traitLinks: temporarySkip('10', 'The linked traits'),
    traitPlacement: skip('Its node’s place in the Traits tree'),
    stats: OWN_PAGE,
    statGroups: temporarySkip('11', 'The entity’s own stat groups'),
    statLinks: temporarySkip('10', 'The linked stats'),
    statPlacement: skip('Its node’s place in the Stats tree'),
    placeholders: rows('placeholders', (entity, page) => ownedPlaceholderLines(entity.placeholders, page)),
    openings: OPENINGS,
    openingWeights: OPENINGS,
    images: block('profile', (entity, page) => imageRules(galleryLinks(entity), entityHost(entity), page)),
    imageTags: skip('Media: image tags'),
    sound: skip('Media: the sound'),
    model: skip('Media: the model'),
    sharedPlaceholders: OFF_WORLD,
    blueprints: OFF_WORLD,
    locationRefs: OFF_WORLD,
    link: skip('A link marker'),
    groupId: skip('The editor folder it sits in'),
    order: skip('Sibling order in the editor’s list'),
  },
};
