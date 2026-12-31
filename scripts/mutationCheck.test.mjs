// The mutation check as a session sees it: a temp project with a known weak test and a known strong one.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MARK, chooseFault, failedTests, faultText, fileKind, highRisk, mutateRanges, testsFor } from './mutationCheckRules.mjs';

const command = fileURLToPath(new URL('./mutationCheck.mjs', import.meta.url));
const modules = fileURLToPath(new URL('../node_modules', import.meta.url));

// Line numbers in the comments below are what `changed` passes.
const CALC = `export const MAX = 2 * 5;

export function strong(n: number) {
  return n >= 18;
}

export function weak(n: number) {
  return n > 3;
}

export function unused(n: number) {
  return n < 0;
}

export function notify(on: boolean, options: { open?: boolean } = {}) {
  const { open = false } = options;
  console.log(on ? 'on' : 'off');
  return open;
}

export async function save(store: () => Promise<void>) {
  await store();
}

export function spin(n: number) {
  let i = 0;
  while (i < n) {
    i++;
  }
  return i;
}
`;
const CALC_TEST = (weak) => `import { expect, it, vi } from 'vitest';
import { MAX, notify, save, spin, strong, weak } from './calc';

it('holds the boundary', () => {
  expect(strong(18)).toBe(true);
  expect(strong(17)).toBe(false);
});
it('calls weak', () => {
  ${weak}
});
it('opens nothing', () => {
  expect(notify(true)).toBe(false);
  expect(MAX).toBe(10);
});
it('saves', async () => {
  const store = vi.fn(async () => {});
  await save(store);
  expect(store).toHaveBeenCalled();
});
it('counts', () => {
  expect(spin(3)).toBe(3);
});
`;
const MIX = 'export const LIMIT = 2 * 5, over = (n: number) => n > LIMIT;\n';
// Without the loop's closing brace, so only the line inside it hangs: each hang costs the whole allowance.
const ALL_LINES = CALC.split('\n').map((_, i) => i + 1).filter((line) => line !== 29);

const CHANGED = {
  'src/lib/calc.ts': ALL_LINES,
  'src/lib/helper.ts': [1, 2, 3],
  'src/lib/Chip.tsx': [1, 2, 3],
  'src/views/Screen.ts': [1],
};
const INPUT = { base: 'HEAD', changed: CHANGED, workers: 2 };

let dir;
let firstRun;
/** The one first check of the fixture, which most tests read. */
const first = () => (firstRun ??= run(INPUT));

/** Fixes the weak test, then retries the fault that got through and a line that is gone. */
async function retried() {
  const missed = at((await first()).records, 'src/lib/calc.ts', 8)[0];
  write('src/lib/calc.test.ts', CALC_TEST('expect(weak(3)).toBe(false);\n  expect(weak(4)).toBe(true);'));
  return run({
    ...INPUT,
    changed: { ...CHANGED, 'src/lib/mix.ts': [1] },
    retry: [
      // A line with no fault left, and a fault that runs at load beside one that does not.
      { file: 'src/lib/calc.ts', text: '}', occurrence: 1 },
      { file: 'src/lib/mix.ts', text: MIX.trim(), occurrence: 1, fault: 'ArithmeticOperator@21+0:26 2 / 5' },
      { file: 'src/lib/calc.ts', text: '  return n > 3;', occurrence: 1, fault: missed?.fault },
      { file: 'src/lib/calc.ts', text: '  return gone;', occurrence: 1 },
    ],
  });
}

function write(file, text) {
  const full = path.join(dir, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, text);
}

