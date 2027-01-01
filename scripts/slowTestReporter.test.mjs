import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, it, expect, vi } from 'vitest';
import SlowTestReporter, { BUDGET_MS, assess, classify, fileParts, loadFactor, loadReport, newTests, overBudget, recordRun, warningRows, calibrate } from './slowTestReporter.mjs';

// The idle loop takes 10 ms; from t=10 000 on, the machine runs three times slower.
const REFERENCE = 10;
const samples = [
  { at: 0, ms: 10 },
  { at: 5_000, ms: 10 },
  { at: 10_000, ms: 30 },
  { at: 15_000, ms: 30 },
  { at: 20_000, ms: 30 },
];

describe('calibrate', () => {
  afterEach(() => vi.restoreAllMocks());

  /** A clock on which each loop takes `loopMs(loop, ms of work so far)`. */
  function loopsTake(loopMs) {
    let clock = 0;
    let calls = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      if (calls++ % 2) clock += loopMs(calls / 2 - 1, clock);
      return clock;
    });
  }

  it('reads the full clock speed on a CPU that slowed down while it was idle', () => {
    loopsTake((_loop, worked) => (worked < 6 ? 1.6 : 0.3));
    expect(calibrate()).toBeCloseTo(0.3);
  });

  it('still reads the load when one loop of the warm-up was lucky', () => {
    loopsTake((loop) => (loop === 4 ? 0.3 : 0.6));
    expect(calibrate()).toBeCloseTo(0.6);
  });
});

describe('loadFactor', () => {
  it('reads the load from the samples inside the window', () => {
    expect(loadFactor(samples, 0, 5_000, REFERENCE)).toBe(1);
    expect(loadFactor(samples, 10_000, 20_000, REFERENCE)).toBe(3);
  });

  it('falls back to the run median when no sample falls inside', () => {
    expect(loadFactor(samples, 6_000, 7_000, REFERENCE)).toBe(3);
  });

  it('never reports a machine faster than idle', () => {
    expect(loadFactor([{ at: 0, ms: 5 }], 0, 1, REFERENCE)).toBe(1);
  });

  it('follows the run median as samples arrive', () => {
    const arriving = [{ at: 0, ms: 10 }];
    expect(loadFactor(arriving, 100, 200, REFERENCE)).toBe(1);
    arriving.push({ at: 5_000, ms: 30 }, { at: 10_000, ms: 30 });
    expect(loadFactor(arriving, 100, 200, REFERENCE)).toBe(3);
  });

  // A suite has 50,000 short tests, and a median per test blocked the main process past Vitest's worker-stop limit.
  it('reads the samples for the run median once, however many tests fall between samples', () => {
    let reads = 0;
    const counted = samples.map(({ at, ms }) => ({ at, get ms() { reads++; return ms; } }));
    const short = Array.from({ length: 50 }, (_, i) => ({ key: `t${i}`, startTime: 6_000 + i, duration: 1 }));
    recordRun({}, short, counted, REFERENCE);
    expect(reads).toBe(samples.length);
  });
});

describe('loadReport', () => {
  it('gives each failed test its duration and the load over its own window, beside the run\'s load', () => {
    const failed = [{ key: 'quiet', startTime: 0, duration: 5_000.4 }, { key: 'starved', startTime: 10_000, duration: 10_000 }];
    expect(loadReport(failed, samples, REFERENCE)).toEqual({
      load: 3,
      tests: { quiet: { durationMs: 5000, load: 1 }, starved: { durationMs: 10_000, load: 3 } },
    });
  });
});

describe('classify', () => {
  const test = (key, startTime, duration) => ({ key, startTime, duration });
  const history = { heavy: [3000, 3100, 2900], regressed: [1500, 1400, 1600], starved: [1500] };

  it('flags only a test slower than its own recent runs once load is taken out', () => {
    const { regressed, loaded, heavy } = classify([
      test('starved', 10_000, 4_500), // 1.5 s idle under 3× load: slow only from load
      test('heavy', 10_000, 9_000), // 3 s idle, as it always runs
      test('regressed', 0, 3_200), // 3.2 s idle against a 1.5 s median
      test('new', 0, 2_500), // no history yet: heavy, not a regression
      test('fast', 0, 500),
    ], samples, REFERENCE, 2000, history);
    expect(regressed.map((t) => [t.key, Math.round(t.idle), t.usual])).toEqual([['regressed', 3200, 1500]]);
    expect(loaded.map((t) => [t.key, Math.round(t.idle)])).toEqual([['starved', 1500]]);
    expect(heavy).toBe(2);
  });
});

