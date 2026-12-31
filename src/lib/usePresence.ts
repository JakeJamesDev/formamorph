import { useMemo, useRef } from 'react';
import type { DiscoveredEntity, GenericStates } from '@/types';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useSettings } from '@/contexts/SettingsContext';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { computePresence, type Presence } from '@/lib/presence';
import type { StrangerLabels } from '@/lib/locationContext';
import { followerIds } from '@/lib/positionPlay';
import { NO_HIDES } from '@/lib/entityHides';
import { pageAssistantIndex } from '@/lib/turnHistory';
import { useTurnParticipants } from '@/lib/useTurnParticipants';
import { presencePositionsOf, presenceRuntimeOf, sceneTurnsOf } from '@/lib/playScene';
import { useCorrectedReadings, useEntityFollowers, usePlayPage } from '@/contexts/usePlayView';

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
  const { totalPages } = usePlayPage();
  const entityFollowers = useEntityFollowers();
  const correctedReadings = useCorrectedReadings();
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
  const { source: runtimeSource, entities: runtime } = useMemo(() => presenceRuntimeOf(inPlay, allRuntime), [inPlay, allRuntime]);
  const livePositions = snapshot ? (snapshot.entityPositions ?? NO_POSITIONS) : entityPositions;
  const positions = useMemo(() => presencePositionsOf(runtimeSource, livePositions), [runtimeSource, livePositions]);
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

  const everyone = useMemo(() => [...cast, ...runtime], [cast, runtime]);
  const participants = useTurnParticipants(everyone);
  // Presence reads only these turns, so a history write that leaves them equal must not rebuild it.
  const sceneTurns = useContentKeyed(sceneTurnsOf(history, characterMentions, correctedReadings, everyone, participants));

  return useMemo(() => computePresence({
    entities: cast, runtime, positions, generics, hides, followers, locationId, locations, connections,
    persona: personaEntity, met, strangerAliases: aliases, turns: sceneTurns,
  }), [cast, runtime, positions, generics, hides, followers, locationId, locations, connections, personaEntity, met, aliases, sceneTurns]);
}

/** The previous value while the new one serializes the same. */
function useContentKeyed<T>(value: T): T {
  const kept = useRef<{ key: string; value: T } | null>(null);
  const key = JSON.stringify(value);
  if (kept.current?.key !== key) kept.current = { key, value };
  return kept.current.value;
}