/** Runs the command in the temp project and returns its marked records and whole output. */
function run(input, cwd = dir) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [command], { cwd, windowsHide: true, env: { ...process.env, MUTATION_CHECK_TIMEOUT_MS: '1000' } });
    let out = '';
    let atFirstFault;
    child.stdout.on('data', (data) => {
      out += data;
      if (atFirstFault === undefined && out.includes('"type":"fault"')) atFirstFault = out;
    });
    child.stderr.on('data', (data) => { out += data; });
    child.on('close', (status) => resolve({ status, out, atFirstFault, records: out.split('\n').filter((line) => line.startsWith(MARK)).map((line) => JSON.parse(line.slice(MARK.length))) }));
    child.stdin.end(JSON.stringify(input));
  });
}

const at = (records, file, line) => records.filter((record) => record.file === file && record.line === line);
const sandboxRoot = () => path.join(dir, '.stryker-tmp', createHash('sha1').update(dir).digest('hex'));

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'mutation-check-'));
  write('package.json', '{ "type": "module" }');
  write('.gitignore', 'node_modules\n.stryker-tmp\n');
  write('vite.config.js', 'export default { test: { include: ["src/**/*.test.ts"] } };\n');
  write('src/lib/calc.ts', CALC);
  write('src/lib/calc.test.ts', CALC_TEST('weak(5);'));
  write('src/lib/helper.ts', 'export const half = (n: number) => {\n  return n / 2;\n};\n');
  write('src/lib/other.test.ts', "import { expect, it } from 'vitest';\nimport { half } from './helper';\n\nit('halves', () => {\n  expect(half(8)).toBe(4);\n});\n");
  write('src/lib/mix.ts', MIX);
  write('src/lib/mix.test.ts', "import { expect, it } from 'vitest';\nimport { over } from './mix';\n\nit('compares', () => {\n  expect(over(11)).toBe(true);\n});\n");
  write('src/lib/Chip.tsx', "export const Chip = ({ on }: { on: boolean }) => (\n  <div className={on === true ? 'a' : 'b'} />\n);\n");
  write('src/lib/lonely.ts', 'export function lonely(n: number) {\n  return n + 1;\n}\n');
  write('src/views/Screen.ts', 'export const screen = (n: number) => n > 1;\n');
  symlinkSync(modules, path.join(dir, 'node_modules'), 'junction');
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  // A killed run's leftover, which the first run must clear.
  write(path.relative(dir, path.join(sandboxRoot(), 'sandbox-left', 'file.txt')), 'x');

});


afterAll(() => {
  // The link goes first, so the delete cannot follow it into the real node_modules.
  unlinkSync(path.join(dir, 'node_modules'));
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
});

