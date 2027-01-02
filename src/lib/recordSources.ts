/**
 * Who gives a record, as facts with no words. The help pages word them in fixed English and the code cards in the
 * UI Language, so the two name the same sources.
 */
import { grantsSkill } from '@/lib/grantRows';
import type {
  Effect, EffectModifierRow, Entity, Item, ItemModifierRow, ModifierRow, Placement, Skill, SkillRow, Trait, TraitRow, WorldOption,
} from '@/types';

/** One trait whose rows give something: a world trait, an entity's own trait, or a link that overrides the rows
 *  of the trait it brings. */
export type TraitGiver<R> =
  | { kind: 'trait'; trait: Trait; entity?: Entity; row: R }
  | { kind: 'linkedTrait'; traitId: string; entity: Entity; row: R };

/** One row that gives an Effect. */
export type EffectGiver =
  | { kind: 'item'; item: Item; row: ItemModifierRow & EffectModifierRow }
  | { kind: 'skill'; skill: Skill; row: SkillRow & EffectModifierRow }
  | TraitGiver<TraitRow & EffectModifierRow>;

/** One thing that has a Skill or grants it. */
export type SkillGiver =
  | { kind: 'entity'; entity: Entity }
  | { kind: 'item'; item: Item; row: ItemModifierRow }
  | { kind: 'effect'; effect: Effect }
  | TraitGiver<ModifierRow>;

/** A choice value by its name, or an unnamed one by its place from 1; an on/off Option by its state. */
export type PlacingValue = string | boolean | { place: number };

/** One starting row for an item, on the player, an entity or a location, with the World Option value that places it. */
export interface ItemHolding {
  placement: Placement;
  option?: { option: WorldOption; value: PlacingValue };
}

export interface GiverWorld {
  items?: readonly Item[];
  skills?: readonly Skill[];
  effects?: readonly Effect[];
  traits: readonly Trait[];
  entities: readonly Entity[];
}

const applies = (effectId: string) => <R extends TraitRow | ItemModifierRow | SkillRow>(row: R): row is R & EffectModifierRow =>
  row.kind === 'effect' && row.effectId === effectId;

/** World traits, then each entity's own traits and the rows its links override; the rows a link reads live are the
 *  original's. */
function traitGivers<R extends TraitRow>(world: GiverWorld, matches: (row: TraitRow) => row is R): TraitGiver<R>[] {
  const from = (traits: readonly Trait[], entity?: Entity): TraitGiver<R>[] => traits.flatMap((trait) =>
    (trait.modifiers ?? []).filter(matches).map((row) => ({ kind: 'trait' as const, trait, ...(entity && { entity }), row })));
  return [
    ...from(world.traits),
    ...world.entities.flatMap((entity) => [
      ...from(entity.traits ?? [], entity),
      ...(entity.traitLinks ?? []).flatMap((link) => Object.entries(link.overrides ?? {}).flatMap(([traitId, { modifiers }]) =>
        (modifiers?.value ?? []).filter(matches).map((row) => ({ kind: 'linkedTrait' as const, traitId, entity, row })))),
    ]),
  ];
}

/** Each row that gives the Effect: items, Skills, then traits. */
export function effectGivers(effectId: string, world: GiverWorld): EffectGiver[] {
  const gives = applies(effectId);
  return [
    ...(world.items ?? []).flatMap((item) => (item.modifiers ?? []).filter(gives).map((row) => ({ kind: 'item' as const, item, row }))),
    ...(world.skills ?? []).flatMap((skill) => (skill.rows ?? []).filter(gives).map((row) => ({ kind: 'skill' as const, skill, row }))),
    ...traitGivers(world, gives),
  ];
}

/** A trait with two matching rows gives once. */
function oncePerTrait<R>(givers: TraitGiver<R>[]): TraitGiver<R>[] {
  const keyOf = (giver: TraitGiver<R>) =>
    JSON.stringify([giver.kind, giver.entity?.id, giver.kind === 'trait' ? giver.trait.id : giver.traitId]);
  return [...new Map(givers.map((giver) => [keyOf(giver), giver])).values()];
}

/** Each entity that has the Skill, then each item row, Effect and trait that grants it. */
export function skillGivers(skillId: string, world: GiverWorld): SkillGiver[] {
  const grants = grantsSkill(skillId);
  const granting = (row: TraitRow): row is TraitRow => grants(row);
  return [
    ...world.entities.filter((entity) => entity.skills?.includes(skillId)).map((entity) => ({ kind: 'entity' as const, entity })),
    ...(world.items ?? []).flatMap((item) => (item.modifiers ?? []).filter(grants).map((row) => ({ kind: 'item' as const, item, row }))),
    ...(world.effects ?? []).filter((effect) => (effect.modifiers ?? []).some(grants)).map((effect) => ({ kind: 'effect' as const, effect })),
    ...oncePerTrait(traitGivers(world, granting)),
  ];
}

/** Each value or state of an Option that places items. */
function placingValues(option: WorldOption): { value: PlacingValue; placements: readonly Placement[] }[] {
  if (option.type === 'choice') {
    return option.values.map((value, at) => ({ value: value.name || { place: at + 1 }, placements: value.placements ?? [] }));
  }
  if (option.type !== 'boolean') return [];
  return [{ value: true, placements: option.onPlacements ?? [] }, { value: false, placements: option.offPlacements ?? [] }];
}

/** Each starting row for the item: the authored ones, then those a World Option places. */
export function itemHoldings(
  itemId: string, world: { placements?: readonly Placement[]; options?: readonly WorldOption[] },
): ItemHolding[] {
  const of = (placements: readonly Placement[], option?: ItemHolding['option']) => placements
    .filter((placement) => placement.source.itemId === itemId)
    .map((placement) => ({ placement, ...(option && { option }) }));
  return [
    ...of(world.placements ?? []),
    ...(world.options ?? []).flatMap((option) => placingValues(option).flatMap(({ value, placements }) => of(placements, { option, value }))),
  ];
}
