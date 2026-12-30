import { useMemo } from 'react';
import { slicesToRead, useAuthoredWorldPick, useDerivedWorldOptional, type DerivedWorld } from '@/contexts/authoredWorldStore';
import { usePlaceholdersOptional } from '@/contexts/placeholderStoreHooks';
import { usePlacementLetters } from '@/contexts/PlacementLettersContext';
import { NO_OWNERS } from './placeholderHomes';
import type { WorldSlices } from './editorHistory';

/** What the stat editor's chip text reads. */
export type StatEditorText = Pick<DerivedWorld, 'placeholderOwners' | 'placementLetters'> & Pick<WorldSlices, 'placeholders'>;

/** What the script boxes read of the world besides: the lists their code names and completions draw on. */
export type StatEditorWorld = StatEditorText
  & Pick<WorldSlices, 'placeholderGroups' | 'traits' | 'traitGroups' | 'entityGroups' | 'dictionaries'>
  & Pick<DerivedWorld, 'playEntities'>;

const reads = slicesToRead('placeholderGroups', 'traits', 'traitGroups', 'entityGroups', 'dictionaries');

/** The placeholders, owners and letters the stat editor names its chips with. Off world, only the item's placeholders. */
export function useStatEditorText(): StatEditorText {
  const allPlaceholders = useDerivedWorldOptional('allPlaceholders');
  const placeholderOwners = useDerivedWorldOptional('placeholderOwners');
  const bound = usePlaceholdersOptional();
  const placementLetters = usePlacementLetters();
  const placeholders = allPlaceholders ?? bound;
  return useMemo(
    () => ({ placeholders: placeholders ?? [], placeholderOwners: placeholderOwners ?? NO_OWNERS, placementLetters }),
    [placeholders, placeholderOwners, placementLetters],
  );
}

/**
 * The world's lists for the script boxes. Off world, as in the library entity editor, only the placeholders the
 * item carries exist; every other list is empty.
 */
export function useStatEditorWorld(): StatEditorWorld {
  const world = useAuthoredWorldPick(reads);
  const playEntities = useDerivedWorldOptional('playEntities');
  const text = useStatEditorText();
  return useMemo(() => (world ? {
    ...world,
    ...text,
    playEntities: playEntities ?? [],
  } : {
    ...text,
    placeholderGroups: [],
    traits: [],
    traitGroups: [],
    playEntities: [],
    entityGroups: [],
    dictionaries: [],
  }), [world, text, playEntities]);
}
