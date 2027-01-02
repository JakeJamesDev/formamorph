/** What a rename does with each name a script holds. */

import type { SyntaxNode } from '@lezer/common';
import type { CodeRenameKey } from './codeRenameChains';
import type { PlaceholderOwnerRef } from './placeholderHomes';
import { isPlaceholderEntryMember, type PlaceholderPathMap, type PlaceholderPathNode } from './statCodePaths';
import { codeResolver, type CodeMapOwner, type ScriptName, type ScriptNameKind } from './statCodeResolver';
import { SCRIPT_SURFACES, scriptSurface } from './statCodeSurface';
import {
  isHeldScriptBox, isWorldToolBox,
  type CodeOwner, type EffectScriptBox, type ItemScriptBox, type SkillScriptBox, type StatCodeBox, type TraitCodeBox, type WorldScriptBox, type WorldToolBox,
} from './statCodeTargets';
import type { CodeSurface } from './codeSurface';
import { worldToolSurface } from './tools/worldToolSurface';
import { toolTimingOf } from './tools/worldTools';
import type { Stat } from '@/types';

export type RenameScriptBox =
  | WorldScriptBox | WorldToolBox | ItemScriptBox | EffectScriptBox | SkillScriptBox | StatCodeBox | TraitCodeBox;

/** One entry of a map, by the code name it reads as before and after the rename. */
export interface NameChange {
  before: string;
  after: string;
}

/** The world as the rename reads it, before the edit and after it. */
export interface RenameNames {
  /** Each map of one entry per name, by the kind of name it holds. A map with no entry here never moves. */
  maps: ReadonlyMap<ScriptNameKind, readonly NameChange[]>;
  /** A stat on one owner, the world included. Absent, only `maps` answers a stat name. */
  stats?: {
    world: CodeOwner;
    /** Each entity's owner by entity id. */
    entities: ReadonlyMap<string, CodeOwner>;
    change: (owner: CodeOwner, stat: Stat) => NameChange;
  };
  /** The world's traits and each entity's, by entity id. Absent, only `maps` answers a trait name. */
  traits?: { world: readonly NameChange[]; blueprint: readonly NameChange[]; entities: ReadonlyMap<string, readonly NameChange[]> };
  /** The placeholder tree as it read before, and the new key of each node the rename moves. */
  paths?: { map: PlaceholderPathMap; renames: ReadonlyMap<string, string>; nodeKey: (node: PlaceholderPathNode) => string };
  /** Every entity's id by the code name `entities` keyed it by before. */
  entityIds: ReadonlyMap<string, readonly string[]>;
  /** The entities `persona` may be. */
  playable: readonly string[];
  /** Every entity, for a route the code can't pin to one. */
  everyEntity: readonly string[];
}

/** One key the rename touches: what replaces the name, and whether the author has to pick it. */
export interface NameVerdict {
  key: CodeRenameKey;
  to: string;
  pick: boolean;
}

/** One entry a reference can mean, and the entity it sits on. */
interface Candidate {
  owner: string | null;
  after: string;
}

const surfaceOf = (box: RenameScriptBox): CodeSurface => {
  if (isWorldToolBox(box)) return worldToolSurface(box.tool.params, toolTimingOf(box.tool));
  const { kind } = box.home;
  switch (kind) {
    case 'world': case 'item': case 'effect': case 'skill': return scriptSurface(SCRIPT_SURFACES[kind], box.timing);
    case 'trait': case 'entityTrait': case 'traitLink': return scriptSurface(SCRIPT_SURFACES.trait, box.timing);
    default: return scriptSurface(SCRIPT_SURFACES.stat, box.timing);
  }
};

/** The entities `owner` can be in one box: any of them where the box's holder is known only in play. */
function boxEntities(box: RenameScriptBox, names: RenameNames): string[] {
  if (isHeldScriptBox(box)) return [...names.everyEntity];
  const ids = [box.owner, ...box.runs.map((run) => run.owner)].flatMap((owner) => (owner?.entity ? [owner.entity.id] : []));
  return [...new Set(ids)];
}

