import { describe, expect, it } from 'vitest';
import { REFERENCE_RUNS, SETUP, SHARED_FILES, addSuiteRun, judgeFiles, shownRows } from './suiteReference.mjs';
import { classify, warningRows } from './slowTestReporter.mjs';

const FILE = 'src/a.test.ts';
const run = (parts) => [{ file: FILE, parts }];
/** The references after a run for each of `times`, all of one file with one test. */
const after = (times) => times.reduce((suite, ms) => addSuiteRun(suite, run({ [SETUP]: 0, one: ms })), {});
const over = (suite, parts) => judgeFiles(run(parts), suite).over.map(({ usual, idle }) => [usual, idle]);

describe('a file\'s suite reference', () => {
  it('is the median of its first five runs and never moves', () => {
    const suite = after([400, 9000, 500, 600, 450, 5000, 5000, 5000, 5000, 5000]);
    expect(over(suite, { [SETUP]: 0, one: 5000 })).toEqual([[500, 5000]]);
  });

  it('judges nothing before the fifth run', () => {
    const suite = after(Array(REFERENCE_RUNS - 1).fill(100));
    expect(judgeFiles(run({ [SETUP]: 0, one: 9000 }), suite)).toEqual({ over: [], judged: 0 });
  });

  it('needs both twice the time and half a second more', () => {
    const slow = after(Array(5).fill(1000));
    expect(over(slow, { [SETUP]: 0, one: 1999 })).toEqual([]);
    expect(over(slow, { [SETUP]: 0, one: 2000 })).toEqual([[1000, 2000]]);
    const quick = after(Array(5).fill(100));
    expect(over(quick, { [SETUP]: 0, one: 599 })).toEqual([]);
    expect(over(quick, { [SETUP]: 0, one: 600 })).toEqual([[100, 600]]);
  });

  it('takes the median of the file, not of each test', () => {
    // Each run has one slow test, a different one each time, so every run of the file took 1,400 ms.
    const suite = Array.from({ length: 5 }, (_, slow) => run(Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`t${i}`, i === slow ? 1000 : 100]))))
      .reduce(addSuiteRun, {});
    expect(over(suite, { t0: 1400, t1: 1400, t2: 0, t3: 0, t4: 0 })).toEqual([[1400, 2800]]);
    expect(over(suite, { t0: 1300, t1: 1400, t2: 0, t3: 0, t4: 0 })).toEqual([]);
  });

  it('counts a slow setup', () => {
    expect(over(after(Array(5).fill(100)), { [SETUP]: 2000, one: 100 })).toEqual([[100, 2100]]);
  });

  it('leaves an added test out until it has five runs of its own', () => {
    let suite = after(Array(5).fill(100));
    const grown = { [SETUP]: 0, one: 100, added: 3000 };
    for (let i = 0; i < 5; i++) {
      expect(over(suite, grown)).toEqual([]);
      suite = addSuiteRun(suite, run(grown));
    }
    expect(over(suite, { ...grown, added: 7000 })).toEqual([[3100, 7100]]);
  });

  it('holds a test named like an object method', () => {
    const suite = Array(5).fill(run({ constructor: 100 })).reduce(addSuiteRun, {});
    expect(over(suite, { constructor: 900, toString: 900 })).toEqual([[100, 900]]);
  });

  it('names a slow drift that the check against the last five runs lets pass', () => {
    const drift = Array.from({ length: 30 }, (_, i) => 2000 * 1.1 ** i);
    let suite = {};
    let recent = [];
    const named = [];
    for (const ms of drift) {
      expect(classify([{ key: 'one', startTime: 0, duration: ms }], [], 1, 2000, { one: recent }).regressed).toEqual([]);
      named.push(over(suite, { one: ms }).length);
      suite = addSuiteRun(suite, run({ one: ms }));
      recent = [...recent, ms].slice(-5);
    }
    expect(named.at(-1)).toBe(1);
  });
});

describe('a cause that many files share', () => {
  const slowFiles = (count) => Array.from({ length: count }, (_, i) => ({ file: `src/${i}.test.ts`, idle: 2000 + i, usual: 1000, times: 2 + i / 1000 }));
  const slowTest = (key) => ({ key, file: key, idle: 6700, usual: 100, duration: 9000, load: 1.3, level: 'unit', budget: 250 });
  const rows = (count) => warningRows({ fresh: [slowTest('new')], files: slowFiles(count), regressed: [slowTest('regressed')], loaded: [slowTest('loaded')] });

  it('prints as one line that gives the count and the worst file, beside the new tests', () => {
    const shown = shownRows(rows(SHARED_FILES + 1));
    expect(shown.map(({ list }) => list)).toEqual(['new', 'file']);
    expect(shown[1].line).toBe('Shared cause: 11 files are over twice their usual suite time in one run. Worst: 2.0 s idle vs 1.0 s (2.0×)  src/10.test.ts');
  });

  it('leaves a line for each of ten files', () => {
    expect(shownRows(rows(SHARED_FILES))).toEqual(rows(SHARED_FILES));
  });
});
