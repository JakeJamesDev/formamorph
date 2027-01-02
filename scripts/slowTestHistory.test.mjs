import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { historyPlace, logRun, readHistory, updateHistory } from './slowTestHistory.mjs';

const FULL = JSON.stringify({ calibrationMs: 1, tests: { 'a.test.ts > old': [5, 6] } });
const addNew = (history) => ({ ...history, tests: { ...history.tests, 'b.test.ts > new': [7] } });
const NOW = { retries: 0, waitMs: 0 };

let dir;
let file;
let others = [];
const saved = () => JSON.parse(readFileSync(file, 'utf8'));
const names = () => readdirSync(path.dirname(file)).sort();
const broken = () => names().filter((name) => name.includes('.broken-')).map((name) => readFileSync(path.join(path.dirname(file), name), 'utf8'));

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'slow-history-'));
  file = path.join(dir, 'cache', 'history.json');
  mkdirSync(path.dirname(file));
});
afterEach(async () => {
  await Promise.all(others);
  others = [];
  rmSync(dir, { recursive: true, force: true });
});

const deadPid = () => spawnSync(process.execPath, ['-e', '']).pid;

/** Starts a process that runs `code` on the file, and waits until its first step is done. */
async function otherRun(code) {
  const script = `const fs = require('fs'); const [, file, full] = process.argv; ${code} console.log('up')`;
  const child = spawn(process.execPath, ['-e', script, file, FULL]);
  others.push(new Promise((resolve) => child.once('exit', resolve)));
  await new Promise((resolve) => child.stdout.once('data', resolve));
}

/** Leaves the file half-written, as another run's save does, until a second process completes it. */
async function halfWritten() {
  writeFileSync(file, FULL.slice(0, 20));
  await otherRun('setTimeout(() => fs.writeFileSync(file, full), 80);');
}

describe('readHistory', () => {
  it('is empty when there is no file', () => {
    expect(readHistory({ file })).toEqual({ calibrationMs: undefined, tests: {}, suite: {} });
  });

  it('waits for another run to finish writing the file', async () => {
    await halfWritten();
    expect(readHistory({ file })).toEqual({ ...JSON.parse(FULL), suite: {} });
  });

  it('throws when the only copy is broken, so no run takes it for an empty history', () => {
    writeFileSync(file, FULL.slice(0, 20));
    expect(() => readHistory({ file }, 0)).toThrow('no readable test history');
  });
});

describe('updateHistory', () => {
  it('starts a history in a folder that does not exist yet', () => {
    rmSync(path.dirname(file), { recursive: true });
    expect(updateHistory({ file }, addNew)).toBeNull();
    expect(saved().tests).toEqual({ 'b.test.ts > new': [7] });
  });

  it('keeps the recorded tests when another run was writing the file', async () => {
    await halfWritten();
    updateHistory({ file }, addNew);
    expect(saved().tests).toEqual({ 'a.test.ts > old': [5, 6], 'b.test.ts > new': [7] });
    expect(names()).toEqual(['history.json', 'history.json.previous']);
  });

  it('swaps the file in one step, so no run reads a half-written one', () => {
    writeFileSync(file, FULL);
    const before = path.join(dir, 'before.json');
    linkSync(file, before); // a write into the old file would show here too
    updateHistory({ file }, addNew);
    expect(readFileSync(before, 'utf8')).toBe(FULL);
    expect(Object.keys(saved().tests)).toHaveLength(2);
  });

  it('waits for a run that has the file open, which blocks the swap on Windows', async () => {
    writeFileSync(file, FULL);
    await otherRun('const fd = fs.openSync(file, "r"); setTimeout(() => fs.closeSync(fd), 80);');
    updateHistory({ file }, addNew);
    expect(Object.keys(saved().tests)).toHaveLength(2);
  });

  it('throws and leaves the path alone when the system refuses the read', () => {
    mkdirSync(file); // a read of a folder fails with a system error code
    expect(() => updateHistory({ file }, addNew, NOW)).toThrow();
    expect(names()).toEqual(['history.json']);
  });

  it('keeps every run of processes that save at the same moment', async () => {
    writeFileSync(file, FULL);
    writeFileSync(`${file}.lock`, String(deadPid())); // all four find it at once
    const module = new URL('./slowTestHistory.mjs', import.meta.url).href;
    const code = `const { updateHistory } = await import(${JSON.stringify(module)});
      const [, file, id] = process.argv;
      while (Date.now() < ${Date.now() + 1000});
      for (let i = 0; i < 10; i++) updateHistory({ file }, (h) => ({ ...h, tests: { ...h.tests, [id + '-' + i]: [i] } }));`;
    const exits = await Promise.all(['a', 'b', 'c', 'd'].map((id) => new Promise((resolve) => {
      spawn(process.execPath, ['--input-type=module', '-e', code, file, id], { stdio: 'inherit' }).once('exit', resolve);
    })));
    expect(exits).toEqual([0, 0, 0, 0]);
    expect(Object.keys(saved().tests)).toHaveLength(41);
    expect(names()).toEqual(['history.json', 'history.json.previous']);
  }, 60_000);
});