describe('a check', { timeout: 60_000 }, () => {
  it('prints the weak line as missed and the strong line as caught, one fault each', async () => {
    expect(at((await first()).records, 'src/lib/calc.ts', 8)).toEqual([expect.objectContaining({ status: 'missed', tests: ['src/lib/calc.test.ts'] })]);
    expect(at((await first()).records, 'src/lib/calc.ts', 4)).toEqual([expect.objectContaining({ status: 'caught' })]);
  });

  it('marks a line that no test reaches', async () => {
    expect(at((await first()).records, 'src/lib/calc.ts', 12)).toEqual([expect.objectContaining({ status: 'unreached' })]);
  });

  it('breaks a removed await call', async () => {
    expect(at((await first()).records, 'src/lib/calc.ts', 22)).toEqual([expect.objectContaining({ status: 'caught', fault: expect.stringMatching(/^RemovedCall/) })]);
  });

  it('gives a timeout its own status', async () => {
    expect(at((await first()).records, 'src/lib/calc.ts', 28)).toEqual([expect.objectContaining({ status: 'timeout' })]);
  });

  it.each([
    ['src/views/Screen.ts', 1, 'views'],
    ['src/lib/Chip.tsx', 2, 'class name'],
    ['src/lib/calc.ts', 17, 'log call'],
    ['src/lib/calc.ts', 16, 'default value'],
    ['src/lib/calc.ts', 1, 'load time'],
  ])('lists %s:%i as not checked: %s', async (file, line, cause) => {
    expect(at((await first()).records, file, line)).toEqual([{ type: 'skip', file, line, cause }]);
  });

  it('counts the lines with no possible fault once per file', async () => {
    expect((await first()).records.filter((record) => record.cause === 'no fault' && record.file === 'src/lib/calc.ts')).toEqual([{ type: 'skip', file: 'src/lib/calc.ts', cause: 'no fault', count: expect.any(Number) }]);
  });

  it('runs the tests that import a module with no test named after it', async () => {
    expect(at((await first()).records, 'src/lib/helper.ts', 2)).toEqual([expect.objectContaining({ status: 'caught', tests: ['src/lib/other.test.ts'] })]);
  });

  it('names the lines it will check before the first result, and no other line', async () => {
    const { atFirstFault, records } = await first();
    const named = records.filter((record) => record.type === 'lines');
    const judged = records.filter((record) => record.type === 'fault' || record.cause === 'load time');
    const pairs = (list) => list.map(({ file, line }) => `${file}:${line}`).sort();
    expect(pairs(named.flatMap(({ file, lines }) => lines.map((line) => ({ file, line }))))).toEqual(pairs(judged));
    expect(atFirstFault.split('"type":"lines"').length - 1).toBe(named.length);
  });

  it('prints a result before the run ends, so a stopped run keeps it', async () => {
    // The hanging line finishes last, so it is not out yet when the first result arrives.
    expect((await first()).atFirstFault).not.toContain('"status":"timeout"');
  });

  it('clears the sandbox a killed run left and exits 0', async () => {
    expect((await first()).status).toBe(0);
    expect(existsSync(path.join(sandboxRoot(), 'sandbox-left'))).toBe(false);
  });
});

describe('a retry', { timeout: 60_000 }, () => {
  let secondRun;
  const second = () => (secondRun ??= retried());

  it('catches the same fault once the test is fixed, and runs nothing else', async () => {
    const retry = await second();
    const missed = at((await first()).records, 'src/lib/calc.ts', 8)[0];
    expect(retry.records.filter((record) => record.type === 'fault')).toEqual([expect.objectContaining({ line: 8, fault: missed.fault, status: 'caught' })]);
  });

  it('gives a finding one answer when it can no longer run', async () => {
    const { records } = await second();
    expect(records).toContainEqual({ type: 'skip', file: 'src/lib/calc.ts', line: 5, cause: 'changed since' });
    expect(at(records, 'src/lib/mix.ts', 1)).toEqual([{ type: 'skip', file: 'src/lib/mix.ts', line: 1, cause: 'load time' }]);
  });

  it('says when a finding’s line changed', async () => {
    expect((await second()).records).toContainEqual({ type: 'skip', file: 'src/lib/calc.ts', text: '  return gone;', occurrence: 1, cause: 'changed since' });
  });
});

describe('a ticket worktree', () => {
  it('gets the same fault for the line, and no sandbox inside it', async () => {
    const tree = `${dir}-tree`;
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir });
    git('add', '-A');
    git('commit', '-qm', 'fixture');
    git('worktree', 'add', '-q', '--detach', tree);
    symlinkSync(modules, path.join(tree, 'node_modules'), 'junction');
    try {
      const result = await run({ ...INPUT, changed: { 'src/lib/calc.ts': [4] } }, tree);
      expect(at(result.records, 'src/lib/calc.ts', 4)[0].fault).toBe(at((await first()).records, 'src/lib/calc.ts', 4)[0].fault);
      expect(existsSync(path.join(tree, '.stryker-tmp'))).toBe(false);
    } finally {
      unlinkSync(path.join(tree, 'node_modules'));
      rmSync(tree, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    }
  }, 60_000);
});

