/**
 * What a name in sandboxed code is, read from the syntax tree. Completion and hover cards read the same
 * walk, so they never disagree about what code reaches.
 */

import type { SyntaxNode, Tree } from '@lezer/common';
import { isHeldSurface, surfaceHasGlobal, type CodeSurface } from '@/lib/codeSurface';
import { layerStep } from '@/lib/codeRenameChains';
import { nameShapes, type VariableSource } from '@/lib/codeNameShapes';
import { isPlaceholderEntryMember } from '@/lib/statCodePaths';
import { DELTA_MEMBERS } from '@/lib/statCodeSurface';
import { findSlotRanges } from '@/lib/statCodeTemplates';
import {
  collectArgs, declarations, declaredNames, literalText, memberKey, methodCall, nameKey, parseCode, PICK_ONE, SAME_ARRAY, textOf, type EntryRef,
} from '@/lib/codeTreeNames';

export { declarations, declaredNames, memberKey, parseCode, type EntryRef };

/** Whose code a stat box holds: an entity's own stat, or a Blueprint stat. */
export type CodeOwnerKind = 'entity' | 'blueprint';

/** Whose map an entry sits in. `owner` is the box's owner: the entity, or each owner in a Blueprint box. */
export type CodeMapOwner =
  | { route: 'world' }
  | { route: 'owner' }
  | { route: 'persona' }
  | { route: 'entity'; entity: string }
  /** One entity the code doesn't name, such as `e` in `location.present.some((e) => …)`. */
  | { route: 'unnamed' }
  | { route: 'dictionary'; dictionary: string }
  | { route: 'item'; item: string }
  /** `self` in an item, Effect or Skill script: the entry that has the script. */
  | { route: 'self' };

export type StatOwner = Exclude<CodeMapOwner, { route: 'dictionary' | 'item' | 'self' }>;
export type TraitOwner = StatOwner;
export type PlaceholderOwner = CodeMapOwner;

/** What an expression is, as far as the tree shows it. */
export type CodeValue =
  | { is: 'statMap'; owner: StatOwner }
  /** A stat entry. `owner` and `key` are null where only a run could name them. */
  | { is: 'stat'; owner: StatOwner | null; key: string | null; guess?: true }
  | { is: 'statPrevious'; stat: CodeStatValue }
  | { is: 'statDelta'; stat: CodeStatValue }
  | { is: 'deltaSource'; stat: CodeStatValue; source: string }
  | { is: 'traitMap'; owner: TraitOwner }
  | { is: 'trait'; owner: TraitOwner; key: string }
  /** A trait script's own trait, read-only. `key` is its code name where the editor knows it. */
  | { is: 'selfTrait'; key: string | null }
  /** The trait a When a Trait Switches script fires on, read-only. */
  | { is: 'switchedTrait' }
  /** A `placeholders` map or a node below it. `path` holds every key after the map, members included. */
  | { is: 'placeholders'; owner: PlaceholderOwner; path: readonly string[] }
  | { is: 'entityMap' }
  | { is: 'entity'; key: string }
  | { is: 'persona' }
  | { is: 'owner' }
  | { is: 'dictionaryMap' }
  | { is: 'dictionary'; key: string }
  /** A book's `entries`, `dictionary` its code name. */
  | { is: 'dictionaryEntryMap'; dictionary: string }
  | { is: 'dictionaryEntry'; dictionary: string; key: string }
  | { is: 'locationMap' }
  | { is: 'locationEntry'; key: string }
  | { is: 'clock'; path: 'clock' | 'clock.previous' }
  /** An array whose element shape is known. `path` is its exact dotted path where it has one, like `memories`. */
  | { is: 'array'; of: ArrayElement; path: string | null }
  /** One element of such an array. */
  | { is: 'element'; of: ArrayElement }
  /** `args.from`, `args.to` or `opening.owner`: an entity or a location that only a run names. */
  | { is: 'entityOrPlace' }
  /** An exact path the surface lists members for, like `Math` or `scene.location`. */
  | { is: 'listed'; path: string }
  | { is: 'recordMap'; of: RecordKind }
  /** One entry of such a map. `key` is null where only a run could name it. */
  | { is: 'record'; of: RecordKind; key: string | null }
  | { is: 'optionMap' };

/** The kinds of world record a script reads from a map of its own. */
export type RecordKind = 'item' | 'currency' | 'effect' | 'skill';

/** The element shapes an array can hold: a `memories` entry, an entity entry as `present` holds, an exit, or an
 *  `Object.entries(entities)` pair, whose second part is the entity. */
export type ArrayElement = 'memory' | 'entity' | 'exit' | 'genericInstance' | 'entityPair';

export type CodeStatValue = Extract<CodeValue, { is: 'stat' }>;
type ArrayValue = Extract<CodeValue, { is: 'array' }>;

