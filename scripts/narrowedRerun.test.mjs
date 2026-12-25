import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { RECORD, describePlan, nextRecord, planRun, splitSelection, unreported } from './narrowedRerun.mjs';
import { capLines } from './runTests.mjs';
import { seededRandom } from './selectionReplayRules.mjs';
import { ALWAYS_RUN, MAX_ARGS_LENGTH, NEVER_SKIP, PATH_TRIGGERS } from './testSelection.mjs';

const GATE = path.resolve('scripts/affectedTests.mjs');
const ALWAYS = 'src/lib/viewportSizing.test.ts';
const BUNDLES = 'src/lib/workerBundles.test.ts';
const TRIGGERED = 'src/lib/docs/docsCoverage.test.ts';
const CHILD_ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && !['NODE_ENV', 'TEST', 'CI'].includes(key)));

const write = (dir, file, text) => {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), text);
};
/** A test that notes its own run, then runs `body`. */
const noted = (name, body = '', imports = '') => `import { appendFileSync } from 'node:fs';\n${imports}it('runs', () => { appendFileSync('runs.log', '${name}\\n'); ${body} });\n`;

const TICKET_FILES = {
  'src/a.ts': 'export const a = 1;\n',
  'src/b.ts': "import { a } from './a';\nexport const b = a + 1;\n",
  'src/gone.json': '{"here":1}\n',
  'docs/Settings.md': 'page\n',
  'src/flip.ts': 'export const flip = 2;\n',
  'src/direct.test.ts': noted('src/direct.test.ts', 'expect(a).toBe(1);', "import { a } from './a';\n"),
  'src/deep.test.ts': noted('src/deep.test.ts', 'expect(b).toBe(2);', "import { b } from './b';\n"),
  'src/gone.test.ts': noted('src/gone.test.ts', 'expect(data.here).toBe(1);', "import data from './gone.json';\n"),
  'src/plain.test.ts': noted('src/plain.test.ts'),
  'src/red.test.ts': noted('src/red.test.ts', 'expect(1).toBe(2);'),
  [TRIGGERED]: noted(TRIGGERED, "expect(readFileSync('docs/Settings.md', 'utf8')).toBe('page\\n');", "import { readFileSync } from 'node:fs';\n"),
  [BUNDLES]: noted(BUNDLES),
  [ALWAYS]: noted(ALWAYS),
};
const SELECTED = [...Object.keys(TICKET_FILES).filter((file) => file.endsWith('.test.ts')), 'src/flip.test.ts'].sort();
const PASSED = SELECTED.filter((file) => file !== 'src/red.test.ts');
/** What runs when the fix reaches `files` and nothing else. */
const runs = (...files) => [...new Set([ALWAYS, BUNDLES, 'src/red.test.ts', ...files])].sort();

