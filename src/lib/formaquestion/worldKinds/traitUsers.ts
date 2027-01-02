/** What uses a trait: each Condition that names it, each row that gives it, each link and each Preset row. */
import { ITEM_WHEN_PROMPT_LABEL } from '@/lib/items';
import { galleryLinks } from '@/lib/entityImages';
import { broughtIds } from '@/lib/owners';
import { gatesOf, type RecordGate } from '@/lib/gates';
import type {
  EffectRow, EmbeddedLayeredImage, Entity, EntityRoutine, GalleryLink, ItemModifierRow, MediaLayer, PortableLayer, Requirement, Stat, Trait, TraitModifierRow, TraitRow,
} from '@/types';
import { imageName } from './imageRules';
import { actsOnce, spanWord } from './modifierText';
import type { PageContext } from './pageContext';
import { parenthetical } from './usedBy';

type Requirements = readonly Requirement[] | undefined;
type PictureGate = Pick<RecordGate<'mapBackground'>, 'keys' | 'nodes' | 'requirements'> & { path: string };

// One pass of the world answers every trait of one build.
const builds = new WeakMap<PageContext, ReadonlyMap<string, readonly string[]>>();

/** One line per user of the trait, as the "Used by:" block lists them. */
export function traitUsers({ id }: Pick<Trait, 'id'>, page: PageContext): readonly string[] {
  let users = builds.get(page);
  if (!users) builds.set(page, (users = usersByTrait(page)));
  return users.get(id) ?? [];
}

