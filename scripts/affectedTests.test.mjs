import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

const GATE = path.resolve('scripts/affectedTests.mjs');
const CHILD_ENV = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST') && !['NODE_ENV', 'TEST', 'CI'].includes(key)));
const GUARD = 'scripts/guard.test.mjs';
const OTHER_GUARD = 'scripts/otherGuard.test.mjs';

/** A test that notes its own run, and fails while `<flag>.flag` exists. A `.ts` test keeps an import only when it uses it. */
const noted = (name, flag, imports = '', body = '') =>
  `import { appendFileSync, existsSync } from 'node:fs';\n${imports}it('runs', () => { appendFileSync('runs.log', '${name}\\n'); expect(existsSync('${flag}.flag')).toBe(false); ${body} });\n`;

const FILES = {
  '.gitignore': 'node_modules\n*.log\n*.flag\n',
  'package.json': '{}\n',
  // The repo's two project names; both run in node, since the temp repo has no jsdom.
  'vitest.config.mjs': [
    'export default { test: { globals: true, projects: [',
    "  { extends: true, test: { name: 'dom', include: ['**/*.test.mjs'], environment: 'node' } },",
    "  { extends: true, test: { name: 'node', include: ['**/*.test.ts'], environment: 'node' } },",
    '] } };\n',
  ].join('\n'),
  'src/a.ts': 'export const a = 1;\n',
  'src/a.test.ts': noted('src/a.test.ts', 'red-a', "import { a } from './a';\n", 'expect(a).toBeGreaterThan(0);'),
  'src/near.test.mjs': noted('src/near.test.mjs', 'red-near', "import { a } from './a';\n", 'expect(a).toBeGreaterThan(0);'),
  'src/other.test.ts': noted('src/other.test.ts', 'red-other'),
  [GUARD]: noted(GUARD, 'red-guard'),
  [OTHER_GUARD]: noted(OTHER_GUARD, 'red-other-guard'),
};

