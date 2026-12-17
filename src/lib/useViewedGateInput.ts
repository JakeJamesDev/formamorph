import { useMemo } from 'react';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { useResolvedWorld } from './useResolvedWorld';
import { inPlayOwners } from './ownedTraitsInPlay';
import { worldEntitiesOf } from './persona';
import { refreshChosenTraits } from './traitEffects';
import { traitGateInput, type GateStatState } from './traitRuntime';
import { daypartAt } from './gameClock';
import { usePlayOpening } from './usePlayOpening';
import type { GateInput } from './traitGates';
import type { Trait, WeatherKind, WorldOptionValues } from '@/types';
import { useCalendar, useViewAppliedTraitValues, useViewed } from '@/contexts/usePlayView';

/** One turn's state the gate input reads; its global stats come from the resolved world under `stats`. */
type TurnGateState = Omit<GateStatState, 'stats' | 'traits'> & { traits: Trait[]; stats: 'viewStats' | 'globalStats'; gameTime: number; weather: WeatherKind; optionValues: WorldOptionValues };

/** Every owner's traits, stats and clock in one turn, as the gate module reads them. */
function useGateInput({ traits: chosen, disabledTraitIds, ownedTraits, appliedValues, stats: statsKey, entityStats, gameTime, weather, optionValues }: TurnGateState): GateInput {
  const calendar = useCalendar();
  const personaRef = usePlaythroughSlice('personaRef');
  const itemInstances = usePlaythroughSlice('itemInstances');
  const gameData = useGameDataOptional();
  const worldItems = gameData?.items;
  const worldOptions = gameData?.options;
  const daypart = daypartAt(gameTime, calendar);
  const opening = usePlayOpening();
  const resolved = useResolvedWorld();
  const { traits, traitGroups, entities: cast, persona, traitEntities, traitLibrary } = resolved;
  const stats = resolved[statsKey];
  return useMemo(() => traitGateInput(
    // The save froze each chosen trait as the world stood on turn 1; its gate is read from the world.
    { traits: refreshChosenTraits(chosen, traits), disabledTraitIds, ownedTraits, appliedValues, stats, entityStats },
    {
      traits, groups: traitGroups, entities: worldEntitiesOf(cast, persona), persona: personaRef ?? { source: 'none' }, daypart, weather, opening,
      ...(worldItems ? { items: worldItems } : {}), itemInstances, options: worldOptions, optionValues,
      ...inPlayOwners({ traits, traitGroups, entities: traitEntities }, personaRef, traitLibrary, ownedTraits),
    },
  ), [chosen, disabledTraitIds, ownedTraits, appliedValues, stats, entityStats, traits, traitGroups, cast, persona, personaRef, daypart, weather, opening, worldItems, itemInstances, worldOptions, optionValues, traitEntities, traitLibrary]);
}

/** The gate input of the turn on screen, live or paged back (Q34). */
export function useViewedGateInput(): GateInput {
  return useGateInput({
    traits: useViewed('globalTraits'), disabledTraitIds: useViewed('disabledTraitIds'), ownedTraits: useViewed('ownedTraits'),
    appliedValues: useViewAppliedTraitValues(), stats: 'viewStats', entityStats: useViewed('entityStats'), gameTime: useViewed('gameTime'),
    weather: useViewed('weather'), optionValues: useViewed('worldOptionValues'),
  });
}

/** The gate input of the current turn, whatever page is on screen. */
export function useLiveGateInput(): GateInput {
  const globalTraits = usePlaythroughSlice('globalTraits');
  const disabledTraitIds = usePlaythroughSlice('disabledTraitIds');
  const ownedTraits = usePlaythroughSlice('ownedTraits');
  const appliedTraitValues = usePlaythroughSlice('appliedTraitValues');
  const entityStats = usePlaythroughSlice('entityStats');
  const gameTime = usePlaythroughSlice('gameTime');
  const weather = usePlaythroughSlice('weather');
  const worldOptionValues = usePlaythroughSlice('worldOptionValues');
  return useGateInput({
    traits: globalTraits, disabledTraitIds, ownedTraits, appliedValues: appliedTraitValues,
    stats: 'globalStats', entityStats, gameTime, weather, optionValues: worldOptionValues,
  });
}
