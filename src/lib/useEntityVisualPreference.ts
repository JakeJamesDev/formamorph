import { useCallback } from 'react';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import type { EntityVisualKind } from '@/types';

/**
 * One entity's picture preference and the setter that changes it, ready to hand to `EntityVisual`.
 * Passing `undefined` as the next value clears the entry, returning that entity to the default order.
 */
export function useEntityVisualPreference(entityId?: string) {
  const entityVisualPreference = usePlaythroughSlice('entityVisualPreference');
  const { entityVisualPreference: setEntityVisualPreference } = usePlaythroughStore().setters;

  const onPreferenceChange = useCallback((next: EntityVisualKind | undefined) => {
    if (!entityId) return;
    setEntityVisualPreference((prev) => {
      const out = { ...prev };
      if (next) out[entityId] = next;
      else delete out[entityId];
      return out;
    });
  }, [entityId, setEntityVisualPreference]);

  return { preference: entityId ? entityVisualPreference[entityId] : undefined, onPreferenceChange };
}
