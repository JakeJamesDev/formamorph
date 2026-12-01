/**
 * Every script in a world as the Scripts tab lists it: one entry per script, filed under its timing in run order,
 * and the writes that reorder or edit a script wherever its home keeps it.
 */

import type { Entity, Placeholder, Script, ScriptTiming, Stat, StatGroup, Trait, TraitGroup } from '@/types';
import { blueprintsGroup } from './blueprintGroups';
import { setTraitLinkScripts } from './blueprints';
import type { UnitHome } from './sandboxSnapshot';
import { rowIdOf, WORLD_SCRIPT_OWNER } from './codeUses';
import { updateOwnedStat } from './ownedStats';
import { linksInTreeOrder } from './owners';
import { updateOwnedTrait } from './ownedTraits';
import { filledScripts, inRowOrder, SCRIPT_TIMINGS, scriptLabel, scriptsOf } from './scripts';
import { setStatLinkScripts, withStatLinks } from './statLinks';
import { traitOrderIndex } from './traitEffects';
import {
  statCodeBoxes, statCodeOwners, traitCodeBoxes, worldScriptBoxes, type CodeHome, type CodeOwners, type ScriptPick,
  type StatCodeBox, type TraitCodeBox, type TraitCodeHome, type WorldScriptBox, type WorldScriptHome,
} from './statCodeTargets';

/** Where a script is stored: the world's own list, or a stat's or trait's home as Find All Uses names it. */
export type ScriptHomeRef = WorldScriptHome | CodeHome | TraitCodeHome | ItemScriptHome | EffectScriptHome;

/** Where an item's scripts are authored: the item's own list. */
export type ItemScriptHome = { kind: 'item'; itemId: string };

/** Where an Effect's scripts are authored: the Effect's own list. */
export type EffectScriptHome = { kind: 'effect'; effectId: string };

/** What the tree reads from a world. */
export interface ScriptTreeWorld {
  scripts?: readonly Script[];
  stats: readonly Stat[];
  statGroups: readonly StatGroup[];
  traits: readonly Trait[];
  traitGroups: readonly TraitGroup[];
  entities: readonly Entity[];
  placeholders: readonly Placeholder[];
}

/** One row of the tree. */
export interface ScriptEntry {
  /** Unique among the rows: a link's copy of a Blueprint script shares the script's id. */
  key: string;
  home: ScriptHomeRef;
  script: Script;
  /** The stat's or trait's authored name, chips and all; "World" for a world script. */
  ownerName: string;
  /** The script's name, or its owner and timing (Q6). */
  label: string;
  /** The entity the stat or trait sits on. */
  entity: Entity | null;
  /** The stat or trait the box opens on its own tab; absent on a world script. */
  box?: StatCodeBox | TraitCodeBox;
}

/** One key per stored script list. */
export const homeKey = (home: ScriptHomeRef): string => {
  switch (home.kind) {
    case 'world': return 'world';
    case 'stat': return `stat/${home.statId}`;
    case 'entity': return `entity/${home.entityId}/${home.statId}`;
    case 'link': return `link/${home.entityId}/${home.linkId}/${home.statId}`;
    case 'trait': return `trait/${home.traitId}`;
    case 'entityTrait': return `entityTrait/${home.entityId}/${home.traitId}`;
    case 'traitLink': return `traitLink/${home.entityId}/${home.linkId}/${home.traitId}`;
    case 'item': return `item/${home.itemId}`;
    case 'effect': return `effect/${home.effectId}`;
  }
};

/** The row key of the script `scriptId` at `home`. */
export const scriptEntryKey = (home: ScriptHomeRef, scriptId: string): string => `${homeKey(home)}|${scriptId}`;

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

const entryOf = (home: ScriptHomeRef, script: Script, ownerName: string, entity: Entity | null, box?: StatCodeBox | TraitCodeBox): ScriptEntry => ({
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
export function worldScriptEntries(world: ScriptTreeWorld): ScriptEntry[] {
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
    ...worldScripts.map((box) => entryOf(box.home, box.script, WORLD_SCRIPT_OWNER, null)),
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

/** What holds a script, as the Owners view groups it, in the editor's tab order. */
export type ScriptOwnerKind = 'world' | 'stat' | 'trait' | 'entity' | 'blueprint';
export const SCRIPT_OWNER_KINDS: readonly ScriptOwnerKind[] = ['world', 'stat', 'trait', 'entity', 'blueprint'];

/** One owner's scripts: a stat, a trait, an entity, a Blueprint, or the world. */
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
    ? [box.trait, world.traitGroups, 'trait'] as const
    : [box.stat, world.statGroups, 'stat'] as const;
  const group = groups.find((g) => g.id === record.groupId);
  return group && group.id !== blueprintsGroup(groups)?.id
    ? { id: `${prefix}Group/${group.id}`, name: group.name }
    : { id: `${prefix}/${record.id}`, name: record.name };
}

/** The kind and owner of one entry: an entity's own and linked scripts sit under the entity. */
function ownerOf(world: ScriptTreeWorld, entry: ScriptEntry): { kind: ScriptOwnerKind; id: string; name: string } {
  const { box, entity } = entry;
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
 * The key of the Scripts tab row a running script belongs to, or null where the tab lists none, such as an item's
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

/** The row keys of `world`'s scripts at `timing` in run order: where the Scripts tab lists them, and where the turn runs them.
 *  An item's timing has no row. */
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
  home: ScriptHomeRef;
  edit: (scripts: Script[]) => Script[];
}

/** One edit per home, each setting the `order` of the scripts it moves. */
export function orderEdits(writes: readonly OrderWrite[]): ScriptEdit[] {
  const byHome = new Map<string, { home: ScriptHomeRef; orders: Map<string, number> }>();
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
}

/** A stat or trait with `scripts` as its list; an empty list stores none. */
function withScripts<T extends { scripts?: Script[] }>(item: T, scripts: Script[]): T {
  const { scripts: _old, ...rest } = item;
  return (scripts.length ? { ...rest, scripts } : rest) as T;
}

/** The slices `edits` rewrite, each applied where its home stores the script; slices no edit touched are absent.
 *  A link's override takes the new list and keeps its Blueprint snapshot. */
export function editScripts(world: Pick<ScriptTreeWorld, 'scripts' | 'stats' | 'traits' | 'entities'>, edits: readonly ScriptEdit[]): Partial<ScriptSlices> {
  const out: Partial<ScriptSlices> = {};
  const read = {
    scripts: () => out.scripts ?? [...world.scripts ?? []],
    stats: () => out.stats ?? [...world.stats],
    traits: () => out.traits ?? [...world.traits],
    entities: () => out.entities ?? [...world.entities],
  };
  const onEntity = (entityId: string, edit: (entity: Entity) => Entity) => {
    out.entities = read.entities().map((entity) => (entity.id === entityId ? edit(entity) : entity));
  };
  for (const { home, edit } of edits) {
    switch (home.kind) {
      case 'world':
        out.scripts = edit(read.scripts());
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