describe('recordRun', () => {
  it('adds each test\'s idle cost and keeps the last five runs', () => {
    const next = recordRun({ a: [1, 2, 3, 4, 5] }, [{ key: 'a', startTime: 10_000, duration: 600 }, { key: 'b', startTime: 0, duration: 40 }], samples, REFERENCE);
    expect(next).toEqual({ a: [2, 3, 4, 5, 200], b: [40] });
  });
});

describe('fileParts', () => {
  it('takes load out of each test and of the setup, and adds up tests that share a name', () => {
    const test = (name, startTime, duration) => ({ name, startTime, duration });
    const files = [
      { file: 'busy', duration: 1500, tests: [test('a', 10_000, 300), test('twin', 11_000, 300), test('twin', 12_000, 600)] },
      { file: 'concurrent', duration: 500, tests: [test('a', 0, 400), test('b', 0, 400)] },
      { file: 'skipped', duration: 0, tests: [] },
    ];
    expect(fileParts(files, samples, REFERENCE)).toEqual([
      { file: 'busy', parts: { '': 100, a: 100, twin: 300 } },
      { file: 'concurrent', parts: { '': 0, a: 400, b: 400 } },
    ]);
  });
});

describe('overBudget', () => {
  const test = (file, startTime, duration) => ({ key: file, file, startTime, duration });

  it('holds each test to its own level\'s budget, with load taken out', () => {
    const over = overBudget([
      test('src/lib/a.test.ts', 0, BUDGET_MS.unit), // unit at its budget
      test('src/lib/b.test.ts', 10_000, 600), // 200 ms idle under 3× load
      test('src/components/c.test.tsx', 0, 1000), // under the component budget
      test('src/views/d.test.tsx', 0, 4000), // under the view budget
      test('scripts/e.test.mjs', 0, 2500),
      test('src/lib/scan.test.ts', 0, 2500), // always run, so a scan
    ], samples, REFERENCE, { 'src/lib/scan.test.ts': true });
    expect(over.map((t) => [t.file, t.level, t.budget])).toEqual([
      ['src/lib/a.test.ts', 'unit', 250],
      ['scripts/e.test.mjs', 'script', 2000],
      ['src/lib/scan.test.ts', 'scan', 2000],
    ]);
  });
});

describe('newTests', () => {
  const test = (file, name) => ({ file, key: `${file} > ${name}` });
  const full = [1, 1, 1, 1, 1];
  const history = {
    'changed.test.ts > kept': full,
    'changed.test.ts > reads 2 items': full, // an `.each` row: the file's text holds only `reads %i items`
    'changed.test.ts > four runs': [1, 1, 1, 1],
    'unchanged.test.ts > four runs': [1, 1, 1, 1],
  };
  const tests = [
    test('changed.test.ts', 'kept'),
    test('changed.test.ts', 'reads 2 items'),
    test('changed.test.ts', 'four runs'),
    test('changed.test.ts', 'added'),
    test('added.test.ts', 'anything'),
    test('unchanged.test.ts', 'four runs'),
    test('unchanged.test.ts', 'never run'),
  ];
  const changedIn = () => new Set(['changed.test.ts', 'added.test.ts']);

  it('counts a test with under five runs in a changed file, old file or new', () => {
    expect(newTests(tests, history, changedIn).map((t) => t.key))
      .toEqual(['changed.test.ts > four runs', 'changed.test.ts > added', 'added.test.ts > anything']);
  });

  it('counts none with no history at all, or outside git', () => {
    expect(newTests(tests, {}, changedIn)).toEqual([]);
    expect(newTests(tests, history, () => null)).toEqual([]);
  });
});

