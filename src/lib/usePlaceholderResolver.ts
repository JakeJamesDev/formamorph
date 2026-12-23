import { useCallback, useMemo } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { usePlaceholderSession } from '@/contexts/PlaceholderSessionContext';
import { resolveEntityText, resolvePlaceholders, type ResolveOptions } from '@/lib/placeholders';
import { addedCharacters, inPlayLibrary, type PinSet } from '@/lib/ownedTraitsInPlay';
import { heldPinSet, pinBlueprintsFrom } from '@/lib/playPins';
import { inAuthoredOrder, traitOrderIndex } from '@/lib/traitEffects';
import { usePersonaName } from '@/lib/useResolvedWorld';
import { useInPlayWorld } from '@/lib/useInPlayWorld';
import type { ResolveEntityText } from '@/lib/resolveWorldNames';
import { useViewLocationId, useViewed } from '@/contexts/usePlayView';
import { useLibraryPersona } from '@/contexts/GameplayContext';

/**
 * A gameplay-bound placeholder resolver: replaces `{{ph…}}` chips in authored text with their frozen
 * per-playthrough values (the session's Placeholder Set + the save's rolls). Rolls are primed eagerly when a save
 * activates, so this is a pure lookup — safe to call during render (no `setRoll`). Use at every boundary that
 * emits authored text to the player or the AI.
 *
 * Every pin in force is layered on top — the player's active traits', the location's, the stat bands', the Code
 * Pins, and the value pins under them — so a pinned value reads the same here as it does in the AI's context. The
 * underlying roll is untouched — leaving the source's condition brings it back.
 */
export function usePlaceholderResolver(): (text: string) => string {
  const { opts } = useViewPins();
  return useCallback((text: string) => resolvePlaceholders(text, opts), [opts]);
}

/** {@link usePlaceholderResolver} for an entity's own text, with that entity as the Entity Name. */
export function useEntityTextResolver(): ResolveEntityText {
  const { opts, pinSet } = useViewPins();
  return useCallback<ResolveEntityText>(
    (entity, text) => resolveEntityText(entity, text, { ...opts, pins: pinSet.of(entity.id), copies: pinSet.copies(entity.id) }),
    [opts, pinSet],
  );
}

function useViewPins(): { opts: ResolveOptions; pinSet: PinSet } {
  const { traits, traitGroups, locations, entities, worldPlaceholders, stats, statGroups, placeholderGroups, items, options } = useGameData();
  const { placeholders } = usePlaceholderSession();
  // View-aliased (equal to live on the latest page): a past page resolves with the pins that were in
  // force on that turn, not whatever the player has toggled or walked into since.
  const { libraryPersona } = useLibraryPersona();
  const placeholderRolls = usePlaceholderSession().rolls;
  const viewTraits = useViewed('globalTraits');
  const viewDisabledTraitIds = useViewed('disabledTraitIds');
  const viewOwnedTraits = useViewed('ownedTraits');
  const viewStats = useViewed('globalStats');
  const viewLocationId = useViewLocationId();
  const viewCodePins = useViewed('codePins');
  const viewEntityStats = useViewed('entityStats');
  const viewWorldOptionValues = useViewed('worldOptionValues');
  const personaRef = usePlaythroughSlice('personaRef');
  const discoveredEntities = usePlaythroughSlice('discoveredEntities');
  const blueprints = useMemo(
    () => pinBlueprintsFrom({ stats, statGroups, worldPlaceholders, placeholderGroups }),
    [stats, statGroups, worldPlaceholders, placeholderGroups],
  );
  const inPlay = useInPlayWorld();
  const pinSet = useMemo(() => heldPinSet(
    { traits, traitGroups, locations, stats, statGroups, worldPlaceholders, placeholderGroups, options },
    inPlay,
    inPlay.entitiesOn(inPlayLibrary({ traits, traitGroups, entities, items, options }, libraryPersona, addedCharacters(discoveredEntities))),
    {
      persona: personaRef,
      globalTraits: inAuthoredOrder(viewTraits, traitOrderIndex(traits, traitGroups)),
      disabledTraitIds: viewDisabledTraitIds,
      ownedTraits: viewOwnedTraits,
      entityStats: viewEntityStats,
      optionValues: viewWorldOptionValues,
      locationId: viewLocationId,
      stats: viewStats,
      codePins: viewCodePins,
    },
    { placeholders, rolls: placeholderRolls },
    blueprints,
  ), [
    viewTraits, viewDisabledTraitIds, viewOwnedTraits, traits, traitGroups, entities, inPlay, worldPlaceholders, personaRef,
    libraryPersona, discoveredEntities, locations, viewLocationId, viewStats, placeholders, placeholderRolls, viewCodePins, items,
    viewEntityStats, blueprints, options, viewWorldOptionValues, stats, statGroups, placeholderGroups,
  ]);
  const pins = pinSet.world;
  const name = usePersonaName(placeholderRolls, pins);
  const opts = useMemo(
    () => ({ placeholders, rolls: placeholderRolls, pins, player: { name } }),
    [placeholders, placeholderRolls, pins, name],
  );
  return { opts, pinSet };
}
