import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOTED_FAILURES, NOTED_WARNINGS, testNote, warningLines, writeGateNote } from './gateNote.mjs';

const LINT_GATE = path.resolve('scripts/changedLint.mjs');
const CHILD_ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && !['NODE_ENV', 'TEST', 'CI'].includes(key)));

const folders = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** A repository with `files` committed as the base, then `changes` written on top; returns the folder and the base. */
function repo(files, changes) {
  const cwd = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'gate-note-')));
  folders.push(cwd);
  git(cwd, 'init', '--quiet', '-b', 'main');
  for (const [file, text] of Object.entries({ '.gitignore': 'note.json\n', 'package.json': '{}\n', ...files })) writeFileSync(path.join(cwd, file), text);
  git(cwd, 'add', '.');
  git(cwd, 'commit', '--quiet', '-m', 'base');
  for (const [file, text] of Object.entries(changes)) writeFileSync(path.join(cwd, file), text);
  return { cwd, base: git(cwd, 'rev-parse', 'HEAD') };
}

/** Runs a gate script as the gate runner does; returns its exit, its output lines and the note it left, or null. */
function gate(script, { cwd, base }) {
  const note = path.join(cwd, 'note.json');
  const { status, stdout } = spawnSync(process.execPath, [script, base], { cwd, encoding: 'utf8', env: { ...CHILD_ENV, NO_COLOR: '1', GATE_NOTE: note } });
  return { status, lines: stdout.split(/\r?\n/), note: existsSync(note) ? JSON.parse(readFileSync(note, 'utf8')) : null };
}

describe('the test gate note', () => {
  it(`names ${NOTED_FAILURES} failed tests and the full count`, () => {
    const failed = Array.from({ length: NOTED_FAILURES + 3 }, (_, i) => ({ test: `red.test.mjs > red ${i}` }));
    expect(testNote('Full selection: why.', { failed }, [])).toEqual({
      selection: 'Full selection: why.',
      failed: failed.slice(0, NOTED_FAILURES).map(({ test }) => test),
      failedCount: NOTED_FAILURES + 3,
    });
  });

  it('names every test the timeout rerun turned green, and no failure on a green run', () => {
    const green = ['a.test.mjs > starved', 'b.test.mjs > starved'];
    expect(testNote('Full selection: why.', { failed: [] }, green)).toEqual({ selection: 'Full selection: why.', rerunGreen: green });
    expect(testNote('Full selection: why.', { failed: [] }, [])).toEqual({ selection: 'Full selection: why.' });
  });
});

describe('the warning lines', () => {
  const row = (list, test) => ({ list, test, line: `${list} ${test}` });

  it('keeps one line a test, new ones first, then regressed, then loaded', () => {
    const rows = [row('loaded', 'a'), row('regressed', 'b'), row('new', 'c'), row('regressed', 'c'), row('regressed', 'a')];
    expect(warningLines(rows)).toEqual(['new c', 'regressed b', 'regressed a']);
  });

  it('puts a file to time alone ahead of the slower tests, and one line in place of eleven', () => {
    const file = (i) => ({ ...row('file', `f${i}`), times: 2 + i, detail: `detail ${i}` });
    const rest = [row('loaded', 'a'), row('regressed', 'b'), row('new', 'c')];
    expect(warningLines([...rest, file(1)])).toEqual(['new c', 'file f1', 'regressed b', 'loaded a']);
    const shared = warningLines([...rest, ...Array.from({ length: 11 }, (_, i) => file(i))]);
    expect(shared).toEqual(['new c', expect.stringMatching(/^Shared cause: 11 files .* Worst: detail 10 f10$/)]);
  });

  it.each([['a surrogate pair', '😀'], ['a family of joined emoji', '👨‍👩‍👧'], ['a flag', '🇩🇪']])('never cuts through %s', (_case, emoji) => {
    for (let pad = 480; pad <= 500; pad++) {
      const [line] = warningLines([{ list: 'new', test: 'a', line: 'x'.repeat(pad) + emoji.repeat(9) }]);
      expect(line.replace(/^x+/, '').replaceAll(emoji, '')).toBe('…');
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(503);
    }
  });

  it(`stays under the note limit with ${NOTED_WARNINGS} long lines, a long list of new test files, the count of the rest and ${NOTED_FAILURES} long failed names`, () => {
    const long = (i) => `src/a.test.ts > ${'語'.repeat(600)} ${i}`;
    const rows = Array.from({ length: 40 }, (_, i) => row('regressed', long(i)));
    const failed = Array.from({ length: NOTED_FAILURES }, (_, i) => ({ test: `src/a.test.ts > ${'x'.repeat(250)} ${i}` }));
    const files = Array.from({ length: 400 }, (_, i) => `src/components/語/${i}.test.tsx`);
    const note = testNote('Full selection: why.', { failed }, [], rows, files);
    expect(note.warnings).toHaveLength(NOTED_WARNINGS + 1);
    expect(note.warnings.at(-1)).toBe('… and 30 more');
    expect(note.newTestFileCount).toBe(400);
    expect(note.newTestFiles).toEqual(files.slice(0, note.newTestFiles.length));
    expect(note.newTestFiles.length).toBeGreaterThan(50);
    expect(Buffer.byteLength(JSON.stringify(note))).toBeLessThanOrEqual(16_384);
  });

  it('names the files that hold new tests, and leaves both fields out when there are none', () => {
    expect(testNote('why', { failed: [] }, [], [], ['a.test.ts'])).toEqual({ selection: 'why', newTestFiles: ['a.test.ts'], newTestFileCount: 1 });
    expect(testNote('why', { failed: [] }, [], [], [])).toEqual({ selection: 'why' });
  });
});

describe('the lint gate note', () => {
  const LINTED = { 'eslint.config.js': 'export default [];\n', 'a.js': 'export const a = 1;\n' };

  it('marks a run on every file', () => {
    const run = gate(LINT_GATE, repo(LINTED, { 'eslint.config.js': 'export default [{}];\n' }));
    expect(run.status).toBe(0);
    expect(run.lines).toContain('Linting everything.');
    expect(run.note).toEqual({ lintAll: true });
  }, 60_000);

  it('leaves no note for a changed-file run', () => {
    const run = gate(LINT_GATE, repo(LINTED, { 'a.js': 'export const a = 2;\n' }));
    expect(run.status).toBe(0);
    expect(run.lines.some((line) => line.startsWith('Linting 1 changed files'))).toBe(true);
    expect(run.note).toBeNull();
  }, 60_000);

  it.each([
    ['only its changed files when package.json gains an npm script', { scripts: { probe: 'node probe.mjs' } }, null],
    ['every file when package.json gains a dependency', { scripts: { probe: 'node probe.mjs' }, devDependencies: { eslint: '9.0.0' } }, { lintAll: true }],
  ])('lints %s', (_case, pkg, note) => {
    const run = gate(LINT_GATE, repo(LINTED, { 'package.json': JSON.stringify(pkg), 'a.js': 'export const a = 2;\n' }));
    expect(run.status).toBe(0);
    expect(run.note).toEqual(note);
  }, 60_000);
});

describe('writeGateNote', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('says so and throws nothing when the note cannot be written', () => {
    const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'gate-note-')));
    folders.push(folder);
    vi.stubEnv('GATE_NOTE', folder);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    writeGateNote({ lintAll: true });
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Could not write the gate note: /));
  });

  it('writes nothing when the runner asked for no note', () => {
    vi.stubEnv('GATE_NOTE', '');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    writeGateNote({ lintAll: true });
    expect(log).not.toHaveBeenCalled();
  });
});
