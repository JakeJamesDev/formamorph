#!/usr/bin/env node
// The mutation check: breaks each changed line once, runs its tests and prints what they missed.
// Usage: node scripts/mutationCheck.mjs [input.json]   (the input can also come on stdin)
// Input: { base, changed: { "<file>": [lines] }, workers, retry?: [{ file, text, occurrence, fault?, tests? }] }
//   `changed` lists every changed file, test files included. Lines are 1-based.
// Output: one `@@mutation {json}` line per result, printed at once, among Stryker's own log lines.
//   { type: "lines", file, lines }: the lines it will check, printed before the first fault
//   { type: "fault", file, line, fault, status: caught|missed|timeout|error|unreached, tests }
//   { type: "skip", file, line, cause } · { type: "skip", file, cause: "no fault", count }
//   { type: "skip", file, text, occurrence, cause: "changed since" } · { type: "not-run", cause, tests? }
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { removeSandboxes, removeStaleSandboxes } from './keptProtectionSandboxes.mjs';
import { EXCLUDED, assertRemovedCalls, listFaults } from './mutationCheckFaults.mjs';
import { CODE, chooseFault, failedTests, faultText, fileKind, findLine, highRisk, markedLine, mutateRanges, relative, runnableTests, testsFor } from './mutationCheckRules.mjs';
import { importGraph } from './testLedgerRecords.mjs';
import { ALWAYS_RUN, gitFiles } from './testSelection.mjs';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
// The variable lets the command's own test keep its hanging line short.
const ALLOWANCE_MS = Number(process.env.MUTATION_CHECK_TIMEOUT_MS) || 30_000;
// Folders no test reads, left out of the sandbox to save its setup time.
const UNNEEDED_ROOTS = new Set(['android', 'build-assets', 'docs-internal', 'marketing', 'signatures', 'thumbnails']);

const print = (record) => process.stdout.write(markedLine(record));
const readInput = () => JSON.parse(readFileSync(process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : 0, 'utf8'));
const slash = (file) => file.split(path.sep).join('/');

/** The project's code files and their text, the changed ones included before git knows them. */
function sourcesOf(root, changed) {
  const tracked = gitFiles('ls-files').filter((file) => CODE.test(file));
  const files = [...new Set([...tracked, ...changed])].filter((file) => existsSync(path.join(root, file)));
  return Object.fromEntries(files.map((file) => [file, readFileSync(path.join(root, file), 'utf8')]));
}

/** Each checked file's lines and the faults on the lines in scope, after printing the lines that have none to run. */
async function sortLines(root, targets, wanted) {
  const files = {};
  const scoped = Object.entries(targets).map(([file, { lines, content, kind }]) => ({ file, lines, content, kind, name: path.join(root, file), mutate: mutateRanges(file, lines.all).map(({ start, end }) => ({ start: { line: start - 1, column: 0 }, end: { line: end - 1, column: Number.MAX_SAFE_INTEGER } })) }));
  const mutants = await listFaults(scoped.map(({ name, content, mutate }) => ({ name, content, mutate })));
  for (const { file, lines, content, kind } of scoped) {
    const text = content.split(/\r?\n/);
    const byLine = new Map();
    for (const mutant of mutants) {
      if (relative(root, mutant.fileName) !== file || mutant.statusReason?.startsWith('Ignored because of excluded mutation')) continue;
      const line = mutant.location.start.line + 1;
      (byLine.get(line) ?? byLine.set(line, []).get(line)).push(mutant);
    }
    let bare = 0;
    const open = [];
    const faults = {};
    for (const line of lines.report) {
      const found = byLine.get(line) ?? [];
      const live = found.filter((mutant) => !mutant.status);
      if (!found.length && wanted) print({ type: 'skip', file, line, cause: 'changed since' });
      else if (!found.length) bare++;
      else if (!live.length) print({ type: 'skip', file, line, cause: found[0].statusReason });
      else if (kind !== 'source') print({ type: 'skip', file, line, cause: kind });
      else {
        const names = live.map((mutant) => faultText(mutant, text[line - 1]));
        const asked = wanted?.[`${file}:${line}`];
        if (asked && !names.includes(asked)) print({ type: 'skip', file, line, cause: 'changed since' });
        else {
          open.push(line);
          faults[line] = names;
        }
      }
    }
    if (bare) print({ type: 'skip', file, cause: 'no fault', count: bare });
    if (open.length) files[file] = { lines: text, open, faults, mutate: mutateRanges(file, lines.all).map((range) => range.spec) };
  }
  return files;
}

/** The files and lines to check, and on a retry the fault each line wants. */
function targetsOf({ changed, retry }, sources) {
  const targets = {};
  const wanted = retry ? {} : null;
  const kindOf = (file) => (sources[file] === undefined ? 'silent' : fileKind(file));
  const lines = (file) => changed[file].filter((line) => line >= 1);
  if (!retry) {
    for (const file of Object.keys(changed)) {
      if (kindOf(file) !== 'silent') targets[file] = { kind: kindOf(file), content: sources[file], lines: { all: lines(file), report: lines(file) } };
    }
    return { targets, wanted };
  }
  for (const finding of retry) {
    const { file, text, occurrence, fault } = finding;
    const line = sources[file] === undefined ? null : findLine(sources[file].split(/\r?\n/), text, occurrence);
    if (line === null || !changed[file]?.includes(line)) {
      print({ type: 'skip', file, text, occurrence, cause: 'changed since' });
      continue;
    }
    targets[file] ??= { kind: kindOf(file), content: sources[file], lines: { all: lines(file), report: [] } };
    targets[file].lines.report.push(line);
    wanted[`${file}:${line}`] = fault ?? null;
  }
  return { targets, wanted };
}

