// Vitest reporter that warns about slow tests and separates load from real slowness. The main process times a
// fixed CPU loop through the run; a test's duration divided by the load at its time is its idle cost, which is
// compared with that test's own recent runs. History lives in node_modules/.cache, outside git. A test with few
// recorded runs, in a file changed since the merge base with main, gets a warning past its level's budget.
// Nothing here fails a run.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { levelOf } from './testLedgerRecords.mjs';
import { ALWAYS_RUN } from './testSelection.mjs';
import { testKey } from './testRetry.mjs';

/** Idle ms a new test may take, per level: each level's p99 in the 2026-11-04 Test Ledger. Close-spec recomputes them. */
export const BUDGET_MS = { unit: 250, script: 2000, scan: 2000, component: 1200, view: 5000 };

const SAMPLE_EVERY_MS = 250;
const HISTORY_RUNS = 5;
/** Per-test lines each list prints before it counts the rest, so a failure verdict stays in view. */
const LINE_CAP = 10;
/** Idle cost past this multiple of the test's own recent median is a regression, not load. */
export const REGRESSION = 2;
export const HISTORY_FILE = 'node_modules/.cache/formamorph-slow-tests.json';
const CACHE_FILE = path.resolve(HISTORY_FILE);

/** Milliseconds one fixed unit of CPU work takes right now. */
export function calibrate() {
  const start = performance.now();
  let hash = 2166136261;
  for (let i = 0; i < 300_000; i++) hash = Math.imul(hash ^ i, 16777619);
  const ms = performance.now() - start;
  return hash === 0 ? ms + 1 : ms; // keeps the loop from being optimized away
}

export const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** How many times slower than idle the machine ran over [start, end]; the run's median when no sample falls inside. */
export function loadFactor(samples, start, end, reference) {
  const inside = samples.filter((s) => s.at >= start && s.at <= end).map((s) => s.ms);
  const ms = inside.length ? median(inside) : samples.length ? median(samples.map((s) => s.ms)) : reference;
  return Math.max(1, ms / reference);
}

/**
 * Sorts the tests over the threshold: `regressed` ran at least REGRESSION times its recent idle median even with
 * load taken out; `loaded` is under the threshold at idle, so load alone made it slow; the rest are heavy as usual.
 */
export function classify(tests, samples, reference, threshold, history) {
  const regressed = [];
  const loaded = [];
  let heavy = 0;
  for (const t of tests) {
    if (t.duration < threshold) continue;
    const load = loadFactor(samples, t.startTime, t.startTime + t.duration, reference);
    const idle = t.duration / load;
    const past = history[t.key];
    const usual = past?.length ? median(past) : undefined;
    const row = { ...t, load, idle, usual };
    if (usual !== undefined && idle >= usual * REGRESSION) regressed.push(row);
    else if (idle < threshold) loaded.push(row);
    else heavy++;
  }
  regressed.sort((a, b) => b.idle / b.usual - a.idle / a.usual);
  loaded.sort((a, b) => b.duration - a.duration);
  return { regressed, loaded, heavy };
}

/** Each test's history with this run's idle cost added, keeping the last HISTORY_RUNS. */
export function recordRun(history, tests, samples, reference) {
  const next = { ...history };
  for (const t of tests) {
    const idle = t.duration / loadFactor(samples, t.startTime, t.startTime + t.duration, reference);
    next[t.key] = [...(history[t.key] ?? []), Math.round(idle)].slice(-HISTORY_RUNS);
  }
  return next;
}

/** Each test past its level's budget at idle, with its level, idle cost and budget. */
export function overBudget(tests, samples, reference, alwaysRun = ALWAYS_RUN) {
  return tests.flatMap((t) => {
    const level = levelOf(t.file, alwaysRun);
    const idle = t.duration / loadFactor(samples, t.startTime, t.startTime + t.duration, reference);
    return idle >= BUDGET_MS[level] ? [{ ...t, level, idle, budget: BUDGET_MS[level] }] : [];
  });
}

const hundredths = (value) => Math.round(value * 100) / 100;

/** The run's load, and each failed test's duration and the load over its own window, keyed like the rerun log. */
export function loadReport(failed, samples, reference) {
  const tests = {};
  for (const t of failed) {
    tests[t.key] = { durationMs: Math.round(t.duration), load: hundredths(loadFactor(samples, t.startTime, t.startTime + t.duration, reference)) };
  }
  return { load: hundredths(loadFactor(samples, -Infinity, Infinity, reference)), tests };
}

/**
 * The new tests: fewer than HISTORY_RUNS recorded runs, in a file that `changedIn` names. A history with no test at all,
 * as in CI, has no new test. `changedIn` runs only when some test is short of history, and returns null when it cannot tell.
 */
export function newTests(tests, history, changedIn) {
  if (!Object.keys(history).length) return [];
  const short = tests.filter((t) => (history[t.key]?.length ?? 0) < HISTORY_RUNS);
  if (!short.length) return [];
  const changed = changedIn(short.map((t) => t.file));
  return changed ? short.filter((t) => changed.has(t.file)) : [];
}

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** The `files` that changed since the merge base with main, renamed and untracked ones too; null outside a repo or a main. */
export function changedFiles(files, cwd = process.cwd()) {
  try {
    const base = git(cwd, 'merge-base', 'HEAD', 'main').trim();
    const root = git(cwd, 'rev-parse', '--show-toplevel').trim();
    const changed = new Set([
      ...git(root, 'diff', '--name-only', '-z', base).split('\0'),
      ...git(root, 'ls-files', '--others', '--exclude-standard', '-z').split('\0'),
    ]);
    return new Set(files.filter((file) => changed.has(path.relative(root, path.resolve(cwd, file)).replace(/\\/g, '/'))));
  } catch {
    return null;
  }
}