/** The kinds of name a script reads from the world. */
export type ScriptNameKind =
  | 'stat' | 'trait' | 'placeholder' | 'entity' | 'dictionary' | 'dictionaryEntry' | 'location' | 'worldOption'
  | 'body' | 'equipSlot' | 'opening' | 'mediaEntry' | 'layer' | RecordKind;

/** How the code writes a name as text. */
export type TextForm = 'call' | 'assign' | 'compare';

/** How the code writes a name. */
export type ScriptNameForm = 'key' | TextForm;

/** One Script Name: its kind, key, span, form and route. */
export type ScriptName = Extract<ResolvedCodeName, { kind: ScriptNameKind | 'text' }> & { form: ScriptNameForm };

/** The name at a position, by kind, with its key and span. A quoted name's span holds its quotes. `id` says
 *  the place reads an id as well as a name. */
export type ResolvedCodeName = { key: string; from: number; to: number; form?: ScriptNameForm; id?: true } & (
  | { kind: 'global' }
  | { kind: 'member'; of: CodeValue }
  | { kind: 'stat'; owner: StatOwner }
  | { kind: 'trait'; owner: TraitOwner }
  | { kind: 'placeholder'; owner: PlaceholderOwner; path: readonly string[] }
  | { kind: 'entity' }
  | { kind: 'dictionary' }
  | { kind: 'dictionaryEntry'; dictionary: string }
  | { kind: 'location' }
  | { kind: RecordKind | 'worldOption' }
  /** Only a card reads these: scripts write a Body or Slot as text. */
  | { kind: 'body' | 'equipSlot' }
  /** `unproven`: a key under some `.layers` whose owner the code does not show. Only `names()` reports it, and it
   *  gets no mark. */
  | { kind: 'layer'; unproven?: true }
  /** A name written as text. Two kinds where the place takes either. */
  | { kind: 'text'; kinds: readonly ScriptNameKind[]; form: TextForm; of?: StatOwner }
  | { kind: 'declared'; at: number }
  | { kind: 'slot' }
);

export interface ResolverOptions {
  /** What the code can reach. */
  surface: CodeSurface;
  /** Whose code this is. Absent in a global stat's box. */
  owner?: CodeOwnerKind;
  /** The name of the stat the code belongs to: the key `self` reads. */
  selfName?: string;
  /** Treat `{{name:type=default}}` spans as slots. */
  slots?: boolean;
}

/** Identifiers holding something that came out of `stats` or `self` — the objects whose fields we can name
 *  — each mapped to the text of the declaration that bound it. */
export function statLikeNames(code: string, tree: Tree): Map<string, string> {
  const names = new Map<string, string>();
  const cursor = tree.cursor();
  do {
    if (cursor.type.name === 'VariableDeclaration' || cursor.type.name === 'ArrowFunction') {
      const text = code.slice(cursor.from, cursor.to);
      // An arrow's `entity.stats` says nothing about its parameters: the entry it takes holds that map.
      const mentions = cursor.type.name === 'ArrowFunction' ? /(?<![.\w$])(stats|self)\b/ : /\b(stats|self)\b/;
      if (!mentions.test(text)) continue;
      const inner = cursor.node.cursor();
      do {
        if (inner.type.name === 'VariableDefinition') names.set(code.slice(inner.from, inner.to), text);
      } while (inner.next() && inner.from < cursor.to);
    }
  } while (cursor.next());
  return names;
}

/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- method and syntax node names, code */
/** A location's `present`, the entity entries standing there. */
const present = (path: string | null): CodeValue => ({ is: 'array', of: 'entity', path });

/** A location's list under `key`: `present` or `exits`, at `path` when it has one. */
const locationList = (key: string, path: string | null): CodeValue | null =>
  key === 'present' ? present(path) : key === 'exits' ? { is: 'array', of: 'exit', path } : null;

/** The methods whose callback takes an element as its first parameter. */
const ELEMENT_CALLBACK = new Set([
  'every', 'filter', 'find', 'findIndex', 'findLast', 'findLastIndex', 'flatMap', 'forEach', 'map', 'some', 'sort', 'toSorted',
]);

/** What a callback binds as its first parameter, a name or an array pattern, or null for none. */
function firstParam(callback: SyntaxNode | undefined): SyntaxNode | null {
  if (callback?.name !== 'ArrowFunction' && callback?.name !== 'FunctionExpression') return null;
  const first = callback.getChild('ParamList')?.firstChild;
  const param = first?.name === '(' ? first.nextSibling : first;
  return param?.name === 'VariableDefinition' || param?.name === 'ArrayPattern' ? param : null;
}