describe('the gate in a ticket worktree', () => {
  let root;
  let main;
  let tree;
  let base;
  let olderBase;
  let start;
  let startRecord;
  let firstRun;
  let second;
  let broke;
  const gitIn = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const git = (...args) => gitIn(tree, ...args);

  const gate = (args, { cwd = tree, from = base } = {}) => {
    const notePath = path.join(root, 'note.json');
    const env = { ...CHILD_ENV, NO_COLOR: '1', TEST_RERUN_LOG: path.join(root, 'reruns.jsonl'), GATE_NOTE: notePath };
    const { status, stdout, stderr } = spawnSync(process.execPath, [GATE, from, ...args], { cwd, encoding: 'utf8', env });
    const log = path.join(cwd, 'runs.log');
    const ran = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).sort() : [];
    rmSync(log, { force: true });
    const note = existsSync(notePath) ? JSON.parse(readFileSync(notePath, 'utf8')) : null;
    rmSync(notePath, { force: true });
    return { status, stdout, stderr, ran, note };
  };
  /** The gate's plan: its line, and the files that would run. */
  const plan = (options) => {
    const lines = gate(['--plan'], options).stdout.trim().split(/\r?\n/);
    return { line: lines[0], files: lines.slice(1) };
  };
  const commit = (changes) => {
    for (const [file, text] of Object.entries(changes)) {
      if (text === null) rmSync(path.join(tree, file));
      else write(tree, file, text);
    }
    git('add', '-A');
    git('commit', '--quiet', '-m', 'fix');
  };
  const record = () => JSON.parse(readFileSync(path.join(tree, RECORD), 'utf8'));
  const headTree = () => git('rev-parse', 'HEAD^{tree}');

  beforeAll(() => {
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'narrowed-rerun-')));
    main = path.join(root, 'main');
    tree = path.join(root, 'ticket');
    mkdirSync(main);
    gitIn(main, 'init', '--quiet', '-b', 'main');
    gitIn(main, 'config', 'core.autocrlf', 'false');
    write(main, '.gitignore', `node_modules\n*.log\n*.local\n${RECORD}\n`);
    write(main, 'package.json', '{}\n');
    write(main, 'vitest.config.mjs', "import { existsSync } from 'node:fs';\nexport default { test: { globals: true, include: ['**/*.test.ts'], exclude: process.argv.includes('related') && existsSync('hide.log') ? ['**/plain.test.ts'] : [], projects: [{ extends: true, test: { name: 'node', environment: 'node' } }] } };\n");
    gitIn(main, 'add', '.');
    gitIn(main, 'commit', '--quiet', '-m', 'start');
    olderBase = gitIn(main, 'rev-parse', 'HEAD');
    write(main, 'src/flip.ts', 'export const flip = 1;\n');
    write(main, 'src/flip.test.ts', noted('src/flip.test.ts', 'expect(flip).toBeGreaterThan(0);', "import { flip } from './flip';\n"));
    write(main, 'src/outside.test.ts', noted('src/outside.test.ts'));
    gitIn(main, 'add', '.');
    gitIn(main, 'commit', '--quiet', '-m', 'base');
    base = gitIn(main, 'rev-parse', 'HEAD');
    gitIn(main, 'worktree', 'add', '--quiet', '-b', 'ticket/case', tree);
    commit(TICKET_FILES);
    start = git('rev-parse', 'HEAD');
    firstRun = gate([]);
    startRecord = readFileSync(path.join(tree, RECORD), 'utf8');
    commit({ 'src/red.test.ts': noted('src/red.test.ts') });
    second = { ...gate([]), record: record(), tree: headTree(), again: plan() };
    reset();
    commit({ 'src/a.ts': 'export const a = 5;\n', 'docs/Settings.md': 'other\n', 'src/gone.json': null, 'src/red.test.ts': noted('src/red.test.ts') });
    broke = { ...gate([]), record: record() };
    reset();
  }, 60_000);

  const reset = () => {
    git('reset', '--quiet', '--hard', start);
    git('clean', '-fdxq');
    writeFileSync(path.join(tree, RECORD), startRecord);
  };
  afterEach(reset);

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('runs the full selection first, and records the base, the tree and the passed files where git status does not show them', () => {
    expect(firstRun.status).toBe(1);
    expect(firstRun.stdout).toContain('Full selection: no record of an earlier run.');
    expect(firstRun.note).toEqual({ selection: 'Full selection: no record of an earlier run.', failed: ['src/red.test.ts > runs'], failedCount: 1 });
    expect(firstRun.ran).toEqual(SELECTED);
    expect(JSON.parse(startRecord)).toMatchObject({ base, tree: headTree(), passed: PASSED });
    expect(git('status', '--porcelain')).toBe('');
  });

  it('names the counts and the recorded tree, and runs only the failed, always-run and never-skipped tests after a one-file fix', () => {
    const recorded = headTree();
    commit({ 'src/red.test.ts': noted('src/red.test.ts') });
    expect(plan()).toEqual({
      line: `Narrowed rerun: 3 of ${SELECTED.length} selected test files run; ${SELECTED.length - 3} skipped, passed on tree ${recorded.slice(0, 12)}.`,
      files: runs(),
    });
  }, 30_000);

  it('runs the one passed test file that the fix edits', () => {
    commit({ 'src/plain.test.ts': noted('src/plain.test.ts', 'expect(1).toBe(1);') });
    expect(plan().files).toEqual(runs('src/plain.test.ts'));
  }, 30_000);

  it('runs every test that imports a fixed source file, directly or through another module', () => {
    commit({ 'src/a.ts': 'export const a = 5;\n' });
    expect(plan().files).toEqual(runs('src/deep.test.ts', 'src/direct.test.ts'));
  }, 30_000);

  it('runs the tests of a path trigger that the fix matches', () => {
    expect(PATH_TRIGGERS['docs/*.md']).toContain(TRIGGERED);
    commit({ 'docs/Settings.md': 'other\n' });
    expect(plan().files).toEqual(runs(TRIGGERED));
  }, 30_000);

  it('runs the tests of the importers of a file the fix deletes', () => {
    commit({ 'src/gone.json': null });
    expect(plan().files).toEqual(runs('src/gone.test.ts'));
  }, 30_000);

  it('runs a file the record does not list', () => {
    writeFileSync(path.join(tree, RECORD), JSON.stringify({ ...record(), passed: PASSED.filter((file) => file !== 'src/plain.test.ts') }));
    expect(plan().files).toEqual(runs('src/plain.test.ts'));
  }, 30_000);

  it('never runs a file outside the selection, though the fix reaches it', () => {
    commit({ 'src/flip.ts': 'export const flip = 1;\n' });
    const { line, files } = plan();
    expect(files).toEqual(runs());
    expect(line).toContain(`3 of ${SELECTED.length - 1} selected`);
  }, 30_000);

  it.each([
    ['there is no record', () => rmSync(path.join(tree, RECORD)), 'no record of an earlier run'],
    ['the record is not JSON', () => writeFileSync(path.join(tree, RECORD), '{"base":'), 'the record is unreadable'],
    ['the record has no file list', () => writeFileSync(path.join(tree, RECORD), JSON.stringify({ ...record(), passed: undefined })), 'the record is unreadable'],
    ['git dropped the recorded tree', () => writeFileSync(path.join(tree, RECORD), JSON.stringify({ ...record(), tree: '0123456789'.repeat(4) })), 'git no longer has the recorded tree'],
    ['the tree was dirty when the record was made', () => writeFileSync(path.join(tree, RECORD), JSON.stringify(nextRecord({ clean: false }, {}, {}, { failed: [], passedFiles: [] }))), 'the tree was dirty when the record was made'],
    ['the tree is dirty now', () => write(tree, 'stray.txt', 'x'), 'the tree is dirty'],
    ['a git-ignored env file changed', () => write(tree, '.env.local', 'KEY=1'), 'the installed packages, their patches or the .env files changed since the recorded run'],
    ['the installed packages changed', () => write(tree, 'node_modules/.package-lock.json', '{}'), 'the installed packages, their patches or the .env files changed since the recorded run'],
    ['the fix changes a patch on a package', () => commit({ 'patches/dep.patch': 'b\n' }), 'the installed packages, their patches or the .env files changed since the recorded run'],
    ['the fix touches a full-suite file', () => commit({ 'package.json': '{ "private": true }\n' }), 'the fix touches a file that runs the full suite'],
  ])('runs the full selection and says why when %s', (_case, change, reason) => {
    change();
    const { line, files } = plan();
    expect(line).toBe(`Full selection: ${reason}.`);
    expect(files).toEqual(expect.arrayContaining(SELECTED));
  }, 30_000);

  it('names a listing that failed under the plan line, without a crash of its own', () => {
    write(tree, 'vitest.config.mjs', 'export default {\n');
    const { status, stdout, stderr } = gate(['--plan']);
    expect(stdout.trim()).toBe('Full selection: the tree is dirty.');
    expect(stderr).toMatch(/^The files that would run could not be listed: /m);
    expect(stderr).not.toContain('at listTests');
    expect(status).toBe(1);
  }, 30_000);

  it('caps a long list of planned files that never ran', () => {
    const lines = capLines(Array.from({ length: 25 }, (_, i) => `  f${i}`));
    expect(lines).toHaveLength(21);
    expect(lines.at(-1)).toBe('  … and 5 more');
  });

  it('runs the full selection and says why when the base differs', () => {
    expect(plan({ from: olderBase })).toEqual({ line: 'Full selection: the recorded run had a different base.', files: [...SELECTED, 'src/outside.test.ts'].sort() });
  }, 30_000);

  it('matches a base by its commit, however it is named', () => {
    expect(plan({ from: base.slice(0, 10) }).line).toMatch(/^Narrowed rerun: /);
  }, 30_000);

  it('merges a green rerun into the record, then skips all but the always-run and never-skipped tests', () => {
    expect(second.status).toBe(0);
    expect(second.stdout).toContain('Narrowed rerun: 3 of');
    expect(second.stdout.split(/\r?\n/)).toContain(second.note.selection);
    expect(second.note).toEqual({ selection: expect.stringMatching(/^Narrowed rerun: 3 of /), newTestFiles: second.ran, newTestFileCount: 3 });
    expect(second.ran).toEqual(runs());
    expect(second.record).toMatchObject({ base, tree: second.tree, passed: SELECTED });
    expect(second.again.files).toEqual([ALWAYS, BUNDLES]);
  });

  it('turns red on a fix that breaks passed tests through imports, a path trigger and a deletion, and drops them from the record', () => {
    const broken = ['src/deep.test.ts', 'src/direct.test.ts', 'src/gone.test.ts', TRIGGERED];
    expect(broke.status).toBe(1);
    for (const file of broken) expect(broke.stdout).toContain(`✗ ${file}`);
    expect(broke.record.passed).toEqual(SELECTED.filter((file) => !broken.includes(file)));
  });

  it('turns red when vitest never runs a planned file', () => {
    commit({ 'src/plain.test.ts': noted('src/plain.test.ts', 'expect(1).toBe(1);'), 'src/red.test.ts': noted('src/red.test.ts') });
    write(tree, 'hide.log', '');
    const { status, stdout } = gate([]);
    expect(stdout.trim().split(/\r?\n/).slice(-2)).toEqual(['Red: planned test files that never ran:', '  src/plain.test.ts']);
    expect(status).toBe(1);
    expect(record().passed).not.toContain('src/plain.test.ts');
  }, 60_000);

  it('leaves a dirty mark when a test changes the tree under the run', () => {
    commit({ 'src/red.test.ts': noted('src/red.test.ts', "appendFileSync('stray.txt', 'x');") });
    expect(gate([]).status).toBe(0);
    expect(record()).toEqual({ dirty: true });
  }, 60_000);

  it('runs a named file that the narrowed rerun skips', () => {
    commit({ 'src/red.test.ts': noted('src/red.test.ts') });
    const { status, stdout, ran } = gate(['--also', 'src/plain.test.ts']);
    expect(stdout).toContain('Narrowed rerun: 3 of');
    expect(ran).toEqual([...runs(), 'src/plain.test.ts'].sort());
    expect(status).toBe(0);
  }, 60_000);

  it('neither reads nor writes the record in a project run', () => {
    const { stdout, ran } = gate(['--project', 'node']);
    expect(stdout).not.toMatch(/Full selection|Narrowed rerun/);
    expect(ran).toEqual(SELECTED);
    expect(readFileSync(path.join(tree, RECORD), 'utf8')).toBe(startRecord);
  }, 60_000);

  it('writes no record and skips nothing in the main checkout', () => {
    writeFileSync(path.join(main, RECORD), startRecord);
    const inMain = gate([], { cwd: main, from: olderBase });
    expect(inMain.stdout).not.toMatch(/Full selection|Narrowed rerun/);
    expect(inMain.ran).toEqual(['src/flip.test.ts', 'src/outside.test.ts']);
    expect(readFileSync(path.join(main, RECORD), 'utf8')).toBe(startRecord);
  }, 60_000);

  it('skips nothing in the main checkout on a ticket branch, or in a linked worktree on another branch', () => {
    const planned = (cwd, branch, home) => {
      gitIn(cwd, 'checkout', '--quiet', '-b', branch);
      try {
        return gate(['--plan'], { cwd, from: olderBase }).stdout.trim().split(/\r?\n/);
      } finally {
        gitIn(cwd, 'checkout', '--quiet', home);
      }
    };
    expect(planned(main, 'ticket/main', 'main')).toEqual(['src/flip.test.ts', 'src/outside.test.ts']);
    expect(planned(tree, 'other', 'ticket/case')).toEqual([...SELECTED, 'src/outside.test.ts'].sort());
  }, 30_000);
});

