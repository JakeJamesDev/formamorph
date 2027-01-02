/**
 * Every script in a world as the Scripts tab lists it: one entry per script, filed under its timing in run order,
 * and the writes that reorder or edit a script wherever its home keeps it.
 */

import type {
  Effect, EffectGroup, Entity, Item, ItemGroup, ItemScriptTiming, Placeholder, Script, ScriptTiming, Skill, SkillGroup, Stat, StatGroup, Tool,
  Trait, TraitGroup,
} from '@/types';
import { blueprintsGroup } from './blueprintGroups';
import { effectsInTabOrder } from './effectGroupTree';
import { itemsInTabOrder } from './itemGroupTree';
import { setTraitLinkScripts } from './blueprints';
import type { UnitHome } from './sandboxSnapshot';
import { rowIdOf, worldScriptOwner } from './codeUses';
import { updateOwnedStat } from './ownedStats';
import { linksInTreeOrder } from './owners';
import { updateOwnedTrait } from './ownedTraits';
import {
  byOrder, EFFECT_SCRIPT_TIMINGS, eachTurnOrder, filledScripts, inRowOrder, inRunOrder, ITEM_SCRIPT_TIMINGS, SCRIPT_TIMINGS, scriptLabel,
  scriptsOf, SKILL_SCRIPT_TIMINGS,
} from './scripts';
import { skillsInTabOrder } from './skillGroupTree';
import { setStatLinkScripts, withStatLinks } from './statLinks';
import { SCRIPT_TIMING_OF_TOOL, toolTimingOf } from './tools/worldTools';
import { traitOrderIndex } from './traitEffects';
import {
  statCodeBoxes, statCodeOwners, traitCodeBoxes, worldScriptBoxes, type CodeHome, type CodeOwners, type ScriptPick,
  type StatCodeBox, type TraitCodeBox, type TraitCodeHome, type WorldScriptBox, type WorldScriptHome,
  type WorldToolHome,
} from './statCodeTargets';

/** Where a script is stored: the world's own list, or a stat's or trait's home as Find All Uses names it. */
export type ScriptHomeRef = WorldScriptHome | CodeHome | TraitCodeHome | ItemScriptHome | EffectScriptHome | SkillScriptHome;

/** Where an item's scripts are authored: the item's own list. */
export type ItemScriptHome = { kind: 'item'; itemId: string };

/** Where an Effect's scripts are authored: the Effect's own list. */
export type EffectScriptHome = { kind: 'effect'; effectId: string };

/** Where a Skill's scripts are authored: the Skill's own list. */
export type SkillScriptHome = { kind: 'skill'; skillId: string };

/** Where any script the Scripts tab lists is stored: a Script home, or a World Tool's handler. */
export type ScriptListHome = ScriptHomeRef | WorldToolHome;

/** Why a drop was refused: it left the script's timing, or its item. */
export interface ScriptRefusal {
  entry: ScriptEntry;
  reason: 'timing' | 'item';
}

/** What the tree reads from a world. */
export interface ScriptTreeWorld {
  scripts?: readonly Script[];
  items?: readonly Item[];
  itemGroups?: readonly ItemGroup[];
  effects?: readonly Effect[];
  effectGroups?: readonly EffectGroup[];
  skills?: readonly Skill[];
  skillGroups?: readonly SkillGroup[];
  worldTools?: readonly Tool[];
  stats: readonly Stat[];
  statGroups: readonly StatGroup[];
  traits: readonly Trait[];
  traitGroups: readonly TraitGroup[];
  entities: readonly Entity[];
  placeholders: readonly Placeholder[];
}

/** One row of the tree, stored at a home of kind `H`. */
export interface ScriptEntry<H extends ScriptListHome = ScriptListHome> {
  /** Unique among the rows: a link's copy of a Blueprint script shares the script's id. */
  key: string;
  home: H;
  script: Script;
  /** The authored name of what holds the script, chips and all; "World" for a world script. */
  ownerName: string;
  /** The script's name, or its owner and timing (Q6). */
  label: string;
  /** The entity the stat or trait sits on. */
  entity: Entity | null;
  /** The stat or trait the box opens on its own tab; absent on a world script. */
  box?: StatCodeBox | TraitCodeBox;
}

