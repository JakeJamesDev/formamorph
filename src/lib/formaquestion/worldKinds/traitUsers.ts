/** What uses a trait: each Condition that names it, each row that gives it, each link and each Preset row. */
import { ITEM_WHEN_PROMPT_LABEL } from '@/lib/items';
import { galleryLinks } from '@/lib/entityImages';
import { broughtIds } from '@/lib/owners';
import type { Entity, GalleryLink, ItemModifierRow, Trait, TraitModifierRow, Requirement, TraitRow, EffectRow } from '@/types';
import { imageName } from './imageRules';
import { actsOnce, spanWord } from './modifierText';
import type { PageContext } from './pageContext';
import { parenthetical } from './usedBy';

type Requirements = readonly Requirement[] | undefined;

/** One line per user of the trait, as the "Used by:" block lists them. */
export function traitUsers({ id }: Pick<Trait, 'id'>, page: PageContext): string[] {
  const { world } = page;
  const namesTrait = (requirements: Requirements) => !!requirements?.some((requirement) => requirement.all.some((condition) => condition.kind === 'trait' && condition.id === id));
  const users: string[] = [];
  const condition = (user: string, requirements: Requirements, how: string) => { if (namesTrait(requirements)) users.push(`${user} (${how})`); };
  const images = (user: string, links: readonly GalleryLink[]) => links.forEach((link, index) =>
    condition(user, link.requires, `Visibility Rule of ${imageName(link, index, world.worldOverview?.mediaList)}`));
  const gives = <R extends TraitRow | ItemModifierRow | EffectRow>(rows: readonly R[] | undefined) =>
    (rows ?? []).filter((row): row is R & TraitModifierRow => row.kind === 'trait' && row.traitId === id);
  const givenBy = (user: string, rows: readonly (TraitRow | EffectRow)[] | undefined) =>
    gives(rows).forEach(() => users.push(`${user} (gives it)`));
  const traitRows = (user: string, trait: Trait) => {
    condition(user, trait.requires, 'Requires');
    givenBy(user, trait.modifiers);
  };

  world.traits.forEach((trait) => traitRows(`Trait ${trait.name}`, trait));

  const originals = { traits: world.traits, traitGroups: world.traitGroups ?? [] };
  const linked = (entity: Entity) => (entity.traitLinks ?? []).forEach((link) => {
    if (broughtIds(originals, link.originalId).includes(id)) {
      users.push(`Entity ${entity.name} (${link.originalId === id ? 'links it' : `links its group ${link.originalName}`})`);
    }
    Object.entries(link.overrides ?? {}).forEach(([traitId, { requires, modifiers }]) => {
      const user = `Trait ${page.traitName(traitId)}, linked on ${entity.name}`;
      condition(user, requires?.value, 'Requires');
      givenBy(user, modifiers?.value);
    });
  });

  world.entities.forEach((entity) => {
    (entity.traits ?? []).forEach((trait) => traitRows(`Trait ${trait.name} of ${entity.name}`, trait));
    linked(entity);
    const user = `Entity ${entity.name}`;
    condition(user, entity.enabledWhen, 'Enabled');
    entity.routines?.forEach((routine) => condition(user, routine.requires, `${routine.name}, Requires`));
    images(user, galleryLinks(entity));
    (entity.stats ?? []).forEach((stat) => condition(`Stat ${stat.name} of ${entity.name}`, stat.enabledWhen, 'Enabled'));
    (entity.statLinks ?? []).forEach((link) => Object.entries(link.overrides ?? {}).forEach(([statId, { enabledWhen }]) =>
      condition(`Stat ${page.statName(statId)}, linked on ${entity.name}`, enabledWhen?.value, 'Enabled')));
  });

  world.stats.forEach((stat) => condition(`Stat ${stat.name}`, stat.enabledWhen, 'Enabled'));
  world.locations.forEach((location) => {
    const user = `Location ${location.name}`;
    condition(user, location.enabledWhen, 'Enabled');
    condition(user, location.unlockedWhen, 'Unlocked');
    images(user, location.images ?? []);
  });
  images('Map Background', world.worldOverview?.mapBackground?.images ?? []);
  (world.items ?? []).forEach((item) => {
    const user = `Item ${item.name}`;
    condition(user, item.equipRequires, 'Equip Requirements');
    gives(item.modifiers).forEach((row) => users.push(
      `${user}${parenthetical(ITEM_WHEN_PROMPT_LABEL[row.when], actsOnce(row) && row.duration ? spanWord(row.duration) : undefined)}`));
    images(user, galleryLinks(item));
  });
  (world.skills ?? []).forEach((skill) => condition(`Skill ${skill.name}`, skill.requires, 'Requirements'));
  (world.effects ?? []).forEach((effect) => givenBy(`Effect ${effect.name}`, effect.modifiers));
  for (const entry of Object.values(world.worldOverview?.mediaList ?? {})) {
    if (entry.kind !== 'layered') continue;
    entry.layers.forEach((layer) => layer.variants.forEach((variant) =>
      condition(`Layered Image ${entry.name}`, variant.requires, `Layer ${layer.name}`)));
  }
  for (const option of world.options ?? []) {
    if (option.type !== 'preset') continue;
    option.values.forEach((value) => value.rows.forEach((row) => {
      if (row.kind === 'trait' && row.traitId === id) users.push(`Preset ${option.name}, value ${value.name} (turns it ${row.on ? 'on' : 'off'})`);
    }));
  }
  return users;
}
