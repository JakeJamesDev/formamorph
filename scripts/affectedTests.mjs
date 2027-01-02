#!/usr/bin/env node
// Ticket test gate: runs the tests a change since <base> can affect. `--list` prints the related paths instead;
// `--project <name>` runs only that vitest project's share. A complete run in a ticket worktree records which files
// passed, and the next one skips the recorded passes its fix cannot reach. `--plan` prints the files that would run.
// Each `--also <file>` runs that test file too, in any project, whatever the change reaches.
// Usage: node scripts/affectedTests.mjs <base> [--list | --plan | --project <name>] [--also <file>]...
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { testNote, writeGateNote } from './gateNote.mjs';
import { describePlan, inTicketWorktree, listTests, nextRecord, planRun, readRecord, treeState, unreported, writeRecord } from './narrowedRerun.mjs';
import { capLines, runTests } from './runTests.mjs';
import { fitsCommandLine, gateOptions, relatedOnDisk, touchedSince } from './testSelection.mjs';

const [base, ...rest] = process.argv.slice(2);
const options = gateOptions(rest);
if (!base || !options) {
  console.error('Usage: node scripts/affectedTests.mjs <base> [--list | --plan | --project <name>] [--also <file>]...');
  process.exit(2);
}
// Repo paths, as the report names them, so the selection's run of a named file counts.
const also = options.also.map((file) => path.relative(process.cwd(), path.resolve(file)).replace(/\\/g, '/'));
const absent = also.filter((file) => !existsSync(file) || !statSync(file).isFile());
if (absent.length) {
  console.error(`No such test file for --also: ${absent.join(', ')}`);
  process.exit(2);
}

// Deleted files count: removing a doc or a world fires its path triggers, and vitest ignores a path that is gone.
const changed = touchedSince(base);
const related = relatedOnDisk(changed, base);

if (options.list) {
  console.log(related.join('\n'));
  process.exit(0);
}

const tooLong = !fitsCommandLine(related);
const selection = tooLong ? null : related;
// A project's share is not a complete run, and a listed source has no base commit, so neither touches the record.
const before = !options.vitest.length && !base.startsWith('@') && inTicketWorktree() ? treeState(base) : null;
const plan = before && planRun(before, readRecord(), (record) => listTests(selection, relatedOnDisk(touchedSince(record.tree), record.tree)));
const planLine = plan && describePlan(plan);
if (planLine) console.log(planLine);

if (options.plan) {
  try {
    const files = plan?.run ?? listTests(selection, []).selected;
    console.log([...files, ...also.filter((file) => !files.includes(file))].join('\n'));
  } catch (error) {
    console.error(`The files that would run could not be listed: ${error instanceof Error ? error.message.split('\n')[0] : error}`);
    process.exit(1);
  }
  process.exit(0);
}

const sizeLine = tooLong
  ? `The ${related.length} related paths don't fit on one command line; running the full suite.`
  : `${changed.length} changed files since ${base}; running tests related to ${related.length} paths.`;
if (!plan?.run) console.log(sizeLine);
const full = tooLong ? ['run', ...options.vitest] : ['related', '--run', ...options.vitest, ...related];
const { status, results, warnings, newFiles, selectionResults, rerunGreen } = runTests(plan?.run ? ['related', '--run', ...plan.run] : full, { also, base: base.startsWith('@') ? '' : base });
if (plan) writeRecord(nextRecord(before, treeState(base), plan, selectionResults));
writeGateNote(testNote(planLine || sizeLine, results, rerunGreen, warnings, newFiles));
const project = options.vitest[0] === '--project' ? options.vitest[1] : null;
if (project) {
  const ran = new Set(also);
  for (const [name, files] of Object.entries(listTests(selection, []).projects ?? {})) {
    const left = files.filter((file) => !ran.has(file)).length;
    if (name !== project && left) console.log(`Not run here: ${left} related ${name} test file${left === 1 ? '' : 's'}.`);
  }
}
const missing = unreported(plan, selectionResults);
if (status === 0 && missing.length) console.log(['\nRed: planned test files that never ran:', ...capLines(missing.map((file) => `  ${file}`))].join('\n'));
process.exit(status || (missing.length ? 1 : 0));
