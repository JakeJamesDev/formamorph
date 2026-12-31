/** Names read straight off a script's syntax tree, apart from the resolver so a reader of them loads no surface. */

import { javascriptLanguage } from '@codemirror/lang-javascript';
import type { SyntaxNode, Tree } from '@lezer/common';

/* eslint-disable no-restricted-syntax, i18next/no-literal-string -- method and syntax node names, code */
/** The methods that hand back one element of an array. `filter` hands back another array. */
export const PICK_ONE: ReadonlySet<string> = new Set(['find', 'findLast', 'at', 'pop', 'shift']);

/** The methods that hand back an array of the same elements. */
export const SAME_ARRAY: ReadonlySet<string> = new Set(['filter', 'slice', 'reverse', 'sort', 'splice', 'toReversed', 'toSorted', 'toSpliced']);

export const textOf = (node: SyntaxNode, code: string): string => code.slice(node.from, node.to);

/** The method a call calls on an object, with that object, or null for any other call. */
export function methodCall(call: SyntaxNode, code: string): { object: SyntaxNode; method: string } | null {
  const callee = call.firstChild;
  const property = callee?.name === 'MemberExpression' ? callee.getChild('PropertyName') : null;
  const object = callee?.firstChild;
  return property && object ? { object, method: textOf(property, code) } : null;
}

/** The arguments of a call's list, parse errors included, so a half-typed list never reads as one argument. */
export function collectArgs(args: SyntaxNode): SyntaxNode[] {
  const out: SyntaxNode[] = [];
  for (let child = args.firstChild; child; child = child.nextSibling) {
    if (!['(', ')', ','].includes(child.name) && !child.type.isSkipped) out.push(child);
  }
  return out;
}
/* eslint-enable no-restricted-syntax, i18next/no-literal-string */

export const parseCode = (code: string): Tree => javascriptLanguage.parser.parse(code);

/** True when the grammar can't read some part of the code. */
export function hasSyntaxError(code: string): boolean {
  const cursor = parseCode(code).cursor();
  do { if (cursor.type.isError) return true; } while (cursor.next());
  return false;
}

/** Every name the code declares, at its first declaration. Whole-document rather than block-scoped. */
export function declarations(code: string, tree: Tree = parseCode(code)): Map<string, number> {
  const names = new Map<string, number>();
  const add = (from: number, to: number) => { if (!names.has(code.slice(from, to))) names.set(code.slice(from, to), from); };
  const cursor = tree.cursor();
  do {
    if (cursor.type.name === 'VariableDefinition') {
      add(cursor.from, cursor.to);
    } else if (cursor.type.name === 'PatternProperty') {
      // `const {min, max} = stat` binds the property names themselves unless renamed.
      const child = cursor.node.firstChild;
      if (child) add(child.from, child.to);
    }
  } while (cursor.next());
  return names;
}

/** Every name the author declared anywhere in the code. */
export const declaredNames = (code: string, tree: Tree = parseCode(code)): Set<string> =>
  new Set(declarations(code, tree).keys());

/** A map entry's name as the code spells it, and where. */
export interface EntryRef {
  name: string;
  from: number;
  to: number;
}

/** The name a quoted or backtick literal holds, or null where only a run could know it. */
export function literalText(node: SyntaxNode, code: string): string | null {
  const quote = code[node.from];
  // eslint-disable-next-line i18next/no-literal-string -- a syntax tree node name
  if (node.to - node.from < 2 || code[node.to - 1] !== quote || node.getChild('Interpolation')) return null;
  const inner = code.slice(node.from + 1, node.to - 1);
  // Only an escaped quote or backslash reads without running the code.
  return inner.replace(/\\[\\'"`]/g, '').includes('\\') ? null : inner.replace(/\\([\\'"`])/g, '$1');
}

/** `memberKey`, with backtick and escaped-quote keys read too: the key as a run reads it. */
export function nameKey(node: SyntaxNode, code: string): EntryRef | null {
  /* eslint-disable i18next/no-literal-string -- syntax tree node names */
  const property = node.getChild('PropertyName');
  if (property) return { name: code.slice(property.from, property.to), from: property.from, to: property.to };
  const literal = node.getChild('String') ?? node.getChild('TemplateString');
  /* eslint-enable i18next/no-literal-string */
  const name = literal && literalText(literal, code);
  return literal && name !== null ? { name, from: literal.from, to: literal.to } : null;
}

/** The key one member names, or null for a key only a run could know. */
export function memberKey(node: SyntaxNode, code: string): EntryRef | null {
  // eslint-disable-next-line i18next/no-literal-string -- a syntax tree node name
  const property = node.getChild('PropertyName');
  if (property) return { name: code.slice(property.from, property.to), from: property.from, to: property.to };
  // eslint-disable-next-line i18next/no-literal-string -- a syntax tree node name
  const literal = node.getChild('String');
  if (!literal || literal.to - literal.from < 2 || code[literal.to - 1] !== code[literal.from]) return null;
  const name = code.slice(literal.from + 1, literal.to - 1);
  // An escape has to be evaluated to name the key.
  return name.includes('\\') ? null : { name, from: literal.from, to: literal.to };
}
