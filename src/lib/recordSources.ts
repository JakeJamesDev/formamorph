/**
 * Who gives a record, as facts with no words. The help pages word them in fixed English and the code cards in the
 * UI Language, so the two name the same sources.
 */
import type { EffectModifierRow, Entity, Item, ItemModifierRow, Skill, SkillRow, Trait, TraitRow } from '@/types';

/** One row that gives an Effect. A trait source is a world trait, an entity's own trait, or a link that overrides
 *  the rows of the trait it brings. */
export type EffectGiver =
  | { kind: 'item'; item: Item; row: ItemModifierRow & EffectModifierRow }
  | { kind: 'skill'; skill: Skill; row: SkillRow & EffectModifierRow }
  | { kind: 'trait'; trait: Trait; entity?: Entity; row: TraitRow & EffectModifierRow }
  | { kind: 'linkedTrait'; traitId: string; entity: Entity; row: TraitRow & EffectModifierRow };

export interface GiverWorld {
  items?: readonly Item[];
  skills?: readonly Skill[];
  traits: readonly Trait[];
  entities: readonly Entity[];
}

const applies = (effectId: string) => <R extends TraitRow | ItemModifierRow | SkillRow>(row: R): row is R & EffectModifierRow =>
  row.kind === 'effect' && row.effectId === effectId;

/** Each row that gives the Effect: items, Skills, world traits, then each entity's own traits and link overrides. */
export function effectGivers(effectId: string, world: GiverWorld): EffectGiver[] {
  const gives = applies(effectId);
  const traitGivers = (traits: readonly Trait[], entity?: Entity): EffectGiver[] => traits.flatMap((trait) =>
    (trait.modifiers ?? []).filter(gives).map((row) => ({ kind: 'trait' as const, trait, ...(entity && { entity }), row })));
  return [
    ...(world.items ?? []).flatMap((item) => (item.modifiers ?? []).filter(gives).map((row) => ({ kind: 'item' as const, item, row }))),
    ...(world.skills ?? []).flatMap((skill) => (skill.rows ?? []).filter(gives).map((row) => ({ kind: 'skill' as const, skill, row }))),
    ...traitGivers(world.traits),
    ...world.entities.flatMap((entity) => [
      ...traitGivers(entity.traits ?? [], entity),
      // The rows a link overrides on the traits it brings; the rows it reads live are the original's.
      ...(entity.traitLinks ?? []).flatMap((link) => Object.entries(link.overrides ?? {}).flatMap(([traitId, { modifiers }]) =>
        (modifiers?.value ?? []).filter(gives).map((row) => ({ kind: 'linkedTrait' as const, traitId, entity, row })))),
    ]),
  ];
}