/** Whether a home's scripts run at the turn timings; an item's run at its events, an Effect's each turn, a Skill's on
 *  each use. */
export const isTurnHome = (home: ScriptHomeRef): boolean => home.kind !== 'item' && home.kind !== 'effect' && home.kind !== 'skill';

/** The timings a home's scripts run at, as its own panel offers them. */
export const timingsOfHome = (home: ScriptHomeRef): readonly ScriptTiming[] => {
  switch (home.kind) {
    case 'item': return ITEM_SCRIPT_TIMINGS;
    case 'effect': return EFFECT_SCRIPT_TIMINGS;
    case 'skill': return SKILL_SCRIPT_TIMINGS;
    default: return SCRIPT_TIMINGS;
  }
};

/** One key per stored script list. */
export const homeKey = (home: ScriptListHome): string => {
  switch (home.kind) {
    /* eslint-disable i18next/no-literal-string -- script list keys */
    case 'world': return 'world';
    case 'stat': return `stat/${home.statId}`;
    case 'entity': return `entity/${home.entityId}/${home.statId}`;
    case 'link': return `link/${home.entityId}/${home.linkId}/${home.statId}`;
    case 'trait': return `trait/${home.traitId}`;
    case 'entityTrait': return `entityTrait/${home.entityId}/${home.traitId}`;
    case 'traitLink': return `traitLink/${home.entityId}/${home.linkId}/${home.traitId}`;
    case 'item': return `item/${home.itemId}`;
    case 'effect': return `effect/${home.effectId}`;
    case 'skill': return `skill/${home.skillId}`;
    case 'tool': return `tool/${home.toolId}`;
  /* eslint-enable i18next/no-literal-string */
  }
};

/** The row key of the script `scriptId` at `home`. */
export const scriptEntryKey = (home: ScriptListHome, scriptId: string): string => `${homeKey(home)}|${scriptId}`;

/** The editor tab whose row opens a script's home. */
export type ScriptSection = 'scripts' | 'stats' | 'traits' | 'entities';

/** One script of the world with its box: its owner, its timing and its runs. */
export type ListedScript = { key: string; section: ScriptSection } & (
  | { kind: 'world'; box: WorldScriptBox }
  | { kind: 'stat'; box: StatCodeBox }
  | { kind: 'trait'; box: TraitCodeBox }
);

/**
 * Every script of the world once, as every reader walks it: the world's, then each stat's, then each trait's. A
 * Blueprint stat or trait is one box that runs once per owner; a link adds its own box only where it overrides
 * the scripts. `pick` widens the walk, such as to blank scripts.
 */
export function worldScriptList(
  world: ScriptTreeWorld, pick: ScriptPick = filledScripts, owners: CodeOwners = statCodeOwners(world),
): ListedScript[] {
  // eslint-disable-next-line i18next/no-literal-string -- editor section ids
  const onEntity = (box: StatCodeBox | TraitCodeBox, own: ScriptSection) => (box.entity ? 'entities' : own);
  return [
    ...worldScriptBoxes({ worldScripts: world.scripts }, pick).map((box): ListedScript => ({
      kind: 'world', box, key: scriptEntryKey(box.home, box.id), section: 'scripts',
    })),
    ...statCodeBoxes(owners, pick).map((box): ListedScript => ({
      kind: 'stat', box, key: scriptEntryKey(box.home, box.id), section: onEntity(box, 'stats'),
    })),
    ...traitCodeBoxes(owners, world, pick).map((box): ListedScript => ({
      kind: 'trait', box, key: scriptEntryKey(box.home, box.id), section: onEntity(box, 'traits'),
    })),
  ];
}

const entryOf = <H extends ScriptListHome>(home: H, script: Script, ownerName: string, entity: Entity | null, box?: StatCodeBox | TraitCodeBox): ScriptEntry<H> => ({
  key: scriptEntryKey(home, script.id), home, script, ownerName, label: scriptLabel(script, ownerName), entity, ...(box && { box }),
});

/** The row a box opens on its owner's tab. */
export const ownerRowId = (entry: ScriptEntry): string | null => (entry.box ? rowIdOf(entry.box) : null);

/**
 * Every script in the world, blank ones included, in the order the runner reaches owners: the world's, the global
 * stats' in stat order, the global traits', each entity's stats then traits in authored order, then the Blueprints'.
 * A Blueprint script runs under each owner that links it, so its one row comes last. Who plays doesn't change the
 * order.
 */
