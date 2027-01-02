/**
 * The member chains stat code hangs off a sandbox global, read from the code's syntax tree with each key's
 * place in the text. The rename planner and the route resolver both read code through it.
 *
 * Only the exact map-lookup forms count: a dot or a plain string key. A key an escape hides, or one only a
 * run could compute, ends the chain.
 */

import { javascriptLanguage } from '@codemirror/lang-javascript';
import type { SyntaxNode } from '@lezer/common';
import { filledScripts } from './scripts';
import type { Stat } from '@/types';

/** Every global a chain can hang off. */
export type ChainRoot = 'stats' | 'placeholders' | 'traits' | 'owner' | 'entities' | 'persona' | 'dictionaries' | 'options' | 'effects' | 'skills';

/** One key of a member chain hanging off a map, and what it takes to rewrite that key alone. */
export interface CodeRenameKey {
  /** The name the key reads as. */
  name: string;
  /** The key's own text: the property name, or the string literal with its quotes. */
  keyFrom: number;
  keyTo: number;
  /** The quote the author used, or null for the dot form. */
  quote: string | null;
  /** Whether this step is reached through `?.`, which a rebuilt bracket form has to keep. */
  optional: boolean;
  /** Where the object this key hangs off ends: the map's own name for the first key, the chain so far
   *  after. What a bracket form replaces from. */
  objectTo: number;
  /** Where the member expression this key closes ends. */
  memberTo: number;
}

/** The key of one member step, or null where only a run could name it. */
export function memberRenameKey(member: SyntaxNode, object: SyntaxNode, code: string): CodeRenameKey | null {
  const optional = code.slice(object.to, member.to).trimStart().startsWith('?.');
  const span = { optional, objectTo: object.to, memberTo: member.to };
  // eslint-disable-next-line i18next/no-literal-string -- a syntax tree node name
  const property = member.getChild('PropertyName');
  if (property) {
    const name = code.slice(property.from, property.to);
    return { name, keyFrom: property.from, keyTo: property.to, quote: null, ...span };
  }
  // eslint-disable-next-line i18next/no-literal-string -- a syntax tree node name
  const literal = member.getChild('String');
  const text = literal && stringText(literal, code);
  return literal && text ? { name: text.name, keyFrom: literal.from, keyTo: literal.to, quote: text.quote, ...span } : null;
}

/** A plain string literal's name and quote, or null for one an escape hides: only a run could evaluate that, so the
 *  step cannot be proven to be this one. */
export function stringText(literal: SyntaxNode, code: string): { name: string; quote: string } | null {
  if (literal.to - literal.from < 2) return null;
  const quote = code[literal.from];
  if (code[literal.to - 1] !== quote || (quote !== '"' && quote !== "'")) return null;
  const name = code.slice(literal.from + 1, literal.to - 1);
  return name.includes('\\') ? null : { name, quote };
}

/** Whether this member expression is the object of another, and so already covered by that longer chain. */
function isInnerMember(node: SyntaxNode): boolean {
  const object = node.parent?.name === 'MemberExpression' ? node.parent.firstChild : null;
  return !!object && object.from === node.from && object.to === node.to;
}

/** The keys of one chain off `root`, outermost first, cut short at the first key a run would name. */
function chainAt(node: SyntaxNode, code: string, root: ChainRoot): CodeRenameKey[] | null {
  const members: SyntaxNode[] = [];
  let at: SyntaxNode | null = node;
  while (at?.name === 'MemberExpression') {
    members.unshift(at);
    at = at.firstChild;
  }
  if (at?.name !== 'VariableName' || code.slice(at.from, at.to) !== root) return null;
  const keys: CodeRenameKey[] = [];
  for (const member of members) {
    const object = member.firstChild;
    const key = object && memberRenameKey(member, object, code);
    // Nothing below an unreadable key can be resolved either, so the chain ends here.
    if (!key) break;
    keys.push(key);
  }
  return keys;
}

/**
 * Every member chain off `root` in `code`, in source order.
 *
 * One parse per root. Where the author declares a name of their own over the global, none of its members is
 * the sandbox's, so the code yields no chains.
 */
export function codeRenameChains(code: string, root: ChainRoot): CodeRenameKey[][] {
  if (!code || !code.includes(root)) return [];
  const found: CodeRenameKey[][] = [];
  const cursor = javascriptLanguage.parser.parse(code).cursor();
  do {
    if (cursor.type.name === 'VariableDefinition' && code.slice(cursor.from, cursor.to) === root) return [];
    if (cursor.type.name !== 'MemberExpression' || isInnerMember(cursor.node)) continue;
    const chain = chainAt(cursor.node, code, root);
    if (chain?.length) found.push(chain);
  } while (cursor.next());
  return found;
}

/** The globals a media member hangs off. A local variable's `image` is nothing the sandbox owns. */
// eslint-disable-next-line no-restricted-syntax -- sandbox path keys
const MEDIA_ROOTS: ReadonlySet<string> = new Set(['entities', 'persona', 'owner', 'locations', 'location', 'world', 'items']);

/** Entry members whose own entries are no media owner, so a `sound` or `image` key under one is no media member. */
// eslint-disable-next-line no-restricted-syntax -- sandbox path keys
const NOT_MEDIA_PATHS: ReadonlySet<string> = new Set(['stats', 'traits', 'placeholders', 'memories', 'dictionaries']);

/** Whether `node` is a step under a `layers` member: `<owner>.layers.<Layer>`. */
const isLayerStep = (node: SyntaxNode | null, code: string): node is SyntaxNode => {
  const object = node?.name === 'MemberExpression' ? node.firstChild : null;
  return object?.name === 'MemberExpression' && !!object.firstChild && memberRenameKey(object, object.firstChild, code)?.name === 'layers';
};

