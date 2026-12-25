#!/usr/bin/env node
// Runs vitest with the given arguments. A run whose only failures are expired timers reruns those files
// alone once: the machine is shared with other sessions, and a starved run is not a verdict. Every rerun
// appends one JSON line per test to the rerun log, so a green rerun still leaves a trace. A red run ends with
// a block that names what failed.
// Usage: node scripts/runTests.mjs [vitest args...]
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { historyPlace, readHistory } from './slowTestHistory.mjs';
import { mergeResults, readResults } from './testResults.mjs';
import { rerunAllowed, rerunRecords, retryableFiles } from './testRetry.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const vitest = path.join(path.dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs');
const reporterPath = (name) => path.join(here, name).replace(/\\/g, '/');
const reporters = ['--reporter=default', `--reporter=${reporterPath('slowTestReporter.mjs')}`, `--reporter=${reporterPath('runOutcomeReporter.mjs')}`];
/** Failed tests the final block names; with its other lines it stays inside the 40 lines prepare prints. */
const FAILED_CAP = 20;

/** The first lines of a list, then a count of the rest. */
export const capLines = (lines, cap = FAILED_CAP) => (lines.length > cap ? [...lines.slice(0, cap), `  … and ${lines.length - cap} more`] : lines);

/**
 * Runs vitest, reruns timeout-only files alone once, and records the rerun; a rerun it cannot record is red. The `also`
 * files the run did not report run in one more call. `results` and `rerunGreen`, the tests a rerun turned green, cover
 * both calls; `selectionResults` the first only. `warnings` holds the slow-test reporter's rows; a rerun's verdict on a
 * test replaces the first run's. `newFiles` are the files that hold new tests,
 * from what changed since `base`.
 */
export function runTests(args, { cwd = process.cwd(), env = process.env, also = [], base = '' } = {}) {
  const reportDir = mkdtempSync(path.join(os.tmpdir(), 'run-tests-'));
  const outcomeFile = path.join(reportDir, 'outcome.json');
  const loadFile = path.join(reportDir, 'load.json');
  const warningsFile = path.join(reportDir, 'warnings.json');
  // Each call adds to the history, so the reporter judges them all against a copy from before the first.
  const historyFile = path.join(reportDir, 'history.json');
  try {
    writeFileSync(historyFile, JSON.stringify(readHistory(historyPlace(cwd))));
  } catch {
    // Without a copy, the reporter judges against no history.
  }
  const vitestRun = (vitestArgs, name) => {
    const report = path.join(reportDir, name);
    rmSync(outcomeFile, { force: true });
    rmSync(loadFile, { force: true });
    rmSync(warningsFile, { force: true });
    const { status } = spawnSync(
      process.execPath,
      [vitest, ...vitestArgs, ...reporters, '--reporter=junit', `--outputFile.junit=${report}`],
      { stdio: 'inherit', cwd, env: { ...env, RUN_TESTS_OUTCOME: outcomeFile, RUN_TESTS_LOAD: loadFile, RUN_TESTS_WARNINGS: warningsFile, RUN_TESTS_HISTORY: historyFile, RUN_TESTS_BASE: base } },
    );
    const warned = readJson(warningsFile) ?? { ran: [], rows: [], newFiles: [] };
    return { status: status ?? 1, junit: readText(report), outcome: readJson(outcomeFile), load: readJson(loadFile), warned };
  };
  /** One vitest call and its timeout rerun. */
  const runWithRerun = (callArgs, prefix) => {
    const first = vitestRun(callArgs, `${prefix}report.xml`);
    let { status } = first;
    let rerun;
    let lostLog;
    let rerunGreen = [];
    if (status !== 0) {
      const files = retryableFiles(first.junit);
      if (files.length && !rerunAllowed(first.outcome)) {
        console.log('\nA timeout came with an unhandled error or a broken run, so nothing reruns.');
      } else if (files.length) {
        console.log(`\n⚠ ${files.length} file${files.length === 1 ? '' : 's'} failed only by timeout; rerunning alone:\n  ${files.join('\n  ')}`);
        rerun = { ...vitestRun(['run', ...files], `${prefix}rerun.xml`), files };
        status = rerun.status;
        console.log(status === 0 ? '⚠ Green alone: the first run was starved, not red.' : 'Still red alone.');
        const records = rerunRecords(first.junit, rerun.junit, status === 0, files, runContext(callArgs, cwd, env), first.load);
        rerunGreen = records.filter(({ result }) => result === 'passed-alone').map(({ test }) => test);
        rerun.logged = appendRecords(records, cwd, env);
        if (!rerun.logged) {
          status = 1;
          lostLog = rerunLogPath(cwd, env);
        }
      }
    }
    const again = new Set(rerun?.warned.ran);
    const warnings = [...first.warned.rows.filter(({ test }) => !again.has(test)), ...(rerun?.warned.rows ?? [])];
    const newFiles = [...first.warned.newFiles, ...(rerun?.warned.newFiles ?? [])];
    return { status, lostLog, rerunGreen, warnings, newFiles, results: readResults(first, rerun) };
  };
  const selection = runWithRerun(args, '');
  const named = also.filter((file) => !selection.results.reported.includes(file));
  if (named.length) console.log(`\nRunning ${named.length} named test file${named.length === 1 ? '' : 's'}:\n  ${named.join('\n  ')}`);
  const extra = named.length ? runWithRerun(['run', ...named], 'also-') : null;
  // CI uploads the log after every shard: an empty one means no rerun, and a missing one means a lost record.
  if (env.TEST_RERUN_LOG) appendRecords([], cwd, env);
  rmSync(reportDir, { recursive: true, force: true });
  const results = extra ? mergeResults(selection.results, extra.results) : selection.results;
  const status = selection.status || extra?.status || 0;
  // A null lostLog means a lost log with no path, so `??` would skip it.
  const lostLog = selection.lostLog !== undefined ? selection.lostLog : extra?.lostLog;
  if (status !== 0) console.log(failureBlock(results, status, lostLog));
  const newFiles = [...new Set([...selection.newFiles, ...(extra?.newFiles ?? [])])].sort();
  return { status, results, warnings: [...selection.warnings, ...(extra?.warnings ?? [])], newFiles, selectionResults: selection.results, rerunGreen: [...selection.rerunGreen, ...(extra?.rerunGreen ?? [])] };
}

