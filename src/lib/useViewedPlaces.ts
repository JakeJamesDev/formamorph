import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlayPage, useViewLocationId, viewedLocationOf } from '@/contexts/usePlayView';
import type { InPlayGateView, InPlayWorld } from './inPlayWorld';
import { resolveConnectionHints, resolveLocationNames } from './resolveWorldNames';
import type { ResolvedWorld } from './useResolvedWorld';
import type { Connection, GameLocation } from '@/types';

export interface ViewedPlaces {
  /** Where the turn on screen happened, off now or not; the current place when the turn has none. */
  place: GameLocation | null;
  locations: GameLocation[];
  connections: Connection[];
  /** The travel gate and lock lines of that turn. */
  inPlay: InPlayGateView;
}

/** The places of the turn on screen, from that turn's In-Play World, named under today's pins. */
export function useViewedPlaces(resolved: ResolvedWorld, pageWorld: InPlayWorld): ViewedPlaces {
  const { isViewingPast } = usePlayPage();
  const viewLocationId = useViewLocationId();
  const { locations, connections, currentLocation, inPlay, resolvePH } = resolved;
  const pageLocations = useMemo(() => resolveLocationNames(pageWorld.locations, resolvePH), [pageWorld, resolvePH]);
  const pageConnections = useMemo(() => resolveConnectionHints(pageWorld.connections, resolvePH), [pageWorld, resolvePH]);
  const { i18n } = useTranslation();
  // A new object on a UI Language change, so a screen that memoizes its lock lines reads them again.
  const pageGates = useMemo<InPlayGateView>(() => {
    void i18n.language; // Read here, so it is a real trigger of this memo.
    return { ...pageWorld };
  }, [pageWorld, i18n.language]);
  if (!isViewingPast) return { place: currentLocation, locations, connections, inPlay };
  return {
    place: viewedLocationOf(viewLocationId, pageLocations, currentLocation),
    locations: pageLocations, connections: pageConnections, inPlay: pageGates,
  };
}
