/**
 * Which placeholders a script's code can read, for World Doctor's delete Fix.
 *
 * Not the rename offer's reader: skipping an unresolved path is safe for a rename, but here it would
 * delete a placeholder in use. So any use of a map that no literal name follows reports `open`.
 * A map is the bare `placeholders`, or a member called that on any object.
 */
import type { SyntaxNode } from '@lezer/common';
import { parseCode } from './codeTreeNames';

export interface ScriptPlaceholderUses {
  /** Each name the code takes from a map. */
  names: readonly string[];
  /** True where the code can read any placeholder. */
  open: boolean;
}

/* eslint-disable i18next/no-literal-string -- syntax node names and script names, code */
const mapName = 'placeholders';

/** The expressions between `open` and its closing bracket, comments and parentheses aside. */
function bracketed(open: SyntaxNode | null): SyntaxNode[] {
  const inner: SyntaxNode[] = [];
  for (let node = open?.nextSibling; node && node.name !== ']' && node.name !== ')'; node = node.nextSibling) {
    if (node.name === 'ParenthesizedExpression') inner.push(...bracketed(node.firstChild));
    else if (!node.name.endsWith('Comment')) inner.push(node);
  }
  return inner;
}

/** The literal key a member or a pattern names, or null for a key only a run knows. */
function literalKey(node: SyntaxNode, code: string): string | null {
  const property = node.getChild('PropertyName');
  if (property) return code.slice(property.from, property.to);
  const [key, ...rest] = bracketed(node.getChild('['));
  if (!key || rest.length) return null;
  const plain = key.name === 'String' || (key.name === 'TemplateString' && !key.getChild('Interpolation'));
  if (!plain) return null;
  const name = code.slice(key.from + 1, key.to - 1);
  // An escape has to be evaluated to name the key.
  return name.includes('\\') ? null : name;
}

export function scriptPlaceholderUses(code: string): ScriptPlaceholderUses {
  const names = new Set<string>();
  let open = false;
  const text = (node: { from: number; to: number }) => code.slice(node.from, node.to);
  /** `map` is an expression that reads as a placeholder map. */
  const readMap = (map: SyntaxNode) => {
    const member = map.parent;
    if (member?.name !== 'MemberExpression' || member.firstChild?.from !== map.from) {
      open = true;
      return;
    }
    const name = literalKey(member, code);
    // An entry is never callable, so a direct call on a map's member is a method over the whole map.
    const called = member.parent?.name === 'CallExpression' && member.parent.firstChild?.from === member.from;
    if (name !== null && !called) {
      names.add(name);
      return;
    }
    open = true;
    // A name written after a computed key is still a name the code reads.
    const next = member.parent;
    if (name === null && next?.name === 'MemberExpression' && next.firstChild?.from === member.from) {
      const after = literalKey(next, code);
      if (after !== null) names.add(after);
    }
  };

  const cursor = parseCode(code).cursor();
  do {
    const { name } = cursor.type;
    if (cursor.type.isError) open = true;
    else if (name === 'VariableName') {
      if (text(cursor) === mapName) readMap(cursor.node);
    } else if (name === 'MemberExpression') {
      if (literalKey(cursor.node, code) === mapName) readMap(cursor.node);
    } else if (name === 'VariableDefinition') {
      if (text(cursor) === mapName) open = true;
    } else if (name === 'PatternProperty') {
      // `const { placeholders } = entity` unpacks the map.
      const first = cursor.node.firstChild;
      const key = cursor.node.getChild('[') ? literalKey(cursor.node, code)
        : first && text(first).replace(/^['"]|['"]$/g, '');
      if (key === mapName) open = true;
    } else if (name === 'Property') {
      // `{ placeholders }` passes the map on.
      const only = cursor.node.firstChild;
      if (only?.name === 'PropertyDefinition' && !only.nextSibling && text(only) === mapName) open = true;
    }
  } while (cursor.next());
  return { names: [...names], open };
}