// The note's `warnings` come from the slow-test reporter, through the runner, to the gate.
describe('the gate note\'s warnings', () => {
  let root;
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  /** A temp repo with a base commit, a history, and an uncommitted change to the file the gate then runs. */
  function warned(tests, history) {
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'gate-warn-')));
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const write = (file, text) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    };
    git('init', '--quiet', '-b', 'ticket'); // the gate server's store has no main
    write('.gitignore', 'node_modules\n*.log\n');
    write('package.json', '{}\n');
    write('vitest.config.mjs', "export default { test: { globals: true, projects: [{ extends: true, test: { name: 'node', include: ['**/*.test.ts'], environment: 'node' } }] } };\n");
    write('src/slow.test.ts', '');
    git('add', '.');
    git('commit', '--quiet', '-m', 'base');
    const base = git('rev-parse', 'HEAD');
    write('src/slow.test.ts', tests);
    write('node_modules/.cache/formamorph-slow-tests.json', JSON.stringify({ tests: history }));
    const note = path.join(root, 'note.log');
    const env = { ...CHILD_ENV, NO_COLOR: '1', TEST_RERUN_LOG: path.join(root, 'reruns.log'), GATE_NOTE: note };
    const { status, stdout } = spawnSync(process.execPath, [GATE, base], { cwd: root, encoding: 'utf8', env });
    return { status, stdout, note: JSON.parse(readFileSync(note, 'utf8')) };
  }

  const sleeps = (name, ms) => `it('${name}', async () => { await new Promise((r) => setTimeout(r, ${ms})); });\n`;
  const KEY = (name) => `src/slow.test.ts > ${name}`;

  it('holds a line for a new test over budget and one for a regressed test', () => {
    const { status, note } = warned(sleeps('added', 1000) + sleeps('slower', 1000), { [KEY('slower')]: [1, 1, 1, 1, 1] });
    expect(status).toBe(0);
    expect(note.warnings).toEqual([
      expect.stringMatching(/^New test over budget: .* src\/slow\.test\.ts > added$/),
      expect.stringMatching(/^Slower than usual: .* src\/slow\.test\.ts > slower$/),
    ]);
    expect(note).toMatchObject({ newTestFiles: ['src/slow.test.ts'], newTestFileCount: 1 });
  }, 60_000);

  // The first run of the file is slow and one test times out, so the gate reruns it; the rerun's sleeps differ.
  // The tests sleep side by side, so a run takes as long as its longest one.
  const rerun = (secondMs) => [
    "import { appendFileSync, existsSync } from 'node:fs';",
    "const first = !existsSync('seen.log');",
    "appendFileSync('seen.log', 'run');",
    "const sleep = (ms) => new Promise((r) => setTimeout(r, ms));",
    "it.concurrent('slow once', async () => { await sleep(first ? 600 : 0); });",
    `it.concurrent('slow twice', async () => { await sleep(first ? 400 : ${secondMs}); }, 30_000);`,
    "it.concurrent('hangs once', async () => { await sleep(first ? 30_000 : 0); }, 1000);",
  ].join('\n');

  it('holds only the rerun\'s verdict on a rerun test, judged on the history from before the run', () => {
    // Four runs: the first run adds the fifth, and the test must still count as new in the rerun.
    const { status, stdout, note } = warned(rerun(2000), { [KEY('slow twice')]: [9000, 9000, 9000, 9000] });
    expect(status).toBe(0);
    expect(stdout).toContain('Green alone');
    expect(note.warnings).toEqual([expect.stringMatching(/^New test over budget: [1-9]\.\d s idle, .* > slow twice$/)]);
  }, 60_000);

  it('names no new test in the rerun of a checkout with no history', () => {
    const { status, stdout, note } = warned(rerun(1000), {});
    expect(status).toBe(0);
    expect(stdout).toContain('Green alone');
    expect(note).not.toHaveProperty('warnings');
  }, 60_000);

  it('is absent from a run with nothing to warn about', () => {
    const { status, note } = warned(sleeps('quick', 0), { [KEY('quick')]: [1, 1, 1, 1, 1] });
    expect(status).toBe(0);
    expect(note).not.toHaveProperty('warnings');
    expect(note).not.toHaveProperty('newTestFiles');
  }, 60_000);
});

