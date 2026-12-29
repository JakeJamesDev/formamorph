import { useMemo } from 'react';
import { slicesToRead, useAuthoredWorldPick, useDerivedWorldOptional } from '@/contexts/authoredWorldStore';
import type { useGameDataOptional } from '@/contexts/GameDataContext';
import { usePlaceholderStoreOptional } from '@/contexts/PlaceholderStoreContext';
import { usePlacementLetters } from '@/contexts/PlacementLettersContext';
import { NO_OWNERS } from './placeholderHomes';

type World = NonNullable<ReturnType<typeof useGameDataOptional>>;

/** What the stat editor reads of the world: the lists its chips, code names and completions draw on. */
export type StatEditorWorld = Pick<World,
  'placeholders' | 'placeholderGroups' | 'placeholderOwners' | 'placementLetters' | 'traits' | 'traitGroups' | 'playEntities'
  | 'entityGroups' | 'dictionaries'>;

const reads = slicesToRead('placeholderGroups', 'traits', 'traitGroups', 'entityGroups', 'dictionaries');

/**
 * The world's lists for the stat editor. Off world, as in the library entity editor, only the placeholders the
 * item carries exist; every other list is empty.
 */
export function useStatEditorWorld(): StatEditorWorld {
  const world = useAuthoredWorldPick(reads);
  const allPlaceholders = useDerivedWorldOptional('allPlaceholders');
  const placeholderOwners = useDerivedWorldOptional('placeholderOwners');
  const playEntities = useDerivedWorldOptional('playEntities');
  const store = usePlaceholderStoreOptional();
  const letters = usePlacementLetters();
  const placeholders = store?.placeholders;
  return useMemo(() => (world ? {
    ...world,
    placeholders: allPlaceholders ?? [],
    placeholderOwners: placeholderOwners ?? NO_OWNERS,
    placementLetters: letters,
    playEntities: playEntities ?? [],
  } : {
    placeholders: placeholders ?? [],
    placeholderGroups: [],
    placeholderOwners: NO_OWNERS,
    placementLetters: letters,
    traits: [],
    traitGroups: [],
    playEntities: [],
    entityGroups: [],
    dictionaries: [],
  }), [world, allPlaceholders, placeholderOwners, playEntities, placeholders, letters]);
}