describe('splitSelection', () => {
  it('runs or skips each selected file once, and skips only recorded passes the fix cannot reach', () => {
    const random = seededRandom(7);
    const files = Array.from({ length: 40 }, (_, i) => `src/f${i}.test.ts`);
    const some = () => { const share = random(); return files.filter(() => random() < share); };
    let skips = 0;
    for (let i = 0; i < 500; i++) {
      const [selected, reached, passed] = [some(), some(), some()];
      const { run, skipped } = splitSelection({ selected, reached, passed });
      expect([...run, ...skipped].sort()).toEqual([...selected].sort());
      expect(skipped.filter((file) => !passed.includes(file) || reached.includes(file))).toEqual([]);
      expect(run.filter((file) => passed.includes(file) && !reached.includes(file))).toEqual([]);
      skips += skipped.length;
    }
    expect(skips).toBeGreaterThan(0);
  });
});

describe('planRun', () => {
  const state = { base: 'b', tree: 't2', clean: true, inputs: 'i' };
  const read = { record: { base: 'b', tree: 't1', inputs: 'i', passed: ['x'] } };

  it('takes the full selection when the listing fails', () => {
    const plan = planRun(state, read, () => { throw new Error('child exited 1\nstack'); });
    expect(describePlan(plan)).toBe('Full selection: the test listing failed: child exited 1.');
  });

  it("takes the full selection when the files to run don't fit on one command line", () => {
    const long = 'y'.repeat(MAX_ARGS_LENGTH);
    const plan = planRun(state, read, () => ({ selected: ['x', long, 'z'], reached: [], all: ['x', long, 'z'] }));
    expect(describePlan(plan)).toBe("Full selection: the 2 files to run don't fit on one command line.");
  });
});

