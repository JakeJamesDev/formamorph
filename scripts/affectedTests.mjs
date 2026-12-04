#!/usr/bin/env node
// Ticket test gate: runs the tests a change since <base> can affect. `--list` prints the related paths instead;
// `--project <name>` runs only that vitest project's share. A complete run in a ticket worktree records which files
// passed, and the next one skips the recorded passes its fix cannot reach. `--plan` prints the files that would run.
// Usage: node scripts/affectedTests.mjs <base> [--list | --plan | --project <name>]
import { describePlan, inTicketWorktree, listTests, nextRecord, planRun, readRecord, treeState, unreported, writeRecord } from './narrowedRerun.mjs';
import { capLines, runTests } from './runTests.mjs';
import { fitsCommandLine, gateOptions, relatedOnDisk, touchedSince } from './testSelection.mjs';

const [base, ...rest] = process.argv.slice(2);
const options = gateOptions(rest);
if (!base || !options) {
  console.error('Usage: node scripts/affectedTests.mjs <base> [--list | --plan | --project <name>]');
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
if (plan) console.log(describePlan(plan));

if (options.plan) {
  try {
    console.log((plan?.run ?? listTests(selection, []).selected).join('\n'));
  } catch (error) {
    console.error(`The files that would run could not be listed: ${error instanceof Error ? error.message.split('\n')[0] : error}`);
    process.exit(1);
  }
  process.exit(0);
}

if (!plan?.run) {
  console.log(tooLong
    ? `The ${related.length} related paths don't fit on one command line; running the full suite.`
    : `${changed.length} changed files since ${base}; running tests related to ${related.length} paths.`);
}
const full = tooLong ? ['run', ...options.vitest] : ['related', '--run', ...options.vitest, ...related];
const { status, results } = runTests(plan?.run ? ['related', '--run', ...plan.run] : full);
if (plan) writeRecord(nextRecord(before, treeState(base), plan, results));
const missing = unreported(plan, results);
if (status === 0 && missing.length) console.log(['\nRed: planned test files that never ran:', ...capLines(missing.map((file) => `  ${file}`))].join('\n'));
process.exit(status || (missing.length ? 1 : 0));