/** Whether `definition` is the second name of an array pattern: `e` in `[name, e]` or `[, e]`. */
function isSecondOfPattern(definition: SyntaxNode): boolean {
  if (definition.parent?.name !== 'ArrayPattern') return false;
  let commas = 0;
  for (let at = definition.prevSibling; at; at = at.prevSibling) if (at.name === ',') commas += 1;
  // A rest element is an array, not the second part.
  return commas === 1 && definition.prevSibling?.name !== 'Spread';
}

const DELTA_SOURCES = new Set(DELTA_MEMBERS.map((member) => member.name));

/** The dotted path of a chain of plain names, like `scene.location`, or null for anything else. */
function dottedPath(node: SyntaxNode, code: string): string | null {
  if (node.name === 'VariableName') return code.slice(node.from, node.to);
  if (node.name !== 'MemberExpression') return null;
  const object = node.firstChild;
  const property = node.getChild('PropertyName');
  const head = object && property ? dottedPath(object, code) : null;
  return head === null || !property ? null : `${head}.${textOf(property, code)}`;
}

/** The nodes that can name something. */
const NAME_NODES = new Set(['VariableName', 'VariableDefinition', 'PropertyName', 'String', 'TemplateString']);

/** The nodes a `var` or a parameter stops at, and those a `const` or `let` stops at. */
const FUNCTION_SCOPES = new Set(['Script', 'FunctionDeclaration', 'FunctionExpression', 'ArrowFunction', 'MethodDeclaration']);
const BLOCK_SCOPES = new Set([...FUNCTION_SCOPES, 'Block', 'ForStatement', 'CatchClause', 'SwitchBody']);

/** An entity's maps of names. */
const OWNER_MAP_KEYS: ReadonlySet<string> = new Set(['stats', 'traits', 'placeholders']);

/** The world's maps of one record per name. */
const RECORD_MAPS: ReadonlyMap<string, RecordKind> = new Map([['items', 'item'], ['currencies', 'currency'], ['effects', 'effect'], ['skills', 'skill']]);
/* eslint-enable no-restricted-syntax, i18next/no-literal-string */

/** The member expression `node` sits in directly, as its key or as its object. */
export function keyOwner(node: SyntaxNode): SyntaxNode | null {
  const parent = node.parent;
  return parent?.name === 'MemberExpression' ? parent : null;
}

/** One variable of one scope. `def` is null where the code sets the name twice. `late` is the one value of a
 *  variable that starts empty. */
interface Binding { at: number; def: SyntaxNode | null; late?: SyntaxNode; from: number; to: number }

/** The scope a definition's name lives in. */
function scopeOf(definition: SyntaxNode): SyntaxNode {
  let at = definition.parent ?? definition;
  // A function's own name belongs to the scope around the function.
  if (at.name === 'FunctionDeclaration' && at.parent) at = at.parent;
  let stops = BLOCK_SCOPES;
  for (let up: SyntaxNode | null = at; up && !BLOCK_SCOPES.has(up.name); up = up.parent) {
    // eslint-disable-next-line i18next/no-literal-string -- a syntax node name, code
    if (up.getChild('var')) stops = FUNCTION_SCOPES;
  }
  while (at.parent && !stops.has(at.name) && at.name !== 'ParamList') at = at.parent;
  return at.name === 'ParamList' && at.parent ? at.parent : at;
}

/** Whether `node` sits on the left of an `=`, where a pattern sets names and declares none. */
function inAssignmentTarget(node: SyntaxNode): boolean {
  for (let at = node; at.parent && !BLOCK_SCOPES.has(at.parent.name); at = at.parent) {
    if (at.parent.name === 'AssignmentExpression') return at.from === at.parent.from;
  }
  return false;
}

/** The name node a definition or a shorthand `{a}` pattern holds, or null for any other node. */
function definitionName(node: SyntaxNode): SyntaxNode | null {
  if (node.name === 'VariableDefinition') return node;
  if (node.name !== 'PatternProperty' || node.getChild(':')) return null;
  return node.firstChild?.name === 'PropertyName' ? node.firstChild : null;
}

/** The nodes that declare or set a variable. */
/* eslint-disable no-restricted-syntax -- syntax node names, code */
const BINDING_NODES = new Set([
  'VariableDefinition', 'PatternProperty', 'AssignmentExpression', 'ForOfSpec', 'ForInSpec', 'PostfixExpression', 'UnaryExpression',
]);
/* eslint-enable no-restricted-syntax */

/** Whether a declaration gives its name no value: `let m;`, `let m = null;`. */
function startsEmpty(definition: SyntaxNode, code: string): boolean {
  if (definition.parent?.name !== 'VariableDeclaration') return false;
  const equals = definition.nextSibling;
  if (equals?.name !== 'Equals') return true;
  const value = equals.nextSibling;
  return !!value && ['null', 'undefined'].includes(code.slice(value.from, value.to));
}