export function worldScriptEntries(world: ScriptTreeWorld): ScriptEntry<ScriptHomeRef>[] {
  const listed = worldScriptList(world, scriptsOf);
  const stats = listed.flatMap((entry) => (entry.kind === 'stat' ? [entry.box] : []));
  const traits = listed.flatMap((entry) => (entry.kind === 'trait' ? [entry.box] : []));
  const worldScripts = listed.flatMap((entry) => (entry.kind === 'world' ? [entry.box] : []));
  const statEntry = (box: StatCodeBox) => entryOf(box.home, box.script, box.stat.name, box.entity, box);
  const traitEntry = (box: TraitCodeBox) => entryOf(box.home, box.script, box.trait.name, box.entity, box);
  const blueprint = (box: StatCodeBox | TraitCodeBox) => (box.home.kind === 'stat' || box.home.kind === 'trait') && box.owner !== null;
  const global = (box: StatCodeBox | TraitCodeBox) => (box.home.kind === 'stat' || box.home.kind === 'trait') && box.owner === null;
  // The runner reaches global traits in the Traits tab's order (Q50); the sort is stable within one trait's scripts.
  const treeOrder = traitOrderIndex(world.traits, world.traitGroups);
  const treePlace = (box: TraitCodeBox) => treeOrder.get(box.trait.id) ?? Number.MAX_SAFE_INTEGER;
  const globalTraits = () => traits.filter(global).sort((a, b) => treePlace(a) - treePlace(b));
  const onEntity = (id: string) => (box: StatCodeBox | TraitCodeBox) => box.entity?.id === id;
  // An entity runs its own traits, then its links' in the link tree's order.
  const entityTraits = (entity: Entity) => {
    const place = new Map(linksInTreeOrder(entity).map((link, i) => [link.id, i]));
    const at = (box: TraitCodeBox) => (box.home.kind === 'traitLink' ? place.get(box.home.linkId) ?? place.size : -1);
    return traits.filter(onEntity(entity.id)).sort((a, b) => at(a) - at(b));
  };
  return [
    ...worldScripts.map((box) => entryOf(box.home, box.script, worldScriptOwner(), null)),
    ...stats.filter(global).map(statEntry),
    ...globalTraits().map(traitEntry),
    ...world.entities.flatMap((entity) => [
      ...stats.filter(onEntity(entity.id)).map(statEntry),
      ...entityTraits(entity).map(traitEntry),
    ]),
    ...stats.filter(blueprint).map(statEntry),
    ...traits.filter(blueprint).map(traitEntry),
  ];
}

/** Every item's scripts, blank ones included: items in Items-tab order, each item's scripts in run order. */
export function itemScriptEntries(world: Pick<ScriptTreeWorld, 'items' | 'itemGroups'>): ScriptEntry[] {
  return itemsInTabOrder(world.itemGroups ?? [], world.items ?? []).flatMap((item) => {
    const home: ItemScriptHome = { kind: 'item', itemId: item.id };
    return inRunOrder(scriptsOf(item).map((script) => ({ script }))).map(({ script }) => entryOf(home, script, item.name, null));
  });
}

/** Every Effect's Each Turn scripts, blank ones included, in run order: Effects by their Each Turn order, then
 *  Effects-tab order; each Effect's scripts together, in run order (T04-2). */
export function effectScriptEntries(world: Pick<ScriptTreeWorld, 'effects' | 'effectGroups'>): ScriptEntry[] {
  return byOrder(effectsInTabOrder(world.effectGroups, world.effects ?? []), eachTurnOrder).flatMap((effect) => {
    const home: EffectScriptHome = { kind: 'effect', effectId: effect.id };
    return byOrder(scriptsOf(effect), (script) => script.order).map((script) => entryOf(home, script, effect.name, null));
  });
}

/** Every Skill's scripts, blank ones included: Skills in Skills-tab order, each Skill's scripts in run order. */
export function skillScriptEntries(world: Pick<ScriptTreeWorld, 'skills' | 'skillGroups'>): ScriptEntry[] {
  return skillsInTabOrder(world.skillGroups, world.skills ?? []).flatMap((skill) => {
    const home: SkillScriptHome = { kind: 'skill', skillId: skill.id };
    return byOrder(scriptsOf(skill), (script) => script.order).map((script) => entryOf(home, script, skill.name, null));
  });
}

