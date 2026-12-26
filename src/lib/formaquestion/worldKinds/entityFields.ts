/** How an entity reads on its page. */
import { bodyName } from '@/lib/bodies';
import { isQuoteSwatch } from '@/lib/coref/speakerPalette';
import { holdsStartList, personaRole, type PersonaRole } from '@/lib/customPersona';
import { isGeneric, isUnique } from '@/lib/entityKind';
import { galleryLinks } from '@/lib/entityImages';
import { presenceOf } from '@/lib/entityPlaces';
import { YOU_TARGET } from '@/lib/entityRelationships';
import { presenceLines, timeText } from '@/lib/locationPresenceReasons';
import { onMapOf } from '@/lib/onMap';
import { LIBRARY_PERSONA_ROLES } from '@/lib/libraryEditorShows';
import { canOwnSelfOpenings, libraryOpenings } from '@/lib/openings';
import { chancePercent } from '@/lib/routineTime';
import { ENTITY_PANEL_TABS, type EntityPanelTab } from '@/views/entityPanelTabs';
import type { Entity, EntityRoutine, EntityStart, OnMap, PatrolStop, ScheduleAction, ScheduleRow, WanderPlace } from '@/types';
import { ownedPlaceholderLines } from '../ownedPlaceholders';
import { entityHost } from './conditionFields';
import { UNNAMED_BODY_LABEL } from './equipmentFields';
import { block, fact, rows, rowText, text, variantText, word, type FieldTable, type RowTable, type VariantTables } from './fieldTable';
import { imageRules } from './imageRules';
import { statsText, traitsText } from './linkFields';
import { openingsText } from './openingFields';
import type { PageContext } from './pageContext';
import { authoredField, field } from './pageText';
import { placesWorldOf } from './places';
import { startingItemsText } from './startingItems';
import { skip } from './skips';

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
  requires: ({ id, requires }, page) => (id ? `**Requires:** ${page.conditions.requirements(entityHost(entity), requires)}` : undefined),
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

// The editor's words for the Persona roles and On Map; a test pins them to the English catalog.
export const PERSONA_ROLE_WORDS: Record<PersonaRole, string> = { cast: 'Cast', playable: 'Playable', only: 'Persona-Only', custom: 'Custom Persona' };
export const ON_MAP_WORDS: Record<OnMap, string> = { always: 'Always', onceMet: 'Once Met', whenNearby: 'When Nearby', never: 'Never' };

// A pick the World Editor cannot show reads as its blank choice, which prints nothing.
function avatarName({ vrmPick }: Entity, { world }: PageContext): string | undefined {
  if (vrmPick?.kind === 'default') return "User's Default";
  const stored = vrmPick?.kind === 'world' ? world.worldOverview?.vrmStore?.[vrmPick.id] : undefined;
  return stored && (stored.name || 'Unnamed');
}

/** The Body the entity equips into, as the Items tab's select shows it; nothing while the world has no Body. */
function bodyPickName({ body }: Entity, { world }: PageContext): string | undefined {
  const bodies = world.bodies ?? [];
  if (!bodies.length) return undefined;
  if (body?.kind === 'none') return 'None';
  const picked = body && bodies.find((candidate) => candidate.id === body.id);
  const nameOf = (candidate: (typeof bodies)[number]) => bodyName(candidate) ?? UNNAMED_BODY_LABEL;
  return picked ? nameOf(picked) : `Default (${nameOf(bodies[0])})`;
}

function relationshipsText({ relationships }: Entity, page: PageContext): string | undefined {
  const target = (id: string) => (id === YOU_TARGET ? 'Persona' : page.world.entities.find((entity) => entity.id === id)?.name ?? 'Unknown Entity');
  const lines = (relationships ?? []).map(({ targetId, label }) => `- ${target(targetId)}’s Role${label.trim() ? `: ${label.trim()}` : ''}`);
  return lines.length ? `**Relationships:**\n${lines.join('\n')}` : undefined;
}

const OFF_WORLD = skip('Carried only off-world, between a library and a world');

