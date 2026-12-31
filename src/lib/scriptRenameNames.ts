/** What a rename does with each name a script holds. */

import type { SyntaxNode } from '@lezer/common';
import { locationMoveKeys, type CodeRenameKey } from './codeRenameChains';
import type { PlaceholderOwnerRef } from './placeholderHomes';
import { isPlaceholderEntryMember, type PlaceholderPathMap, type PlaceholderPathNode } from './statCodePaths';
import { codeResolver, type CodeMapOwner, type ScriptName, type ScriptNameKind } from './statCodeResolver';
import {
  EFFECT_SCRIPT_SURFACE, ITEM_SCRIPT_SURFACE, scriptSurface, SKILL_SCRIPT_SURFACE, STAT_CODE_SURFACE, TRAIT_SCRIPT_SURFACE, WORLD_SCRIPT_SURFACE,
} from './statCodeSurface';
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
  switch (box.home.kind) {
    case 'world': return scriptSurface(WORLD_SCRIPT_SURFACE, box.timing);
    case 'item': return scriptSurface(ITEM_SCRIPT_SURFACE, box.timing);
    case 'effect': return scriptSurface(EFFECT_SCRIPT_SURFACE, box.timing);
    case 'skill': return scriptSurface(SKILL_SCRIPT_SURFACE, box.timing);
    case 'trait': case 'entityTrait': case 'traitLink': return scriptSurface(TRAIT_SCRIPT_SURFACE, box.timing);
    default: return scriptSurface(STAT_CODE_SURFACE, box.timing);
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

function statCandidates(name: Extract<ScriptName, { kind: 'stat' }>, box: RenameScriptBox, names: RenameNames): Candidate[] {
  const { stats } = names;
  if (!stats) return name.owner.route === 'world' ? mapCandidates(names, 'stat', name.key) : [];
  const on = (owner: CodeOwner | undefined, id: string | null): Candidate[] => (owner?.stats ?? []).flatMap((stat) => {
    const change = stats.change(owner!, stat);
    return change.before === name.key ? [{ owner: id, after: change.after }] : [];
  });
  if (name.owner.route === 'world') return on(stats.world, null);
  const found = routeEntities(name.owner, box, names).flatMap((id) => on(stats.entities.get(id), id));
  // A Blueprint stat's own box reads `owner` as its group too.
  if (name.owner.route === 'owner' && box.owner && !box.owner.entity) found.push(...on(box.owner, null));
  return found;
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

/** The member expression that holds the name at `from`. */
function memberAt(resolveInner: (at: number) => SyntaxNode, from: number): SyntaxNode | null {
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
function reached(start: PlaceholderPathNode, segments: readonly string[]): PlaceholderPathNode[] {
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

/** Every key of `box` the rename touches, in code order. */
export function renameVerdicts(box: RenameScriptBox, names: RenameNames): NameVerdict[] {
  const { code } = box;
  const resolver = codeResolver(code, { surface: surfaceOf(box) });
  const scriptNames = resolver.names();
  const at = (from: number) => resolver.tree.resolveInner(from, 1);
  const found: NameVerdict[] = [];
  const add = (key: CodeRenameKey, candidates: readonly Candidate[], persona = false) => {
    const decided = verdict(key.name, candidates, persona);
    if (decided) found.push({ key, ...decided });
  };
  for (const name of scriptNames) {
    // Text in a call, an assignment or a comparison is not renamed here.
    if (name.kind === 'text') continue;
    const member = memberAt(at, name.from);
    const object = member?.firstChild;
    if (!member || !object) continue;
    const first = code[name.from];
    const key: CodeRenameKey = {
      name: name.key, keyFrom: name.from, keyTo: name.to, quote: '"\'`'.includes(first) ? first : null,
      optional: code.slice(object.to, member.to).trimStart().startsWith('?.'), objectTo: object.to, memberTo: member.to,
    };
    const persona = 'owner' in name && name.owner.route === 'persona';
    switch (name.kind) {
      case 'stat': add(key, statCandidates(name, box, names), persona); break;
      case 'trait': add(key, traitCandidates(name, box, names), persona); break;
      case 'placeholder': {
        let full = name.path;
        if (persona) {
          const chain = chainOf(member);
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
  // A call names a location with no map, so the map walk above doesn't read it.
  for (const key of locationMoveKeys(code)) add(key, mapCandidates(names, 'location', key.name));
  return found.sort((a, b) => a.key.keyFrom - b.key.keyFrom);
}