/** The last lines of a red run: a count and one line per failed test, or one line that names why none failed. */
function failureBlock({ failed, unhandled, finished }, status, lostLog) {
  const errors = `${unhandled} unhandled error${unhandled === 1 ? '' : 's'}`;
  if (!failed.length) {
    if (unhandled) return `\nRed with no failed test: ${errors}, printed above.`;
    if (lostLog !== undefined) return `\nRed with no failed test: could not write the rerun log ${lostLog ?? '(no path outside a git repository)'}.`;
    return `\nRed with no failed test: the run broke before it reported (exit ${status}).`;
  }
  const notes = [unhandled ? `, with ${errors}` : '', finished ? '' : ', and the run did not finish'].join('');
  const lines = failed.map(({ test, file, name, message }) => {
    const title = name === file ? file : test;
    const head = message.trim();
    return `  ✗ ${title.replace(/\s+/g, ' ')}${head ? `: ${head}` : ''}`;
  });
  return [`\nFailed tests: ${failed.length}${notes}`, ...capLines(lines)].join('\n');
}

function readText(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function git(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** The fields every record of one rerun shares. */
function runContext(args, cwd, env) {
  const at = new Date().toISOString();
  const sha = env.GITHUB_SHA ?? git(['rev-parse', 'HEAD'], cwd);
  if (!env.CI) return { sha, at, source: 'local' };
  const shard = args.join(' ').match(/--shard=(\d+)\//)?.[1];
  return { sha, at, source: 'ci', run: env.GITHUB_RUN_ID ?? null, shard: shard ? Number(shard) : null };
}

/** `TEST_RERUN_LOG`, or a file in the git common dir, which outlives a ticket worktree. */
function rerunLogPath(cwd, env) {
  if (env.TEST_RERUN_LOG) return path.resolve(cwd, env.TEST_RERUN_LOG);
  const commonDir = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd);
  return commonDir && path.join(commonDir, 'test-reruns.jsonl');
}

/** Appends the records to the rerun log and returns whether they were written. */
function appendRecords(records, cwd, env) {
  const log = rerunLogPath(cwd, env);
  try {
    appendFileSync(log, records.map((record) => `${JSON.stringify(record)}\n`).join(''));
    return true;
  } catch (error) {
    console.error(`Could not write the rerun log ${log}: ${error instanceof Error ? error.message : error}`);
    return false;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(runTests(process.argv.slice(2)).status);
}