/** One run's verdicts: the slow tests as `classify` sorts them, and `fresh`, the new tests past their level's budget. */
export function assess(tests, samples, reference, threshold, history, changedIn = changedFiles) {
  const fresh = newTests(overBudget(tests, samples, reference), history, changedIn);
  return { ...classify(tests, samples, reference, threshold, history), fresh };
}

function readCache(file = CACHE_FILE) {
  try {
    const cache = JSON.parse(readFileSync(file, 'utf8'));
    return { calibrationMs: cache.calibrationMs, tests: cache.tests ?? {} };
  } catch {
    return { calibrationMs: undefined, tests: {} };
  }
}

function writeCache(cache) {
  try {
    mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    writeFileSync(CACHE_FILE, JSON.stringify(cache));
  } catch {
    // A missing cache only makes the next run's comparison less exact.
  }
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const times = (t) => `${(t.idle / t.usual).toFixed(1)}×`;
const overText = (t) => `${seconds(t.idle)} idle, ${t.level} budget ${seconds(t.budget)}`;

/** A row per warned test for the gate note: the list it belongs to, its key, and a line that reads on its own. */
export function warningRows({ fresh, regressed, loaded }) {
  const row = (list, t, text) => ({ list, test: t.key, line: `${text}  ${t.key}` });
  return [
    ...fresh.map((t) => row('new', t, `New test over budget: ${overText(t)}`)),
    ...regressed.map((t) => row('regressed', t, `Slower than usual: ${seconds(t.idle)} idle vs ${seconds(t.usual)} (${times(t)})`)),
    ...loaded.map((t) => row('loaded', t, `Slow from load: ${seconds(t.duration)} at load ${t.load.toFixed(1)}× (${seconds(t.idle)} idle)`)),
  ];
}

function printCapped(lines) {
  for (const line of lines.slice(0, LINE_CAP)) console.log(line);
  if (lines.length > LINE_CAP) console.log(`  … and ${lines.length - LINE_CAP} more`);
}

export default class SlowTestReporter {
  samples = [];
  tests = [];
  failed = [];
  threshold = 2000;
  timer;

  onInit(vitest) {
    this.threshold = vitest.config.slowTestThreshold ?? this.threshold;
    this.samples.push({ at: Date.now(), ms: calibrate() });
    this.timer = setInterval(() => this.samples.push({ at: Date.now(), ms: calibrate() }), SAMPLE_EVERY_MS);
    this.timer.unref();
  }

  onTestCaseResult(testCase) {
    const { duration, startTime } = testCase.diagnostic() ?? {};
    const { state } = testCase.result();
    if (typeof duration !== 'number' || (state !== 'passed' && state !== 'failed')) return;
    const file = path.relative(process.cwd(), testCase.module.moduleId).replace(/\\/g, '/');
    const row = { key: testKey(file, testCase.fullName), file, duration, startTime };
    (state === 'passed' ? this.tests : this.failed).push(row);
  }

  onTestRunEnd() {
    clearInterval(this.timer);
    const cache = readCache();
    const fastest = Math.min(...this.samples.map((s) => s.ms));
    const reference = cache.calibrationMs === undefined ? fastest : Math.min(cache.calibrationMs, fastest);
    // Under scripts/runTests.mjs, every call is judged against the history from before the first one.
    const past = process.env.RUN_TESTS_HISTORY ? readCache(process.env.RUN_TESTS_HISTORY).tests : cache.tests;
    const verdicts = assess(this.tests, this.samples, reference, this.threshold, past);
    const { regressed, loaded, heavy, fresh } = verdicts;
    writeCache({ calibrationMs: reference, tests: recordRun(cache.tests, this.tests, this.samples, reference) });
    // scripts/runTests.mjs names this file and copies it into the rerun log.
    if (process.env.RUN_TESTS_LOAD) writeFileSync(process.env.RUN_TESTS_LOAD, JSON.stringify(loadReport(this.failed, this.samples, reference)));
    // scripts/runTests.mjs hands these to the gate note.
    if (process.env.RUN_TESTS_WARNINGS) {
      const ran = [...this.tests, ...this.failed].map((t) => t.key);
      writeFileSync(process.env.RUN_TESTS_WARNINGS, JSON.stringify({ ran, rows: warningRows(verdicts) }));
    }
    if (fresh.length) {
      console.log(`\n⚠ New tests over budget: ${fresh.length}`);
      printCapped(fresh.map((t) => `  ⚠ ${overText(t)}  ${t.key}`));
    }

    const total = regressed.length + loaded.length + heavy;
    if (!total) return;
    const runLoad = loadFactor(this.samples, -Infinity, Infinity, reference);
    console.log(`\nSlow tests: ${total} over ${seconds(this.threshold)} at load ${runLoad.toFixed(1)}×. ` +
      `${regressed.length} slower than their recent runs, ${loaded.length} slow from load, ${heavy} as usual.`);
    printCapped([
      ...regressed.map((t) => `  ⚠ ${seconds(t.idle)} idle vs ${seconds(t.usual)} usual (${times(t)})  ${t.key}`),
      ...loaded.map((t) => `  · ${seconds(t.duration)} at load ${t.load.toFixed(1)}× (${seconds(t.idle)} idle)  ${t.key}`),
    ]);
  }
}
