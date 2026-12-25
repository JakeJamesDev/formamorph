import { useCallback, useMemo, useRef, useState } from 'react';
import { LocalMap } from '@/components/game/LocalMap';
import { LocationTabBody, type LocalRow } from '@/components/game/LocationTabBody';
import { CAMERA_MS, useLocalMapAnchor } from '@/components/game/useLocalMapAnchor';
import { useGameData } from '@/contexts/GameDataContext';
import { lockedLine, lockLinePlain, type LockLine } from '@/lib/inPlayWorld';
import { effectiveDestinations } from '@/lib/locationGraph';
import { mapReach, mapRoster } from '@/lib/mapRoster';
import { usePresence } from '@/lib/usePresence';
import { useMapBackdrop } from '@/lib/useLocationBackdrop';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import type { ViewedPlaces } from '@/lib/useViewedPlaces';
import type { ActOutcome } from '@/lib/actionListRunner';
import type { GameLocation } from '@/types';

/**
 * The Location tab of a running game: Current Location with Recenter, the Local Map over the in-play places
 * and the live roster within reach, then the Connected Locations list and the description. A click on a box or
 * a row asks the one travel gate and travels. A click on a box holds the camera and the list; a click on a row
 * moves the camera and holds the list. The hold lasts until the turn lands or the
 * player recenters. A pan enables Recenter and clears on the same events that re-anchor the camera. A past turn frames that turn's place, dimmed, with no roster and no travel.
 */
export function GameLocationTab({ places, past, page, disabled, onLocationClick, onTravel }: {
  /** The places of the turn on screen. */
  places: ViewedPlaces;
  past?: boolean;
  /** The page being viewed: paging between earlier turns re-anchors the camera, even at one place. */
  page?: number;
  /** Travel waits, as while a turn runs. */
  disabled?: boolean;
  onLocationClick: () => void;
  /** The game view's `travel`; a refused move starts no hold. */
  onTravel: (to: GameLocation) => ActOutcome | void;
}) {
  const { place: location, locations, connections, inPlay } = places;
  const { resolvePH } = useResolvedWorld();
  const { worldOverview } = useGameData();
  const { byId: presenceById } = usePresence();
  const placeId = location?.id ?? null;
  const { anchorId, listAnchorId, reframes, hold, release, recenter, cameraMoving } = useLocalMapAnchor(placeId, !!past, page);
  const [panned, setPanned] = useState(false);
  // A glide back from a pan is a camera move too: a click waits for it, as for a move to a new place.
  const glideUntil = useRef(0);
  const onGlide = useCallback(() => { glideUntil.current = performance.now() + CAMERA_MS; }, []);
  const reach = useMemo(() => mapReach(placeId ?? undefined, locations, connections), [placeId, locations, connections]);
  const entitiesAt = useMemo(() => (past ? undefined : mapRoster(presenceById.values(), reach)), [past, presenceById, reach]);
  const background = useMapBackdrop(worldOverview);

  const lineOf = useCallback(
    (id: string): LockLine | null => (inPlay.canEnter(placeId, id) ? null : inPlay.lockLine(id) ?? lockedLine()),
    [inPlay, placeId],
  );

  const travel = useCallback((id: string, fromList: boolean) => {
    if (past || disabled || id === placeId || cameraMoving() || performance.now() < glideUntil.current) return;
    const to = locations.find((l) => l.id === id);
    if (!to || !inPlay.canEnter(placeId, id)) return;
    // Held before the move, so the render that shows the new place already knows it was sent from here.
    hold(id, fromList);
    if (onTravel(to) === 'refused') release();
  }, [past, disabled, placeId, cameraMoving, locations, inPlay, hold, release, onTravel]);

  const travelFromMap = useCallback((id: string) => travel(id, false), [travel]);
  const travelFromList = useCallback((id: string) => travel(id, true), [travel]);

  // The anchor's outbound Connections, named; the player's own place is marked as here.
  const rows = useMemo<LocalRow[]>(() => {
    if (!listAnchorId) return [];
    const found: LocalRow[] = [];
    for (const [id, via] of effectiveDestinations(listAnchorId, locations, connections)) {
      if (via.via !== 'connection') continue;
      const name = locations.find((l) => l.id === id)?.name;
      if (!name) continue;
      const line = lineOf(id);
      found.push({ id, name, here: id === placeId, lockedLine: line ? lockLinePlain(line, resolvePH) : undefined });
    }
    return found;
  }, [listAnchorId, locations, connections, placeId, lineOf, resolvePH]);

  return (
    <LocationTabBody
      location={location}
      locations={locations}
      connections={connections}
      resolveText={resolvePH}
      past={past}
      disabled={disabled}
      onLocationClick={onLocationClick}
      rows={rows}
      onRowSelect={past ? undefined : travelFromList}
      recenter={{ onClick: recenter, disabled: anchorId === placeId && listAnchorId === placeId && !panned }}
      map={(
        <LocalMap
          locations={locations}
          connections={connections}
          currentLocationId={placeId}
          anchorId={anchorId}
          reframeKey={reframes}
          onPannedChange={setPanned}
          onGlide={onGlide}
          entitiesAt={entitiesAt}
          background={background}
          dimmed={past}
          lockLineOf={lineOf}
          resolveText={resolvePH}
          onSelect={past ? undefined : travelFromMap}
        />
      )}
    />
  );
}