/** The entities a route can mean in one box. */
function routeEntities(owner: CodeMapOwner, box: RenameScriptBox, names: RenameNames): readonly string[] {
  switch (owner.route) {
    case 'owner': return boxEntities(box, names);
    case 'persona': return names.playable;
    case 'entity': return names.entityIds.get(owner.entity) ?? [];
    case 'unnamed': return names.everyEntity;
    default: return [];
  }
}

/** The stats that `owner` reads in a Blueprint stat's own box. They are its group's, and no entity has to link them. */
function blueprintStatCandidates(owner: CodeMapOwner | undefined, key: string, box: RenameScriptBox, stats: NonNullable<RenameNames['stats']>): Candidate[] {
  return owner?.route === 'owner' && box.owner && !box.owner.entity ? statsOn(stats, box.owner, null, key) : [];
}

/** The stats of one owner that read as `key`. */
const statsOn = (stats: NonNullable<RenameNames['stats']>, owner: CodeOwner | undefined, id: string | null, key: string): Candidate[] =>
  (owner?.stats ?? []).flatMap((stat) => {
    const change = stats.change(owner!, stat);
    return change.before === key ? [{ owner: id, after: change.after }] : [];
  });

function statCandidates(name: Extract<ScriptName, { kind: 'stat' }>, box: RenameScriptBox, names: RenameNames): Candidate[] {
  const { stats } = names;
  if (!stats) return name.owner.route === 'world' ? mapCandidates(names, 'stat', name.key) : [];
  if (name.owner.route === 'world') return statsOn(stats, stats.world, null, name.key);
  const found = routeEntities(name.owner, box, names).flatMap((id) => statsOn(stats, stats.entities.get(id), id, name.key));
  return [...found, ...blueprintStatCandidates(name.owner, name.key, box, stats)];
}

function traitCandidates(name: Extract<ScriptName, { kind: 'trait' }>, box: RenameScriptBox, names: RenameNames): Candidate[] {
  const { traits } = names;
  if (!traits) return name.owner.route === 'world' ? mapCandidates(names, 'trait', name.key) : [];
  const on = (list: readonly NameChange[] | undefined, owner: string | null): Candidate[] =>
    (list ?? []).flatMap((change) => (change.before === name.key ? [{ owner, after: change.after }] : []));
  if (name.owner.route === 'world') return on(traits.world, null);
  const ids = routeEntities(name.owner, box, names);
  // A Blueprint script nothing runs reads the Blueprint's own traits.
  if (!ids.length && name.owner.route === 'owner' && box.owner && !box.owner.entity) return on(traits.blueprint, null);
  return ids.flatMap((id) => on(traits.entities.get(id), id));
}

const mapCandidates = (names: RenameNames, kind: ScriptNameKind, key: string): Candidate[] =>
  (names.maps.get(kind) ?? []).flatMap((change) => (change.before === key ? [{ owner: null, after: change.after }] : []));

/** The owner nodes a route starts at, in the placeholder tree. */
function placeholderStarts(owner: CodeMapOwner, box: RenameScriptBox, map: PlaceholderPathMap, names: RenameNames): PlaceholderPathNode[] {
  const named = (kind: PlaceholderOwnerRef['kind'], name: string) =>
    [...map.owners.values()].filter((node) => node.owner?.kind === kind && node.name === name);
  const byId = (ids: readonly string[]) => ids.flatMap((id) => map.owners.get(id) ?? []);
  switch (owner.route) {
    case 'entity': return named('entity', owner.entity);
    case 'dictionary': return named('dictionary', owner.dictionary);
    case 'item': return named('item', owner.item);
    case 'self': return box.home.kind === 'item' ? byId([box.home.itemId]) : [];
    default: return byId(routeEntities(owner, box, names));
  }
}

