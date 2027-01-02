import { useMemo } from 'react';
import { slicesToRead, useAuthoredWorldPick, useDerivedWorldOptional } from '@/contexts/authoredWorldStore';

const pinSlices = slicesToRead('traits', 'traitGroups', 'entities', 'locations', 'stats', 'statGroups', 'options', 'placeholderGroups');

/** The world as the pin editors read it, or null outside a world. */
export function usePinWorld() {
  const slices = useAuthoredWorldPick(pinSlices);
  const placeholders = useDerivedWorldOptional('allPlaceholders');
  const placeholderOwners = useDerivedWorldOptional('placeholderOwners');
  const placementLetters = useDerivedWorldOptional('placementLetters');
  return useMemo(
    () => (slices && placeholders ? { ...slices, placeholders, placeholderOwners, placementLetters } : null),
    [slices, placeholders, placeholderOwners, placementLetters],
  );
}
