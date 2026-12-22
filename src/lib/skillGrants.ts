/** The Skills a holder's active traits, items and Effects grant. Worked out on each read, never saved. Pure. */
import { holderBodyKey } from '@/lib/bodySources';
import { grantRows } from '@/lib/grantRows';
import type { Scoped } from '@/lib/scope';
import type { Effect, Item, ItemInstance, ModifierLedger, Trait } from '@/types';

/** What can grant a Skill, as the game stands. */
export interface SkillGrantSources {
  /** The active traits, as `traitForceScope` gives them. */
  traits: Scoped<readonly Trait[]>;
  instances: readonly ItemInstance[];
  ledger: ModifierLedger | undefined;
  items: readonly Item[];
  effects: readonly Effect[];
}

/** The Skill ids granted to one holder, by trait, then item, then Effect; repeats stay. A null `holderId` is the
 *  player, who has the global traits' grants and every played entity's. */
export function grantedSkillIds(holderId: string | null, sources: SkillGrantSources, played: readonly string[]): string[] {
  const key = holderId === null ? '' : holderBodyKey(holderId, played);
  const holds = (id: string) => holderBodyKey(id, played) === key;
  const traits = [
    ...(key === '' ? sources.traits.global : []),
    ...Object.entries(sources.traits.owners).flatMap(([ownerId, owned]) => (holds(ownerId) ? owned : [])),
  ];
  const items = new Map(sources.items.map((item) => [item.id, item]));
  const itemRows = sources.instances.flatMap((instance) => {
    const { where, item, equipped, quantity } = instance;
    if (where.kind === 'location' || item.kind !== 'item' || !(quantity > 0) || !holds(where.kind === 'you' ? where.kind : where.id)) return [];
    return grantRows(items.get(item.itemId)?.modifiers).filter((row) => row.when === 'owned' || (row.when === 'equipped' && !!equipped));
  });
  const effects = new Map(sources.effects.map((effect) => [effect.id, effect]));
  const effectRows = Object.entries(sources.ledger ?? {}).flatMap(([id, copies]) => (holds(id) ? copies : []))
    .flatMap(({ origin }) => (origin.kind === 'effect' ? grantRows(effects.get(origin.effectId)?.modifiers) : []));
  return [...traits.flatMap((trait) => grantRows(trait.modifiers)), ...itemRows, ...effectRows].map((row) => row.skillId);
}
