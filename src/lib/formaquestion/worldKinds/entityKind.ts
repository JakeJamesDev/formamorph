import { presenceOf } from '@/lib/entityPlaces';
import { isGeneric, isUnique, startsOf, traversableOf } from '@/lib/entityKind';
import { presenceLines, timeText } from '@/lib/locationPresenceReasons';
import { chancePercent } from '@/lib/routineTime';
import { ENTITY_PANEL_TABS } from '@/views/entityPanelTabs';
import type { Entity, ScheduleAction } from '@/types';
import { ownedPlaceholderLines } from '../ownedPlaceholders';
import type { PageContext } from './pageContext';
import { facts, field, lines, underTab } from './pageText';
import { placesWorldOf } from './places';
import { statPage } from './statKind';
import { traitPage } from './traitKind';
import type { FocusPlaces, WorldKind } from './worldKind';

const actionText = (action: ScheduleAction, { placeName }: PageContext): string =>
  action.kind === 'away' ? 'is away'
    : action.kind === 'stay' ? `stays at ${placeName(action.place)}`
    : action.kind === 'wander' ? `wanders ${action.places.map((p) => placeName(p.place)).join(', ')}`
      : `patrols ${action.stops.map((s) => placeName(s.place)).join(', ')}`;

function startsBlock(entity: Entity, page: PageContext): string | undefined {
  const starts = startsOf(entity);
  if (!starts.length) return undefined;
  const unique = isUnique(entity);
  const items = starts.map((start) => {
    const chance = unique && starts.length > 1 ? `, ${chancePercent(start.weight, starts.map((s) => s.weight))}% chance` : '';
    const head = `- ${page.placeName(start.place)}${chance}${unique && start.beginsFollowing ? ', Follows the Player' : ''}`;
    const rows = start.schedule.map((row) =>
      `  - ${timeText(row, start.schedule)}: ${actionText(row.action, page)}${unique && row.strict ? ' (Locked)' : ''}`);
    return [head, ...rows].join('\n');
  });
  return `**Starts:**\n${items.join('\n')}`;
}

function canAlsoGo(entity: Entity, page: PageContext): string | undefined {
  if (!isUnique(entity)) return undefined;
  // An absent field reads as an empty list, in the Routine tab and the engine alike.
  const traversable = traversableOf(entity);
  if (traversable === 'anywhere') return field('Can Also Go', 'Anywhere');
  return field('Can Also Go', traversable.length ? `Only ${traversable.map(page.placeName).join(', ')}` : 'Only Listed Locations, none added');
}

// Each place the entity can be by its Presence, with the Presence tab's reasons; Anywhere stays on Can Also Go.
function placesField(entity: Entity, page: PageContext): string | undefined {
  const placesWorld = placesWorldOf(page);
  const { places } = presenceOf(entity, placesWorld);
  if (!isUnique(entity) && !isGeneric(entity)) return field('Locations', places.map((p) => page.locationName(p.place)).join(', '));
  const items = places.flatMap(({ place }) => presenceLines(place, [entity], placesWorld)
    .map((line) => `- ${page.locationName(place)}: ${line.reasons.join('; ')}`));
  return items.length ? `**Can Be At:**\n${items.join('\n')}` : undefined;
}

const entityBody = (entity: Entity, page: PageContext): string => lines(
  facts(isUnique(entity) && 'Unique', isGeneric(entity) && 'Generic', entity.persona && 'Persona', entity.type && `Type: ${entity.type}`, entity.pronouns && `Pronouns: ${entity.pronouns}`, entity.aliases?.length ? `Aliases: ${entity.aliases.join(', ')}` : undefined),
  field('Player Description', entity.playerDescription),
  field('AI Description', entity.aiDescription),
  field('AI Summary', entity.aiSummary),
  placesField(entity, page),
  Array.isArray(entity.knownIn) ? field('Known In', entity.knownIn.map(page.locationName).join(', ')) : entity.knownIn === 'nowhere' && '**Known In:** nowhere',
  startsBlock(entity, page),
  canAlsoGo(entity, page),
  entity.tags?.length ? field('Tags', entity.tags.join(', ')) : undefined,
  underTab('Placeholders', ownedPlaceholderLines(entity.placeholders, page)),
);

export const entityKind: WorldKind<FocusPlaces> = {
  name: 'Entity',
  tabs: ENTITY_PANEL_TABS,
  focus: { noun: 'entity', ledgers: ['worldEditorEntity', 'entityEditorEntity'], tabs: {} },
  pages: (page) => page.world.entities.flatMap((entity) => [
    page.page('entity', { id: entity.id, name: entity.name, body: entityBody(entity, page) }),
    ...(entity.stats ?? []).map((stat) => statPage(page, stat, entity.name)),
    ...(entity.traits ?? []).map((trait) => traitPage(page, trait, entity.name, entity.stats)),
  ]),
  open: (id, editor) => editor.select('entities', id),
};