/** Every Script Name in one box, with the tree it was read from. */
export function boxNames(box: RenameScriptBox) {
  const resolver = codeResolver(box.code, { surface: surfaceOf(box) });
  return { tree: resolver.tree, names: resolver.names() };
}

/** The key a rename rewrites for one name: a map key, or text. Null for a key no member holds. */
export function nameKeyOf(code: string, tree: ReturnType<typeof boxNames>['tree'], name: ScriptName): CodeRenameKey | null {
  const first = code[name.from];
  const quote = '"\'`'.includes(first) ? first : null;
  const written = { name: name.key, keyFrom: name.from, keyTo: name.to, quote };
  if (name.kind === 'text') return { ...written, optional: false, objectTo: name.from, memberTo: name.to };
  const member = memberAt((from) => tree.resolveInner(from, 1), name.from);
  const object = member?.firstChild;
  if (!member || !object) return null;
  return { ...written, optional: code.slice(object.to, member.to).trimStart().startsWith('?.'), objectTo: object.to, memberTo: member.to };
}

/** The member expression that holds the name at `from`. */
export function memberAt(resolveInner: (at: number) => SyntaxNode, from: number): SyntaxNode | null {
  let at: SyntaxNode | null = resolveInner(from);
  while (at && at.name !== 'MemberExpression') at = at.parent;
  return at;
}

/** The whole chain that `member` is one step of. */
function chainOf(member: SyntaxNode): SyntaxNode {
  let at = member;
  while (at.parent?.name === 'MemberExpression' && at.parent.firstChild?.from === at.from && at.parent.firstChild.to === at.to) at = at.parent;
  return at;
}

/** Every node `segments` reach below `start`. Two children of one name both count, so the reference is listed (Q8). */
export function reached(start: PlaceholderPathNode, segments: readonly string[]): PlaceholderPathNode[] {
  return segments.reduce<PlaceholderPathNode[]>((nodes, segment) => nodes.flatMap((node) => (
    node.placeholder && isPlaceholderEntryMember(segment) ? [] : node.children.filter((child) => child.name === segment)
  )), [start]);
}

/** The persona starts that read the most of the whole chain: a path only one entity reads in full is that entity's. */
function deepest(starts: readonly PlaceholderPathNode[], full: readonly string[]): PlaceholderPathNode[] {
  const depth = (start: PlaceholderPathNode) => full.filter((_, at) => reached(start, full.slice(0, at + 1)).length).length;
  const reach = starts.map(depth);
  const most = Math.max(0, ...reach);
  return starts.filter((_, at) => reach[at] === most);
}

function placeholderCandidates(
  name: Extract<ScriptName, { kind: 'placeholder' }>, box: RenameScriptBox, names: RenameNames, full: readonly string[],
): Candidate[] {
  const { paths } = names;
  if (!paths) return name.owner.route === 'world' && name.path.length === 1 ? mapCandidates(names, 'placeholder', name.key) : [];
  const { map, renames, nodeKey } = paths;
  const reads = (start: PlaceholderPathNode, segments: readonly string[]): Candidate[] =>
    reached(start, segments).map((node) => ({ owner: start.owner?.id ?? null, after: renames.get(nodeKey(node)) ?? node.name }));
  // Two world rows of one name both claim the key, so both are candidates.
  if (name.owner.route === 'world') {
    return map.claims.filter((claim) => claim.key === name.path[0]).flatMap((claim) => reads(claim.node, name.path.slice(1)));
  }
  let starts = placeholderStarts(name.owner, box, map, names);
  if (name.owner.route === 'persona') starts = deepest(starts, full);
  return starts.flatMap((start) => reads(start, name.path));
}

/** What the rename does with a reference, by every entry it can mean. */
function verdict(name: string, candidates: readonly Candidate[], persona: boolean): Omit<NameVerdict, 'key'> | null {
  const moved = candidates.find((candidate) => candidate.after !== name);
  if (!moved) return null;
  const agreed = candidates.every((candidate) => candidate.after === moved.after);
  if (!agreed && persona && new Set(candidates.map((candidate) => candidate.owner)).size > 1) return null;
  return { to: moved.after, pick: !agreed };
}

