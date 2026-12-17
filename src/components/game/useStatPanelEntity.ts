import { useMemo } from 'react';
import { useGameView } from '@/contexts/useGameViewSlice';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import { usePresence } from '@/lib/usePresence';
import { personaEntities } from '@/lib/entityStats';
import { shownEntityStats, statPanelOptions, statPanelSelection } from '@/lib/statPanelEntities';
import { liveOwnerStats, type OwnerStatsOff } from '@/lib/statOwners';
import type { Entity, PlayerStat, Stat, StatGroup } from '@/types';
import { usePlayAvatars } from '@/lib/usePlayAvatars';
import { usePlayPage, useViewed } from '@/contexts/usePlayView';

/** One owner's stats as the panel lays them out: its visible rows, placed by its authored stats and groups. */
export interface StatPanelOwner {
  entity: Entity;
  stats: Stat[];
  groups: StatGroup[];
  rows: PlayerStat[];
}

const ownerOf = (entity: Entity, values: Readonly<Record<string, readonly PlayerStat[]>>): StatPanelOwner =>
  ({ entity, stats: entity.stats ?? [], groups: entity.statGroups ?? [], rows: shownEntityStats(values[entity.id]) });

/**
 * The entity the in-game stat panel shows below the player's stats: who the picker lists, which one is shown,
 * and that entity's visible stat rows. With no pick it reads the entity view's own fallback, so both places
 * open on the same entity. The Traits and Inventory tabs read the same shown entity. The entities the player plays as list in `players`, whose rows join the player's;
 * picking one shows no entity section. `showPicker` is false when no other listed entity has a stat the
 * player can see. `off` gives each entity's stats whose Enabled gate fails.
 */
export function useStatPanelEntity(off: OwnerStatsOff) {
  const selectedEntityId = useGameView('selectedEntityId');
  const { currentPage, isViewingPast } = usePlayPage();
  const viewEntityStats = useViewed('entityStats');
  const personaRef = usePlaythroughSlice('personaRef');
  const { persona, traitEntities } = useResolvedWorld();
  const { inScene } = usePresence(isViewingPast ? currentPage : undefined);
  const values = useMemo(() => liveOwnerStats(viewEntityStats, off), [viewEntityStats, off]);
  const played = useMemo(() => personaEntities(persona?.entity, traitEntities, personaRef), [persona, traitEntities, personaRef]);
  const options = useMemo(
    () => statPanelOptions({ persona: persona?.entity ?? null, scene: inScene }),
    [persona, inScene],
  );
  const { shows } = usePlayAvatars();
  // With no art in the scene, the first met entity holds the panel, so its Traits node isn't hidden behind (None).
  const firstShown = (inScene.find((p) => shows(p.entity)) ?? inScene.find((p) => p.met) ?? inScene[0])?.entity.id;
  const shownId = statPanelSelection(selectedEntityId, options, firstShown);
  const playedIds = new Set(played.map((entity) => entity.id));
  const shownPresence = shownId && !playedIds.has(shownId) ? inScene.find((p) => p.entity.id === shownId) : undefined;
  // A stranger's section reads its label wherever its name would show.
  const shownEntity = shownPresence && (shownPresence.met || !shownPresence.label
    ? shownPresence.entity : { ...shownPresence.entity, name: shownPresence.label });
  return {
    options,
    shown: options.find((option) => option.id === shownId),
    // The shown entity's own section; none for (None) or an entity the player plays as.
    section: shownEntity ? ownerOf(shownEntity, values) : null,
    players: played.map((entity) => ownerOf(entity, values)),
    showPicker: options.some((option) => !playedIds.has(option.id) && shownEntityStats(values[option.id]).length > 0),
  };
}
