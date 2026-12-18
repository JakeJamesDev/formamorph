import { enabledStats } from '@/lib/traitEffects';
import type { ItemInstance, OwnedTraitState, PlayerStat, Trait } from '@/types';

/** The right rail tabs that take a dot. */
// eslint-disable-next-line no-restricted-syntax -- panel tab ids
export const DOT_TABS = ['stats', 'traits', 'inventory'] as const;
export type DotTab = typeof DOT_TABS[number];

/** One string per dot tab, equal exactly when what that tab shows of the player is equal. */
export type StatusSignatures = Record<DotTab, string>;

/** What the player's Stats, Traits and Inventory tabs show, read from live state. */
export function statusSignatures({ stats, statEnabled, traits, disabledTraitIds, playedTraits, instances }: {
  stats: readonly PlayerStat[];
  statEnabled: Readonly<Record<string, boolean>>;
  traits: readonly Trait[];
  disabledTraitIds: readonly string[];
  /** The owned traits of each entity the player plays. */
  playedTraits: readonly (OwnedTraitState | undefined)[];
  instances: readonly ItemInstance[];
}): StatusSignatures {
  const shownStats = enabledStats([...stats], statEnabled).filter((stat) => stat.hidden !== true);
  const carried = instances.filter((instance) => instance.where.kind === 'you' && instance.visibility === 'visible');
  return {
    stats: JSON.stringify(shownStats.map((stat) => [stat.id, stat.value])),
    traits: JSON.stringify([
      traits.map((trait) => trait.id), [...disabledTraitIds].sort(),
      playedTraits.map((owned) => owned && [owned.chosen, owned.disabled ?? [], owned.granted ?? []]),
    ]),
    inventory: JSON.stringify(carried.map((instance) => [instance.id, instance.item, instance.quantity, instance.equipped?.slotId ?? null, instance.state ?? null])),
  };
}
