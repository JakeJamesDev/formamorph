import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { runTests } from './runTests.mjs';

// Each case runs real vitest in a temp folder, so the report, the timeout and the unhandled error are vitest's own.
// The module cache is off: temp folders share one in the user folder, and a run that clears it breaks the rest.
const config = (extra = '') => `export default { test: { globals: true, environment: 'node', testTimeout: 500, fsModuleCache: false, include: ['*.case.mjs']${extra} } };\n`;
const NOTE_RUN = "appendFileSync('runs.log', 'x');";
const IMPORTS = "import { appendFileSync, existsSync, writeFileSync } from 'node:fs';\n";
const STARVED_ONCE = `${IMPORTS}describe('group', () => { it('starved', async () => {
  ${NOTE_RUN}
  if (existsSync('seen')) return;
  writeFileSync('seen', '');
  await new Promise(() => {});
}); });\n`;
const ALWAYS_TIMES_OUT = `${IMPORTS}it('hangs', async () => { ${NOTE_RUN} await new Promise(() => {}); });\n`;
const REAL_FAILURE = "it('is red', () => { expect(1).toBe(2); });\n";
const LEAKS_AN_ERROR = "it('leaks', async () => { Promise.reject(new Error('leaked')); await new Promise((r) => setTimeout(r, 50)); });\n";
const CRASHES_ITS_WORKER = "it('crashes', () => { process.kill(process.pid, 'SIGKILL'); });\n";

const folders = [];
const LOCAL_ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !['CI', 'GITHUB_RUN_ID', 'GITHUB_SHA', 'GITHUB_ACTIONS'].includes(key)));

/** A temp folder with a vitest config and the given case files. */
function project(cases, configExtra) {
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'run-tests-case-'));
  folders.push(cwd);
  writeFileSync(path.join(cwd, 'vitest.config.mjs'), config(configExtra));
  for (const [name, source] of Object.entries(cases)) writeFileSync(path.join(cwd, name), source);
  return cwd;
}