/**
 * The `order` writes that drop `activeKey` onto `overKey` in the Each Turn list. Within one Effect the script
 * moves; onto another Effect's script, the dragged Effect's whole block moves past that Effect's, so an Effect's
 * scripts stay together (T04-2). Every script takes its new index; only one whose `order` differs is written.
 * Null when either row is not in `rows`.
 */
export function eachTurnMoveWrites(rows: readonly ScriptEntry[], activeKey: string, overKey: string): OrderWrite[] | null {
  const active = rows.find((entry) => entry.key === activeKey);
  const over = rows.find((entry) => entry.key === overKey);
  if (!active || !over) return null;
  const blocks: ScriptEntry[][] = [];
  for (const entry of rows) {
    const last = blocks.at(-1);
    if (last && homeKey(last[0].home) === homeKey(entry.home)) last.push(entry);
    else blocks.push([entry]);
  }
  const from = blocks.findIndex((block) => block.includes(active));
  const to = blocks.findIndex((block) => block.includes(over));
  if (from === to) blocks[from] = moveTo(blocks[from], blocks[from].indexOf(active), blocks[from].indexOf(over));
  const placed = from === to ? blocks : moveTo(blocks, from, to);
  return placed.flat().flatMap((entry, order) => (entry.script.order === order ? [] : [{ entry, order }]));
}

/** `list` with the item at `from` moved to `to`. */
function moveTo<T>(list: readonly T[], from: number, to: number): T[] {
  const moved = [...list];
  const [item] = moved.splice(from, 1);
  moved.splice(to, 0, item);
  return moved;
}

/** Each World Tool with a Script handler, blank code included, in Tools-tab order. Its script's timing is the one
 *  the Tool runs on, and its id the Tool's. */
export function toolScriptEntries(world: Pick<ScriptTreeWorld, 'worldTools'>): ScriptEntry[] {
  return (world.worldTools ?? []).flatMap((tool) => {
    if (tool.handler.kind !== 'script') return [];
    const script: Script = { id: tool.id, name: tool.name, timing: SCRIPT_TIMING_OF_TOOL[toolTimingOf(tool)], code: tool.handler.code };
    return [entryOf({ kind: 'tool', toolId: tool.id }, script, tool.name, null)];
  });
}

/** Every script box the editor can list: world, stat, trait, item, Effect, Skill and World Tool. */
export const allScriptEntries = (world: ScriptTreeWorld): ScriptEntry[] => [
  ...worldScriptEntries(world), ...itemScriptEntries(world), ...effectScriptEntries(world),
  ...skillScriptEntries(world), ...toolScriptEntries(world),
];

/** One item's scripts at one item timing. */
export interface ItemScriptGroup {
  itemId: string;
  name: string;
  entries: ScriptEntry[];
}

/** `entries` of items filed by item timing, then by item in the order given; an item sits only under its timings. */
export function itemScriptsByTiming(entries: readonly ScriptEntry[]): Record<ItemScriptTiming, ItemScriptGroup[]> {
  return Object.fromEntries(ITEM_SCRIPT_TIMINGS.map((timing) => {
    const groups = new Map<string, ItemScriptGroup>();
    for (const entry of entries) {
      if (entry.home.kind !== 'item' || entry.script.timing !== timing) continue;
      const group = groups.get(entry.home.itemId) ?? { itemId: entry.home.itemId, name: entry.ownerName, entries: [] };
      groups.set(entry.home.itemId, group);
      group.entries.push(entry);
    }
    return [timing, [...groups.values()]];
  })) as Record<ItemScriptTiming, ItemScriptGroup[]>;
}

/** What holds a script, as the Owners view groups it, in the editor's tab order. */
export type ScriptOwnerKind = 'world' | 'stat' | 'trait' | 'entity' | 'blueprint' | 'item' | 'effect' | 'skill' | 'tool';
// eslint-disable-next-line no-restricted-syntax -- owner kind ids
export const SCRIPT_OWNER_KINDS: readonly ScriptOwnerKind[] = ['world', 'stat', 'trait', 'entity', 'blueprint', 'item', 'effect', 'skill', 'tool'];

