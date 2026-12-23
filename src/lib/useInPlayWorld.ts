import { useCallback, useContext, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameData } from '@/contexts/GameDataContext';
import { GameActionsContext } from '@/contexts/GameActionsContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { offStatsOf, sameVerdicts, statGateHolders, type GateVerdicts } from '@/lib/inPlayGates';
import type { StatGatesOff } from '@/lib/traitEffects';
import { inPlayWorldFrom, playedEntityIdOf, type InPlayWorld } from '@/lib/inPlayWorld';
import { gateLibraryOf, gateOthersOf, gateReachIn, inPlaySourceOf, statHoldersOf } from '@/lib/playReads';
import { playGateInput, type GateMoment } from '@/lib/statGates';
import { daypartAt } from '@/lib/gameClock';
import { usePlayOpening } from '@/lib/usePlayOpening';
import type { GateInput } from '@/lib/traitGates';
import { useCalendar, usePlayPage, useViewed } from '@/contexts/usePlayView';
import { useLibraryPersona } from '@/contexts/GameplayContext';

/** The verdicts and the gate input they came from: the same pair while the ids the verdicts switch off and lock
 *  stay the same. */
function useSameVerdicts(next: { verdicts: GateVerdicts; gate: GateInput | undefined }): { verdicts: GateVerdicts; gate: GateInput | undefined } {
  const last = useRef(next);
  if (last.current.verdicts !== next.verdicts && !sameVerdicts(last.current.verdicts, next.verdicts)) last.current = next;
  return last.current;
}

/** The stat gates of the turn on screen: `live` on the latest page; on a past page, read against that turn's own
 *  traits, stats, items, clock and Option values, as play read them then. */
export function useViewedStatGatesOff(live: StatGatesOff): StatGatesOff {
  const { traits, traitGroups, playEntities, items, options, playStats } = useGameData();
  const { isViewingPast } = usePlayPage();
  const viewTraits = useViewed('globalTraits');
  const viewDisabledTraitIds = useViewed('disabledTraitIds');
  const viewOwnedTraits = useViewed('ownedTraits');
  const viewStats = useViewed('globalStats');
  const viewEntityStats = useViewed('entityStats');
  const viewWorldOptionValues = useViewed('worldOptionValues');
  const viewItemInstances = useViewed('itemInstances');
  const viewGameTime = useViewed('gameTime');
  const viewWeather = useViewed('weather');
  const calendar = useCalendar();
  const personaRef = usePlaythroughSlice('personaRef');
  const opening = usePlayOpening();
  const holders = useMemo(() => statGateHolders(playStats, playEntities), [playStats, playEntities]);
  return useMemo(() => {
    if (!isViewingPast || !holders.length) return live;
    return offStatsOf(holders, playGateInput({
      traits: viewTraits, disabledTraitIds: viewDisabledTraitIds, ownedTraits: viewOwnedTraits, stats: viewStats, entityStats: viewEntityStats,
      daypart: daypartAt(viewGameTime, calendar), weather: viewWeather, itemInstances: viewItemInstances, optionValues: viewWorldOptionValues,
    }, { traits, traitGroups, entities: playEntities, items, options, persona: personaRef, opening }));
  }, [
    live, isViewingPast, holders, traits, traitGroups, playEntities, viewTraits, viewDisabledTraitIds, viewOwnedTraits, viewStats, viewEntityStats,
    personaRef, viewGameTime, calendar, viewWeather, opening, items, viewItemInstances, options, viewWorldOptionValues,
  ]);
}

/** The entities in play beyond the world's own, and every holder with a gated stat. */
function useGateCast() {
  const { playEntities, traits, traitGroups, items, options, playStats } = useGameData();
  const { libraryPersona } = useLibraryPersona();
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const library = useMemo(
    () => gateLibraryOf({ traits, traitGroups, playEntities, items, options }, libraryPersona, discoveredEntities),
    [traits, traitGroups, playEntities, items, options, libraryPersona, discoveredEntities],
  );
  const others = useMemo(() => gateOthersOf(library, discoveredEntities), [library, discoveredEntities]);
  const statHolders = useMemo(() => statHoldersOf({ playEntities, playStats }, others), [playStats, playEntities, others]);
  return { library, others, statHolders };
}

/** Reads the live playthrough's stat gates at a moment of the caller's own. */
export function useStatGatesOffAt(): (moment: GateMoment) => StatGatesOff {
  const { traits, traitGroups, playEntities, items, options } = useGameData();
  const personaRef = usePlaythroughSlice('personaRef');
  const opening = usePlayOpening();
  const { library, others, statHolders } = useGateCast();
  return useCallback((moment) => offStatsOf(statHolders, playGateInput(moment, {
    traits, traitGroups, entities: playEntities, items, options, persona: personaRef, opening, others, library,
  })), [statHolders, traits, traitGroups, playEntities, items, options, personaRef, opening, others, library]);
}

/** The In-Play World for the playthrough in state: the one place a hook below GameViewer takes entity and location verdicts from. */
export function useInPlayWorld(): InPlayWorld {
  const { locations, connections, playEntities, traits, traitGroups, items, options, playStats, worldOverview } = useGameData();
  const { libraryPersona } = useLibraryPersona();
  const gates = useContext(GameActionsContext)?.play.gates;
  const personaRef = usePlaythroughSlice('personaRef');
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const drawnOpening = usePlaythroughSlice('drawnOpening');
  const startHour = usePlaythroughSlice('startHour');
  const globalStats = usePlaythroughSlice('globalStats');
  const globalTraits = usePlaythroughSlice('globalTraits');
  const disabledTraitIds = usePlaythroughSlice('disabledTraitIds');
  const ownedTraits = usePlaythroughSlice('ownedTraits');
  const entityStats = usePlaythroughSlice('entityStats');
  const gameTime = usePlaythroughSlice('gameTime');
  const itemInstances = usePlaythroughSlice('itemInstances');
  const worldOptionValues = usePlaythroughSlice('worldOptionValues');
  const currentLocation = usePlaythroughSlice('currentLocation');
  const weather = usePlaythroughSlice('weather');
  // The play reads key the memo on the same identities, so a hook and a read of one state share one evaluation.
  const reach = useMemo(() => gateReachIn(gates, {
    discoveredEntities, personaRef, drawnOpening, gameTime, startHour, currentLocation,
    globalTraits, disabledTraitIds, ownedTraits, globalStats, entityStats, weather, itemInstances, worldOptionValues,
  }, { playEntities, locations, connections, traits, traitGroups, items, options, playStats, worldOverview }, libraryPersona), [
    gates, discoveredEntities, personaRef, drawnOpening, gameTime, startHour, currentLocation, globalTraits, disabledTraitIds, ownedTraits,
    globalStats, entityStats, weather, itemInstances, worldOptionValues, playEntities, locations, connections, traits, traitGroups, items,
    options, playStats, worldOverview, libraryPersona,
  ]);
  const reached = useSameVerdicts(reach);
  const playedEntityId = playedEntityIdOf(personaRef, playEntities);
  // Its own source keeps one world object while the cast stays, where a miss in the memo builds a new one.
  const { others, statHolders } = useGateCast();
  const source = useMemo(
    () => inPlaySourceOf({ playEntities, locations, connections }, { others, statHolders }),
    [playEntities, locations, connections, others, statHolders],
  );
  const { i18n } = useTranslation();
  // A new world object on a UI Language change, so screens that memoize its lock lines read them again.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger, not an input
  return useMemo(() => inPlayWorldFrom(source, reached.verdicts, playedEntityId, reached.gate), [source, reached, playedEntityId, i18n.language]);
}
