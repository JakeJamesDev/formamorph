import { useCallback, useMemo } from 'react';
import { LocalMap } from '@/components/game/LocalMap';
import { LocationTabBody, type LocalRow } from '@/components/game/LocationTabBody';
import { useLocalMapAnchor } from '@/components/game/useLocalMapAnchor';
import { useGameData } from '@/contexts/GameDataContext';
import { lockedLine, lockLinePlain, type LockLine } from '@/lib/inPlayWorld';
import { effectiveDestinations } from '@/lib/locationGraph';
import { mapReach, mapRoster } from '@/lib/mapRoster';
import { usePresence } from '@/lib/usePresence';
import { useMapBackdrop } from '@/lib/useLocationBackdrop';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import type { ActOutcome } from '@/lib/actionListRunner';
import type { GameLocation } from '@/types';

/**
 * The Location tab of a running game: Current Location with Recenter, the Local Map over the in-play places
 * and the live roster within reach, then the Connected Locations list and the description. A click on a box or
 * a row asks the one travel gate and travels; the camera and the list then hold until the turn lands or the
 * player recenters. A past turn frames that turn's place, dimmed, with no roster and no travel.
 */
export function GameLocationTab({ location, past, disabled, onLocationClick, onTravel }: {
  location: GameLocation | null | undefined;
  past?: boolean;
  /** Travel waits, as while a turn runs. */
  disabled?: boolean;
  onLocationClick: () => void;
  /** The game view's `travel`; a refused move starts no hold. */
  onTravel: (to: GameLocation) => ActOutcome | void;
}) {
  const { locations, connections, resolvePH, inPlay } = useResolvedWorld();
  const { worldOverview } = useGameData();
  const { byId: presenceById } = usePresence();
  const placeId = location?.id ?? null;
  const { anchorId, hold, release, recenter, cameraMoving } = useLocalMapAnchor(placeId, !!past);
  const reach = useMemo(() => mapReach(placeId ?? undefined, locations, connections), [placeId, locations, connections]);
  const entitiesAt = useMemo(() => (past ? undefined : mapRoster(presenceById.values(), reach)), [past, presenceById, reach]);
  const background = useMapBackdrop(worldOverview);

  const lineOf = useCallback(
    (id: string): LockLine | null => (inPlay.canEnter(placeId, id) ? null : inPlay.lockLine(id) ?? lockedLine()),
    [inPlay, placeId],
  );

  const travel = useCallback((id: string) => {
    if (past || disabled || id === placeId || cameraMoving()) return;
    const to = locations.find((l) => l.id === id);
    if (!to || !inPlay.canEnter(placeId, id)) return;
    // Held before the move, so the render that shows the new place already knows it was sent from here.
    hold(id);
    if (onTravel(to) === 'refused') release();
  }, [past, disabled, placeId, cameraMoving, locations, inPlay, hold, release, onTravel]);

  // The anchor's outbound Connections, named; the player's own place is marked as here.
  const rows = useMemo<LocalRow[]>(() => {
    if (!anchorId) return [];
    const found: LocalRow[] = [];
    for (const [id, via] of effectiveDestinations(anchorId, locations, connections)) {
      if (via.via !== 'connection') continue;
      const name = locations.find((l) => l.id === id)?.name;
      if (!name) continue;
      const line = lineOf(id);
      found.push({ id, name, here: id === placeId, lockedLine: line ? lockLinePlain(line, resolvePH) : undefined });
    }
    return found;
  }, [anchorId, locations, connections, placeId, lineOf, resolvePH]);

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
      onRowSelect={past ? undefined : travel}
      recenter={{ onClick: recenter, disabled: anchorId === placeId }}
      map={(
        <LocalMap
          locations={locations}
          connections={connections}
          currentLocationId={placeId}
          anchorId={anchorId}
          entitiesAt={entitiesAt}
          background={background}
          dimmed={past}
          lockLineOf={lineOf}
          resolveText={resolvePH}
          onSelect={past ? undefined : travel}
        />
      )}
    />
  );
}