/** One owner's scripts: a stat, a trait, an entity, a Blueprint, an item, an Effect, a Skill, a Tool, or the world. */
export interface ScriptOwner {
  /** Unique within its kind. */
  id: string;
  /** The authored name, chips and all. */
  name: string;
  entries: ScriptEntry[];
}

/** One kind's owners, each in the order its first script reaches the runner. */
export interface ScriptOwnerGroup {
  kind: ScriptOwnerKind;
  owners: ScriptOwner[];
}

/** The Blueprint a Blueprint stat or trait belongs to: its own group, or itself directly under Blueprints. */
function blueprintOf(world: ScriptTreeWorld, box: StatCodeBox | TraitCodeBox): { id: string; name: string } {
  const [record, groups, prefix] = 'trait' in box
    // eslint-disable-next-line i18next/no-literal-string -- owner key prefix
    ? [box.trait, world.traitGroups, 'trait'] as const
    // eslint-disable-next-line i18next/no-literal-string -- owner key prefix
    : [box.stat, world.statGroups, 'stat'] as const;
  const group = groups.find((g) => g.id === record.groupId);
  return group && group.id !== blueprintsGroup(groups)?.id
    ? { id: `${prefix}Group/${group.id}`, name: group.name }
    : { id: `${prefix}/${record.id}`, name: record.name };
}

/** The kind and owner of one entry: an entity's own and linked scripts sit under the entity. */
function ownerOf(world: ScriptTreeWorld, entry: ScriptEntry): { kind: ScriptOwnerKind; id: string; name: string } {
  const { box, entity, home } = entry;
  if (home.kind === 'item') return { kind: 'item', id: home.itemId, name: entry.ownerName };
  if (home.kind === 'effect') return { kind: 'effect', id: home.effectId, name: entry.ownerName };
  if (home.kind === 'skill') return { kind: 'skill', id: home.skillId, name: entry.ownerName };
  if (home.kind === 'tool') return { kind: 'tool', id: home.toolId, name: entry.ownerName };
  if (!box) return { kind: 'world', id: 'world', name: entry.ownerName };
  if (entity) return { kind: 'entity', id: entity.id, name: entity.name };
  if (box.owner) return { kind: 'blueprint', ...blueprintOf(world, box) };
  return 'trait' in box ? { kind: 'trait', id: box.trait.id, name: box.trait.name } : { kind: 'stat', id: box.stat.id, name: box.stat.name };
}

/** `entries` grouped by kind in tab order, then by owner; kinds with no script are left out. */
export function scriptOwnerGroups(world: ScriptTreeWorld, entries: readonly ScriptEntry[]): ScriptOwnerGroup[] {
  const byKind = new Map<ScriptOwnerKind, Map<string, ScriptOwner>>();
  for (const entry of entries) {
    const { kind, id, name } = ownerOf(world, entry);
    const owners = byKind.get(kind) ?? new Map<string, ScriptOwner>();
    byKind.set(kind, owners);
    const owner = owners.get(id) ?? { id, name, entries: [] };
    owners.set(id, owner);
    owner.entries.push(entry);
  }
  return SCRIPT_OWNER_KINDS.flatMap((kind) => {
    const owners = byKind.get(kind);
    return owners ? [{ kind, owners: [...owners.values()] }] : [];
  });
}

/** `entries` filed by timing, each timing in run order. */
export function scriptsByTiming(entries: readonly ScriptEntry[]): Record<ScriptTiming, ScriptEntry[]> {
  return Object.fromEntries(SCRIPT_TIMINGS.map((timing) => [
    timing, inRowOrder(entries.filter((entry) => entry.script.timing === timing).map((entry) => [entry])),
  ])) as Record<ScriptTiming, ScriptEntry[]>;
}

/**
 * The key of the Turn view row a running script belongs to, or null where Turn lists none, such as an item's
 * script. `entities` are the authored entities by id: they tell an entity's own stat or trait from a link's
 * override and from a Blueprint's.
 */
