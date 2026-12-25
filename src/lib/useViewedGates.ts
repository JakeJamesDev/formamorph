import { useContext, useMemo } from 'react';
import { GameActionsContext } from '@/contexts/GameActionsContext';
import { useGameData } from '@/contexts/GameDataContext';
import { useLibraryPersona } from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useViewAppliedTraitValues, useViewed, useViewLocationId, viewedLocationOf } from '@/contexts/usePlayView';
import { viewedGatesOf, type ViewedGates, type ViewedGateState } from './viewedGates';
import type { PlayNames } from './playReads';

function useGatesOf({
  discoveredEntities, personaRef, drawnOpening, gameTime, startHour, currentLocation, globalTraits, disabledTraitIds, ownedTraits,
  globalStats, entityStats, weather, itemInstances, worldOptionValues, appliedTraitValues,
}: ViewedGateState, names?: PlayNames): ViewedGates {
  const { playEntities, locations, connections, traits, traitGroups, items, options, playStats, worldOverview } = useGameData();
  const { libraryPersona } = useLibraryPersona();
  const gates = useContext(GameActionsContext)?.play.gates;
  return useMemo(() => viewedGatesOf(
    {
      discoveredEntities, personaRef, drawnOpening, gameTime, startHour, currentLocation, globalTraits, disabledTraitIds, ownedTraits,
      globalStats, entityStats, weather, itemInstances, worldOptionValues, appliedTraitValues,
    },
    { playEntities, locations, connections, traits, traitGroups, items, options, playStats, worldOverview }, libraryPersona, gates, names,
  ), [
    discoveredEntities, personaRef, drawnOpening, gameTime, startHour, currentLocation, globalTraits, disabledTraitIds, ownedTraits,
    globalStats, entityStats, weather, itemInstances, worldOptionValues, appliedTraitValues, playEntities, locations, connections,
    traits, traitGroups, items, options, playStats, worldOverview, libraryPersona, gates, names,
  ]);
}

/** The gates of the turn on screen, live or paged back. A reader that shows names passes today's `names`. */
export function useViewedGates(names?: PlayNames): ViewedGates {
  const { locations } = useGameData();
  const liveLocation = usePlaythroughSlice('currentLocation');
  return useGatesOf({
    personaRef: usePlaythroughSlice('personaRef'),
    drawnOpening: usePlaythroughSlice('drawnOpening'),
    startHour: usePlaythroughSlice('startHour'),
    currentLocation: viewedLocationOf(useViewLocationId(), locations, liveLocation),
    discoveredEntities: useViewed('discoveredEntities'),
    globalTraits: useViewed('globalTraits'),
    disabledTraitIds: useViewed('disabledTraitIds'),
    ownedTraits: useViewed('ownedTraits'),
    globalStats: useViewed('globalStats'),
    entityStats: useViewed('entityStats'),
    gameTime: useViewed('gameTime'),
    weather: useViewed('weather'),
    itemInstances: useViewed('itemInstances'),
    worldOptionValues: useViewed('worldOptionValues'),
    appliedTraitValues: useViewAppliedTraitValues(),
  }, names);
}

/** The gates of the current turn, whatever page is on screen. */
export function useCurrentGates(): ViewedGates {
  return useGatesOf({
    personaRef: usePlaythroughSlice('personaRef'),
    drawnOpening: usePlaythroughSlice('drawnOpening'),
    startHour: usePlaythroughSlice('startHour'),
    currentLocation: usePlaythroughSlice('currentLocation'),
    discoveredEntities: usePlaythroughSlice('discoveredEntities'),
    globalTraits: usePlaythroughSlice('globalTraits'),
    disabledTraitIds: usePlaythroughSlice('disabledTraitIds'),
    ownedTraits: usePlaythroughSlice('ownedTraits'),
    globalStats: usePlaythroughSlice('globalStats'),
    entityStats: usePlaythroughSlice('entityStats'),
    gameTime: usePlaythroughSlice('gameTime'),
    weather: usePlaythroughSlice('weather'),
    itemInstances: usePlaythroughSlice('itemInstances'),
    worldOptionValues: usePlaythroughSlice('worldOptionValues'),
    appliedTraitValues: usePlaythroughSlice('appliedTraitValues'),
  });
}