function run(cases, { args = ['run'], env = {}, configExtra, also } = {}) {
  const cwd = project(cases, configExtra);
  const { status, results, rerunGreen } = runTests(args, { cwd, also, env: { ...LOCAL_ENV, TEST_RERUN_LOG: 'reruns.jsonl', ...env } });
  const log = path.join(cwd, 'reruns.jsonl');
  const runs = path.join(cwd, 'runs.log');
  return {
    status,
    rerunGreen,
    passedFiles: results.passedFiles,
    logWritten: existsSync(log),
    records: existsSync(log) && statSync(log).isFile() ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [],
    runCount: existsSync(runs) ? readFileSync(runs, 'utf8').length : 0,
  };
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

/** The runner as the gate starts it, so the output holds vitest's lines and the runner's in printed order. */
function printed(cases, { args = ['run'], log = 'reruns.jsonl', configExtra } = {}) {
  const cwd = project(cases, configExtra);
  const script = fileURLToPath(new URL('./runTests.mjs', import.meta.url));
  const child = spawnSync(process.execPath, [script, ...args], { cwd, env: { ...LOCAL_ENV, TEST_RERUN_LOG: log, NO_COLOR: '1' }, encoding: 'utf8' });
  const lines = child.stdout.replace(/\r/g, '').trimEnd().split('\n');
  const start = lines.findLastIndex((line) => /^(?:Failed tests:|Red with no failed test:)/.test(line));
  return { status: child.status, output: child.stdout, block: start < 0 ? [] : lines.slice(start) };
}

describe('the failure block', () => {
  it('ends a red run with each failed test and the first line of its message', () => {
    const { status, block } = printed({
      'a.case.mjs': "describe('group', () => { it('is\\nred', () => { throw new Error('first line\\nsecond line'); }); it('is green', () => {}); });\n",
      'b.case.mjs': "import './missing.mjs';\nit('never loads', () => {});\n",
    });
    expect(status).toBe(1);
    expect(block[0]).toBe('Failed tests: 2');
    expect(block.slice(1).sort()).toEqual([
      '  ✗ a.case.mjs > group > is red: first line',
      expect.stringMatching(/^ {2}✗ b\.case\.mjs: Cannot find module '\.\/missing\.mjs'/),
    ]);
  }, 120_000);

  it('lists 20 failed tests and counts the rest', () => {
    const { block } = printed({ 'a.case.mjs': "for (let i = 0; i < 23; i++) it(`red ${i}`, () => { throw new Error(`boom ${i}`); });\n" });
    expect(block[0]).toBe('Failed tests: 23');
    expect(block.filter((line) => line.startsWith('  ✗ '))).toHaveLength(20);
    expect(block.at(-1)).toBe('  … and 3 more');
    expect(block.length).toBeLessThanOrEqual(25);
  }, 120_000);

  it('ends a run that is red from an unhandled error, with every test green, with one line that says so', () => {
    const { status, block } = printed({ 'a.case.mjs': LEAKS_AN_ERROR });
    expect(status).toBe(1);
    expect(block).toEqual(['Red with no failed test: 1 unhandled error, printed above.']);
  }, 120_000);

  it('says an unhandled error came with the failed tests', () => {
    const { block } = printed({ 'a.case.mjs': LEAKS_AN_ERROR, 'b.case.mjs': REAL_FAILURE });
    expect(block[0]).toBe('Failed tests: 1, with 1 unhandled error');
    expect(block).toHaveLength(2);
  }, 120_000);

  it('says the run broke when vitest exits red before any test', () => {
    const { block } = printed({ 'a.case.mjs': REAL_FAILURE }, { args: ['run', 'no-such-file'] });
    expect(block).toEqual(['Red with no failed test: the run broke before it reported (exit 1).']);
  }, 120_000);

  it('prints nothing when the timeouts went green alone', () => {
    const { status, block, output } = printed({ 'a.case.mjs': STARVED_ONCE });
    expect(status).toBe(0);
    expect(output).toContain('Green alone');
    expect(block).toEqual([]);
  }, 120_000);

  it('lists only the tests still red after the rerun', () => {
    const { status, block } = printed({ 'a.case.mjs': STARVED_ONCE, 'b.case.mjs': ALWAYS_TIMES_OUT });
    expect(status).toBe(1);
    expect(block).toEqual(['Failed tests: 1', '  ✗ b.case.mjs > hangs: Test timed out in 500ms.']);
  }, 120_000);

  it('says the run did not finish when the rerun dies before it reports', () => {
    // The first run times out; the rerun kills vitest's main process, so no rerun report or outcome exists.
    const diesAlone = `${IMPORTS}it('starved', async () => {
      if (existsSync('seen')) process.kill(process.ppid, 'SIGKILL');
      writeFileSync('seen', '');
      await new Promise(() => {});
    });\n`;
    const { block } = printed({ 'a.case.mjs': diesAlone }, { configExtra: ", pool: 'forks'" });
    expect(block).toEqual(['Failed tests: 1, and the run did not finish', '  ✗ a.case.mjs > starved: Test timed out in 500ms.']);
  }, 120_000);

  it('names the rerun log when a green rerun cannot write it', () => {
    const { status, block } = printed({ 'a.case.mjs': STARVED_ONCE }, { log: '.' });
    expect(status).toBe(1);
    expect(block).toEqual([expect.stringMatching(/^Red with no failed test: could not write the rerun log .+\.$/)]);
  }, 120_000);
});

describe('runTests', () => {
  it('reruns a forced timeout alone, passes on green, and records the test, the file and the result', () => {
    const { status, records, runCount, passedFiles, rerunGreen } = run({ 'a.case.mjs': STARVED_ONCE });
    expect(status).toBe(0);
    expect(runCount).toBe(2);
    expect(rerunGreen).toEqual(['a.case.mjs > group > starved']);
    expect(passedFiles).toEqual(['a.case.mjs']);
    expect(records).toEqual([expect.objectContaining({
      test: 'a.case.mjs > group > starved',
      file: 'a.case.mjs',
      result: 'passed-alone',
      message: expect.stringMatching(/^Test timed out in 500ms/),
      source: 'local',
    })]);
    // The timeout is 500 ms, so the first run's own duration and load are the ones recorded.
    expect(records[0].durationMs).toBeGreaterThanOrEqual(500);
    expect(records[0].load).toBeGreaterThanOrEqual(1);
  }, 120_000);

  it('names a test a rerun of the named-file call turned green', () => {
    const { status, rerunGreen } = run({ 'a.case.mjs': "it('is green', () => {});\n", 'b.case.mjs': STARVED_ONCE }, { args: ['run', 'a.case.mjs'], also: ['b.case.mjs'] });
    expect(status).toBe(0);
    expect(rerunGreen).toEqual(['b.case.mjs > group > starved']);
  }, 120_000);

  it('stays red when the rerun times out again, and ties a CI record to its run and shard', () => {
    const { status, records, rerunGreen } = run(
      { 'a.case.mjs': ALWAYS_TIMES_OUT },
      { args: ['run', '--shard=1/1'], env: { CI: 'true', GITHUB_RUN_ID: '4242', GITHUB_SHA: 'abc' } },
    );
    expect(status).toBe(1);
    expect(rerunGreen).toEqual([]);
    expect(records).toEqual([expect.objectContaining({
      test: 'a.case.mjs > hangs', result: 'failed-alone', source: 'ci', run: '4242', shard: 1, sha: 'abc',
    })]);
  }, 120_000);

  it('never retries a real failure, even beside a timeout that would pass alone', () => {
    const { status, records, runCount, logWritten } = run({ 'a.case.mjs': STARVED_ONCE, 'b.case.mjs': REAL_FAILURE });
    expect(status).toBe(1);
    expect(runCount).toBe(1);
    expect(records).toEqual([]);
    expect(logWritten).toBe(true);
  }, 120_000);

  it('stays red on a green rerun it cannot record', () => {
    // The log path is a folder, so the append fails.
    const { status, runCount, passedFiles } = run({ 'a.case.mjs': STARVED_ONCE, 'b.case.mjs': "it('is green', () => {});\n" }, { env: { TEST_RERUN_LOG: '.' } });
    expect(status).toBe(1);
    expect(runCount).toBe(2);
    expect(passedFiles).toEqual(['b.case.mjs']);
  }, 120_000);

  it('stays red on a timeout plus a crashed worker', () => {
    // One file at a time, larger file first: the timeout lands before the crash, and no worker outlives the run.
    const { status, records, runCount } = run(
      { 'a.case.mjs': STARVED_ONCE, 'b.case.mjs': CRASHES_ITS_WORKER },
      { configExtra: ', fileParallelism: false' },
    );
    expect(status).toBe(1);
    expect(runCount).toBe(1);
    expect(records).toEqual([]);
  }, 120_000);

  it('stays red on a timeout plus an unhandled error, which a rerun of the timeout alone would turn green', () => {
    const { status, records, runCount } = run({ 'a.case.mjs': STARVED_ONCE, 'b.case.mjs': LEAKS_AN_ERROR });
    expect(status).toBe(1);
    expect(runCount).toBe(1);
    expect(records).toEqual([]);
  }, 120_000);
});