describe('the gate with --also', () => {
  let root;
  let base;
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

  const gate = (args) => {
    const notePath = path.join(root, 'note.log');
    const env = { ...CHILD_ENV, NO_COLOR: '1', TEST_RERUN_LOG: path.join(root, 'reruns.log'), GATE_NOTE: notePath };
    const { status, stdout, stderr } = spawnSync(process.execPath, [GATE, base, ...args], { cwd: root, encoding: 'utf8', env });
    const log = path.join(root, 'runs.log');
    const ran = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).sort() : [];
    rmSync(log, { force: true });
    const note = existsSync(notePath) ? JSON.parse(readFileSync(notePath, 'utf8')) : null;
    return { status, stdout, stderr, ran, note };
  };

  beforeAll(() => {
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'gate-also-')));
    git('init', '--quiet', '-b', 'main');
    git('config', 'core.autocrlf', 'false');
    for (const [file, text] of Object.entries(FILES)) write(file, text);
    git('add', '.');
    git('commit', '--quiet', '-m', 'base');
    base = git('rev-parse', 'HEAD');
    // The change reaches src/a.ts's tests and neither guard.
    write('src/a.ts', 'export const a = 2;\n');
    git('commit', '--quiet', '-am', 'change');
  });

  afterEach(() => git('clean', '-fdXq'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('runs the affected node tests and nothing else without --also', () => {
    const { status, ran } = gate(['--project', 'node']);
    expect(status).toBe(0);
    expect(ran).toEqual(['src/a.test.ts']);
  }, 60_000);

  it('counts the related files of the other project that a project run leaves out', () => {
    const { status, stdout } = gate(['--project', 'node']);
    expect(status).toBe(0);
    expect(stdout.split(/\r?\n/).filter((line) => line.startsWith('Not run here'))).toEqual(['Not run here: 1 related dom test file.']);
  }, 60_000);

  it('counts no file that --also ran, and prints no count for a whole run', () => {
    expect(gate(['--project', 'node', '--also', 'src/near.test.mjs']).stdout).not.toContain('Not run here');
    expect(gate([]).stdout).not.toContain('Not run here');
  }, 60_000);

  it('adds the named files of another project to a node run, though the change reaches neither', () => {
    const { status, stdout, ran } = gate(['--project', 'node', '--also', GUARD, '--also', OTHER_GUARD]);
    expect(status).toBe(0);
    expect(ran).toEqual([GUARD, OTHER_GUARD, 'src/a.test.ts'].sort());
    expect(stdout).toContain(`Running 2 named test files:\n  ${GUARD}\n  ${OTHER_GUARD}`);
  }, 60_000);

  it('runs a named file once when the selection already ran it', () => {
    const { status, stdout, ran } = gate(['--also', './src/near.test.mjs', '--also', GUARD]);
    expect(status).toBe(0);
    expect(ran).toEqual([GUARD, 'src/a.test.ts', 'src/near.test.mjs'].sort());
    expect(stdout).toContain(`Running 1 named test file:\n  ${GUARD}\n`);
  }, 60_000);

  it('turns red on a red named file, and names both calls\' failures in one block', () => {
    write('red-a.flag', '');
    write('red-guard.flag', '');
    const { status, stdout, ran, note } = gate(['--project', 'node', '--also', GUARD]);
    expect(status).toBe(1);
    expect(ran).toEqual([GUARD, 'src/a.test.ts']);
    expect(note).toEqual({ selection: expect.stringMatching(/ running tests related to \d+ paths\.$/), failed: ['src/a.test.ts > runs', `${GUARD} > runs`], failedCount: 2 });
    expect(stdout.split(/\r?\n/)).toContain(note.selection);
    const block = stdout.slice(stdout.lastIndexOf('Failed tests:'));
    expect(block).toMatch(/^Failed tests: 2\n/);
    expect(block).toContain('✗ src/a.test.ts');
    expect(block).toContain(`✗ ${GUARD}`);
  }, 60_000);

  it('turns red on a red named file after a green selection', () => {
    write('red-guard.flag', '');
    const { status, ran } = gate(['--project', 'node', '--also', GUARD]);
    expect(status).toBe(1);
    expect(ran).toEqual([GUARD, 'src/a.test.ts']);
  }, 60_000);

  it('refuses a named file that does not exist, and runs nothing', () => {
    const { status, stderr, ran } = gate(['--project', 'node', '--also', GUARD, '--also', 'scripts/gone.test.mjs']);
    expect(status).toBe(2);
    expect(stderr).toContain('No such test file for --also: scripts/gone.test.mjs');
    expect(ran).toEqual([]);
  }, 30_000);

  it('refuses a folder as a named file', () => {
    const { status, stderr, ran } = gate(['--project', 'node', '--also', 'scripts']);
    expect(status).toBe(2);
    expect(stderr).toContain('No such test file for --also: scripts');
    expect(ran).toEqual([]);
  }, 30_000);

  it('prints the named files after the selection in a plan', () => {
    const { status, stdout } = gate(['--plan', '--also', GUARD, '--also', 'src/near.test.mjs']);
    expect(status).toBe(0);
    expect(stdout.trim().split(/\r?\n/)).toEqual(['src/a.test.ts', 'src/near.test.mjs', GUARD]);
  }, 30_000);

  it('names --also in its usage line', () => {
    const { status, stderr } = gate(['--list', '--also', GUARD]);
    expect(status).toBe(2);
    expect(stderr).toContain('[--also <file>]...');
  });
});
