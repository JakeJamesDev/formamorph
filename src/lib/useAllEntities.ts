import { useMemo } from 'react';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { castWithDiscovered } from '@/lib/playReads';
import type { Entity } from '@/types';
import { useResolvedWorld } from './useResolvedWorld';

/** The cast the panels list: the world's, plus the characters the story invented this playthrough. */
export function useAllEntities(): Entity[] {
  const { entities, inPlay } = useResolvedWorld();
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  return useMemo(() => castWithDiscovered(entities, inPlay.discoveredOn(discoveredEntities)), [entities, inPlay, discoveredEntities]);
}