/** The users of each trait id, in the order the world holds them. */
function usersByTrait(page: PageContext): Map<string, string[]> {
  const { world } = page;
  const found = new Map<string, string[]>();
  const use = (id: string, user: string) => {
    const users = found.get(id);
    if (users) users.push(user);
    else found.set(id, [user]);
  };
  const namedTraits = (requirements: Requirements) => new Set((requirements ?? []).flatMap((requirement) =>
    requirement.all.flatMap((condition) => (condition.kind === 'trait' ? [condition.id] : []))));
  const condition = (user: string, requirements: Requirements, how: string) =>
    namedTraits(requirements).forEach((id) => use(id, `${user} (${how})`));
  const picture = (gate: PictureGate, links: readonly GalleryLink[], user: string, owner: string) => {
    const index = Number(gate.keys[1]);
    if (gate.path === 'images.requires') {
      condition(user, gate.requirements, `Visibility Rule of ${imageName(links[index], index, world.worldOverview?.mediaList)}`);
    } else {
      const { layered } = links[index] as EmbeddedLayeredImage;
      condition(`Layered Image ${layered.name} of ${owner}`, gate.requirements, `Layer ${(gate.nodes[5] as PortableLayer).name}`);
    }
  };
  const gives = <R extends TraitRow | ItemModifierRow | EffectRow>(rows: readonly R[] | undefined) =>
    (rows ?? []).filter((row): row is R & TraitModifierRow => row.kind === 'trait');
  const givenBy = (user: string, rows: readonly (TraitRow | EffectRow)[] | undefined) =>
    gives(rows).forEach((row) => use(row.traitId, `${user} (gives it)`));
  const traitRows = (user: string, trait: Trait) => {
    gatesOf('trait', trait).forEach((gate) => condition(user, gate.requirements, 'Requires'));
    givenBy(user, trait.modifiers);
  };
  const statRows = (user: string, stat: Stat) => gatesOf('stat', stat).forEach((gate) => condition(user, gate.requirements, 'Enabled'));

  world.traits.forEach((trait) => traitRows(`Trait ${trait.name}`, trait));

  const originals = { traits: world.traits, traitGroups: world.traitGroups ?? [] };
  const linked = (entity: Entity) => (entity.traitLinks ?? []).forEach((link) => {
    for (const id of new Set(broughtIds(originals, link.originalId))) {
      use(id, `Entity ${entity.name} (${link.originalId === id ? 'links it' : `links its group ${link.originalName}`})`);
    }
    const gates = gatesOf('traitLink', link);
    Object.entries(link.overrides ?? {}).forEach(([traitId, { modifiers }]) => {
      const user = `Trait ${page.traitName(traitId)}, linked on ${entity.name}`;
      condition(user, gates.find((gate) => gate.keys[1] === traitId)?.requirements, 'Requires');
      givenBy(user, modifiers?.value);
    });
  });

  world.entities.forEach((entity) => {
    (entity.traits ?? []).forEach((trait) => traitRows(`Trait ${trait.name} of ${entity.name}`, trait));
    linked(entity);
    const user = `Entity ${entity.name}`;
    const links = galleryLinks(entity);
    for (const gate of gatesOf('entity', { ...entity, images: links }, { own: false, links: false })) {
      switch (gate.path) {
        case 'enabledWhen': condition(user, gate.requirements, 'Enabled'); break;
        case 'routines.requires': condition(user, gate.requirements, `${(gate.nodes[2] as EntityRoutine).name}, Requires`); break;
        case 'images.requires':
        case 'images.layered.layers.variants.requires': picture(gate, links, user, entity.name); break;
      }
    }
    (entity.stats ?? []).forEach((stat) => statRows(`Stat ${stat.name} of ${entity.name}`, stat));
    (entity.statLinks ?? []).forEach((link) => gatesOf('statLink', link).forEach((gate) =>
      condition(`Stat ${page.statName(String(gate.keys[1]))}, linked on ${entity.name}`, gate.requirements, 'Enabled')));
  });

  world.stats.forEach((stat) => statRows(`Stat ${stat.name}`, stat));
  world.locations.forEach((location) => {
    const user = `Location ${location.name}`;
    for (const gate of gatesOf('location', location)) {
      switch (gate.path) {
        case 'enabledWhen': condition(user, gate.requirements, 'Enabled'); break;
        case 'unlockedWhen': condition(user, gate.requirements, 'Unlocked'); break;
        default: picture(gate, location.images ?? [], user, location.name);
      }
    }
  });
  const background = world.worldOverview?.mapBackground;
  if (background) {
    for (const gate of gatesOf('mapBackground', background)) picture(gate, background.images, 'Map Background', 'Map Background');
  }
  (world.items ?? []).forEach((item) => {
    const user = `Item ${item.name}`;
    const links = galleryLinks(item);
    const gates = gatesOf('item', { ...item, images: links });
    gates.filter((gate) => gate.path === 'equipRequires').forEach((gate) => condition(user, gate.requirements, 'Equip Requirements'));
    gives(item.modifiers).forEach((row) => use(row.traitId,
      `${user}${parenthetical(ITEM_WHEN_PROMPT_LABEL[row.when], actsOnce(row) && row.duration ? spanWord(row.duration) : undefined)}`));
    gates.filter((gate) => gate.path !== 'equipRequires').forEach((gate) => picture(gate, links, user, item.name));
  });
  (world.skills ?? []).forEach((skill) => gatesOf('skill', skill).forEach((gate) =>
    condition(`Skill ${skill.name}`, gate.requirements, 'Requirements')));
  (world.effects ?? []).forEach((effect) => givenBy(`Effect ${effect.name}`, effect.modifiers));
  for (const entry of Object.values(world.worldOverview?.mediaList ?? {})) {
    if (entry.kind !== 'layered') continue;
    for (const gate of gatesOf('layeredImage', entry)) {
      condition(`Layered Image ${entry.name}`, gate.requirements, `Layer ${(gate.nodes[2] as MediaLayer).name}`);
    }
  }
  for (const option of world.options ?? []) {
    if (option.type !== 'preset') continue;
    option.values.forEach((value) => value.rows.forEach((row) => {
      if (row.kind === 'trait') use(row.traitId, `Preset ${option.name}, value ${value.name} (turns it ${row.on ? 'on' : 'off'})`);
    }));
  }
  return found;
}
