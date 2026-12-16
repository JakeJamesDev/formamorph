import { useCallback, useMemo, useRef } from 'react';
import type { DiscoveredEntity, GenericStates } from '@/types';
import { useGameplay } from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useSettings } from '@/contexts/SettingsContext';
import { readingNamesFor } from '@/lib/coref/mentionMemory';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { computePresence, IN_SCENE_TURNS, type Presence } from '@/lib/presence';
import type { StrangerLabels } from '@/lib/locationContext';
import { discoveredAsEntities } from '@/lib/runtimeCharacters';
import { followerIds } from '@/lib/positionPlay';
import { NO_HIDES } from '@/lib/entityHides';
import { runtimePositions, type FollowerState } from '@/lib/entityFollowing';
import { recentSceneTurns } from '@/lib/turnDigest';
import { pageAssistantIndex } from '@/lib/turnHistory';

const NONE: readonly string[] = [];
const NO_RUNTIME: readonly DiscoveredEntity[] = [];
const NO_POSITIONS: Readonly<Record<string, string>> = {};
const NO_GENERICS: Readonly<GenericStates> = {};
const NO_ALIASES: StrangerLabels = {};

/**
 * The Presence for what the player is looking at. With `viewedPage` on an earlier page it reads that
 * turn's snapshot and the history up to that turn; otherwise the live state.
 */
export function usePresence(viewedPage?: number): Presence {
  const { entities: cast, locations, connections, persona, currentLocation, inPlay } = useResolvedWorld();
  const { totalPages, entityFollowers, correctedReadings } = useGameplay();
  const gameStates = usePlaythroughSlice('gameStates');
  const fullMessageHistory = usePlaythroughSlice('fullMessageHistory');
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const entityPositions = usePlaythroughSlice('entityPositions');
  const genericStates = usePlaythroughSlice('genericStates');
  const entityHides = usePlaythroughSlice('entityHides');
  const metEntities = usePlaythroughSlice('metEntities');
  const strangerAliases = usePlaythroughSlice('strangerAliases');
  const { characterMentions } = useSettings();

  const snapshot = viewedPage !== undefined && viewedPage < totalPages ? (gameStates[viewedPage - 1] ?? null) : null;
  const history = useMemo(
    () => (snapshot && viewedPage !== undefined
      ? fullMessageHistory.slice(0, pageAssistantIndex(viewedPage, 2) + 1)
      : fullMessageHistory),
    [snapshot, viewedPage, fullMessageHistory],
  );
  const allRuntime = snapshot ? (snapshot.discoveredEntities ?? NO_RUNTIME) : discoveredEntities;
  const runtimeSource = useMemo(() => inPlay.discoveredOn(allRuntime), [inPlay, allRuntime]);
  const runtime = useMemo(() => discoveredAsEntities(runtimeSource), [runtimeSource]);
  const livePositions = snapshot ? (snapshot.entityPositions ?? NO_POSITIONS) : entityPositions;
  const positions = useMemo(() => ({ ...runtimePositions(runtimeSource), ...livePositions }), [runtimeSource, livePositions]);
  const generics = snapshot ? (snapshot.genericStates ?? NO_GENERICS) : genericStates;
  const hides = snapshot ? (snapshot.entityHides ?? NO_HIDES) : entityHides;
  const followers = useMemo(
    () => (snapshot ? followerIds(snapshot.uniqueStates ?? {}) : entityFollowers), [snapshot, entityFollowers],
  );
  const met = snapshot ? (snapshot.metEntities ?? NONE) : metEntities;
  const aliases = snapshot ? (snapshot.strangerAliases ?? NO_ALIASES) : strangerAliases;
  // A snapshot from an older save carries no location; the live one stands in, as the viewed location does.
  const locationId = snapshot?.locationId ?? currentLocation?.id;
  const personaEntity = persona?.entity ?? null;

  const readingNames = useMemo(
    () => readingNamesFor(characterMentions, correctedReadings, [...cast, ...runtime]),
    [characterMentions, correctedReadings, cast, runtime],
  );

  // Presence reads only these turns, so a history write that leaves them equal must not rebuild it.
  const sceneTurns = useContentKeyed(recentSceneTurns(history, IN_SCENE_TURNS, readingNames));

  return useMemo(() => computePresence({
    entities: cast, runtime, positions, generics, hides, followers, locationId, locations, connections,
    persona: personaEntity, met, strangerAliases: aliases, turns: sceneTurns,
  }), [cast, runtime, positions, generics, hides, followers, locationId, locations, connections, personaEntity, met, aliases, sceneTurns]);
}

/**
 * Who was in scene when the latest turn was sent: the story before that turn, with the player at `locationId` and
 * the cast placed as `book`.
 */
export function useInSceneBeforeTurn(): (locationId: string | undefined, book: FollowerState) => string[] {
  const { entities: cast, locations, connections, persona, inPlay } = useResolvedWorld();
  const { correctedReadings } = useGameplay();
  const fullMessageHistory = usePlaythroughSlice('fullMessageHistory');
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const metEntities = usePlaythroughSlice('metEntities');
  const strangerAliases = usePlaythroughSlice('strangerAliases');
  const { characterMentions } = useSettings();
  return useCallback((locationId, book) => {
    const runtime = discoveredAsEntities(inPlay.discoveredOn(discoveredEntities));
    const before = fullMessageHistory.slice(0, Math.max(0, fullMessageHistory.findLastIndex((m) => m.role === 'assistant')));
    const readingNames = readingNamesFor(characterMentions, correctedReadings, [...cast, ...runtime]);
    return computePresence({
      entities: cast, runtime, positions: book.positions, generics: book.generics, hides: book.hides, followers: followerIds(book.uniques),
      locationId, locations, connections, persona: persona?.entity ?? null, met: metEntities, strangerAliases,
      turns: recentSceneTurns(before, IN_SCENE_TURNS, readingNames),
    }).inScene.map(({ entity }) => entity.id);
  }, [cast, locations, connections, persona, inPlay, fullMessageHistory, discoveredEntities, metEntities, strangerAliases, correctedReadings, characterMentions]);
}

/** The previous value while the new one serializes the same. */
function useContentKeyed<T>(value: T): T {
  const kept = useRef<{ key: string; value: T } | null>(null);
  const key = JSON.stringify(value);
  if (kept.current?.key !== key) kept.current = { key, value };
  return kept.current.value;
}
