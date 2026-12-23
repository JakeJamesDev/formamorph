// The owners the Scripts tab's + menu offers: drill-in rows per kind, and the home each row's script goes to.

import type { TreeGroup, TreeLeaf } from './groupTree';
import { treeChoices, type OwnerChoice } from './ownerChoices';
import { globalStatsOf } from './statLinks';
import { blueprintItemIds } from './traitTree';
import type { ScriptHomeRef, ScriptTreeWorld } from './worldScripts';
import type { Entity, EntityGroup, Stat } from '@/types';

/** The kinds that pick an owner before the timing. The world is its own owner. */
export type ScriptAddKind = 'stat' | 'trait' | 'item' | 'effect' | 'skill';

/** Where a picked row's script goes, and the owner's authored name. */
interface OwnerLeaf {
  home: ScriptHomeRef;
  name: string;
}

/** One kind's drill-in rows, and the home each pickable row adds to. */
export interface ScriptOwners {
  choices: OwnerChoice[];
  /** By owner row id. */
  leaves: ReadonlyMap<string, OwnerLeaf>;
}

export type ScriptAddWorld = Pick<ScriptTreeWorld,
  'stats' | 'statGroups' | 'traits' | 'traitGroups' | 'entities' | 'items' | 'itemGroups' | 'effects' | 'effectGroups' | 'skills' | 'skillGroups'
> & { entityGroups?: readonly EntityGroup[] };

/** The stat types whose panel has a Scripts tab. */
const holdsScripts = (stat: Stat): boolean => stat.type === 'number' || stat.type === 'percentage';

/** `records` with each place pinned as `order`. A record with no `order` sorts by its place in the full list, so
 *  pin it before leaving records out. */
const placed = <L extends TreeLeaf>(records: readonly L[]): L[] =>
  records.map((record, i) => ({ ...record, order: record.order ?? i }));

/** One tree of records an owner list offers. */
interface RecordTree<L extends TreeLeaf> {
  groups: readonly TreeGroup[];
  records: readonly L[];
  homeOf: (record: L) => ScriptHomeRef;
}

/** `tree` as drill-in rows under `parent`. `prefix` keeps its row ids apart from another tree's. */
function rowsOf<L extends TreeLeaf>({ groups, records, homeOf }: RecordTree<L>, prefix = '', parent: string | null = null): {
  choices: OwnerChoice[];
  leaves: [string, OwnerLeaf][];
} {
  return {
    choices: treeChoices(groups, records).map((row) => ({
      ...row, id: prefix + row.id, parentId: row.parentId === null ? parent : prefix + row.parentId,
    })),
    leaves: records.map((record) => [prefix + record.id, { home: homeOf(record), name: record.name }]),
  };
}

const ownersOf = <L extends TreeLeaf>(tree: RecordTree<L>): ScriptOwners => {
  const { choices, leaves } = rowsOf(tree);
  return { choices, leaves: new Map(leaves) };
};

/**
 * The global records, then each entity with records of its own, under its entity groups, its records one level
 * down. Links and their overrides are left out.
 */
function withEntities<L extends TreeLeaf>(
  world: ScriptAddWorld, global: RecordTree<L>, ownOf: (entity: Entity) => RecordTree<L>,
): ScriptOwners {
  const top = rowsOf(global);
  const holders = new Map(placed(world.entities).flatMap((entity) => {
    const own = ownOf(entity);
    return own.records.length ? [[entity.id, { entity, own }] as const] : [];
  }));
  const leaves = [...top.leaves];
  const entityRows = treeChoices(world.entityGroups ?? [], [...holders.values()].map(({ entity }) => entity))
    .flatMap((row): OwnerChoice[] => {
      /* eslint-disable i18next/no-literal-string -- owner choice ids, code */
      const parentId = row.parentId === null ? null : `entities/${row.parentId}`;
      if (row.kind === 'group') return [{ ...row, id: `entities/${row.id}`, parentId }];
      const id = `entity/${row.id}`;
      /* eslint-enable i18next/no-literal-string */
      const own = rowsOf(holders.get(row.id)!.own, `${id}/`, id);
      leaves.push(...own.leaves);
      return [{ kind: 'group', id, name: row.name, parentId, entity: true }, ...own.choices];
    });
  const [lead] = entityRows;
  if (lead?.kind === 'group' && top.choices.length) entityRows[0] = { ...lead, ruled: true };
  return { choices: [...top.choices, ...entityRows], leaves: new Map(leaves) };
}

/** The + menu's owner rows for each kind that picks an owner. */
export function scriptOwners(world: ScriptAddWorld): Record<ScriptAddKind, ScriptOwners> {
  const blueprintTraits = blueprintItemIds({ traits: [...world.traits], traitGroups: [...world.traitGroups] });
  return {
    stat: withEntities(
      world,
      {
        groups: world.statGroups,
        records: globalStatsOf(placed(world.stats), world.statGroups).filter(holdsScripts),
        homeOf: (stat) => ({ kind: 'stat', statId: stat.id }),
      },
      (entity) => ({
        groups: entity.statGroups ?? [],
        records: placed(entity.stats ?? []).filter(holdsScripts),
        homeOf: (stat) => ({ kind: 'entity', entityId: entity.id, statId: stat.id }),
      }),
    ),
    trait: withEntities(
      world,
      {
        groups: world.traitGroups,
        records: placed(world.traits).filter((trait) => !blueprintTraits.has(trait.id)),
        homeOf: (trait) => ({ kind: 'trait', traitId: trait.id }),
      },
      (entity) => ({
        groups: entity.traitGroups ?? [],
        records: entity.traits ?? [],
        homeOf: (trait) => ({ kind: 'entityTrait', entityId: entity.id, traitId: trait.id }),
      }),
    ),
    item: ownersOf({ groups: world.itemGroups ?? [], records: world.items ?? [], homeOf: (item) => ({ kind: 'item', itemId: item.id }) }),
    effect: ownersOf({
      groups: world.effectGroups ?? [], records: world.effects ?? [], homeOf: (effect) => ({ kind: 'effect', effectId: effect.id }),
    }),
    skill: ownersOf({ groups: world.skillGroups ?? [], records: world.skills ?? [], homeOf: (skill) => ({ kind: 'skill', skillId: skill.id }) }),
  };
}
