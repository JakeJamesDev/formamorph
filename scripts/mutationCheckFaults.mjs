// What the mutation check breaks and what it leaves alone. Importing this adds the removed-call faults to Stryker's own list.
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const MOVED = "Stryker's fault list moved, so the mutation check cannot add its removed-call faults. Fix scripts/mutationCheckFaults.mjs for this Stryker version.";

/** Faults that are left out: noise in our code, per the spec. */
export const EXCLUDED = ['ArrayDeclaration', 'StringLiteral', 'ObjectLiteral', 'OptionalChaining', 'Regex'];

const MARKUP_ATTRIBUTES = new Set(['style', 'title', 'alt', 'placeholder', 'label', 'description', 'aria-label', 'aria-description', 'aria-roledescription', 'aria-valuetext']);
const CLASS_CALLS = new Set(['cn', 'clsx', 'cva', 'twMerge']);

const unwrap = (node) => (node?.type === 'AwaitExpression' || (node?.type === 'UnaryExpression' && node.operator === 'void') ? unwrap(node.argument) : node);
const isCall = (node) => node?.type === 'CallExpression' || node?.type === 'OptionalCallExpression';
const isLogCall = (node) => {
  if (!isCall(node)) return false;
  const { callee } = node;
  if (callee.type === 'Identifier') return callee.name === 'log';
  return (callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression') && ['console', 'logger', 'log'].includes(callee.object.name);
};

const isLogStatement = (node) => node.type === 'ExpressionStatement' && isLogCall(unwrap(node.expression));

/** Whether the node does nothing but log: the call, its statement, or a block or arrow around it. */
const onlyLogs = (node) =>
  isLogCall(node) ||
  isLogStatement(node) ||
  (node.type === 'BlockStatement' && node.body.length > 0 && node.body.every(isLogStatement)) ||
  (node.type === 'ArrowFunctionExpression' && isLogCall(unwrap(node.body)));

/** Whether an attribute's value holds more than text or style: elements or functions, whose logic is checked. */
const holdsCode = (node) => !!node && typeof node === 'object' && (/^(?:JSXElement|JSXFragment|ArrowFunctionExpression|FunctionExpression)$/.test(node.type) || Object.values(node).some(holdsCode));

/** Stryker's ignore plugin: the cause a node and its children are not broken, or undefined. */
export const ignorer = {
  shouldIgnore(nodePath) {
    const { node, parent, key } = nodePath;
    if (node.type === 'JSXAttribute') {
      const name = node.name.name;
      if (name === 'className') return 'class name';
      if (MARKUP_ATTRIBUTES.has(name) && !holdsCode(node.value)) return 'markup';
    }
    if (isCall(node) && CLASS_CALLS.has(node.callee.name)) return 'class name';
    if (onlyLogs(node)) return 'log call';
    if (node.type === 'BooleanLiteral' && key === 'right' && (parent.type === 'AssignmentPattern' || (parent.type === 'LogicalExpression' && parent.operator === '??'))) return 'default value';
    return undefined;
  },
};

/**
 * Removes every call that is a statement. Stryker's own `CallExpression` fault skips awaited, voided and optional calls,
 * and gives way to any other fault in the statement, this one included.
 */
const removedCall = {
  name: 'RemovedCall',
  *mutate(nodePath) {
    if (nodePath.node.type !== 'ExpressionStatement') return;
    const call = unwrap(nodePath.node.expression);
    if (!isCall(call) || call.callee.type === 'Super') return;
    yield { type: 'EmptyStatement' };
  },
};

async function load(file) {
  const root = path.dirname(require.resolve('@stryker-mutator/instrumenter/package.json'));
  return import(pathToFileURL(path.join(root, file)).href);
}

/** Adds the removed-call faults to the list the instrumenter reads, and stops if that list moved. */
export function addRemovedCalls(list) {
  if (!Array.isArray(list) || !list.some((mutator) => mutator.name === 'CallExpression')) throw new Error(MOVED);
  if (!list.some((mutator) => mutator.name === removedCall.name)) list.push(removedCall);
}

addRemovedCalls(await load('dist/src/mutators/mutate.js').then((module) => module.allMutators, () => null));

const logger = { debug() {}, info() {}, warn() {}, isDebugEnabled: () => false };

/** Every fault Stryker would make in `files` (`{ name, content, mutate }`), ignored ones too. Runs no test. */
export async function listFaults(files) {
  const { Instrumenter } = await import('@stryker-mutator/instrumenter');
  const { mutants } = await new Instrumenter(logger).instrument(files, { plugins: null, excludedMutations: EXCLUDED, ignorers: [ignorer] });
  return mutants;
}

/** Stops with the moved-list error when an added fault no longer reaches the instrumenter. */
export async function assertRemovedCalls() {
  const mutants = await listFaults([{ name: path.resolve('probe.ts'), mutate: true, content: 'async function probe(s) { await s(); }' }]);
  if (!mutants.some((mutant) => mutant.mutatorName === removedCall.name)) throw new Error(MOVED);
}