export const ENTITY_FIELDS: FieldTable<Entity, EntityPanelTab> = {
  tabs: ENTITY_PANEL_TABS,
  noFacts: {},
  fields: {
    id: ID,
    name: 'title',
    persona: fact('profile', 'Persona', (entity, page) => {
      const role = personaRole(entity);
      return page.library && !(LIBRARY_PERSONA_ROLES as readonly PersonaRole[]).includes(role) ? undefined : PERSONA_ROLE_WORDS[role];
    }),
    type: fact('profile', 'Type', (entity) => entity.type || undefined),
    pronouns: fact('profile', 'Pronouns', (entity) => entity.pronouns || undefined),
    aliases: fact('profile', 'Aliases', (entity) => entity.aliases?.join(', ') || undefined),
    quoteColor: fact('profile', 'Quote Color', ({ quoteColor }) => (isQuoteSwatch(quoteColor) ? quoteColorName(quoteColor) : undefined)),
    tags: block('profile', (entity) => field('Tags', entity.tags?.join(', '))),
    strangerName: fact('profile', 'Stranger Name', (entity, page) => (page.shows('strangerName') && entity.strangerName?.trim()) || undefined),
    relationships: block('profile', (entity, page) => (page.shows('relationships') ? relationshipsText(entity, page) : undefined)),
    vrmPick: fact('profile', 'Avatar', avatarName),
    personaOnly: { in: 'persona' },
    customPersona: { in: 'persona' },
    playerDescription: text('descriptions', 'Player Description', (entity) => entity.playerDescription),
    aiDescription: text('descriptions', 'AI Description', (entity) => entity.aiDescription),
    aiSummary: text('descriptions', 'AI Summary', (entity) => entity.aiSummary),
    strangerDescription: block('descriptions', (entity, page) => (page.shows('strangerDescription') ? authoredField('Stranger Description', entity.strangerDescription) : undefined)),
    body: fact('items', 'Body', bodyPickName),
    skills: fact('skills', 'Skills', ({ skills }, page) => skills?.map(page.skillName).join(', ') || undefined),
    kind: word('presence', (entity) => (isUnique(entity) ? 'Unique' : isGeneric(entity) ? 'Generic' : undefined)),
    enabledWhen: block('presence', (entity, page) => `**Enabled:** ${page.conditions.requirements(entityHost(entity), entity.enabledWhen)}`),
    // The table's entry for the field; the places themselves come from Entity Places.
    // eslint-disable-next-line formamorph/no-raw-entity-places
    locations: rows('presence', placesField),
    knownIn: block('presence', ({ knownIn }, page) =>
      (Array.isArray(knownIn) ? field('Known In', knownIn.map(page.locationName).join(', ')) : knownIn === 'nowhere' ? '**Known In:** nowhere' : undefined)),
    routines: rows('presence', routinesBlock),
    // A persona holds only its Start Locations, so the Presence tab has no On Map for it.
    onMap: fact('presence', 'On Map', (entity) => (holdsStartList(entity) ? undefined : ON_MAP_WORDS[onMapOf(entity)])),
    traits: rows('traits', traitsText),
    traitGroups: skip('The pages of its own traits hold each group'),
    traitLinks: { in: 'traits' },
    traitPlacement: skip('Its node’s place in the Traits tree'),
    stats: rows('stats', statsText),
    statGroups: skip('The pages of its own stats hold each group'),
    statLinks: { in: 'stats' },
    statPlacement: skip('Its node’s place in the Stats tree'),
    placeholders: rows('placeholders', (entity, page) => ownedPlaceholderLines(entity.placeholders, page)),
    openings: rows('openings', (entity, page) => {
      const { owner, showSelf } = page.library ? libraryOpenings(entity) : { owner: entity, showSelf: canOwnSelfOpenings(entity) };
      return openingsText(owner, showSelf, page);
    }),
    openingWeights: { in: 'openings' },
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
  also: [block('items', (entity, page) => startingItemsText({ kind: 'entity', id: entity.id }, page))],
};
