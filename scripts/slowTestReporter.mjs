// Vitest reporter that warns about slow tests and separates load from real slowness. The main process times a
// fixed CPU loop through the run; a test's duration divided by the load at its time is its idle cost, which is
// compared with that test's own recent runs, and a file's with its first suite runs. A test with few recorded runs,
// in a file changed since the merge base with main, gets a warning past its level's budget.
// Nothing here fails a run.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { emptyHistory, historyPlace, logRun, readHistory, updateHistory } from './slowTestHistory.mjs';
import { SETUP, addSuiteRun, hundredths, isShared, judgeFiles, median, shownRows } from './suiteReference.mjs';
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
export { median };

/** Loops before the timed one. A CPU that slowed down while idle needs about 6 ms of work to reach full speed. */
const WARM_UP_LOOPS = 9;

/** Milliseconds one fixed unit of CPU work takes right now, at full clock speed. One loop: the fastest of a few hides load. */
export function calibrate() {
  for (let i = 0; i < WARM_UP_LOOPS; i++) timeLoop();
  return timeLoop();
}

function timeLoop() {
  const start = performance.now();
  let hash = 2166136261;
  for (let i = 0; i < 300_000; i++) hash = Math.imul(hash ^ i, 16777619);
  const ms = performance.now() - start;
  return hash === 0 ? ms + 1 : ms; // keeps the loop from being optimized away
}

const runMedians = new WeakMap();

/** The median of all samples, kept per list: a full suite asks for it once per short test. */
function runMedian(samples) {
  const kept = runMedians.get(samples);
  if (kept?.count === samples.length) return kept.ms;
  const ms = median(samples.map((s) => s.ms));
  runMedians.set(samples, { count: samples.length, ms });
  return ms;
}

/** How many times slower than idle the machine ran over [start, end]; the run's median when no sample falls inside. */
export function loadFactor(samples, start, end, reference) {
  const inside = samples.filter((s) => s.at >= start && s.at <= end).map((s) => s.ms);
  const ms = inside.length ? median(inside) : samples.length ? runMedian(samples) : reference;
  return Math.max(1, ms / reference);
}

/** A test's duration with load taken out. */
const idleMs = (t, samples, reference) => t.duration / loadFactor(samples, t.startTime, t.startTime + t.duration, reference);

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
    const idle = idleMs(t, samples, reference);
    next[t.key] = [...(history[t.key] ?? []), Math.round(idle)].slice(-HISTORY_RUNS);
  }
  return next;
}

/** Each file's parts for `judgeFiles`, with load taken out. `duration` covers the file's tests and its setup. */
export function fileParts(files, samples, reference) {
  return files.filter(({ tests }) => tests.length).map(({ file, duration, tests }) => {
    const start = Math.min(...tests.map((t) => t.startTime));
    const end = Math.max(...tests.map((t) => t.startTime + t.duration));
    // Concurrent tests can sum to more than their file.
    const setup = Math.max(0, duration - tests.reduce((total, t) => total + t.duration, 0));
    const parts = new Map([[SETUP, setup / loadFactor(samples, start, end, reference)]]);
    // Two tests may share a name.
    for (const t of tests) parts.set(t.name, (parts.get(t.name) ?? 0) + idleMs(t, samples, reference));
    return { file, parts: Object.fromEntries(parts) };
  });
}

/** Each test past its level's budget at idle, with its level, idle cost and budget. */
export function overBudget(tests, samples, reference, alwaysRun = ALWAYS_RUN) {
  return tests.flatMap((t) => {
    const level = levelOf(t.file, alwaysRun);
    const idle = idleMs(t, samples, reference);
    return idle >= BUDGET_MS[level] ? [{ ...t, level, idle, budget: BUDGET_MS[level] }] : [];
  });
}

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

/**
 * The `files` that changed since the merge base with main, renamed and untracked ones too; null outside a repo or a main.
 * A gate names its base commit, since the gate server's store has no main.
 */
