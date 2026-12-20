import { useCallback, useMemo } from 'react';
import { LocalMap } from '@/components/game/LocalMap';
import { useGameData } from '@/contexts/GameDataContext';
import { lockedLine, type LockLine } from '@/lib/inPlayWorld';
import { mapReach, mapRoster } from '@/lib/mapRoster';
import { usePresence } from '@/lib/usePresence';
import { useMapBackdrop } from '@/lib/useLocationBackdrop';
import { useResolvedWorld } from '@/lib/useResolvedWorld';

/**
 * The Local Map over the running game: the in-play places, the live roster within reach and the Map Background.
 * A past turn frames that turn's place, dimmed, with no roster: the roster is the present one.
 */
export function GameLocalMap({ placeId, past }: { placeId: string | null; past?: boolean }) {
  const { locations, connections, resolvePH, inPlay } = useResolvedWorld();
  const { worldOverview } = useGameData();
  const { byId: presenceById } = usePresence();
  const reach = useMemo(() => mapReach(placeId ?? undefined, locations, connections), [placeId, locations, connections]);
  const entitiesAt = useMemo(() => (past ? undefined : mapRoster(presenceById.values(), reach)), [past, presenceById, reach]);
  const background = useMapBackdrop(worldOverview);
  const lockLineOf = useCallback(
    (id: string): LockLine | null => (inPlay.canEnter(placeId, id) ? null : inPlay.lockLine(id) ?? lockedLine()),
    [inPlay, placeId],
  );
  return (
    <LocalMap
      locations={locations}
      connections={connections}
      currentLocationId={placeId}
      anchorId={placeId}
      entitiesAt={entitiesAt}
      background={background}
      dimmed={past}
      lockLineOf={lockLineOf}
      resolveText={resolvePH}
    />
  );
}
