/**
 * Which kind of name a string literal holds, from the call, assignment or comparison around it. Only what the
 * tree proves counts: a guess gives no kind.
 */

import type { SyntaxNode } from '@lezer/common';
import { surfaceHasGlobal, type CodeSurface } from '@/lib/codeSurface';
import { collectArgs, methodCall, nameKey, PICK_ONE, SAME_ARRAY, textOf } from '@/lib/codeTreeNames';
import type { CodeValue, ScriptNameKind, StatOwner, TextForm } from '@/lib/statCodeResolver';

/** What the module says about a literal: the form and the kinds it can name. */
export interface TextSlot {
  form: TextForm;
  kinds: readonly ScriptNameKind[];
  /** The place reads an id as well as a name. */
  id?: true;
  /** Whose list compared text reads, for a stat's name and only where the code shows it. */
  of?: StatOwner;
}

/** Where a variable's value comes from: its one value, or one element of an iterated list. `second` takes the
 *  element's second part, as `[, e]` does. */
export interface VariableSource { node: SyntaxNode; element: boolean; second?: boolean }

export interface ShapeDeps {
  code: string;
  surface: CodeSurface;
  valueOf: (node: SyntaxNode) => CodeValue | null;
  /** Undefined where no variable holds the name; null where the tree can't show what it holds. */
  variableSource: (name: string, pos: number) => VariableSource | null | undefined;
}

/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- script member, method and syntax node names, code */
/** The kinds of entry a script holds. `NAMED` lists the ones with a `name`. */
type Sort =
  | 'stat' | 'trait' | 'placeholder' | 'entity' | 'dictionary' | 'dictionaryEntry' | 'location' | 'item' | 'currency' | 'effect'
  | 'skill' | 'body' | 'equipSlot' | 'opening' | 'instance' | 'genericInstance' | 'args' | 'purchase' | 'layers' | 'layer' | 'world';

export type Shape =
  | { entry: readonly Sort[]; of?: StatOwner }
  | { list: Shape }
  | { map: ScriptNameKind; of?: StatOwner }
  | { text: readonly ScriptNameKind[]; of?: StatOwner };

const NAMED: ReadonlySet<Sort> = new Set<Sort>([
  'stat', 'trait', 'placeholder', 'entity', 'dictionary', 'dictionaryEntry', 'location', 'item', 'currency', 'effect', 'skill', 'body', 'equipSlot', 'opening',
]);
const isNamed = (sort: Sort): sort is Sort & ScriptNameKind => NAMED.has(sort);

const one = (...entry: Sort[]): Shape => ({ entry });
const list = (sort: Sort): Shape => ({ list: one(sort) });
const text = (...kinds: ScriptNameKind[]): Shape => ({ text: kinds });
const PLACE = text('location');
const PLACES: Shape = { list: PLACE };
const MEDIA = text('mediaEntry');
const EITHER = one('entity', 'location');

/** The members that lead to another entry or to a name, beyond what `valueOf` already shows. */
const MEMBERS: Partial<Record<Sort, Readonly<Record<string, Shape>>>> = {
  entity: {
    location: PLACE, knownInPlaces: PLACES, body: one('body'), items: list('instance'), instances: list('genericInstance'),
    effects: list('effect'), skills: list('skill'), layers: one('layers'), image: MEDIA, sound: MEDIA,
  },
  genericInstance: { location: PLACE, layers: one('layers'), image: MEDIA, sound: MEDIA },
  location: { parent: PLACE, children: PLACES, items: list('instance'), layers: one('layers'), image: MEDIA, ambience: MEDIA },
  item: { instances: list('instance') },
  instance: { item: text('item'), owner: text('entity'), location: PLACE, slot: text('equipSlot'), layers: one('layers'), image: MEDIA },
  trait: { owner: text('entity') },
  opening: { owner: EITHER },
  body: { slots: list('equipSlot') },
  equipSlot: { items: list('instance') },
  args: { from: EITHER, to: EITHER, target: one('instance'), targets: list('entity'), purchase: one('purchase') },
  purchase: { currency: text('currency') },
  layer: { variant: MEDIA },
  world: { music: MEDIA },
};

/** The methods that take a name, the argument positions that do, and the entry they are called on. */
const CALLS: Readonly<Record<string, { on: Sort; at: readonly number[]; kinds: readonly ScriptNameKind[]; id?: true }>> = {
  give: { on: 'item', at: [0], kinds: ['entity', 'location'] },
  moveTo: { on: 'instance', at: [0], kinds: ['entity', 'location'] },
  equip: { on: 'instance', at: [0], kinds: ['equipSlot'], id: true },
  apply: { on: 'effect', at: [0], kinds: ['entity'] },
  remove: { on: 'effect', at: [0], kinds: ['entity'] },
  balance: { on: 'currency', at: [0], kinds: ['entity'] },
  pay: { on: 'currency', at: [0, 1], kinds: ['entity'] },
};

const EQUALITY = new Set(['==', '===', '!=', '!==']);
const ASSIGNS = new Set(['=', '??=', '||=']);

