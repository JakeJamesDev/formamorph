import { useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameData } from '@/contexts/GameDataContext';
import { useGameplay } from '@/contexts/GameplayContext';
import { evaluateGates, hasAnyGate, offStatsOf, sameVerdicts, statGateHolders, worldHasGates, type GateVerdicts, type InPlaySource } from '@/lib/inPlayGates';
import type { StatGatesOff } from '@/lib/traitEffects';
import { inPlayWorldFrom, playedEntityIdOf, type InPlayWorld } from '@/lib/inPlayWorld';
import { addedCharacters, inPlayLibrary } from '@/lib/ownedTraitsInPlay';
import { playGateInput, type GateMoment } from '@/lib/statGates';
import { daypartAt } from '@/lib/gameClock';
import { usePlayOpening } from '@/lib/usePlayOpening';
import type { GateInput } from '@/lib/traitGates';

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
  const {
    isViewingPast, viewTraits, viewDisabledTraitIds, viewOwnedTraits, viewStats, viewEntityStats, viewWorldOptionValues, viewItemInstances,
    viewGameTime, viewWeather, calendar, personaRef,
  } = useGameplay();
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
  const { playEntities, traits, traitGroups, playStats } = useGameData();
  const { libraryPersona, discoveredEntities } = useGameplay();
  const library = useMemo(
    () => inPlayLibrary({ traits, traitGroups, entities: playEntities }, libraryPersona, addedCharacters(discoveredEntities)),
    [traits, traitGroups, playEntities, libraryPersona, discoveredEntities],
  );
  // The library entities, then the runtime characters, each gated by its own rows.
  const others = useMemo(() => {
    const libraryIds = new Set(library.map((e) => e.id));
    return [...library, ...discoveredEntities.map((d) => d.entity).filter((e) => !libraryIds.has(e.id))];
  }, [library, discoveredEntities]);
  const statHolders = useMemo(() => statGateHolders(playStats, [...playEntities, ...others]), [playStats, playEntities, others]);
  return { library, others, statHolders };
}

/** Reads the live playthrough's stat gates at a moment of the caller's own. */
export function useStatGatesOffAt(): (moment: GateMoment) => StatGatesOff {
  const { traits, traitGroups, playEntities, items, options } = useGameData();
  const { personaRef } = useGameplay();
  const opening = usePlayOpening();
  const { library, others, statHolders } = useGateCast();
  return useCallback((moment) => offStatsOf(statHolders, playGateInput(moment, {
    traits, traitGroups, entities: playEntities, items, options, persona: personaRef, opening, others, library,
  })), [statHolders, traits, traitGroups, playEntities, items, options, personaRef, opening, others, library]);
}

/** The In-Play World for the playthrough in state: the one place a hook below GameViewer takes entity and location verdicts from. */
export function useInPlayWorld(): InPlayWorld {
  const { locations, connections, playEntities, traits, traitGroups, items, options } = useGameData();
  const {
    personaRef, globalStats, globalTraits, disabledTraitIds, ownedTraits, entityStats,
    gameTime, calendar, itemInstances, worldOptionValues, currentLocation, weather,
  } = useGameplay();
  const playerAt = currentLocation?.id ?? null;
  const playedEntityId = playedEntityIdOf(personaRef, playEntities);
  const { library, others, statHolders } = useGateCast();
  const source = useMemo<InPlaySource>(
    () => ({ entities: playEntities, locations, connections, others, ...(statHolders.length ? { statHolders } : {}) }),
    [playEntities, locations, connections, others, statHolders],
  );
  const gated = useMemo(
    () => worldHasGates(playEntities, locations) || others.some(hasAnyGate) || statHolders.length > 0,
    [playEntities, locations, others, statHolders],
  );
  const daypart = daypartAt(gameTime, calendar);
  const opening = usePlayOpening();
  // Every owner reads as committed, off ones frozen (Q47); built only when some entity, location or stat has a gate.
  const gate = useMemo<GateInput | undefined>(() => (gated ? playGateInput(
    { traits: globalTraits, disabledTraitIds, ownedTraits, stats: globalStats, entityStats, daypart, weather, itemInstances, optionValues: worldOptionValues },
    { traits, traitGroups, entities: playEntities, items, options, persona: personaRef, opening, others, library },
  ) : undefined), [
    gated, globalTraits, traits, disabledTraitIds, ownedTraits, globalStats, entityStats, traitGroups, playEntities, others, library,
    personaRef, daypart, weather, opening, items, itemInstances, options, worldOptionValues,
  ]);
  const reached = useSameVerdicts(useMemo(() => ({ verdicts: evaluateGates(source, { playedEntityId, playerAt, gate }), gate }), [source, playedEntityId, playerAt, gate]));
  const { i18n } = useTranslation();
  // A new world object on a UI Language change, so screens that memoize its lock lines read them again.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger, not an input
  return useMemo(() => inPlayWorldFrom(source, reached.verdicts, playedEntityId, reached.gate), [source, reached, playedEntityId, i18n.language]);
}
