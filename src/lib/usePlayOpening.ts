import { useMemo } from 'react';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { useGameplay } from '@/contexts/GameplayContext';
import type { OpeningKey } from '@/lib/drawnOpening';
import { playOpeningOf } from '@/lib/playReads';
import type { Entity, GameLocation } from '@/types';

const NONE_LOCATIONS: GameLocation[] = [];
const NONE_ENTITIES: Entity[] = [];

/** The playthrough's Drawn Opening while it still names an Opening in the cast in play, else null. */
export function usePlayOpening(): OpeningKey | null {
  const gameData = useGameDataOptional();
  const worldOverview = gameData?.worldOverview;
  const locations = gameData?.locations ?? NONE_LOCATIONS;
  const playEntities = gameData?.playEntities ?? NONE_ENTITIES;
  const { drawnOpening, discoveredEntities, libraryPersona } = useGameplay();
  return useMemo(
    () => playOpeningOf(drawnOpening, discoveredEntities, libraryPersona, { worldOverview, locations, playEntities }),
    [drawnOpening, worldOverview, locations, playEntities, discoveredEntities, libraryPersona],
  );
}