describe('a broken history', () => {
  it.each([['cut short', FULL.slice(0, 20)], ['valid JSON that holds no tests', '{}'], ['filled with zero bytes', '\0'.repeat(64)]])(
    'goes on from the save before it when it is %s', (_case, text) => {
      writeFileSync(file, FULL);
      updateHistory({ file }, addNew);
      updateHistory({ file }, (history) => ({ ...history, tests: { ...history.tests, 'c.test.ts > lost': [8] } }));
      writeFileSync(file, text);

      expect(Object.keys(readHistory({ file }, 0).tests)).toEqual(['a.test.ts > old', 'b.test.ts > new']);
      const trouble = updateHistory({ file }, (history) => ({ ...history, tests: { ...history.tests, 'd.test.ts > next': [9] } }), NOW);
      expect(trouble).toMatch(/unreadable and is now .*history\.json\.broken-\d+\. An earlier save goes on\.$/);
      expect(saved().tests).toEqual({ 'a.test.ts > old': [5, 6], 'b.test.ts > new': [7], 'd.test.ts > next': [9] });
      expect(broken()).toEqual([text]);
    });

  it('starts a new one only when no copy is readable, and keeps both as dated copies', () => {
    writeFileSync(file, 'one');
    writeFileSync(`${file}.previous`, 'two');
    const old = path.join(dir, 'old.json');
    writeFileSync(old, FULL); // from before the move, so its times are out of date
    expect(updateHistory({ file, old }, addNew, NOW)).toMatch(/ A new one starts\.$/);
    expect(saved().tests).toEqual({ 'b.test.ts > new': [7] });
    expect(broken().sort()).toEqual(['one', 'two']);
  });
});

describe('the lock', () => {
  const lock = () => `${file}.lock`;

  it('stops a save while a live run holds it, and changes nothing', () => {
    writeFileSync(file, FULL);
    writeFileSync(lock(), String(process.pid));
    expect(() => updateHistory({ file }, addNew, NOW)).toThrow('another run holds');
    expect(readFileSync(file, 'utf8')).toBe(FULL);
    expect(names()).toEqual(['history.json', 'history.json.lock']);
  });

  it('is taken over from a run that died, and from one whose process id is in use again', () => {
    writeFileSync(lock(), String(deadPid()));
    updateHistory({ file }, addNew, NOW);
    writeFileSync(lock(), String(process.pid));
    const hourAgo = Date.now() / 1000 - 3600;
    utimesSync(lock(), hourAgo, hourAgo);
    updateHistory({ file }, (history) => ({ ...history, tests: { ...history.tests, 'c.test.ts > after': [1] } }), NOW);
    expect(Object.keys(saved().tests)).toEqual(['b.test.ts > new', 'c.test.ts > after']);
    expect(names()).toEqual(['history.json', 'history.json.previous']);
  });

  it('is taken over by one run at a time, also after a run died in the takeover', () => {
    const guard = `${lock()}.takeover`;
    writeFileSync(lock(), String(deadPid()));
    writeFileSync(guard, '');
    expect(() => updateHistory({ file }, addNew, NOW)).toThrow('another run holds');
    expect(names()).toEqual(['history.json.lock', 'history.json.lock.takeover']);
    const hourAgo = Date.now() / 1000 - 3600;
    utimesSync(guard, hourAgo, hourAgo);
    updateHistory({ file }, addNew, { waitMs: 2000 });
    expect(names()).toEqual(['history.json']);
  });

  it('opens again after a save that failed', () => {
    expect(() => updateHistory({ file }, () => { throw new Error('no'); }, NOW)).toThrow('no');
    updateHistory({ file }, addNew, NOW);
    expect(saved().tests).toEqual({ 'b.test.ts > new': [7] });
  });
});

describe('the move to the git folder', () => {
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, stdio: 'ignore' });

  it('gives a worktree and the main checkout one file, and leaves a folder without git where it was', () => {
    const root = realpathSync.native(dir);
    const old = (cwd) => path.join(cwd, 'node_modules', '.cache', 'formamorph-slow-tests.json');
    expect(historyPlace(root)).toEqual({ file: old(root) });
    const main = path.join(root, 'main');
    mkdirSync(main);
    git(main, 'init', '-q');
    git(main, 'commit', '-q', '--allow-empty', '-m', 'base');
    git(main, 'worktree', 'add', '-q', path.join(root, 'ticket'));
    const shared = path.join(main, '.git', 'test-suite-times.json');
    expect(historyPlace(main)).toEqual({ file: shared, old: old(main) });
    expect(historyPlace(path.join(root, 'ticket'))).toEqual({ file: shared, old: old(path.join(root, 'ticket')) });
  });

  it('takes over every recorded run once, and then ignores the old file', () => {
    const old = path.join(dir, 'old.json');
    writeFileSync(old, FULL);
    expect(readHistory({ file, old }).tests).toEqual(JSON.parse(FULL).tests);
    updateHistory({ file, old }, addNew);
    expect(saved().tests).toEqual({ 'a.test.ts > old': [5, 6], 'b.test.ts > new': [7] });
    expect(readFileSync(old, 'utf8')).toBe(FULL);

    writeFileSync(old, JSON.stringify({ tests: { 'a.test.ts > old': [99] } }));
    updateHistory({ file, old }, (history) => history);
    expect(saved().tests['a.test.ts > old']).toEqual([5, 6]);
    rmSync(old); // as a dependency install does
    expect(readHistory({ file, old }).tests['a.test.ts > old']).toEqual([5, 6]);
  });
});

describe('logRun', () => {
  it('adds a line for each run and starts over when the log is full', () => {
    const log = path.join(path.dirname(file), 'history-runs.jsonl');
    logRun({ file }, { over: 1 });
    logRun({ file }, { over: 2 });
    expect(readFileSync(log, 'utf8')).toBe('{"over":1}\n{"over":2}\n');
    writeFileSync(log, 'x'.repeat(5_000_001));
    logRun({ file }, { over: 3 });
    expect(readFileSync(log, 'utf8')).toBe('{"over":3}\n');
    expect(names()).toContain('history-runs.jsonl.old');
  });
});
