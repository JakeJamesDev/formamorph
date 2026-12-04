// The test gate's record of which test files passed on which tree, and the rerun it narrows (scripts/affectedTests.mjs).
// The invariant: a rerun runs what a full run on this tree would select, minus the recorded passes the fix cannot
// reach. It never runs a file outside today's selection.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEVER_SKIP, fitsCommandLine } from './testSelection.mjs';

/** The record, at the root of a ticket worktree; git ignores it. */
export const RECORD = '.test-record.json';

const LISTING = path.join(path.dirname(fileURLToPath(import.meta.url)), 'rerunListing.mjs');
const TICKET_BRANCH = /^ticket\//;
/** What npm installed, and the patches on it; ticket worktrees share main's node_modules. */
const INSTALL = 'node_modules/.package-lock.json';
const PATCHES = 'patches';

function git(...args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** Whether the current folder is a ticket worktree: a linked worktree on a `ticket/` branch. */
export function inTicketWorktree() {
  const dirs = git('rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir')?.split(/\r?\n/);
  return Boolean(dirs) && dirs[0] !== dirs[1] && TICKET_BRANCH.test(git('symbolic-ref', '--short', '-q', 'HEAD') ?? '');
}

/** A hash of the inputs no reach rule sees: the installed packages, their patches and the root `.env*` files. Their content stays out of the record. */
function inputsHash() {
  const hash = createHash('sha256');
  const env = readdirSync('.').filter((name) => name.startsWith('.env')).sort();
  const patches = existsSync(PATCHES) ? readdirSync(PATCHES).sort().map((name) => `${PATCHES}/${name}`) : [];
  for (const file of [INSTALL, ...env, ...patches]) {
    let content = '';
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      // A missing or unreadable file hashes as an empty one.
    }
    hash.update(JSON.stringify([file, content]));
  }
  return hash.digest('hex');
}

/** What a run tests: the commit it measures against, HEAD's tree, whether the working tree equals it, and the inputs hash. */
export const treeState = (base) => ({
  base: git('rev-parse', '--verify', '-q', `${base}^{commit}`),
  tree: git('rev-parse', '--verify', '-q', 'HEAD^{tree}'),
  clean: git('status', '--porcelain') === '',
  inputs: inputsHash(),
});

const isName = (value) => typeof value === 'string' && value !== '';

/** The record as `{ record }`, or as `{ reason }` when nothing can be read from it. */
export function readRecord() {
  const unreadable = { reason: 'the record is unreadable' };
  let record;
  try {
    record = JSON.parse(readFileSync(RECORD, 'utf8'));
  } catch (error) {
    return error.code === 'ENOENT' ? { reason: 'no record of an earlier run' } : unreadable;
  }
  if (record?.dirty === true) return { reason: 'the tree was dirty when the record was made' };
  if (![record?.base, record?.tree, record?.inputs].every(isName)) return unreadable;
  if (!Array.isArray(record.passed) || !record.passed.every(isName)) return unreadable;
  // A tree that git dropped leaves nothing to measure the fix against.
  return git('cat-file', '-t', record.tree) === 'tree' ? { record } : { reason: 'git no longer has the recorded tree' };
}

/** Splits the selection: a file is skipped only when the record shows it passed and the fix cannot reach it. NEVER_SKIP counts as reached. */
export function splitSelection({ selected, reached, passed }) {
  const reach = new Set([...reached, ...Object.keys(NEVER_SKIP)]);
  const passes = new Set(passed);
  const skips = (file) => passes.has(file) && !reach.has(file);
  return { run: selected.filter((file) => !skips(file)), skipped: selected.filter(skips) };
}

/**
 * The narrowed run as `{ run, skipped, reached, record }`, or `{ reason }` for the full selection. `listFiles(record)`
 * answers `{ selected, reached, all }`: the full selection, what the fix since the record reaches, and every test file.
 */
export function planRun(state, { record, reason }, listFiles) {
  if (!state.clean) return { reason: 'the tree is dirty' };
  if (reason) return { reason };
  if (record.base !== state.base) return { reason: 'the recorded run had a different base' };
  if (record.inputs !== state.inputs) return { reason: 'the installed packages, their patches or the .env files changed since the recorded run' };
  let listed;
  try {
    listed = listFiles(record);
  } catch (error) {
    return { reason: `the test listing failed: ${error instanceof Error ? error.message.split('\n')[0] : error}` };
  }
  const { selected, reached, all } = listed;
  if (reached.length === all.length) return { reason: 'the fix touches a file that runs the full suite' };
  const { run, skipped } = splitSelection({ selected, reached, passed: record.passed });
  if (!fitsCommandLine(run)) return { reason: `the ${run.length} files to run don't fit on one command line` };
  return { run, skipped, reached, record };
}

/** The gate's line about a plan. */
export function describePlan({ reason, run, skipped, record }) {
  if (reason) return `Full selection: ${reason}.`;
  return `Narrowed rerun: ${run.length} of ${run.length + skipped.length} selected test files run; ${skipped.length} skipped, passed on tree ${record.tree.slice(0, 12)}.`;
}

/**
 * The record after a run. A narrowed run keeps the earlier passes that the fix could not reach, however it ended; a
 * full selection keeps none. A tree that was dirty, or that changed under the run, leaves only a dirty mark.
 */
export function nextRecord(before, after, plan, results) {
  const { base, tree, clean, inputs } = before;
  if (!clean || JSON.stringify(before) !== JSON.stringify(after)) return { dirty: true };
  const spent = new Set([...(plan.reached ?? []), ...results.failed.map(({ file }) => file)]);
  const kept = plan.record ? plan.record.passed.filter((file) => !spent.has(file)) : [];
  return { base, tree, inputs, passed: [...new Set([...kept, ...results.passedFiles])].sort() };
}

/** The files a narrowed run planned that no report names. Vitest exits green on a file it never found. */
export const unreported = (plan, results) => (plan?.run ?? []).filter((file) => !results.reported.includes(file));

/** Writes the record. A failure never fails the gate: an older record still names its own tree. */
export function writeRecord(record) {
  try {
    writeFileSync(RECORD, JSON.stringify(record));
  } catch (error) {
    console.log(`Could not write ${RECORD}: ${error instanceof Error ? error.message : error}`);
  }
}

/** Asks vitest what `selection` and `fix` reach, both lists of repo paths; a null `selection` selects every test file. It throws when the child fails. */
export function listTests(selection, fix) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'rerun-listing-'));
  try {
    const request = path.join(dir, 'request.json');
    const answer = path.join(dir, 'answer.json');
    writeFileSync(request, JSON.stringify({ selection, fix }));
    // The variables vitest's command line sets, so the listing resolves the plugins the run does.
    const env = { NODE_ENV: 'test', ...process.env, TEST: 'true', VITEST: 'true' };
    execFileSync(process.execPath, [LISTING, request, answer], { stdio: ['ignore', 'ignore', 'inherit'], env });
    return JSON.parse(readFileSync(answer, 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