export function changedFiles(files, cwd = process.cwd()) {
  try {
    const base = git(cwd, 'merge-base', 'HEAD', process.env.RUN_TESTS_BASE || 'main').trim();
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

/**
 * One run's verdicts: the slow tests as `classify` sorts them, `fresh`, the new tests past their level's budget, and
 * `newFiles`, every file that holds a new test. `failed` tests count only there.
 */
export function assess(tests, samples, reference, threshold, history, { changedIn = changedFiles, failed = [] } = {}) {
  const added = newTests([...tests, ...failed], history, changedIn);
  const passed = new Set(tests);
  const fresh = overBudget(added.filter((t) => passed.has(t)), samples, reference);
  return { ...classify(tests, samples, reference, threshold, history), fresh, newFiles: [...new Set(added.map((t) => t.file))].sort() };
}

/** The history to judge a run against; an unreadable one only makes the comparison less exact. */
function historyFrom(place) {
  try {
    return readHistory(place);
  } catch {
    return emptyHistory();
  }
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const times = (t) => `${(t.idle / t.usual).toFixed(1)}×`;
const slowerText = (t) => `${seconds(t.idle)} idle vs ${seconds(t.usual)} (${t.times.toFixed(1)}×)`;
const overText = (t) => `${seconds(t.idle)} idle, ${t.level} budget ${seconds(t.budget)}`;

/** A row per warned test for the gate note: the list it belongs to, its key, and a line that reads on its own. */
export function warningRows({ fresh, files = [], regressed, loaded }) {
  const row = (list, t, text) => ({ list, test: t.key, line: `${text}  ${t.key}` });
  return [
    ...fresh.map((t) => row('new', t, `New test over budget: ${overText(t)}`)),
    ...files.map((f) => ({ ...row('file', { key: f.file }, `Time this file alone, it is slower than its first suite runs: ${slowerText(f)}`), times: f.times, detail: slowerText(f) })),
    ...regressed.map((t) => row('regressed', t, `Slower than usual: ${seconds(t.idle)} idle vs ${seconds(t.usual)} (${times(t)})`)),
    ...loaded.map((t) => row('loaded', t, `Slow from load: ${seconds(t.duration)} at load ${t.load.toFixed(1)}× (${seconds(t.idle)} idle)`)),
  ];
}

function printCapped(lines) {
  for (const line of lines.slice(0, LINE_CAP)) console.log(line);
  if (lines.length > LINE_CAP) console.log(`  … and ${lines.length - LINE_CAP} more`);
}

const repoPath = (testModule) => path.relative(process.cwd(), testModule.moduleId).replace(/\\/g, '/');

/** The run's green files, for `fileParts`. */
const greenFiles = (testModules) => testModules.filter((testModule) => testModule.state() === 'passed').map((testModule) => ({
  file: repoPath(testModule),
  duration: testModule.diagnostic().duration,
  tests: [...testModule.children.allTests('passed')].map((test) => ({ name: test.fullName, ...test.diagnostic() })),
}));

export default class SlowTestReporter {
  samples = [];
  tests = [];
  failed = [];
  threshold = 2000;
  workers = Infinity;
  filtered = false;
  timer;

  onInit(vitest) {
    this.threshold = vitest.config.slowTestThreshold ?? this.threshold;
    this.workers = vitest.config.maxWorkers ?? this.workers;
    this.filtered = Boolean(vitest.config.testNamePattern);
    this.samples.push({ at: Date.now(), ms: calibrate() });
    this.timer = setInterval(() => this.samples.push({ at: Date.now(), ms: calibrate() }), SAMPLE_EVERY_MS);
    this.timer.unref();
  }

  onTestCaseResult(testCase) {
    const { duration, startTime } = testCase.diagnostic() ?? {};
    const { state } = testCase.result();
    if (typeof duration !== 'number' || (state !== 'passed' && state !== 'failed')) return;
    const file = repoPath(testCase.module);
    const row = { key: testKey(file, testCase.fullName), file, duration, startTime };
    (state === 'passed' ? this.tests : this.failed).push(row);
  }

  onTestRunEnd(testModules) {
    clearInterval(this.timer);
    const place = historyPlace();
    const cache = historyFrom(place);
    const fastest = Math.min(...this.samples.map((s) => s.ms));
    const reference = cache.calibrationMs === undefined ? fastest : Math.min(cache.calibrationMs, fastest);
    // Under scripts/runTests.mjs, every call is judged against the history from before the first one.
    const past = process.env.RUN_TESTS_HISTORY ? historyFrom({ file: process.env.RUN_TESTS_HISTORY }) : cache;
    const files = fileParts(greenFiles(testModules), this.samples, reference);
    const { over, judged } = judgeFiles(files, past.suite);
    const verdicts = { ...assess(this.tests, this.samples, reference, this.threshold, past.tests, { failed: this.failed }), files: over };
    const { regressed, loaded, heavy, fresh, newFiles } = verdicts;
    const shared = isShared(over.length);
    const rows = warningRows(verdicts);
    const runLoad = loadFactor(this.samples, -Infinity, Infinity, reference);
    // A run with fewer files than workers, or with most tests filtered out, times its files almost as if alone.
    const isReference = testModules.length >= Math.max(2, this.workers) && !this.filtered && !shared;
    try {
      const trouble = updateHistory(place, ({ calibrationMs = reference, tests, suite }) => ({
        calibrationMs: Math.min(calibrationMs, reference),
        tests: recordRun(tests, this.tests, this.samples, reference),
        suite: isReference ? addSuiteRun(suite, files) : suite,
      }));
      if (trouble) console.log(`\n⚠ ${trouble}`);
    } catch (error) {
      console.log(`\n⚠ Test times not saved: ${error.message}`);
    }
    try {
      logRun(place, {
        at: new Date().toISOString(), files: testModules.length, judged, over: over.length, shared, load: hundredths(runLoad), lines: rows.map(({ line }) => line),
      });
    } catch (error) {
      console.log(`\n⚠ Test run not logged: ${error.message}`);
    }
    // scripts/runTests.mjs names this file and copies it into the rerun log.
    if (process.env.RUN_TESTS_LOAD) writeFileSync(process.env.RUN_TESTS_LOAD, JSON.stringify(loadReport(this.failed, this.samples, reference)));
    // scripts/runTests.mjs hands these to the gate note.
    if (process.env.RUN_TESTS_WARNINGS) {
      const ran = [...this.tests, ...this.failed].map((t) => t.key);
      writeFileSync(process.env.RUN_TESTS_WARNINGS, JSON.stringify({ ran, rows, newFiles }));
    }
    if (fresh.length) {
      console.log(`\n⚠ New tests over budget: ${fresh.length}`);
      printCapped(fresh.map((t) => `  ⚠ ${overText(t)}  ${t.key}`));
    }
    if (shared) {
      console.log(`\n⚠ ${shownRows(rows).at(-1).line}`);
    } else if (over.length) {
      console.log(`\n⚠ Files to time alone, slower than their first suite runs: ${over.length}`);
      printCapped(over.map((f) => `  ⚠ ${slowerText(f)}  ${f.file}`));
    }

    const total = regressed.length + loaded.length + heavy;
    if (!total) return;
    console.log(`\nSlow tests: ${total} over ${seconds(this.threshold)} at load ${runLoad.toFixed(1)}×. ` +
      `${regressed.length} slower than their recent runs, ${loaded.length} slow from load, ${heavy} as usual.`);
    if (shared) return;
    printCapped([
      ...regressed.map((t) => `  ⚠ ${seconds(t.idle)} idle vs ${seconds(t.usual)} usual (${times(t)})  ${t.key}`),
      ...loaded.map((t) => `  · ${seconds(t.duration)} at load ${t.load.toFixed(1)}× (${seconds(t.idle)} idle)  ${t.key}`),
    ]);
  }
}