/** Runs Stryker once over `files` with `testFiles`, passing its log through, and resolves to the not-run cause or null. */
function runStryker({ root, sandbox, files, testFiles, wanted, workers }) {
  const stateFile = path.join(os.tmpdir(), `mutation-check-${process.pid}.state.json`);
  const configFile = path.join(os.tmpdir(), `mutation-check-${process.pid}.config.json`);
  const state = { root, wanted, files: Object.fromEntries(Object.entries(files).map(([file, { lines, faults }]) => [file, { lines, faults: Object.fromEntries(Object.entries(faults).map(([line, list]) => [line, list.length])) }])) };
  writeFileSync(stateFile, JSON.stringify(state));
  writeFileSync(configFile, JSON.stringify({
    testRunner: 'vitest',
    plugins: ['@stryker-mutator/vitest-runner', path.join(here, 'mutationCheckPlugin.mjs')],
    checkers: ['mutation-check'],
    reporters: ['mutation-check'],
    ignorers: ['mutation-check'],
    mutator: { excludedMutations: EXCLUDED },
    vitest: { configFile: 'vite.config.js', related: false, pool: 'forks' },
    mutate: Object.values(files).flatMap((file) => file.mutate),
    testFiles,
    ignoreStatic: true,
    concurrency: workers,
    tempDirName: sandbox,
    // The command cuts the sandbox's node_modules link before it deletes it.
    cleanTempDir: false,
    symlinkNodeModules: false,
    // Stryker passes quotes through to Node, so the path goes bare and cannot hold a space.
    buildCommand: `node ${slash(path.join(here, 'keptProtectionLink.mjs'))}`,
    disableTypeChecks: false,
    ignorePatterns: ['/*', ...[...new Set(gitFiles('ls-files').map((file) => file.split('/')[0]))].filter((entry) => !UNNEEDED_ROOTS.has(entry)).map((entry) => `!/${entry}`)],
    timeoutMS: ALLOWANCE_MS,
    dryRunTimeoutMinutes: 10,
  }));
  const stryker = path.join(path.dirname(require.resolve('@stryker-mutator/core/package.json')), 'bin', 'stryker.js');
  return new Promise((resolve) => {
    let log = '';
    const child = spawn(process.execPath, [stryker, 'run', configFile], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MUTATION_CHECK_STATE: stateFile }, windowsHide: true });
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (data) => {
        process.stdout.write(data);
        log += data;
      });
    }
    child.on('close', (status) => {
      rmSync(stateFile, { force: true });
      rmSync(configFile, { force: true });
      if (status === 0) return resolve(null);
      const tests = failedTests(log);
      resolve(tests ? { cause: 'failing test', tests } : { cause: 'tool error' });
    });
  });
}

async function main() {
  const input = readInput();
  const root = process.cwd();
  await assertRemovedCalls();
  const changed = Object.keys(input.changed);
  const sources = sourcesOf(root, changed);
  const graph = importGraph(sources);
  const { targets, wanted } = targetsOf(input, sources);
  const files = await sortLines(root, targets, wanted);

  const read = (file) => sources[file];
  const changedTests = runnableTests(changed.filter((file) => sources[file] !== undefined), read, ALWAYS_RUN);
  const retryTests = [...new Set((input.retry ?? []).flatMap((finding) => finding.tests ?? []))].filter((file) => sources[file] !== undefined);
  const groups = [[], []];
  const tests = {};
  for (const module of Object.keys(files)) {
    const found = testsFor(module, { graph, changedTests, read, alwaysRun: ALWAYS_RUN });
    if (found.scannerOnly && !changedTests.some((test) => graph.get(test)?.includes(module))) {
      for (const line of files[module].open) print({ type: 'skip', file: module, line, cause: 'scanner only' });
      continue;
    }
    tests[module] = found.tests;
    groups[highRisk(module) ? 0 : 1].push(module);
  }
  // A stopped run is measured against these: a line named here with no result ran out of time.
  for (const module of groups.flat()) print({ type: 'lines', file: module, lines: files[module].open });

  // Outside a ticket worktree, whose removal would follow a link a killed run left inside it. A bare store has no main checkout.
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim();
  const tempRoot = path.join(path.basename(common) === '.git' ? path.dirname(common) : root, '.stryker-tmp');
  const sandbox = path.join(tempRoot, createHash('sha1').update(root).digest('hex'));
  const caches = path.resolve('node_modules/.vite');
  removeStaleSandboxes(tempRoot, caches);
  removeSandboxes(sandbox, caches);

  let notRun = null;
  for (const modules of groups.filter((group) => group.length)) {
    const testFiles = [...new Set([...modules.flatMap((module) => tests[module]), ...changedTests, ...retryTests])].sort();
    const group = Object.fromEntries(modules.map((module) => [module, files[module]]));
    if (!testFiles.length) {
      // Stryker would run the whole suite for an empty list, so these lines are reported without it.
      for (const [file, { open, faults, lines }] of Object.entries(group)) {
        for (const line of open) print({ type: 'fault', file, line, fault: wanted?.[`${file}:${line}`] ?? chooseFault(faults[line], file, lines[line - 1]), status: 'unreached', tests: [] });
      }
      continue;
    }
    mkdirSync(sandbox, { recursive: true });
    notRun = await runStryker({ root, sandbox, files: group, testFiles, wanted, workers: input.workers ?? 4 });
    removeSandboxes(sandbox, caches);
    if (notRun) break;
  }
  if (notRun) print({ type: 'not-run', ...notRun });
  return notRun?.cause === 'tool error' ? 1 : 0;
}

process.exitCode = await main();