export function rowKeyOf(home: UnitHome, scriptId: string, entities: ReadonlyMap<string, Entity>): string | null {
  const key = (at: ScriptHomeRef) => scriptEntryKey(at, scriptId);
  switch (home.kind) {
    case 'world': return key({ kind: 'world' });
    case 'globalStat': return key({ kind: 'stat', statId: home.stat.id });
    case 'entityStat': {
      const entity = entities.get(home.entityId);
      if (!entity) return null;
      const statId = home.stat.id;
      if (entity.stats?.some((stat) => stat.id === statId)) return key({ kind: 'entity', entityId: entity.id, statId });
      const link = entity.statLinks?.find((each) => each.overrides?.[statId]?.scripts);
      return key(link ? { kind: 'link', entityId: entity.id, linkId: link.id, statId } : { kind: 'stat', statId });
    }
    case 'trait': {
      const traitId = home.trait.id;
      const entity = home.entityId === null ? undefined : entities.get(home.entityId);
      if (home.entityId !== null && !entity) return null;
      if (entity?.traits?.some((trait) => trait.id === traitId)) return key({ kind: 'entityTrait', entityId: entity.id, traitId });
      const link = entity?.traitLinks?.find((each) => each.overrides?.[traitId]?.scripts);
      return key(entity && link ? { kind: 'traitLink', entityId: entity.id, linkId: link.id, traitId } : { kind: 'trait', traitId });
    }
    default: return null;
  }
}

/** The row keys of `world`'s scripts at `timing` in run order: where the Turn view lists them, and where the turn runs them.
 *  An item's timing has no Turn row. */
export const runRowKeys = (world: ScriptTreeWorld, timing: ScriptTiming): string[] =>
  (scriptsByTiming(worldScriptEntries(world))[timing] ?? []).map((entry) => entry.key);

/** Each row's place at `timing` in run order; a key with no row sorts last. */
export function runRowPlace(world: ScriptTreeWorld, timing: ScriptTiming): (key: string | null) => number {
  const place = new Map(runRowKeys(world, timing).map((key, i) => [key, i]));
  return (key) => (key === null ? place.size : place.get(key) ?? place.size);
}

/** One script's new `order`. */
export interface OrderWrite {
  entry: ScriptEntry;
  order: number;
}

/**
 * The `order` writes that move `activeKey` onto `overKey` within one timing's rows, or to the top on `'top'`.
 * Every row takes its new index; only a row whose `order` differs is written (Q5). Null when either row is not
 * in `rows`: a drop on another timing, which the timing menu alone may do (Q4).
 */
export function reorderWrites(rows: readonly ScriptEntry[], activeKey: string, overKey: string | 'top'): OrderWrite[] | null {
  const from = rows.findIndex((entry) => entry.key === activeKey);
  const to = overKey === 'top' ? 0 : rows.findIndex((entry) => entry.key === overKey);
  if (from < 0 || to < 0) return null;
  const moved = [...rows];
  const [active] = moved.splice(from, 1);
  moved.splice(to, 0, active);
  return moved.flatMap((entry, order) => (entry.script.order === order ? [] : [{ entry, order }]));
}

/** A rewrite of one home's scripts. */
export interface ScriptEdit {
  home: ScriptListHome;
  edit: (scripts: Script[]) => Script[];
}

/** One edit per home, each setting the `order` of the scripts it moves. */
export function orderEdits(writes: readonly OrderWrite[]): ScriptEdit[] {
  const byHome = new Map<string, { home: ScriptListHome; orders: Map<string, number> }>();
  for (const { entry, order } of writes) {
    const key = homeKey(entry.home);
    const at = byHome.get(key) ?? { home: entry.home, orders: new Map() };
    at.orders.set(entry.script.id, order);
    byHome.set(key, at);
  }
  return [...byHome.values()].map(({ home, orders }) => ({
    home,
    edit: (scripts) => scripts.map((script) => (orders.has(script.id) ? { ...script, order: orders.get(script.id)! } : script)),
  }));
}

/** The slices a script edit may rewrite. */
export interface ScriptSlices {
  scripts: Script[];
  stats: Stat[];
  traits: Trait[];
  entities: Entity[];
  items: Item[];
  effects: Effect[];
  skills: Skill[];
  /** The World Tools. A Tool's handler holds one script: an edit rewrites its code alone. */
  tools: Tool[];
}

/** What `editScripts` reads; a slice it is not given reads as empty. */
export interface ScriptSlicesIn {
  scripts?: readonly Script[];
  stats: readonly Stat[];
  traits: readonly Trait[];
  entities: readonly Entity[];
  items?: readonly Item[];
  effects?: readonly Effect[];
  skills?: readonly Skill[];
  tools?: readonly Tool[];
}