/** The media owner code names outright: an entity (a Generic copy included), a location, or an item's instance,
 *  by code name. Null where only a run could say whose it is. */
export type MediaSubject = { kind: 'entity' | 'location' | 'item'; name: string } | null;

/** The chain ending at `node`: its first name and each key after, null for a key only a run names. Null where a
 *  step leaves the media owners, such as `stats`. */
function subjectChain(node: SyntaxNode | null, code: string): { root: string | null; steps: (string | null)[] } | null {
  const steps: (string | null)[] = [];
  let at = node;
  while (at?.name === 'MemberExpression') {
    const step = at.firstChild && memberRenameKey(at, at.firstChild, code);
    if (step && NOT_MEDIA_PATHS.has(step.name)) return null;
    steps.unshift(step?.name ?? null);
    at = at.firstChild;
  }
  return { root: at?.name === 'VariableName' ? code.slice(at.from, at.to) : null, steps };
}

/** The owner a chain off a sandbox global resolves to: `entities.<E>`, `entities.<E>.instances[i]`, `locations.<L>`
 *  or `items.<I>.instances[i]`. */
function subjectOf(root: string, [name, ...rest]: readonly (string | null)[]): MediaSubject {
  if (!name) return null;
  const copy = rest.length === 2 && rest[0] === 'instances';
  if (root === 'entities' && (!rest.length || copy)) return { kind: 'entity', name };
  if (root === 'locations' && !rest.length) return { kind: 'location', name };
  return root === 'items' && copy ? { kind: 'item', name } : null;
}

/** The chain of names before `.layers` where `node` is a step under one. Null where it is none, or where a step
 *  leaves the media owners. */
export function layerStep(node: SyntaxNode, code: string): { root: string | null; steps: (string | null)[] } | null {
  return isLayerStep(node, code) ? subjectChain(node.firstChild?.firstChild ?? null, code) : null;
}

/** Whose `layers` the node `layers` is, where the code names the owner outright. `declared` holds the names the
 *  script declares over. */
export function layersOwner(layers: SyntaxNode, code: string, declared: ReadonlySet<string>): MediaSubject {
  const chain = subjectChain(layers.firstChild, code);
  return chain && resolvedSubject(chain, declared);
}

/** The owner a chain names, once the whole script shows which globals it declares over. */
const resolvedSubject = ({ root, steps }: { root: string | null; steps: (string | null)[] }, shadowed: ReadonlySet<string>): MediaSubject =>
  (root && MEDIA_ROOTS.has(root) && !shadowed.has(root) ? subjectOf(root, steps) : null);

/** Every image name a script assigns to a named owner's `image`, such as `entities.Wren.image = "Rig B"`. */
export function namedImageWrites(code: string): { subject: NonNullable<MediaSubject>; name: string }[] {
  if (!code || !code.includes('image')) return [];
  const found: { chain: NonNullable<ReturnType<typeof subjectChain>>; name: string }[] = [];
  const shadowed = new Set<string>();
  const cursor = javascriptLanguage.parser.parse(code).cursor();
  do {
    if (cursor.type.name === 'VariableDefinition') shadowed.add(code.slice(cursor.from, cursor.to));
    if (cursor.type.name !== 'String') continue;
    const parent = cursor.node.parent;
    const op = cursor.node.prevSibling;
    const target = parent?.name === 'AssignmentExpression' ? parent.firstChild : null;
    if (!op || !['=', '??='].includes(code.slice(op.from, op.to)) || target?.name !== 'MemberExpression') continue;
    const member = target.firstChild && memberRenameKey(target, target.firstChild, code);
    const chain = member?.name === 'image' ? subjectChain(target.firstChild, code) : null;
    const text = chain && stringText(cursor.node, code);
    if (chain && text) found.push({ chain, name: text.name });
  } while (cursor.next());
  return found.flatMap(({ chain, name }) => {
    const subject = resolvedSubject(chain, shadowed);
    return subject ? [{ subject, name }] : [];
  });
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** The key names of each chain off `root` in any of the stat's scripts. */
export const statCodeChains = (stat: Stat, root: ChainRoot): string[][] =>
  filledScripts(stat).flatMap((script) => codeRenameChains(script.code, root)).map((chain) => chain.map((key) => key.name));

/** `text` as a literal in `quote`, which reads back as `text`. */
export function quotedText(quote: string, text: string): string {
  const escaped = text.replaceAll('\\', '\\\\').replaceAll(quote, `\\${quote}`);
  // A backtick literal also opens an interpolation at `${`.
  return `${quote}${quote === '`' ? escaped.replaceAll('${', '\\${') : escaped}${quote}`;
}

/** One stretch of code and what replaces it. */
export interface CodeSplice {
  from: number;
  to: number;
  insert: string;
}

/** `code` with every splice applied. Back to front, so an earlier splice keeps a later one's offsets. */
export const spliced = (code: string, edits: readonly CodeSplice[]): string =>
  [...edits]
    .sort((a, b) => b.from - a.from)
    .reduce((out, edit) => out.slice(0, edit.from) + edit.insert + out.slice(edit.to), code);

/** What one key becomes: the key alone where the author's form survives, the whole member expression where
 *  a dot form has to become a bracket to hold a name no identifier can spell. */
export function rewrittenKey(key: CodeRenameKey, newName: string): CodeSplice {
  if (key.quote) return { from: key.keyFrom, to: key.keyTo, insert: quotedText(key.quote, newName) };
  if (IDENTIFIER.test(newName)) return { from: key.keyFrom, to: key.keyTo, insert: newName };
  return { from: key.objectTo, to: key.memberTo, insert: `${key.optional ? '?.' : ''}[${quotedText("'", newName)}]` };
}