describe('nextRecord', () => {
  const state = { base: 'b', tree: 't2', clean: true, inputs: 'i' };
  const plan = { record: { base: 'b', tree: 't1', inputs: 'i', passed: ['kept', 'reached', 'outside'] }, run: ['reached', 'new'], skipped: ['kept'], reached: ['reached'] };
  const broken = { failed: [], passedFiles: [] };

  it('keeps the earlier passes the fix could not reach, adds the new ones, and moves to the new tree', () => {
    const results = { failed: [{ file: 'reached' }], passedFiles: ['new'] };
    expect(nextRecord(state, { ...state }, plan, results)).toEqual({ base: 'b', tree: 't2', inputs: 'i', passed: ['kept', 'new', 'outside'] });
  });

  it('keeps only those passes after a run that broke', () => {
    expect(nextRecord(state, { ...state }, plan, broken).passed).toEqual(['kept', 'outside']);
  });

  it('drops an earlier pass that failed though the plan skipped it', () => {
    expect(nextRecord(state, { ...state }, plan, { failed: [{ file: 'kept' }], passedFiles: [] }).passed).toEqual(['outside']);
  });

  it('holds nothing from before after a full selection', () => {
    expect(nextRecord(state, { ...state }, { reason: 'x' }, { failed: [], passedFiles: ['new'] }).passed).toEqual(['new']);
  });

  it.each([
    ['the tree was dirty', { ...state, clean: false }, { ...state, clean: false }],
    ['the run left the tree dirty', state, { ...state, clean: false }],
    ['HEAD moved', state, { ...state, tree: 't3' }],
    ['the untracked inputs changed', state, { ...state, inputs: 'j' }],
  ])('leaves a dirty mark when %s', (_case, before, after) => {
    expect(nextRecord(before, after, plan, { failed: [], passedFiles: ['new'] })).toEqual({ dirty: true });
  });
});

describe('unreported', () => {
  it('names the planned files no report holds, and none for a full selection', () => {
    expect(unreported({ run: ['a', 'b'] }, { reported: ['b'] })).toEqual(['a']);
    expect(unreported({ reason: 'x' }, { reported: [] })).toEqual([]);
    expect(unreported(null, { reported: [] })).toEqual([]);
  });
});

it('the always-run and never-skip stubs are on their lists', () => {
  expect(ALWAYS in ALWAYS_RUN).toBe(true);
  expect(BUNDLES in NEVER_SKIP).toBe(true);
});