/** The value a plain `=` gives the name at `target`, or null for any other write. */
function writtenValue(target: SyntaxNode): SyntaxNode | null {
  const write = target.parent;
  const plain = write?.name === 'AssignmentExpression' && write.from === target.from && target.nextSibling?.name === 'Equals';
  return plain ? write.lastChild : null;
}

/** Every variable of the code, by name. */
function variableBindings(code: string, tree: Tree): Map<string, Binding[]> {
  const bindings = new Map<string, Binding[]>();
  const writes: SyntaxNode[] = [];
  const cursor = tree.cursor();
  do {
    if (!BINDING_NODES.has(cursor.type.name)) continue;
    const { node } = cursor;
    const name = definitionName(node);
    if (name) {
      if (inAssignmentTarget(name)) {
        writes.push(name);
        continue;
      }
      const scope = scopeOf(name);
      const found = bindings.get(textOf(name, code)) ?? [];
      const again = found.find((each) => each.from === scope.from && each.to === scope.to);
      if (again) again.def = null;
      else bindings.set(textOf(name, code), [...found, { at: name.from, def: name, from: scope.from, to: scope.to }]);
    } else if (node.name !== 'PatternProperty') {
      /* eslint-disable i18next/no-literal-string -- syntax node names and operators, code */
      const operator = node.getChild('ArithOp');
      if (node.name.endsWith('aryExpression') || node.name === 'PostfixExpression') {
        if (!operator || !['++', '--'].includes(textOf(operator, code))) continue;
      }
      /* eslint-enable i18next/no-literal-string */
      const target = node.name.startsWith('For') ? node.firstChild?.nextSibling
        : node.name === 'UnaryExpression' ? node.lastChild : node.firstChild;
      if (target?.name === 'VariableName') writes.push(target);
    }
  } while (cursor.next());
  const sets = new Map<Binding, SyntaxNode[]>();
  for (const write of writes) {
    const binding = innermost(bindings.get(textOf(write, code)), write.from);
    if (binding) sets.set(binding, [...(sets.get(binding) ?? []), write]);
  }
  for (const [binding, targets] of sets) {
    const value = targets.length === 1 && binding.def && startsEmpty(binding.def, code) ? writtenValue(targets[0]) : null;
    if (value) binding.late = value;
    else binding.def = null;
  }
  return bindings;
}

/** The binding of the smallest scope around `pos`. */
const innermost = (bindings: readonly Binding[] | undefined, pos: number): Binding | undefined =>
  bindings?.filter((each) => each.from <= pos && pos <= each.to).sort((a, b) => (a.to - a.from) - (b.to - b.from))[0];

