/**
 * Presence, the stranger labels and the live Chip Scene's inputs, as steps pure over what they are passed.
 * `createPlayReads` composes them over the store; the presence hooks and the game view's memos call the same steps.
 */
import type { TurnParticipants } from '@/lib/turnParticipants';
import { readingNamesFor } from '@/lib/coref/mentionMemory';
import { correctedMentionReadings } from '@/lib/coref/mentionCorrections';
import { computePresence, IN_SCENE_TURNS, labelsInPlay, type Presence } from '@/lib/presence';
import type { StrangerLabels } from '@/lib/locationContext';
import { discoveredAsEntities } from '@/lib/runtimeCharacters';
import { followerIds } from '@/lib/positionPlay';
import { runtimePositions, type FollowerState } from '@/lib/entityFollowing';
import { recentSceneTurns } from '@/lib/turnDigest';
import { storyMinute, type WorldCalendar } from '@/lib/gameClock';
import { hasWeather } from '@/lib/weather';
import type { Course } from '@/lib/positionEngine';
import type { ChipSceneTime } from '@/lib/chipValues/chipScene';
import type { SceneWrites } from '@/lib/chipValues/liveScene';
import { activeStatEnabled, enabledStats, inAuthoredOrder } from '@/lib/traitEffects';
import { activeTraits as heldTraits } from '@/lib/traitRuntime';
import type { InPlayGateView } from '@/lib/inPlayWorld';
import type { PlaythroughState } from '@/lib/playthroughState';
import type {
  ChatMessage, Connection, DiscoveredEntity, Entity, EntityHides, EntityPositions, GameLocation, GenericStates, Placeholder, PlayerStat,
  Trait, UniqueStates, WeatherKind, WorldOverview,
} from '@/types';

type MentionReadings = PlaythroughState['mentionReadings'];
type MentionCorrections = PlaythroughState['mentionCorrections'];

// --- Presence -----------------------------------------------------------------------------------------------

/** The runtime characters presence reads: those the gates leave on, and the same as entities. */
export function presenceRuntimeOf(
  inPlay: Pick<InPlayGateView, 'discoveredOn'>, discovered: readonly DiscoveredEntity[],
): { source: DiscoveredEntity[]; entities: Entity[] } {
  const source = inPlay.discoveredOn(discovered);
  return { source, entities: discoveredAsEntities(source) };
}

/** Where each positioned entity stands, the runtime characters' own places under `positions`. */
export const presencePositionsOf = (
  runtimeSource: readonly DiscoveredEntity[], positions: Readonly<EntityPositions>,
): EntityPositions => ({ ...runtimePositions(runtimeSource), ...positions });

/** The Mention Readings with the player's corrections over them. */
export const correctedReadingsOf = (readings: MentionReadings, corrections: MentionCorrections) =>
  correctedMentionReadings(readings, corrections);

/** The recent turns presence reads, each joined by those its Mention Reading adds while Character Mentions is on. */
export function sceneTurnsOf(
  history: ChatMessage[], characterMentions: boolean, readings: MentionReadings, entities: readonly Entity[], participants: TurnParticipants,
) {
  return recentSceneTurns(history, IN_SCENE_TURNS, participants, readingNamesFor(characterMentions, readings, entities));
}

/** The cast and places presence resolves against: names resolved, the played persona apart. */
export interface PresenceCast {
  /** The authored cast without the played entity. */
  entities: readonly Entity[];
  locations: readonly GameLocation[];
  connections: readonly Connection[];
  /** The played persona's entity. */
  persona: Entity | null;
}

/** One moment's standings and story that presence reads. */
export interface PresenceMoment {
  discovered: readonly DiscoveredEntity[];
  positions: Readonly<EntityPositions>;
  generics: Readonly<GenericStates>;
  hides: Readonly<EntityHides>;
  followers: readonly string[];
  locationId: string | null | undefined;
  met: readonly string[];
  aliases: StrangerLabels;
  history: ChatMessage[];
}

/** The Presence for one moment of play. */
export function presenceAt(
  cast: PresenceCast, inPlay: Pick<InPlayGateView, 'discoveredOn'>, at: PresenceMoment, characterMentions: boolean,
  readings: MentionReadings, participants: TurnParticipants,
): Presence {
  const runtime = presenceRuntimeOf(inPlay, at.discovered);
  return computePresence({
    entities: cast.entities, runtime: runtime.entities, positions: presencePositionsOf(runtime.source, at.positions),
    generics: at.generics, hides: at.hides, followers: at.followers, locationId: at.locationId, locations: cast.locations,
    connections: cast.connections, persona: cast.persona, met: at.met, strangerAliases: at.aliases,
    turns: sceneTurnsOf(at.history, characterMentions, readings, [...cast.entities, ...runtime.entities], participants),
  });
}

