import { useMemo } from 'react';
import { slicesToRead, useAuthoredWorldPick, useDerivedWorldOptional } from '@/contexts/authoredWorldStore';
import { openingNamesOf } from './openingNameCode';
import type { OpeningFoldWorld } from './openingState';
import type { CodeTraitPlace } from './statCodeAnalysis';
import { statCodeWorldNames, type StatCodeNames } from './statCodeBoxOptions';
import { worldPlaceholderPlaces } from './statCodePlaceholderPlaces';
import { useStatEditorWorld } from './useStatEditorWorld';

/** What every script box in an editor reads: the world's names, and what a template's placeholder slot picks from. */
export interface ScriptWorldNames {
  names: StatCodeNames;
  placeholderPlaces: CodeTraitPlace[];
  /** The authored world Test Code opens at turn one. Off world, only the item's placeholders. */
  world: OpeningFoldWorld;
}

const reads = slicesToRead(
  'worldOverview', 'stats', 'statGroups', 'locations', 'connections', 'entities', 'placeholders', 'items', 'slots', 'bodies', 'placements', 'currencies',
  'effects', 'effectGroups', 'skills', 'skillGroups', 'options',
);

/** The world's names as script boxes read them. Off world, only the placeholders the item carries. */
export function useScriptWorldNames(): ScriptWorldNames {
  const { placeholders, placeholderGroups, placeholderOwners, traits, traitGroups, playEntities, entityGroups, dictionaries } = useStatEditorWorld();
  const authored = useAuthoredWorldPick(reads);
  const playStats = useDerivedWorldOptional('playStats');
  const {
    worldOverview, stats, statGroups, locations, connections, entities, placeholders: worldPlaceholders, items, slots, bodies, placements, currencies,
    effects, effectGroups, skills, skillGroups, options,
  } = authored ?? {};
  const onWorld = !!authored;
  const worldOpenings = worldOverview?.openings;
  // Off world there are no Openings to check a name against.
  const openingNames = useMemo(
    () => (onWorld ? openingNamesOf({ worldOpenings, entities: entities ?? [], locations: locations ?? [] }) : undefined),
    [onWorld, worldOpenings, entities, locations],
  );
  // `stats` is the world's play stats in every box.
  const names = useMemo(() => statCodeWorldNames({
    playStats: playStats ?? [], playEntities, traits, traitGroups, entityGroups, placeholders, placeholderOwners, dictionaries, locations, items, currencies, effects, effectGroups, skills, skillGroups, bodies, slots, options, openingNames, ...(!onWorld && { offWorld: true as const }),
  }), [onWorld, playStats, playEntities, traits, traitGroups, entityGroups, placeholders, placeholderOwners, dictionaries, locations, items, currencies, effects, effectGroups, skills, skillGroups, bodies, slots, options, openingNames]);
  const placeholderPlaces = useMemo(
    () => worldPlaceholderPlaces({ list: placeholders, owners: placeholderOwners, groups: placeholderGroups }),
    [placeholders, placeholderOwners, placeholderGroups],
  );
  const world = useMemo<OpeningFoldWorld>(() => (onWorld ? {
    stats, statGroups, traits, traitGroups, entities, entityGroups, placeholders: worldPlaceholders, placeholderGroups, dictionaries, locations, connections,
    items, placements, slots, currencies, options, effects, skills,
  } : { placeholders }), [
    onWorld, stats, statGroups, traits, traitGroups, entities, entityGroups, worldPlaceholders, placeholderGroups, dictionaries, locations, connections,
    items, placements, slots, currencies, options, effects, skills, placeholders,
  ]);
  return { names, placeholderPlaces, world };
}
