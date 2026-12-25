import { useMemo } from 'react';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import type { OpeningKey } from '@/lib/drawnOpening';
import { playOpeningOf } from '@/lib/playReads';
import type { Entity, GameLocation } from '@/types';
import { useLibraryPersona } from '@/contexts/GameplayContext';

const NONE_LOCATIONS: GameLocation[] = [];
const NONE_ENTITIES: Entity[] = [];

/** The playthrough's Drawn Opening while it still names an Opening in the cast in play, else null. */
export function usePlayOpening(): OpeningKey | null {
  const gameData = useGameDataOptional();
  const worldOverview = gameData?.worldOverview;
  const locations = gameData?.locations ?? NONE_LOCATIONS;
  const playEntities = gameData?.playEntities ?? NONE_ENTITIES;
  const { libraryPersona } = useLibraryPersona();
  const drawnOpening = usePlaythroughSlice('drawnOpening');
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  return useMemo(
    () => playOpeningOf(drawnOpening, discoveredEntities, libraryPersona, { worldOverview, locations, playEntities }),
    [drawnOpening, worldOverview, locations, playEntities, discoveredEntities, libraryPersona],
  );
}