describe('a run that cannot check', () => {
  it('does not start Stryker without a test to run', async () => {
    const result = await run({ base: 'HEAD', changed: { 'src/lib/lonely.ts': [1, 2, 3] }, workers: 2 });
    expect(at(result.records, 'src/lib/lonely.ts', 2)).toEqual([expect.objectContaining({ status: 'unreached', tests: [] })]);
    expect(result.out).not.toContain('Stryker');
  });

  it('names the test that fails before any fault', async () => {
    write('src/lib/calc.test.ts', "import { expect, it } from 'vitest';\nimport { strong } from './calc';\n\nit('was already broken', () => {\n  expect(strong(1)).toBe(true);\n});\n");
    const result = await run({ base: 'HEAD', changed: { 'src/lib/calc.ts': [4] }, workers: 2 });
    expect(result.records.at(-1)).toEqual({ type: 'not-run', cause: 'failing test', tests: ['was already broken'] });
    expect(result.status).toBe(0);
  }, 60_000);

  it('calls a broken setup a tool error', async () => {
    write('vite.config.js', "throw new Error('broken setup');\n");
    const result = await run({ base: 'HEAD', changed: { 'src/lib/calc.ts': [4] }, workers: 2 });
    expect(result.records.at(-1)).toEqual({ type: 'not-run', cause: 'tool error' });
    expect(result.status).toBe(1);
  }, 60_000);
});

describe('markup attributes', () => {
  it('skips text, and checks the logic inside an element or a handler', async () => {
    const { listFaults } = await import('./mutationCheckFaults.mjs');
    const content = 'const a = <X title={on ? \'a\' : \'b\'} />;\nconst b = <X label={<Y onPick={() => n > 1} />} />;\n';
    const faults = await listFaults([{ name: path.resolve('probe.tsx'), mutate: true, content }]);
    expect([...new Set(faults.filter((fault) => !fault.status).map((fault) => fault.location.start.line))]).toEqual([1]);
  });
});

describe('log calls', () => {
  it.each([
    ['try { go(); } catch (e) {\n  console.warn(e);\n}', []],
    ['try { go(); } catch (e) {\n  console.warn(e);\n  stop();\n}', ['BlockStatement']],
    ['run(\n(e) => console.error(e));', []],
    ['run(\n(e) => report(e));', ['ArrowFunction']],
  ])('leaves out what only logs: %j', async (content, kept) => {
    const { listFaults } = await import('./mutationCheckFaults.mjs');
    const faults = await listFaults([{ name: path.resolve('probe.ts'), mutate: true, content }]);
    const wrapper = content.startsWith('try') ? (fault) => fault.location.start.line === 0 && fault.location.end.line > 0 : (fault) => fault.location.start.line === 1;
    expect(faults.filter((fault) => !fault.status && fault.mutatorName !== 'RemovedCall' && wrapper(fault)).map((fault) => fault.mutatorName)).toEqual(kept);
  });
});

describe('removed calls', () => {
  // Loaded here: it brings in Stryker's instrumenter, which no other test in this process needs.
  const faultList = () => import('./mutationCheckFaults.mjs');

  it.each(['store();', 'await store();', 'void store();', 'store?.();', 'box.store?.();'])('breaks `%s`', async (statement) => {
    const { listFaults } = await faultList();
    const content = `async function probe(store, box) {\n  ${statement}\n}\n`;
    const faults = await listFaults([{ name: path.resolve('probe.ts'), mutate: true, content }]);
    expect(faults.filter((fault) => ['EmptyStatement', ';', ''].includes(fault.replacement)).map((fault) => fault.location.start.line)).toEqual([1]);
  });

  it('breaks a plain call that holds other faults, once, and leaves `super` alone', async () => {
    const { listFaults } = await faultList();
    const content = 'class A extends B {\n  constructor(a, b) {\n    super(a > b);\n    dispatch({\n      v: a > b,\n    });\n  }\n}\n';
    const faults = await listFaults([{ name: path.resolve('probe.ts'), mutate: true, content }]);
    expect(faults.filter((fault) => [';', ''].includes(fault.replacement)).map((fault) => fault.location.start.line)).toEqual([3]);
  });

  it('stops when Stryker’s fault list moved', async () => {
    const { addRemovedCalls } = await faultList();
    expect(() => addRemovedCalls(null)).toThrow(/fault list moved/);
    expect(() => addRemovedCalls([{ name: 'Other' }])).toThrow(/fault list moved/);
  });
});

