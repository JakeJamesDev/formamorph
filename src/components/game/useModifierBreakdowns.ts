import React from 'react';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { bodyLabel } from '@/lib/bodies';
import { effectTraitOwnerOf, grantKey } from '@/lib/inventory/grants';
import { bodySourceChain, effectRows, grantedTraitSources, statBreakdowns, type StatTraitSource, type TraitSourceOf } from '@/lib/modifierBreakdown';
import { lookupOf } from '@/lib/modifierSettle';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { playedEntityIds, type OwnerId } from '@/lib/scope';
import { GLOBAL_STATS_HOLDER } from '@/lib/traitCopies';
import { worldEntitiesOf } from '@/lib/persona';
import { isHidden } from '@/lib/traitEffects';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import { optionOfSource } from '@/lib/worldOptions';
import { usePlaceholderResolver } from '@/lib/usePlaceholderResolver';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import type { BodySourceView, EffectRowView, StatBreakdownView, TraitSourceView } from './modifiers/types';
import type { PlayerStat } from '@/types';
import { useViewModifiers, useViewed } from '@/contexts/usePlayView';

const NO_SOURCES: readonly TraitSourceView[] = [];

/** The shown turn's breakdown view-model: stat breakdowns, trait sources, Body source lines and held Effects. */
export function useModifierBreakdowns() {
  const viewModifiers = useViewModifiers();
  const viewGameTime = useViewed('gameTime');
  const viewBodies = useViewed('bodies');
  const viewItemInstances = useViewed('itemInstances');
  const viewItemEffects = useViewed('itemEffects');
  const viewEntityStats = useViewed('entityStats');
  const viewOwnedTraits = useViewed('ownedTraits');
  const personaRef = usePlaythroughSlice('personaRef');
  const data = useGameDataOptional();
  const { traits, traitGroups, entities: cast, persona, traitEntities, traitLibrary, resolveTraitText, viewStats } = useResolvedWorld();
  const resolve = usePlaceholderResolver();
  const world = React.useMemo<TraitWorld>(() => ({
    traits, groups: traitGroups, entities: worldEntitiesOf(cast, persona), persona: personaRef ?? { source: 'none' },
    ...inPlayOwners({ traits, traitGroups, entities: traitEntities }, personaRef, traitLibrary, viewOwnedTraits),
  }), [traits, traitGroups, cast, persona, personaRef, traitEntities, traitLibrary, viewOwnedTraits]);
  const lookup = React.useMemo(() => lookupOf({ effects: data?.effects, items: data?.items }), [data?.effects, data?.items]);
  /** An owner's trait, or a world trait for global scope. */
  const traitOf = React.useCallback(({ ownerId, traitId }: { ownerId: OwnerId; traitId: string }) => (ownerId === null
    ? world.traits.find((trait) => trait.id === traitId)
    : world.owners?.find((owner) => owner.id === ownerId)?.traits.find((trait) => trait.id === traitId)), [world]);
  const traitName = React.useCallback<TraitSourceOf>((ownerId, traitId) => {
    const optionId = optionOfSource(traitId);
    if (optionId !== null) return { name: resolve(data?.options?.find((option) => option.id === optionId)?.name ?? '') || null };
    const trait = traitOf({ ownerId, traitId });
    const owner = ownerId === null ? null : traitEntities.find((entity) => entity.id === ownerId) ?? null;
    if (trait && isHidden(trait)) return { name: null, hidden: true };
    return { name: trait ? resolveTraitText(trait, trait.name, owner) || null : null };
  }, [traitOf, resolve, resolveTraitText, data?.options, traitEntities]);

  /** One holder's stat breakdowns, by stat id. `holderId` is its ledger key. */
  const statBreakdownsOf = React.useCallback(
    (holderId: string, stats: readonly PlayerStat[], statTraits: readonly StatTraitSource[]): Record<string, StatBreakdownView> =>
      statBreakdowns({ stats, copies: viewModifiers?.[holderId] ?? [], statTraits, now: viewGameTime }, lookup, traitName),
    [viewModifiers, viewGameTime, lookup, traitName],
  );

  /** The source that set an owner's Body, or null; the empty key is the played Persona. */
  const bodySourceOf = React.useCallback((ownerKey: string): BodySourceView | null => {
    const played = personaRef ? playedEntityIds(personaRef, world.entities) : [];
    return bodySourceChain(viewBodies.sourcesOn ?? [], ownerKey, {
      bodies: data?.bodies ?? [], effects: data?.effects, items: data?.items, ledger: viewModifiers, instances: viewItemInstances,
      modifierLookup: lookup, traitName, traitOf, played, now: viewGameTime,
    })[0] ?? null;
  }, [personaRef, world, viewBodies, data?.bodies, data?.effects, data?.items, viewModifiers, viewItemInstances, lookup, traitName, traitOf, viewGameTime]);

  /** Each owner trait's granting sources, read against the shown turn's trait state and gate world. */
  const traitSourcesOf = React.useCallback((traits: TraitRuntimeState, gateWorld: TraitWorld) => {
    const sources = grantedTraitSources(
      { traits, instances: viewItemInstances, ledger: viewModifiers, firstObtainTraits: viewItemEffects.firstObtainTraits, now: viewGameTime }, gateWorld, lookup, traitName,
    );
    return (traitId: string, ownerId: OwnerId): readonly TraitSourceView[] => (ownerId === null ? NO_SOURCES : sources.get(grantKey(ownerId, traitId)) ?? NO_SOURCES);
  }, [viewItemInstances, viewModifiers, viewItemEffects, viewGameTime, lookup, traitName]);

  /** The held named Effects of `holderIds`, as the Effects tab lists them; `text` resolves their names and descriptions. */
  const effectRowsOf = React.useCallback((holderIds: readonly string[], text: (text: string) => string = resolve): EffectRowView[] => {
    const grantWorld = { owners: world.owners ?? [], persona: world.persona, entities: world.entities };
    return effectRows(viewModifiers, holderIds, lookup, viewGameTime, {
      stat: (holderId, statId) => {
        const stats = holderId === GLOBAL_STATS_HOLDER ? viewStats : viewEntityStats[holderId];
        const stat = stats?.find((one) => one.id === statId);
        return stat && !stat.hidden ? resolve(stat.name) : undefined;
      },
      regenUnit: (holderId, statId) => (holderId === GLOBAL_STATS_HOLDER ? viewStats : viewEntityStats[holderId])?.find((one) => one.id === statId)?.regenUnit,
      trait: (holderId, traitId) => {
        const { name, hidden } = traitName(effectTraitOwnerOf(holderId, traitId, grantWorld), traitId);
        return hidden || !name ? undefined : name;
      },
      body: (bodyId) => {
        const body = data?.bodies?.find((one) => one.id === bodyId);
        return body && resolve(bodyLabel(body));
      },
      skill: (skillId) => {
        const skill = data?.skills?.find((one) => one.id === skillId);
        return (skill && resolve(skill.name)) || undefined;
      },
      text,
    });
  }, [world, viewModifiers, lookup, viewGameTime, viewStats, viewEntityStats, resolve, traitName, data?.bodies, data?.skills]);

  /** The ledger keys the player's copies sit under: no persona's, the global stats', and the played entities'. */
  const playerHolders = React.useMemo(
    // eslint-disable-next-line i18next/no-literal-string -- a ledger holder id
    () => ['you', GLOBAL_STATS_HOLDER, ...(personaRef ? playedEntityIds(personaRef, world.entities) : [])],
    [personaRef, world.entities],
  );

  return { statBreakdownsOf, bodySourceOf, traitSourcesOf, traitName, effectRowsOf, playerHolders };
}
