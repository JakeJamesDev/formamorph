/** How the world's own details read on the World details page. The world prompts have a page each. */
import { customPersonaEntity } from '@/lib/blueprints';
import { worldStartPersona } from '@/lib/personaPick';
import { FIXED_DAYPART_NAMES } from '@/lib/routineTime';
import { allowedWeatherKinds, FIXED_WEATHER_NAMES, weatherChanges, weatherKindsText } from '@/lib/weather';
import { OVERVIEW_PANEL_TABS } from '@/views/overviewPanelTabs';
import { WORLD_EDITOR_TABS } from '@/views/worldEditorTabs';
import type { WorldOverview } from '@/types';
import { fact, rows, text, type FieldTable } from './fieldTable';
import { openingsText } from './openingFields';
import type { PageContext } from './pageContext';
import { skip } from './skips';

export type WorldDetailsTab = 'details' | 'openings';

/** The editor tabs that hold the world's details, in the editor's order. */
export const WORLD_DETAILS_TABS: readonly { value: WorldDetailsTab; label: string }[] = [
  { value: 'details', label: OVERVIEW_PANEL_TABS.find(({ value }) => value === 'details')!.label },
  { value: 'openings', label: WORLD_EDITOR_TABS.find(({ value }) => value === 'openings')!.label },
];

// The select's words for a start with no persona; a test pins them to the English catalog.
export const START_PERSONA_WORDS = { player: "Player's Default", custom: 'Custom Persona', none: 'None', unnamed: 'Unnamed' } as const;
export const NOT_SET_WORD = 'Not Set';

/** The persona a new player starts on, as the Starting Persona select shows it. A stale pick reads as the player's default. */
function startPersonaText(overview: WorldOverview, { world }: PageContext): string {
  const start = worldStartPersona(overview);
  if (!start) return START_PERSONA_WORDS.player;
  const custom = customPersonaEntity(world.entities);
  if (start.source !== 'world') return custom ? custom.name || START_PERSONA_WORDS.custom : START_PERSONA_WORDS.none;
  const entity = world.entities.find((candidate) => candidate.id === start.entityId && candidate.persona === true);
  return entity ? entity.name || START_PERSONA_WORDS.unnamed : START_PERSONA_WORDS.player;
}

function weatherText({ weather }: WorldOverview): string {
  const allowed = `Allowed Weather: ${weatherKindsText(allowedWeatherKinds(weather), 'en')}`;
  const start = weather?.defaultWeather;
  return weatherChanges(weather) && start ? `${allowed} · Default Weather: ${FIXED_WEATHER_NAMES[start]}` : allowed;
}

const PROMPT_PAGE = skip('A World Prompt page of its own');

export const WORLD_DETAILS_FIELDS: FieldTable<WorldOverview, WorldDetailsTab> = {
  tabs: WORLD_DETAILS_TABS,
  noFacts: {},
  fields: {
    name: fact('details', 'World Name', (overview) => overview.name?.trim() || undefined),
    tags: fact('details', 'Tags', (overview) => overview.tags?.join(', ') || undefined),
    startPersona: fact('details', 'Starting Persona', startPersonaText),
    weather: { tab: 'details', place: 'facts', print: weatherText },
    description: text('details', 'Player-Facing Description', (overview) => overview.description),
    introReadme: text('details', 'Introduction Readme', (overview) => overview.introReadme),
    readme: text('details', 'Gameplay Readme', (overview) => overview.readme),
    defaultTime: fact('openings', 'Default Time', ({ defaultTime }) => (defaultTime ? FIXED_DAYPART_NAMES[defaultTime] : NOT_SET_WORD)),
    openings: rows('openings', (overview, page) => openingsText(overview, false, page)),
    openingWeights: { in: 'openings' },
    systemPrompt: PROMPT_PAGE,
    promptOverrides: PROMPT_PAGE,
    author: skip('A credit, not in World details'),
    thumbnail: skip('Media: the cover'),
    bgm: skip('Media: the music'),
    vrmStore: skip('Media: the Avatars'),
    mediaList: skip('Media: the Media List'),
    mapBackground: skip('Media: the map art'),
    legacyVrmFallback: skip('Never shown in the editor'),
  },
};