describe('a run\'s warnings', () => {
  const test = (name, startTime, duration) => ({ key: `a.test.ts > ${name}`, file: 'src/lib/a.test.ts', startTime, duration });
  const history = { 'a.test.ts > regressed': [1500, 1500, 1500, 1500, 1500], 'a.test.ts > starved': [1500, 1500, 1500, 1500, 1500] };
  const changedIn = () => new Set(['src/lib/a.test.ts']);

  it('writes one line for a new test over budget, a regressed one and one slow from load', () => {
    const verdicts = assess([
      test('regressed', 0, 3200),
      test('starved', 10_000, 4500), // 1.5 s idle under 3× load
      test('added', 0, 300),
    ], samples, REFERENCE, 2000, history, { changedIn });
    expect(warningRows(verdicts).map((row) => [row.list, row.line])).toEqual([
      ['new', 'New test over budget: 0.3 s idle, unit budget 0.3 s  a.test.ts > added'],
      ['regressed', 'Slower than usual: 3.2 s idle vs 1.5 s (2.1×)  a.test.ts > regressed'],
      ['loaded', 'Slow from load: 4.5 s at load 3.0× (1.5 s idle)  a.test.ts > starved'],
    ]);
  });
});

describe('the files that hold new tests', () => {
  it('lists each once, those with a red new test too, and none without a new test', () => {
    const test = (file, name) => ({ file, key: `${file} > ${name}`, startTime: 0, duration: 1 });
    const history = { 'old.test.ts > kept': [1, 1, 1, 1, 1] };
    const { newFiles, fresh } = assess([test('b.test.ts', 'one'), test('b.test.ts', 'two'), test('old.test.ts', 'kept')], samples, REFERENCE, 2000, history,
      { changedIn: (files) => new Set(files), failed: [{ ...test('a.test.ts', 'red'), duration: 9000 }] });
    expect(newFiles).toEqual(['a.test.ts', 'b.test.ts']);
    expect(fresh).toEqual([]);
  });
});

