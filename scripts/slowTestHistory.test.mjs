// @vitest-environment node
import { spawn } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readHistory, updateHistory } from './slowTestHistory.mjs';

const FULL = JSON.stringify({ calibrationMs: 1, tests: { 'a.test.ts > old': [5, 6] } });
const addNew = ({ calibrationMs, tests }) => ({ calibrationMs, tests: { ...tests, 'b.test.ts > new': [7] } });

let dir;
let file;
let others = [];
const saved = () => JSON.parse(readFileSync(file, 'utf8'));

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
    expect(readHistory(file)).toEqual({ calibrationMs: undefined, tests: {} });
  });

  it('waits for another run to finish writing the file', async () => {
    await halfWritten();
    expect(readHistory(file)).toEqual(JSON.parse(FULL));
  });
});

describe('updateHistory', () => {
  it('starts a history in a folder that does not exist yet', () => {
    rmSync(path.dirname(file), { recursive: true });
    updateHistory(file, addNew);
    expect(saved().tests).toEqual({ 'b.test.ts > new': [7] });
  });

  it('keeps the recorded tests when another run was writing the file', async () => {
    await halfWritten();
    updateHistory(file, addNew);
    expect(saved().tests).toEqual({ 'a.test.ts > old': [5, 6], 'b.test.ts > new': [7] });
    expect(readdirSync(path.dirname(file))).toEqual(['history.json']);
  });

  it('swaps the file in one step, so no run reads a half-written one', () => {
    writeFileSync(file, FULL);
    const before = path.join(dir, 'before.json');
    linkSync(file, before); // a write into the old file would show here too
    updateHistory(file, addNew);
    expect(readFileSync(before, 'utf8')).toBe(FULL);
    expect(Object.keys(saved().tests)).toHaveLength(2);
  });

  it('waits for a run that has the file open, which blocks the swap on Windows', async () => {
    writeFileSync(file, FULL);
    await otherRun('const fd = fs.openSync(file, "r"); setTimeout(() => fs.closeSync(fd), 80);');
    updateHistory(file, addNew);
    expect(Object.keys(saved().tests)).toHaveLength(2);
  });

  it('sets a broken file aside and starts a new one', () => {
    writeFileSync(file, FULL.slice(0, 20));
    updateHistory(file, addNew, 0);
    expect(saved().tests).toEqual({ 'b.test.ts > new': [7] });
    const aside = readdirSync(path.dirname(file)).filter((name) => name.includes('broken'));
    expect(aside.map((name) => readFileSync(path.join(path.dirname(file), name), 'utf8'))).toEqual([FULL.slice(0, 20)]);
  });

  it('throws and leaves the path alone when the system refuses the read', () => {
    mkdirSync(file); // a read of a folder fails with a system error code
    expect(() => updateHistory(file, addNew, 0)).toThrow();
    expect(readdirSync(path.dirname(file))).toEqual(['history.json']);
    expect(existsSync(file)).toBe(true);
  });
});