/** One reading of `code`. */
export function codeResolver(code: string, options: ResolverOptions, { tree = parseCode(code) }: { tree?: Tree } = {}) {
  const { surface } = options;
  const has = (name: string) => surface.statMaps && surfaceHasGlobal(surface, name);
  let declared: Map<string, number> | undefined;
  const declaredAt = () => (declared ??= declarations(code, tree));
  let statLike: Map<string, string> | undefined;
  const isStatLike = (name: string) => (statLike ??= statLikeNames(code, tree)).has(name);
  const selfOwner: StatOwner = options.owner ? { route: 'owner' } : { route: 'world' };

  let bindings: Map<string, Binding[]> | undefined;
  const bindingAt = (name: string, pos: number) => innermost((bindings ??= variableBindings(code, tree)).get(name), pos);

  /** What the sandbox keys by a bare name: one of its maps, or a listed built-in. */
  function globalValue(name: string): CodeValue | null {
    if (has(name)) {
      const record = RECORD_MAPS.get(name);
      if (record) return { is: 'recordMap', of: record };
      switch (name) {
        case 'stats': return { is: 'statMap', owner: { route: 'world' } };
        // A world script's `self` is an empty object, so it has no fields to name.
        case 'self':
          if (surface.selfIs === 'empty') return null;
          return surface.selfIs === 'trait'
            ? { is: 'selfTrait', key: options.selfName ?? null }
            : { is: 'stat', owner: selfOwner, key: options.selfName ?? null };
        case 'placeholders': return { is: 'placeholders', owner: { route: 'world' }, path: [] };
        case 'traits': return { is: 'traitMap', owner: { route: 'world' } };
        case 'entities': return { is: 'entityMap' };
        case 'persona': return { is: 'persona' };
        case 'owner': return { is: 'owner' };
        case 'dictionaries': return { is: 'dictionaryMap' };
        case 'locations': return { is: 'locationMap' };
        case 'options': return { is: 'optionMap' };
        case 'clock': return { is: 'clock', path: 'clock' };
        case 'trait': return { is: 'switchedTrait' };
        case 'memories': return { is: 'array', of: 'memory', path: 'memories' };
      }
    }
    return surface.members.has(name) ? { is: 'listed', path: name } : null;
  }

  // The definitions being read, so `const a = a` ends.
  const reading = new Set<number>();
  const values = new Map<number, CodeValue | null>();
  function variableValue(binding: Binding): CodeValue | null {
    const known = values.get(binding.at);
    if (known !== undefined) return known;
    const value = readVariable(binding);
    values.set(binding.at, value);
    return value;
  }

  /** What a variable holds, where the tree proves it: its one value, or one element of a known array. */
  function readVariable(binding: Binding): CodeValue | null {
    const source = sourceOf(binding);
    if (!source || reading.has(binding.at)) return null;
    reading.add(binding.at);
    try {
      if (!source.element) return valueOf(source.node);
      const array = arrayOf(source.node);
      if (source.second) return array?.of === 'entityPair' ? { is: 'element', of: 'entity' } : null;
      return array && { is: 'element', of: array.of };
    } finally {
      reading.delete(binding.at);
    }
  }

  /** The expression a variable takes its value from. */
  function sourceOf({ def: name, late }: Binding): VariableSource | null {
    if (late) return { node: late, element: false };
    const second = !!name && isSecondOfPattern(name);
    // A pattern's second name takes its value from the element the whole pattern takes.
    const def = second ? name?.parent : name;
    const parent = def?.parent;
    if (!def || !parent) return null;
    /* eslint-disable i18next/no-literal-string -- syntax node names, code */
    if (parent.name === 'VariableDeclaration') {
      if (second) return null;
      const equals = def.nextSibling;
      return equals?.name === 'Equals' && equals.nextSibling ? { node: equals.nextSibling, element: false } : null;
    }
    let iterated: SyntaxNode | null | undefined;
    if (parent.name === 'ForOfSpec') {
      iterated = parent.getChild('of')?.nextSibling;
    } else if (parent.name === 'ParamList') {
      const args = parent.parent?.parent;
      const call = args?.name === 'ArgList' && args.parent ? methodCall(args.parent, code) : null;
      if (args && call && ELEMENT_CALLBACK.has(call.method) && firstParam(collectArgs(args)[0])?.from === def.from) iterated = call.object;
    }
    /* eslint-enable i18next/no-literal-string */
    return iterated && iterated.name !== ')' ? { node: iterated, element: true, ...(second && { second }) } : null;
  }

  /** What a bare name is at `pos`. A variable hides a global of its name. Proof wins over the stat guess. */
  function rootValue(name: string, pos: number): CodeValue | null {
    const variable = bindingAt(name, pos);
    const known = variable ? variableValue(variable) : globalValue(name);
    if (known) return known;
    // A global the code declares again is the author's own. So is a world script's `self`, which names no field.
    if (has(name)) return null;
    return (has('stats') || has('self')) && isStatLike(name) ? { is: 'stat', owner: null, key: null, guess: true } : null;
  }

  /** What `base` holds under `key`. A null key is one only a run could name; only a stat map resolves it. */
  function stepValue(base: CodeValue, key: string | null): CodeValue | null {
    if (base.is === 'statMap') return { is: 'stat', owner: base.owner, key };
    if (base.is === 'recordMap') return { is: 'record', of: base.of, key };
    // `entities[x]` is an entity too, and `locations[x]` a location, whose name only a run knows.
    if (key === null) {
      if (base.is === 'locationMap') return { is: 'listed', path: 'location' };
      return base.is === 'entityMap' ? { is: 'element', of: 'entity' } : null;
    }
    switch (base.is) {
      case 'stat':
        return key === 'previous' ? { is: 'statPrevious', stat: base } : key === 'delta' ? { is: 'statDelta', stat: base } : null;
      case 'statDelta': return DELTA_SOURCES.has(key) ? { is: 'deltaSource', stat: base.stat, source: key } : null;
      case 'traitMap': return { is: 'trait', owner: base.owner, key };
      case 'placeholders': return { ...base, path: [...base.path, key] };
      case 'entityMap': return { is: 'entity', key };
      case 'dictionaryMap': return { is: 'dictionary', key };
      case 'locationMap': return { is: 'locationEntry', key };
      case 'locationEntry': return locationList(key, null);
      case 'listed': return listedStep(base.path, key);
      case 'entityOrPlace': return OWNER_MAP_KEYS.has(key) ? ownerMap({ route: 'unnamed' }, key) : null;
      case 'entity': return ownerMap({ route: 'entity', entity: base.key }, key);
      case 'element': return base.of === 'entity' && OWNER_MAP_KEYS.has(key) ? ownerMap({ route: 'unnamed' }, key) : null;
      case 'persona': return ownerMap({ route: 'persona' }, key);
      case 'owner': return ownerMap({ route: 'owner' }, key);
      case 'dictionary':
        if (key === 'entries') return { is: 'dictionaryEntryMap', dictionary: base.key };
        return key === 'placeholders' ? { is: 'placeholders', owner: { route: 'dictionary', dictionary: base.key }, path: [] } : null;
      case 'dictionaryEntryMap': return { is: 'dictionaryEntry', dictionary: base.dictionary, key };
      case 'clock': return base.path === 'clock' && key === 'previous' ? { is: 'clock', path: 'clock.previous' } : null;
      case 'record':
        return base.of === 'item' && base.key !== null && key === 'placeholders'
          ? { is: 'placeholders', owner: { route: 'item', item: base.key }, path: [] } : null;
      default: return null;
    }
  }

  /* eslint-disable i18next/no-literal-string -- script paths and member names, code */
  /** What a listed path holds under `key`. A World Tool's `args` are its own, so they hold nothing known. */
  function listedStep(path: string, key: string): CodeValue | null {
    if (path === 'location') return locationList(key, `location.${key}`);
    if (path === 'opening') return key === 'owner' ? { is: 'entityOrPlace' } : null;
    if (path !== 'args' || surface.kind === 'worldTool' || surface.kind === 'tool') return null;
    if (key === 'targets') return { is: 'array', of: 'entity', path: 'args.targets' };
    return key === 'from' || key === 'to' ? { is: 'entityOrPlace' } : null;
  }
  /* eslint-enable i18next/no-literal-string */

  /** An owner entry's own `stats`, `traits` or `placeholders`. */
  function ownerMap(owner: StatOwner, key: string): CodeValue | null {
    if (key === 'stats') return { is: 'statMap', owner };
    if (key === 'traits') return { is: 'traitMap', owner };
    if (key === 'placeholders') return { is: 'placeholders', owner, path: [] };
    if (key === 'instances') return { is: 'array', of: 'genericInstance', path: null };
    return null;
  }

  /** The map `Object.<method>(…)` reads, or null for any other call. */
  function objectCallMap(call: SyntaxNode, method: 'values' | 'entries'): CodeValue | null {
    const callee = call.firstChild;
    if (call.name !== 'CallExpression' || callee?.name !== 'MemberExpression' || dottedPath(callee, code) !== `Object.${method}`) return null;
    // eslint-disable-next-line i18next/no-literal-string -- a syntax node name, code
    const args = call.getChild('ArgList');
    const inner = args ? collectArgs(args) : [];
    return inner.length === 1 ? valueOf(inner[0]) : null;
  }

  /** `Object.values(<stat map>)`'s map, or null for any other call. */
  function valuesOfStatMap(call: SyntaxNode): Extract<CodeValue, { is: 'statMap' }> | null {
    const map = objectCallMap(call, 'values');
    return map?.is === 'statMap' ? map : null;
  }

  /** `Object.values(entities)` or `Object.entries(entities)`, or null for any other call. */
  function entityList(call: SyntaxNode): ArrayValue | null {
    if (objectCallMap(call, 'values')?.is === 'entityMap') return { is: 'array', of: 'entity', path: null };
    return objectCallMap(call, 'entries')?.is === 'entityMap' ? { is: 'array', of: 'entityPair', path: null } : null;
  }

  /** What an expression is, or null where the tree can't show it. */
  function valueOf(node: SyntaxNode): CodeValue | null {
    if (node.name === 'VariableName') return rootValue(code.slice(node.from, node.to), node.from);
    if (node.name === 'ParenthesizedExpression') return node.firstChild?.nextSibling ? valueOf(node.firstChild.nextSibling) : null;
    if (node.name === 'CallExpression') {
      const call = methodCall(node, code);
      if (!call) return null;
      const entities = entityList(node);
      if (entities) return entities;
      if (SAME_ARRAY.has(call.method)) {
        const array = arrayOf(call.object);
        return array && { ...array, path: null };
      }
      if (!PICK_ONE.has(call.method)) return null;
      // `Object.values(stats).find(…)` picks one stat.
      const map = valuesOfStatMap(call.object);
      if (map) return { is: 'stat', owner: map.owner, key: null };
      const array = arrayOf(call.object);
      return array && { is: 'element', of: array.of };
    }
    if (node.name !== 'MemberExpression') return null;
    const object = node.firstChild;
    const key = nameKey(node, code);
    // eslint-disable-next-line i18next/no-literal-string -- a syntax node name, code
    const bracket = !node.getChild('PropertyName');
    const iterated = bracket && object ? valuesOfStatMap(object) : null;
    if (iterated) return { is: 'stat', owner: iterated.owner, key: null };
    // The entity of an `Object.entries(entities)` pair: `pair[1]`.
    // eslint-disable-next-line i18next/no-literal-string -- a syntax node name, code
    const number = object && node.getChild('[') ? node.getChild('Number') : null;
    if (object && number && code.slice(number.from, number.to) === '1') {
      const pair = valueOf(object);
      if (pair?.is === 'element' && pair.of === 'entityPair') return { is: 'element', of: 'entity' };
    }
    // An index picks one element: `memories[0]`, `memories[i]`.
    const array = node.getChild('[') && object ? arrayOf(object) : null;
    if (array && (key === null || /^\d+$/.test(key.name))) return { is: 'element', of: array.of };
    // An item, Effect or Skill script's `self` names no field but its entry's own placeholders.
    if (object && key?.name === 'placeholders' && isHeldSelf(object)) return { is: 'placeholders', owner: { route: 'self' }, path: [] };
    const base = object ? valueOf(object) : null;
    const stepped = base && stepValue(base, key?.name ?? null);
    if (stepped) return stepped;
    // A text key that is no list member reads a memory by its name: `memories["Nursery"]`.
    if (array?.of === 'memory' && bracket && key) return { is: 'element', of: 'memory' };
    const path = dottedPath(node, code);
    return path !== null && surface.members.has(path) ? { is: 'listed', path } : null;
  }

  /** Whether `node` reads a held script's `self`, directly or through a variable set once. */
  function isHeldSelf(node: SyntaxNode, seen = new Set<number>()): boolean {
    if (!isHeldSurface(surface.kind) || node.name !== 'VariableName') return false;
    const text = code.slice(node.from, node.to);
    const binding = bindingAt(text, node.from);
    if (!binding?.def) return text === 'self' && !declaredAt().has('self');
    const source = sourceOf(binding);
    return !seen.has(binding.at) && !!source && !source.element && isHeldSelf(source.node, seen.add(binding.at));
  }

  /** The array an expression is, or null where it is no array of known elements. */
  function arrayOf(node: SyntaxNode): ArrayValue | null {
    const value = valueOf(node);
    return value?.is === 'array' ? value : null;
  }

  /** What the object before the member access's `.`, `?.` or `[` at `at` is. */
  function valueBefore(at: number): CodeValue | null {
    const token = tree.resolveInner(at, 1);
    if (!['.', '?.', '['].includes(token.name) || token.parent?.name !== 'MemberExpression') return null;
    const object = token.parent.firstChild;
    return object && object.from < token.from ? valueOf(object) : null;
  }

  const { shapeOf, slotOf } = nameShapes({
    code, surface, valueOf,
    variableSource: (name, pos) => {
      const binding = bindingAt(name, pos);
      return binding && sourceOf(binding);
    },
  });

  /** The `layers` of an owner: its keys are Layer names. */
  function isLayers(node: SyntaxNode): boolean {
    const shape = shapeOf(node);
    return !!shape && 'entry' in shape && shape.entry.includes('layers');
  }

  /** Whether `member` is the entity a `.diary(…)` call writes to, which takes an id too. */
  function beforeDiary(member: SyntaxNode): boolean {
    const call = member.parent;
    // eslint-disable-next-line i18next/no-literal-string -- a syntax node name, code
    const property = call?.name === 'MemberExpression' && call.firstChild?.from === member.from ? call.getChild('PropertyName') : null;
    return !!property && textOf(property, code) === 'diary';
  }

  /** What one member step names, from what its object is. */
  function stepName(member: SyntaxNode, ref: EntryRef): ResolvedCodeName | null {
    const object = member.firstChild;
    const base = object ? valueOf(object) : null;
    const span = { key: ref.name, from: ref.from, to: ref.to };
    // eslint-disable-next-line i18next/no-literal-string -- a name form id
    const written = { ...span, form: 'key' as const };
    if (object && isLayers(object)) return { ...written, kind: 'layer' };
    if (!base) {
      const path = object ? dottedPath(object, code) : null;
      return path !== null && surface.members.has(path) ? { ...span, kind: 'member', of: { is: 'listed', path } } : null;
    }
    switch (base.is) {
      case 'statMap': return { ...written, kind: 'stat', owner: base.owner };
      case 'traitMap': return { ...written, kind: 'trait', owner: base.owner };
      case 'entityMap': return { ...written, kind: 'entity', ...(beforeDiary(member) && { id: true as const }) };
      case 'dictionaryMap': return { ...written, kind: 'dictionary' };
      case 'dictionaryEntryMap': return { ...written, kind: 'dictionaryEntry', dictionary: base.dictionary };
      case 'locationMap': return { ...written, kind: 'location' };
      case 'recordMap': return { ...written, kind: base.of };
      case 'optionMap': return { ...written, kind: 'worldOption' };
      case 'placeholders':
        // Below the first key a member wins over a child of the same name, and nothing hangs off a member.
        if (base.path.slice(1).some(isPlaceholderEntryMember)) return null;
        if (base.path.length > 0 && isPlaceholderEntryMember(ref.name)) return { ...span, kind: 'member', of: base };
        return { ...written, kind: 'placeholder', owner: base.owner, path: [...base.path, ref.name] };
      // Neither kind alone, so no card can say what the member is.
      case 'entityOrPlace': return null;
      default: return { ...span, kind: 'member', of: base };
    }
  }

  /** The name at `pos`, or null where nothing the code reaches is named there. */
  function nameAt(pos: number): ResolvedCodeName | null {
    if (options.slots) {
      const slot = findSlotRanges(code).find((range) => pos >= range.from && pos <= range.to);
      if (slot) return { kind: 'slot', key: slot.name, from: slot.from, to: slot.to };
    }
    const after = tree.resolveInner(pos, 1);
    const node = NAME_NODES.has(after.name) ? after : tree.resolveInner(pos, -1);
    if (!NAME_NODES.has(node.name)) return null;
    const text = code.slice(node.from, node.to);
    switch (node.name) {
      case 'VariableDefinition': {
        const at = declaredAt().get(text);
        return at === undefined ? null : { kind: 'declared', key: text, from: node.from, to: node.to, at };
      }
      case 'VariableName': {
        const known = surface.globals.some((entry) => entry.name === text) || surface.builtins.some((entry) => entry.name === text);
        // A global keeps its meaning outside the scope of a variable that takes its name.
        const at = bindingAt(text, node.from)?.at ?? (known ? undefined : declaredAt().get(text));
        if (at !== undefined) return { kind: 'declared', key: text, from: node.from, to: node.to, at };
        return known ? { kind: 'global', key: text, from: node.from, to: node.to } : null;
      }
      case 'PropertyName': {
        // `const {min} = self` declares `min` by its property name.
        const at = node.parent?.name === 'PatternProperty' ? declaredAt().get(text) : undefined;
        if (at !== undefined) return { kind: 'declared', key: text, from: node.from, to: node.to, at };
        const member = node.parent;
        const ref = member?.name === 'MemberExpression' ? nameKey(member, code) : null;
        return member && ref ? stepName(member, ref) : null;
      }
      default: {
        // A string names something as a bracket key, or where its place takes a name.
        const member = keyOwner(node);
        const ref = member ? nameKey(member, code) : null;
        return member && ref ? stepName(member, ref) : textName(node);
      }
    }
  }

  /** The name a literal outside a bracket key holds, or null where only a run could know it. */
  function textName(node: SyntaxNode): Extract<ResolvedCodeName, { kind: 'text' }> | null {
    const slot = slotOf(node);
    const key = slot && literalText(node, code);
    return slot && key !== null ? { kind: 'text', ...slot, key, from: node.from, to: node.to } : null;
  }

  /** What the key of a member expression names, or null where it names nothing. */
  function memberName(node: SyntaxNode): ResolvedCodeName | null {
    const ref = nameKey(node, code);
    // The object of a member is no key of it.
    return ref && node.firstChild && ref.from > node.firstChild.from ? stepName(node, ref) : null;
  }

  /** Every Script Name in the code, in code order. */
  function names(): ScriptName[] {
    const found: ScriptName[] = [];
    const cursor = tree.cursor();
    do {
      const { node } = cursor;
      if (node.name === 'String' || node.name === 'TemplateString') {
        const written = textName(node);
        if (written) found.push(written);
      }
      if (node.name !== 'MemberExpression') continue;
      const name = memberName(node);
      if (name?.form === 'key' && name.kind !== 'global' && name.kind !== 'member' && name.kind !== 'declared' && name.kind !== 'slot') {
        found.push({ ...name, form: name.form });
      } else if (layerStep(node, code)) {
        const ref = nameKey(node, code);
        // The object of a member is no key of it.
        if (ref && ref.from > node.firstChild!.from) found.push({ kind: 'layer', unproven: true, form: 'key', key: ref.name, from: ref.from, to: ref.to });
      }
    } while (cursor.next());
    return found.sort((a, b) => a.from - b.from);
  }

  return { tree, valueOf, valueBefore, nameAt, names, memberName, textName, slotAt: slotOf, isLayers };
}

/** The name at `pos` in `code`, or null where nothing the code reaches is named there. */
export const resolveCodeName = (code: string, pos: number, options: ResolverOptions): ResolvedCodeName | null =>
  codeResolver(code, options).nameAt(pos);

/** Every Script Name in `code`. */
export const codeNames = (code: string, options: ResolverOptions): ScriptName[] => codeResolver(code, options).names();