// A real vitest run in a temp repo whose branch adds slow tests, with this reporter attached.
describe('the new-test budget warning', () => {
  const vitest = path.join(path.dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs');
  const reporter = fileURLToPath(new URL('./slowTestReporter.mjs', import.meta.url)).replace(/\\/g, '/');
  // A wall-clock sleep: up to 4× load it still reads past the 250 ms unit budget at idle.
  const SLOW = (title) => `it.concurrent('${title}', async () => { await new Promise((r) => setTimeout(r, 1000)); });\n`;
  const folders = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
  });

  /** A temp git repo with a vitest config, and git run in it without the user's hooks. The module cache is off: temp folders share one in the user folder, and a run that clears it breaks the rest. */
  function repo(settings = '') {
    const cwd = mkdtempSync(path.join(os.tmpdir(), 'slow-new-test-'));
    folders.push(cwd);
    const hooks = path.join(cwd, '.no-hooks');
    mkdirSync(hooks);
    const git = (...args) => spawnSync('git', ['-c', `core.hooksPath=${hooks}`, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    writeFileSync(path.join(cwd, '.gitignore'), '.no-hooks\nnode_modules\n');
    writeFileSync(path.join(cwd, 'vitest.config.mjs'), `export default { test: { globals: true, environment: 'node', fsModuleCache: false, include: ['*.case.mjs'], ${settings} } };\n`);
    return { cwd, git };
  }

  const FULL = [1000, 1000, 1000, 1000, 1000];
  /** The timing history a checkout starts with; no file is a checkout such as CI. */
  function remember(cwd, tests, calibrationMs) {
    mkdirSync(path.join(cwd, 'node_modules/.cache'), { recursive: true });
    writeFileSync(path.join(cwd, 'node_modules/.cache/formamorph-slow-tests.json'), JSON.stringify({ calibrationMs, tests }));
  }

  /** A temp repo with one base commit, an uncommitted file of 16 slow tests, and a history of some other test. */
  function manySlow() {
    const { cwd, git } = repo('slowTestThreshold: 500, maxConcurrency: 20');
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    writeFileSync(path.join(cwd, 'many.case.mjs'), Array.from({ length: 16 }, (_, i) => SLOW(`slow ${i}`)).join(''));
    remember(cwd, { 'other > test': FULL });
    return cwd;
  }

  // A gate run of this file sets scripts/runTests.mjs's variables, which would point the inner run at the repo's own files.
  const OWN_ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('RUN_TESTS_')));
  const report = (cwd) => spawnSync(process.execPath, [vitest, 'run', '--reporter=default', `--reporter=${reporter}`], { cwd, encoding: 'utf8', env: OWN_ENV });
  const linesOf = (run) => run.stdout.replace(/\r/g, '').split('\n');

  it('prints 10 lines of the slow list, across both kinds, and counts the rest', () => {
    const cwd = manySlow();
    // A tiny idle reference reads as heavy load: the 8 tests with a history regressed, the other 8 are slow from load.
    remember(cwd, Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`many.case.mjs > slow ${i}`, [0.000001]])), 0.0001);

    const lines = linesOf(report(cwd));
    const start = lines.findIndex((line) => line.startsWith('Slow tests: 16 over'));
    expect(lines[start]).toContain('8 slower than their recent runs, 8 slow from load');
    const list = lines.slice(start + 1).filter((line) => /^ {2}[⚠·…] /.test(line));
    expect(list).toHaveLength(11);
    expect(list.filter((line) => line.startsWith('  ⚠ '))).toHaveLength(8);
    expect(list.at(-1)).toBe('  … and 6 more');
  }, 60_000);

  it('prints 10 lines of the new-test list and counts the rest', () => {
    const lines = linesOf(report(manySlow()));
    const head = lines.indexOf('⚠ New tests over budget: 16');
    expect(head).toBeGreaterThan(-1);
    expect(lines.slice(head + 1, head + 12).filter((line) => line.includes('unit budget'))).toHaveLength(10);
    expect(lines[head + 11]).toBe('  … and 6 more');
  }, 60_000);

  it('names each slow new test in a changed file and leaves the run green', () => {
    const { cwd, git } = repo();
    writeFileSync(path.join(cwd, 'old.case.mjs'), SLOW('old slow'));
    writeFileSync(path.join(cwd, 'still.case.mjs'), SLOW('still slow'));
    writeFileSync(path.join(cwd, 'before.case.mjs'), SLOW('moved slow'));
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    git('checkout', '-q', '-b', 'feature');
    git('mv', 'before.case.mjs', 'after.case.mjs');
    writeFileSync(path.join(cwd, 'fresh.case.mjs'), SLOW('fresh slow'));
    git('add', 'fresh.case.mjs');
    git('commit', '-q', '-m', 'add a file and move one');
    writeFileSync(path.join(cwd, 'old.case.mjs'), SLOW('old slow') + SLOW('added slow')); // uncommitted
    writeFileSync(path.join(cwd, 'loose.case.mjs'), SLOW('loose slow')); // untracked
    remember(cwd, { 'old.case.mjs > old slow': FULL, 'still.case.mjs > still slow': [1000] });

    const run = report(cwd);
    const warned = linesOf(run).filter((line) => line.includes('⚠') && line.includes('unit budget'));
    expect(run.status).toBe(0);
    expect(warned.map((line) => line.trim().split('  ').pop()).sort())
      .toEqual(['after.case.mjs > moved slow', 'fresh.case.mjs > fresh slow', 'loose.case.mjs > loose slow', 'old.case.mjs > added slow']);
  }, 60_000);

  it('names no new test in a checkout with no timing history', () => {
    const { cwd, git } = repo();
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    writeFileSync(path.join(cwd, 'fresh.case.mjs'), SLOW('fresh slow'));
    const lines = linesOf(report(cwd));
    expect(lines.filter((line) => line.includes('unit budget'))).toEqual([]);
  }, 60_000);

  describe('the suite references', () => {
    const TIMES = '.git/test-suite-times.json';
    const readTimes = (cwd) => JSON.parse(readFileSync(path.join(cwd, TIMES), 'utf8'));
    const SETUP_CASE = "beforeAll(async () => { await new Promise((r) => setTimeout(r, 300)); });\nit('quick', () => {});\n";

    it('come from the green files of a run that fills every worker, and the times move to the git folder', () => {
      const { cwd } = repo('maxWorkers: 2');
      writeFileSync(path.join(cwd, 'a.case.mjs'), SETUP_CASE);
      writeFileSync(path.join(cwd, 'b.case.mjs'), "it('is green', () => {});\nit('is red', () => { expect(1).toBe(2); });\n");
      remember(cwd, { 'other > test': FULL });
      report(cwd);
      const { tests, suite } = readTimes(cwd);
      expect(Object.keys(suite)).toEqual(['a.case.mjs']);
      expect(Object.keys(suite['a.case.mjs']).sort()).toEqual(['', 'quick']);
      // A 300 ms wait, which reads past 5 ms at up to 60× load. A file with no setup reads about 1 ms.
      expect(suite['a.case.mjs'][''][0]).toBeGreaterThan(5);
      expect(tests['other > test']).toEqual(FULL);
      expect(Object.keys(tests).sort()).toEqual(['a.case.mjs > quick', 'b.case.mjs > is green', 'other > test']);
    }, 60_000);

    /**
     * The end of a run on 2 workers at a load of 1, in this process: each file has one test that took 3 s, and a
     * reference of 1 s for it.
     */
    function endRun(count, config = {}) {
      const ms = 3000;
      const { cwd } = repo();
      const files = Array.from({ length: count }, (_, i) => `f${i}.case.mjs`);
      const suite = Object.fromEntries(files.map((file) => [file, { waits: FULL }]));
      writeFileSync(path.join(cwd, TIMES), JSON.stringify({ calibrationMs: 1, tests: {}, suite }));
      const output = [];
      vi.spyOn(process, 'cwd').mockReturnValue(cwd);
      vi.spyOn(console, 'log').mockImplementation((text) => output.push(...text.split('\n')));
      // A gate run of this file sets these, and they name the gate's own files.
      for (const name of Object.keys(process.env)) if (name.startsWith('RUN_TESTS_')) vi.stubEnv(name, undefined);
      try {
        const run = new SlowTestReporter();
        run.onInit({ config: { maxWorkers: 2, ...config } });
        run.samples = [{ at: 0, ms: 1 }];
        run.onTestRunEnd(files.map((file) => ({
          moduleId: path.join(cwd, file),
          state: () => 'passed',
          diagnostic: () => ({ duration: ms + 40 }),
          children: { allTests: () => [{ fullName: 'waits', diagnostic: () => ({ duration: ms, startTime: 0 }) }] },
        })));
      } finally {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
      }
      const log = JSON.parse(readFileSync(path.join(cwd, '.git/test-suite-times-runs.jsonl'), 'utf8'));
      return { output, log, suite: readTimes(cwd).suite };
    }

    it('name each slow file, record the count, and grow from a run that fills the workers', () => {
      const { output, log, suite } = endRun(2);
      expect(output).toEqual(['', '⚠ Files to time alone, slower than their first suite runs: 2',
        '  ⚠ 3.0 s idle vs 1.0 s (3.0×)  f0.case.mjs', '  ⚠ 3.0 s idle vs 1.0 s (3.0×)  f1.case.mjs']);
      expect(log).toMatchObject({ files: 2, judged: 2, over: 2, shared: false });
      expect(suite['f0.case.mjs']).toEqual({ waits: FULL, '': [40] });
    });

    it.each([
      ['fewer files than workers', 1, {}],
      ['one worker', 1, { maxWorkers: 1 }],
      ['its tests filtered by name', 2, { testNamePattern: /waits/ }],
    ])('take nothing from a run with %s, which still names its slow files', (_case, count, config) => {
      const { log, suite } = endRun(count, config);
      expect(log).toMatchObject({ files: count, over: count });
      expect(suite['f0.case.mjs']).toEqual({ waits: FULL });
    });

    it('print one line for a shared cause, keep every line in the run log, and take no time from that run', () => {
      const { output, log, suite } = endRun(11);
      expect(output).toEqual(['', expect.stringMatching(/^⚠ Shared cause: 11 files .* Worst: 3\.0 s idle vs 1\.0 s \(3\.0×\) {2}f0\.case\.mjs$/)]);
      expect(log).toMatchObject({ files: 11, over: 11, shared: true });
      expect(log.lines.filter((line) => line.startsWith('Time this file alone'))).toHaveLength(11);
      expect(suite['f0.case.mjs']).toEqual({ waits: FULL });
    });
  });

  it('runs green with no git, no history and no home folder to read', () => {
    const cwd = mkdtempSync(path.join(os.tmpdir(), 'slow-no-git-'));
    folders.push(cwd);
    writeFileSync(path.join(cwd, 'vitest.config.mjs'), "export default { test: { globals: true, environment: 'node', fsModuleCache: false, include: ['*.case.mjs'] } };\n");
    writeFileSync(path.join(cwd, 'a.case.mjs'), "it('is green', () => {});\n");
    const run = spawnSync(process.execPath, [vitest, 'run', '--reporter=default', `--reporter=${reporter}`],
      { cwd, encoding: 'utf8', env: { ...OWN_ENV, HOME: path.join(cwd, 'none'), USERPROFILE: path.join(cwd, 'none') } });
    expect(run.status).toBe(0);
    expect(run.stdout).not.toContain('⚠');
    expect(existsSync(path.join(cwd, 'node_modules/.cache/formamorph-slow-tests.json'))).toBe(true);
  }, 60_000);
});