/** Every placeholder node of the tree, once each. */
function placeholderNodes({ claims, owners }: PlaceholderPathMap): PlaceholderPathNode[] {
  const seen = new Set<PlaceholderPathNode>();
  const walk = (node: PlaceholderPathNode) => {
    if (seen.has(node)) return;
    seen.add(node);
    node.children.forEach(walk);
  };
  for (const claim of claims) walk(claim.node);
  for (const node of owners.values()) walk(node);
  return [...seen].filter((node) => node.placeholder);
}

/** The entries of one kind that text can mean. Compared text means any owner's entry. */
function textCandidates(name: Extract<ScriptName, { kind: 'text' }>, kind: ScriptNameKind, box: RenameScriptBox, names: RenameNames): Candidate[] {
  const { key } = name;
  const { stats, traits, paths } = names;
  const named = (list: readonly NameChange[], owner: string | null) =>
    list.flatMap((change) => (change.before === key ? [{ owner, after: change.after }] : []));
  if (kind === 'stat' && stats) {
    const held = [[stats.world, null] as const, ...[...stats.entities].map(([id, owner]) => [owner, id] as const)]
      .flatMap(([owner, id]) => statsOn(stats, owner, id, key));
    return [...held, ...blueprintStatCandidates(name.of, key, box, stats)];
  }
  if (kind === 'trait' && traits) {
    return [...named(traits.world, null), ...[...traits.entities].flatMap(([id, list]) => named(list, id))];
  }
  if (kind === 'placeholder' && paths) {
    const nodes = placeholderNodes(paths.map);
    const moved = new Map(nodes.flatMap((node) => {
      const after = paths.renames.get(paths.nodeKey(node));
      return after === undefined ? [] : [[node.placeholder!.id, after] as const];
    }));
    // A Copy reads under its Blueprint's name, so it moves with the Blueprint.
    return nodes.flatMap((node) => (node.name === key
      ? [{ owner: null, after: moved.get(node.placeholder!.blueprintId ?? node.placeholder!.id) ?? node.name }] : []));
  }
  return mapCandidates(names, kind, key);
}

/** Every key of `box` the rename touches, in code order. */
export function renameVerdicts(box: RenameScriptBox, names: RenameNames): NameVerdict[] {
  const { code } = box;
  const { tree, names: scriptNames } = boxNames(box);
  const at = (from: number) => tree.resolveInner(from, 1);
  const found: NameVerdict[] = [];
  const add = (key: CodeRenameKey, candidates: readonly Candidate[], persona = false) => {
    const decided = verdict(key.name, candidates, persona);
    if (decided) found.push({ key, ...decided });
  };
  for (const name of scriptNames) {
    const key = nameKeyOf(code, tree, name);
    if (!key) continue;
    // Layers, Openings and Media Entries have their own renames.
    if (name.kind === 'text') {
      add(key, name.kinds.flatMap((kind) => textCandidates(name, kind, box, names)));
      continue;
    }
    const persona = 'owner' in name && name.owner.route === 'persona';
    switch (name.kind) {
      case 'stat': add(key, statCandidates(name, box, names), persona); break;
      case 'trait': add(key, traitCandidates(name, box, names), persona); break;
      case 'placeholder': {
        let full = name.path;
        if (persona) {
          const chain = chainOf(memberAt(at, name.from)!);
          for (const other of scriptNames) {
            if (other.kind !== 'placeholder' || other.from < chain.from || other.to > chain.to || other.path.length <= full.length) continue;
            if (name.path.every((segment, step) => other.path[step] === segment)) full = other.path;
          }
        }
        add(key, placeholderCandidates(name, box, names, full), persona);
        break;
      }
      default: add(key, mapCandidates(names, name.kind, name.key));
    }
  }
  return found.sort((a, b) => a.key.keyFrom - b.key.keyFrom);
}