describe('the rules', () => {
  it('picks the same fault for an unchanged line, whatever its indent or the faults’ order', () => {
    const picked = chooseFault(['a', 'b', 'c'], 'src/a.ts', '  x > 1');
    expect(chooseFault(['c', 'a', 'b'], 'src/a.ts', 'x > 1')).toBe(picked);
  });

  it('keeps a block’s fault name when only the lines inside it change', async () => {
    const { listFaults } = await import('./mutationCheckFaults.mjs');
    const nameOf = async (body) => {
      const faults = await listFaults([{ name: path.resolve('probe.ts'), mutate: true, content: `if (a) {\n${body}}\n` }]);
      return faultText(faults.find((fault) => fault.mutatorName === 'BlockStatement'), 'if (a) {');
    };
    expect(await nameOf('  one();\n    two();\n')).toBe(await nameOf('  one();\n'));
  });

  it('counts two faults with one name as one choice', () => {
    expect(chooseFault(['a', 'b', 'b', 'b', 'b'], 'src/a.ts', 'x > 1')).toBe(chooseFault(['a', 'b'], 'src/a.ts', 'x > 1'));
    expect(chooseFault(['a', 'a', 'a', 'a', 'b'], 'src/a.ts', 'x > 1')).toBe(chooseFault(['a', 'b'], 'src/a.ts', 'x > 1'));
  });

  it('keeps test files, helpers and type files silent', () => {
    for (const file of ['src/lib/a.test.ts', 'src/test/a.ts', 'src/types/a.ts', 'src/lib/a.d.ts', 'docs/a.md', 'landing/testHelpers.ts']) {
      expect(fileKind(file)).toBe('silent');
    }
    expect(fileKind('src/lib/devRoutes.ts')).toBe('dev fixture');
    expect(fileKind('src/lib/devicePixelGrid.ts')).toBe('source');
    // Only tests import it, and it is still code to check.
    expect(fileKind('electron/samePath.cjs')).toBe('source');
  });

  it('counts saves as a deep area of the ledger', () => {
    expect(highRisk('src/lib/saveCodec.ts')).toBe(true);
    expect(highRisk('src/lib/mapStack.ts')).toBe(false);
  });

  it('leaves out scanners, and a view test that did not change', () => {
    const graph = new Map([['src/lib/a.test.ts', ['src/lib/a.ts']], ['src/views/B.test.ts', ['src/lib/b.ts']]]);
    const options = { graph, changedTests: [], read: () => '', alwaysRun: { 'src/lib/a.test.ts': 'scans' } };
    expect(testsFor('src/lib/a.ts', options)).toEqual({ tests: [], scannerOnly: true });
    expect(testsFor('src/lib/b.ts', options).tests).toEqual([]);
    expect(testsFor('src/lib/b.ts', { ...options, changedTests: ['src/views/B.test.ts'] }).tests).toEqual(['src/views/B.test.ts']);
    expect(fileKind('src/components/design-system/Row.tsx')).toBe('showcase');
  });

  it('joins neighboring lines into ranges', () => {
    expect(mutateRanges('a.ts', [3, 1, 2, 7]).map((range) => range.spec)).toEqual(['a.ts:1-3', 'a.ts:7-7']);
  });

  it('reads the failing test names out of a Stryker log', () => {
    expect(failedTests('ERROR One or more tests failed in the initial test run:\n\tfirst test\n\t\tboom\n\tsecond\n\t\tbang\nINFO done')).toEqual(['first test', 'second']);
  });
});