export function nameShapes({ code, surface, valueOf, variableSource }: ShapeDeps) {
  const reading = new Set<number>();

  /** The shape `valueOf`'s answer stands for. A guessed stat proves nothing. */
  function fromValue(value: CodeValue | null): Shape | null {
    switch (value?.is) {
      case 'statMap': return { map: 'stat', of: value.owner };
      case 'stat': return value.guess ? null : { entry: ['stat'], ...(value.owner && { of: value.owner }) };
      // A turn-start copy is in no list.
      case 'statPrevious': return value.stat.guess ? null : one('stat');
      case 'traitMap': return { map: 'trait' };
      case 'trait': case 'selfTrait': case 'switchedTrait': return one('trait');
      case 'placeholders': return value.path.length > 0 ? one('placeholder') : { map: 'placeholder' };
      case 'entityMap': return { map: 'entity' };
      case 'entity': case 'persona': case 'owner': return one('entity');
      case 'dictionaryMap': return { map: 'dictionary' };
      case 'dictionary': return one('dictionary');
      case 'dictionaryEntryMap': return { map: 'dictionaryEntry' };
      case 'dictionaryEntry': return one('dictionaryEntry');
      case 'locationMap': return { map: 'location' };
      case 'locationEntry': return one('location');
      case 'recordMap': return { map: value.of };
      case 'record': return one(value.of);
      case 'optionMap': return { map: 'worldOption' };
      case 'array': case 'element': {
        const sort = value.of === 'entity' ? 'entity' : value.of === 'exit' ? 'location' : value.of === 'genericInstance' ? 'genericInstance' : null;
        return sort && (value.is === 'array' ? list(sort) : one(sort));
      }
      case 'listed':
        switch (value.path) {
          case 'location': return one('location');
          case 'world': return one('world');
          case 'opening': return one('opening');
          case 'instance': return one('instance');
          case 'args': return surface.kind === 'worldTool' || surface.kind === 'tool' ? null : one('args');
          default: return null;
        }
      default: return null;
    }
  }

  function memberShape(sorts: readonly Sort[], key: string): Shape | null {
    if (sorts.includes('layers')) return one('layer');
    if (key === 'name') {
      const named = sorts.filter(isNamed);
      return named.length ? { text: named } : null;
    }
    for (const sort of sorts) {
      const members = MEMBERS[sort];
      if (members && Object.hasOwn(members, key)) return members[key];
    }
    return null;
  }

  const sortsOf = (shape: Shape | null): readonly Sort[] => (shape && 'entry' in shape ? shape.entry : []);

  /** The shape of an expression, or null where the tree doesn't prove one. */
  function shapeOf(node: SyntaxNode): Shape | null {
    if (node.name === 'VariableName') {
      const name = textOf(node, code);
      const source = variableSource(name, node.from);
      if (source !== undefined) {
        if (!source || reading.has(source.node.from)) return null;
        // Only the value walk knows the second part of an element.
        if (source.second) return fromValue(valueOf(node));
        reading.add(source.node.from);
        try {
          const shape = shapeOf(source.node);
          if (!source.element) return shape;
          return shape && 'list' in shape ? shape.list : null;
        } finally {
          reading.delete(source.node.from);
        }
      }
      if (name === 'self' && (surface.kind === 'item' || surface.kind === 'effect' || surface.kind === 'skill')) return one(surface.kind);
      // `self` is its own entry, read from no list.
      if (name === 'self') return one(...sortsOf(fromValue(valueOf(node))));
      return fromValue(valueOf(node));
    }
    if (node.name === 'ParenthesizedExpression') return node.firstChild?.nextSibling ? shapeOf(node.firstChild.nextSibling) : null;
    if (node.name === 'CallExpression') {
      const call = methodCall(node, code);
      if (call) {
        // `Object.values(<map>)` is a list of the map's entries.
        if (call.method === 'values' && textOf(call.object, code) === 'Object') {
          const args = node.getChild('ArgList');
          const map = args ? collectArgs(args)[0] : undefined;
          const shape = map ? shapeOf(map) : null;
          if (!shape || !('map' in shape) || shape.map === 'worldOption') return null;
          return { list: { entry: [shape.map as Sort], of: shape.of } };
        }
        const base = shapeOf(call.object);
        if (base && 'list' in base) {
          if (SAME_ARRAY.has(call.method)) return base;
          if (PICK_ONE.has(call.method)) return base.list;
        }
      }
      return fromValue(valueOf(node));
    }
    if (node.name !== 'MemberExpression') return null;
    const object = node.firstChild;
    const base = object ? shapeOf(object) : null;
    const ref = nameKey(node, code);
    if (base && 'list' in base && node.getChild('[') && (!ref || /^\d+$/.test(ref.name))) return base.list;
    const member = base && 'entry' in base && ref ? memberShape(base.entry, ref.name) : null;
    if (member && 'text' in member && base && 'entry' in base && base.of) return { ...member, of: base.of };
    return member ?? fromValue(valueOf(node));
  }

  const comparedText = (node: SyntaxNode | null | undefined): TextSlot | null => {
    const shape = node ? shapeOf(node) : null;
    return shape && 'text' in shape ? { form: 'compare', kinds: shape.text, ...(shape.of && { of: shape.of }) } : null;
  };

  const holds = (node: SyntaxNode, sort: Sort): boolean => {
    const shape = shapeOf(node);
    return !!shape && 'entry' in shape && shape.entry.includes(sort);
  };

  /** A sandbox global the code doesn't declare again. */
  const isGlobal = (node: SyntaxNode, name: string): boolean =>
    node.name === 'VariableName' && textOf(node, code) === name && variableSource(name, node.from) === undefined;

  function argumentSlot(literal: SyntaxNode, args: SyntaxNode): TextSlot | null {
    const call = args.parent ? methodCall(args.parent, code) : null;
    if (!call) return null;
    const index = collectArgs(args).findIndex((arg) => arg.from === literal.from);
    const { object, method } = call;
    if (method === 'move') {
      const value = valueOf(object);
      const player = value?.is === 'listed' && value.path === 'location';
      if (index !== 0 || !(player || holds(object, 'entity'))) return null;
      return { form: 'call', kinds: ['location'], id: true };
    }
    if (method === 'show') {
      return index === 0 && isGlobal(object, 'player') && surfaceHasGlobal(surface, 'player')
        ? { form: 'call', kinds: ['mediaEntry'] } : null;
    }
    if (!Object.hasOwn(CALLS, method)) return null;
    const rule = CALLS[method];
    return rule.at.includes(index) && holds(object, rule.on) ? { form: 'call', kinds: rule.kinds, ...(rule.id && { id: rule.id }) } : null;
  }

  /** `effects.<name>.apply(to, { from: "…" })`. */
  function sourceSlot(literal: SyntaxNode, property: SyntaxNode): TextSlot | null {
    const key = property.firstChild;
    const options = property.parent;
    const args = options?.parent;
    if (!key || !options || args?.name !== 'ArgList' || !args.parent || textOf(key, code) !== 'from') return null;
    const call = methodCall(args.parent, code);
    if (call?.method !== 'apply' || collectArgs(args)[1]?.from !== options.from || literal.from !== property.lastChild?.from) return null;
    return holds(call.object, 'effect') ? { form: 'call', kinds: ['entity'] } : null;
  }

  function assignedSlot(literal: SyntaxNode, assignment: SyntaxNode): TextSlot | null {
    const left = assignment.firstChild;
    const operator = left?.nextSibling;
    if (left?.name !== 'MemberExpression' || !operator || !ASSIGNS.has(textOf(operator, code)) || assignment.lastChild?.from !== literal.from) return null;
    const ref = nameKey(left, code);
    const shape = shapeOf(left);
    if (ref?.name === 'body' && shape && 'entry' in shape && shape.entry.includes('body')) return { form: 'assign', kinds: ['body'] };
    return shape && 'text' in shape && shape.text.includes('mediaEntry') ? { form: 'assign', kinds: ['mediaEntry'] } : null;
  }

  function comparedSlot(literal: SyntaxNode, comparison: SyntaxNode): TextSlot | null {
    const left = comparison.firstChild;
    const operator = left?.nextSibling;
    const right = comparison.lastChild;
    if (!left || !operator || !right) return null;
    const onLeft = left.from === literal.from;
    if (operator.name === 'in') {
      const map = onLeft ? shapeOf(right) : null;
      if (map && 'entry' in map && map.entry.includes('layers')) return { form: 'compare', kinds: ['layer'] };
      return map && 'map' in map ? { form: 'compare', kinds: [map.map], ...(map.of && { of: map.of }) } : null;
    }
    if (operator.name !== 'CompareOp' || !EQUALITY.has(textOf(operator, code))) return null;
    return comparedText(onLeft ? right : left);
  }

  function caseSlot(label: SyntaxNode): TextSlot | null {
    const statement = label.parent?.parent;
    const subject = statement?.name === 'SwitchStatement' ? statement.getChild('ParenthesizedExpression')?.firstChild?.nextSibling : null;
    return comparedText(subject);
  }

  /** What a string or plain template literal names, or null where its place names nothing certain. */
  function slotOf(literal: SyntaxNode): TextSlot | null {
    if (literal.name !== 'String' && !(literal.name === 'TemplateString' && !literal.getChild('Interpolation'))) return null;
    const parent = literal.parent;
    switch (parent?.name) {
      case 'ArgList': return argumentSlot(literal, parent);
      case 'Property': return sourceSlot(literal, parent);
      case 'AssignmentExpression': return assignedSlot(literal, parent);
      case 'BinaryExpression': return comparedSlot(literal, parent);
      case 'CaseLabel': return caseSlot(parent);
      default: return null;
    }
  }

  return { shapeOf, slotOf };
}
/* eslint-enable no-restricted-syntax, i18next/no-literal-string */