/** A stat or trait with `scripts` as its list; an empty list stores none. */
function withScripts<T extends { scripts?: Script[] }>(item: T, scripts: Script[]): T {
  const { scripts: _old, ...rest } = item;
  return (scripts.length ? { ...rest, scripts } : rest) as T;
}

/** The slices `edits` rewrite, each applied where its home stores the script; slices no edit touched are absent.
 *  A link's override takes the new list and keeps its Blueprint snapshot. */
export function editScripts(world: ScriptSlicesIn, edits: readonly ScriptEdit[]): Partial<ScriptSlices> {
  const out: Partial<ScriptSlices> = {};
  const read = {
    scripts: () => out.scripts ?? [...world.scripts ?? []],
    stats: () => out.stats ?? [...world.stats],
    traits: () => out.traits ?? [...world.traits],
    entities: () => out.entities ?? [...world.entities],
    items: () => out.items ?? [...world.items ?? []],
    effects: () => out.effects ?? [...world.effects ?? []],
    skills: () => out.skills ?? [...world.skills ?? []],
    tools: () => out.tools ?? [...world.tools ?? []],
  };
  const onEntity = (entityId: string, edit: (entity: Entity) => Entity) => {
    out.entities = read.entities().map((entity) => (entity.id === entityId ? edit(entity) : entity));
  };
  for (const { home, edit } of edits) {
    switch (home.kind) {
      case 'world':
        out.scripts = edit(read.scripts());
        break;
      case 'item':
        out.items = read.items().map((item) => (item.id === home.itemId ? withScripts(item, edit([...scriptsOf(item)])) : item));
        break;
      case 'effect':
        out.effects = read.effects().map((effect) => (effect.id === home.effectId ? withScripts(effect, edit([...scriptsOf(effect)])) : effect));
        break;
      case 'skill':
        out.skills = read.skills().map((skill) => (skill.id === home.skillId ? withScripts(skill, edit([...scriptsOf(skill)])) : skill));
        break;
      case 'tool':
        out.tools = read.tools().map((tool) => {
          if (tool.id !== home.toolId || tool.handler.kind !== 'script') return tool;
          const [{ script }] = toolScriptEntries({ worldTools: [tool] });
          const code = edit([script]).find((each) => each.id === tool.id)?.code;
          return code === undefined || code === tool.handler.code ? tool : { ...tool, handler: { ...tool.handler, code } };
        });
        break;
      case 'stat':
        out.stats = read.stats().map((stat) => (stat.id === home.statId ? withScripts(stat, edit([...scriptsOf(stat)])) : stat));
        break;
      case 'trait':
        out.traits = read.traits().map((trait) => (trait.id === home.traitId ? withScripts(trait, edit([...scriptsOf(trait)])) : trait));
        break;
      case 'entity':
        onEntity(home.entityId, (entity) => {
          const stat = entity.stats?.find((entry) => entry.id === home.statId);
          return stat ? updateOwnedStat(entity, withScripts(stat, edit([...scriptsOf(stat)]))) : entity;
        });
        break;
      case 'entityTrait':
        onEntity(home.entityId, (entity) => {
          const trait = entity.traits?.find((entry) => entry.id === home.traitId);
          return trait ? updateOwnedTrait(entity, withScripts(trait, edit([...scriptsOf(trait)]))) : entity;
        });
        break;
      case 'link':
        onEntity(home.entityId, (entity) => withStatLinks(entity, (entity.statLinks ?? []).map((link) => {
          const current = link.id === home.linkId ? link.overrides?.[home.statId]?.scripts : undefined;
          return current ? setStatLinkScripts(link, home.statId, edit([...current.value]), current.blueprint, current.blueprint) : link;
        })));
        break;
      case 'traitLink':
        onEntity(home.entityId, (entity) => ({
          ...entity,
          traitLinks: (entity.traitLinks ?? []).map((link) => {
            const current = link.id === home.linkId ? link.overrides?.[home.traitId]?.scripts : undefined;
            return current ? setTraitLinkScripts(link, home.traitId, edit([...current.value]), current.blueprint, current.blueprint) : link;
          }),
        }));
        break;
    }
  }
  return out;
}
