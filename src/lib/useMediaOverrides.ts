import { useMemo } from 'react';
import { useGameViewOptional } from '@/contexts/useGameViewSlice';
import { usePlaythroughSliceOptional } from '@/contexts/usePlaythroughSlice';
import { viewedSnapshotOf } from './turnHistory';
import { NO_MEDIA_OVERRIDES } from './playthroughState';
import type { GenericStates } from '@/types';

const NO_GENERIC_STATES: GenericStates = {};
import { mediaOverrideReader, personaEntityId, type MediaOverrideReader } from './mediaOverrides';
import { useMediaList } from './useMediaList';

/** The script overrides of the turn on screen, live or paged back; none outside a game. */
export function useViewedMediaOverrides(): MediaOverrideReader {
  const userPage = useGameViewOptional('userPage') ?? null;
  const media = useMediaList();
  const history = usePlaythroughSliceOptional('fullMessageHistory');
  const pages = usePlaythroughSliceOptional('gameStates');
  const viewed = history && pages ? viewedSnapshotOf(history.length, pages, userPage) : null;
  const liveOverrides = usePlaythroughSliceOptional('mediaOverrides');
  const liveGenerics = usePlaythroughSliceOptional('genericStates');
  const liveLocationId = usePlaythroughSliceOptional('currentLocation')?.id;
  const overrides = viewed ? (viewed.mediaOverrides ?? NO_MEDIA_OVERRIDES) : liveOverrides;
  const genericStates = viewed ? (viewed.genericStates ?? NO_GENERIC_STATES) : liveGenerics;
  const locationId = viewed?.locationId ?? liveLocationId;
  const personaId = personaEntityId(usePlaythroughSliceOptional('personaRef'));
  return useMemo(
    () => mediaOverrideReader(overrides, media, { genericStates, locationId, personaId }),
    [overrides, media, genericStates, locationId, personaId],
  );
}