/** The live moment the store holds. */
export const liveMomentOf = (
  state: Pick<
    PlaythroughState, 'discoveredEntities' | 'entityPositions' | 'genericStates' | 'entityHides' | 'uniqueStates' | 'currentLocation'
    | 'metEntities' | 'strangerAliases' | 'fullMessageHistory'
  >,
): PresenceMoment => ({
  discovered: state.discoveredEntities, positions: state.entityPositions, generics: state.genericStates, hides: state.entityHides,
  followers: followerIds(state.uniqueStates), locationId: state.currentLocation?.id, met: state.metEntities,
  aliases: state.strangerAliases, history: state.fullMessageHistory,
});

/** The story before the latest turn was sent: the history up to its narration. */
export const historyBeforeTurn = (history: ChatMessage[]): ChatMessage[] =>
  history.slice(0, Math.max(0, history.findLastIndex((m) => m.role === 'assistant')));

/** The moment the latest turn was sent from, with the player at `locationId` and the cast placed as `book`. */
export const momentBeforeTurn = (
  state: Pick<PlaythroughState, 'discoveredEntities' | 'metEntities' | 'strangerAliases' | 'fullMessageHistory'>,
  locationId: string | undefined, book: FollowerState,
): PresenceMoment => ({
  discovered: state.discoveredEntities, positions: book.positions, generics: book.generics, hides: book.hides,
  followers: followerIds(book.uniques), locationId, met: state.metEntities, aliases: state.strangerAliases,
  history: historyBeforeTurn(state.fullMessageHistory),
});

/** The ids in scene in `presence`. */
export const inSceneIdsOf = (presence: Presence): string[] => presence.inScene.map(({ entity }) => entity.id);

// --- Stranger labels --------------------------------------------------------------------------------------------

/** The stranger labels of `cast` plus the discovered characters, against `met`. */
export function strangerLabelsIn(
  cast: readonly Entity[], discovered: readonly DiscoveredEntity[], met: readonly string[], persona: Entity | null,
  locations: readonly GameLocation[], aliases: StrangerLabels,
): StrangerLabels {
  return labelsInPlay(
    [...cast, ...discoveredAsEntities(discovered)], met, persona, locations, new Set(discovered.map((d) => d.entity.id)), aliases,
  );
}

// --- Chip Scene inputs --------------------------------------------------------------------------------------

/** The player's switches the chip scene reads. */
export interface SceneSwitches {
  /** The Time Context setting: the Time chip reads the story clock. */
  timeContext: boolean;
  /** The AI Clock setting: the opening turn measures its hour. */
  aiClock: boolean;
  /** The opening's weather is set, so page one may show it. */
  startWeatherSet: boolean;
}

/**
 * The story clock as the Time chip reads it. None with the setting off, and none while the opening hour is still
 * unmeasured, since the opening-time pass is about to ask for it.
 */
export function chipTimeOf(
  state: Pick<PlaythroughState, 'gameTime' | 'startHour' | 'isGameStarted'>, calendar: WorldCalendar | undefined, switches: SceneSwitches,
): ChipSceneTime | null {
  const openingHourPending = switches.aiClock && state.startHour === null && !state.isGameStarted;
  return switches.timeContext && !openingHourPending ? { elapsed: state.gameTime, calendar } : null;
}

/** The World Weather as the Weather chip reads it: none in a Clear-only world, and none on page one until it is set. */
export const chipWeatherOf = (
  state: Pick<PlaythroughState, 'weather' | 'isGameStarted'>, overview: Pick<WorldOverview, 'weather'> | null | undefined,
  switches: Pick<SceneSwitches, 'startWeatherSet'>,
): WeatherKind | null =>
  (hasWeather(overview?.weather) && (state.isGameStarted || switches.startWeatherSet) ? state.weather : null);

/** The world's shared placeholders: the combined list minus the ones an entity or a book owns. */
export const sharedPlaceholdersOf = (placeholders: readonly Placeholder[], owners: ReadonlyMap<string, unknown>): Placeholder[] =>
  placeholders.filter((p) => !owners.has(p.id));

/** The traits in force on one slice of saved trait state, and the stats live under the stat gates, in one go. */
export const activeUnderTraits = (
  stats: PlayerStat[],
  acquired: readonly Trait[],
  disabledTraitIds: readonly string[],
  traitOrder: Parameters<typeof inAuthoredOrder>[1],
  /** The global stats whose Enabled gate fails. */
  off: ReadonlySet<string>,
): Required<Pick<SceneWrites, 'activeStats' | 'activeTraits'>> => ({
  activeTraits: inAuthoredOrder(heldTraits(acquired, disabledTraitIds), traitOrder),
  activeStats: enabledStats(stats, activeStatEnabled(stats, off)),
});

/** What the Entities chip's Movement tags read: every Unique entity's routine and follow state at the story minute. */
export const sceneMovementOf = (
  routines: readonly Course[], uniques: Readonly<UniqueStates>, gameTime: number, calendar: WorldCalendar | undefined,
) => ({ routines, uniques, now: storyMinute(gameTime, calendar) });
