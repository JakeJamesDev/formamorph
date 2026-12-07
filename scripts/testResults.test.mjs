// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { mergeResults, readResults } from './testResults.mjs';

const failure = '<failure message="expected 1 to be 2&#10;" type="AssertionError">\nstack\n</failure>';
const KINDS = { pass: '', fail: failure, skip: '<skipped/>' };
const suite = (file, kinds, failures = kinds.filter((kind) => kind === 'fail').length) => [
  `<testsuite name="${file}" tests="${kinds.length}" failures="${failures}" errors="0" skipped="0" time="1">`,
  ...kinds.map((kind, i) => `<testcase classname="${file}" name="case ${i}" time="0.1">${KINDS[kind]}</testcase>`),
  '</testsuite>',
].join('\n');
const run = (suites, outcome = {}) => ({ junit: `<testsuites>\n${suites.join('\n')}\n</testsuites>`, outcome: { reason: 'failed', unhandled: 0, ...outcome } });

describe('readResults', () => {
  it('returns the files that passed, and each failed test', () => {
    const { failed, passedFiles } = readResults(run([
      suite('green.test.ts', ['pass', 'pass']),
      suite('part.test.ts', ['pass', 'skip']),
      suite('red.test.ts', ['pass', 'fail']),
    ]));
    expect(passedFiles).toEqual(['green.test.ts', 'part.test.ts']);
    expect(failed).toEqual([expect.objectContaining({ file: 'red.test.ts', name: 'case 1', test: 'red.test.ts > case 1' })]);
  });

  it('does not count a file where no test ran', () => {
    expect(readResults(run([suite('skipped.test.ts', ['skip', 'skip'])])).passedFiles).toEqual([]);
  });

  it('does not count a suite that counts a failure the report carries no element for', () => {
    expect(readResults(run([suite('odd.test.ts', ['pass'], 1)])).passedFiles).toEqual([]);
  });

  it('takes the rerun\'s verdict for the retried files, and the first for the rest', () => {
    const first = run([suite('starved.test.ts', ['fail']), suite('hung.test.ts', ['fail']), suite('other.test.ts', ['pass'])]);
    const rerun = { ...run([suite('starved.test.ts', ['pass']), suite('hung.test.ts', ['fail'])]), files: ['starved.test.ts', 'hung.test.ts'] };
    const { failed, passedFiles } = readResults(first, rerun);
    expect(failed.map(({ file }) => file)).toEqual(['hung.test.ts']);
    expect(passedFiles.sort()).toEqual(['other.test.ts', 'starved.test.ts']);
  });

  it('keeps the first verdict of a retried file the rerun never reported', () => {
    const rerun = { ...run([]), files: ['lost.test.ts'] };
    expect(readResults(run([suite('lost.test.ts', ['fail'])]), rerun).failed.map(({ file }) => file)).toEqual(['lost.test.ts']);
  });

  it('counts a file the rerun ran beside the retried ones when it went red there', () => {
    const first = run([suite('a.test.ts', ['fail']), suite('a.test.tsx', ['pass']), suite('b.test.ts', ['pass'])]);
    const rerun = { ...run([suite('a.test.ts', ['pass']), suite('a.test.tsx', ['fail']), suite('b.test.ts', ['skip'])]), files: ['a.test.ts'] };
    const { failed, passedFiles } = readResults(first, rerun);
    expect(failed.map(({ file }) => file)).toEqual(['a.test.tsx']);
    expect(passedFiles.sort()).toEqual(['a.test.ts', 'b.test.ts']);
  });

  it('does not count the retried files of a rerun that left no trace', () => {
    const first = run([suite('starved.test.ts', ['fail']), suite('other.test.ts', ['pass'])]);
    const rerun = { ...run([suite('starved.test.ts', ['pass'])]), files: ['starved.test.ts'] };
    expect(readResults(first, { ...rerun, logged: false }).passedFiles).toEqual(['other.test.ts']);
    expect(readResults(first, { ...rerun, logged: true }).passedFiles.sort()).toEqual(['other.test.ts', 'starved.test.ts']);
  });

  it('names every file in a report, whatever its verdict, and not the unhandled errors', () => {
    const { reported } = readResults(run([suite('green.test.ts', ['pass']), suite('skipped.test.ts', ['skip']), suite('red.test.ts', ['fail']), suite('vitest unhandled errors', ['fail'])]));
    expect(reported).toEqual(['green.test.ts', 'skipped.test.ts', 'red.test.ts']);
  });

  it('returns no passed files after an unhandled error', () => {
    const results = readResults(run([suite('green.test.ts', ['pass'])], { unhandled: 1 }));
    expect(results).toMatchObject({ passedFiles: [], unhandled: 1, finished: true });
  });

  it('returns no passed files from an interrupted run', () => {
    const results = readResults(run([suite('green.test.ts', ['pass'])], { reason: 'interrupted' }));
    expect(results).toMatchObject({ passedFiles: [], finished: false });
  });

  it('returns no passed files from a run that wrote no outcome', () => {
    const results = readResults({ ...run([suite('green.test.ts', ['pass'])]), outcome: null });
    expect(results).toMatchObject({ passedFiles: [], finished: false });
  });

  it('returns no passed files when the rerun broke', () => {
    const rerun = { ...run([suite('starved.test.ts', ['pass'])]), outcome: null, files: ['starved.test.ts'] };
    expect(readResults(run([suite('starved.test.ts', ['fail']), suite('other.test.ts', ['pass'])]), rerun).passedFiles).toEqual([]);
  });
});

describe('mergeResults', () => {
  it('keeps both calls\' failures, passes and reports, sums the unhandled errors, and is finished only when both are', () => {
    const selection = readResults(run([suite('green.test.ts', ['pass']), suite('red.test.ts', ['fail'])]));
    const named = readResults(run([suite('named.test.mjs', ['fail', 'pass'])], { reason: 'interrupted', unhandled: 1 }));
    const merged = mergeResults(selection, named);
    expect(merged.failed.map(({ file }) => file)).toEqual(['red.test.ts', 'named.test.mjs']);
    expect(merged).toMatchObject({ passedFiles: ['green.test.ts'], reported: ['green.test.ts', 'red.test.ts', 'named.test.mjs'], unhandled: 1, finished: false });
  });
});
