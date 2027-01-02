// The mutation check's pure rules: which files and tests count, which fault a line gets, what a result is called.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { isScanner } from './keptProtectionRules.mjs';
import { TEST_FILE, areaOf } from './testLedgerRecords.mjs';

export const MARK = '@@mutation ';
export const markedLine = (record) => `${MARK}${JSON.stringify(record)}\n`;

export const CODE = /\.(?:tsx?|jsx?|mjs|cjs)$/;
const HELPER = /^(?:testing|e2e)\/|(?:^|\/)(?:__mocks__|test)\/|(?:testHelpers|TestInputs|FakePort)\.\w+$|(?:^|\/)fake[A-Z]\w*\.mjs$/;
const TYPES = /\.d\.ts$|^src\/types\//;
const CATALOG = /^src\/i18n\/(?:locales|testLocales)\//;
const FIXTURE = /(?:^|\/)(?:__fixtures__|fixtures)\/|^src\/lib\/(?:dev[A-Z/]|devFixtures)|^src\/components\/Dev[A-Z]/;
const SHOWCASE = /^src\/components\/design-system\//;

/** `silent` files are never named; `views`, `showcase` and `dev fixture` lines are listed as not checked. */
export function fileKind(file) {
  if (!CODE.test(file) || TEST_FILE.test(file) || HELPER.test(file) || TYPES.test(file) || CATALOG.test(file)) return 'silent';
  if (file.startsWith('src/views/')) return 'views';
  if (SHOWCASE.test(file)) return 'showcase';
  if (FIXTURE.test(file)) return 'dev fixture';
  return 'source';
}

export const highRisk = (module) => areaOf(module, null) !== null;

const stemOf = (module) => module.replace(/\.[^./]+$/, '');

/**
 * The tests to run for one module: those named after it, or else those that import it, plus the changed tests.
 * `graph` is the ledger's import graph, `read` returns a file's text. A test under `src/views` runs only when changed.
 */
export function testsFor(module, { graph, changedTests, read, alwaysRun }) {
  const usable = (file) => !file.startsWith('src/views/') || changedTests.includes(file);
  const named = [...graph.keys()].filter((file) => TEST_FILE.test(file) && file.startsWith(`${stemOf(module)}.`) && usable(file));
  const importers = [...graph].filter(([file, targets]) => TEST_FILE.test(file) && targets.includes(module) && usable(file)).map(([file]) => file);
  const scans = (file) => isScanner(file, read(file), alwaysRun);
  const found = named.some((file) => !scans(file)) ? named : [...new Set([...named, ...importers])];
  const tests = found.filter((file) => !scans(file));
  return { tests, scannerOnly: found.length > 0 && tests.length === 0 };
}

/** The changed test files that may run. */
export const runnableTests = (files, read, alwaysRun) => files.filter((file) => TEST_FILE.test(file) && !isScanner(file, read(file), alwaysRun));

/** 1-based line numbers as `file:start-end` ranges, the form Stryker's `mutate` takes. */
export function mutateRanges(file, lines) {
  const sorted = [...new Set(lines)].sort((a, b) => a - b);
  const ranges = [];
  for (const line of sorted) {
    const last = ranges.at(-1);
    if (last && line === last[1] + 1) last[1] = line;
    else ranges.push([line, line]);
  }
  return ranges.map(([start, end]) => ({ start, end, spec: `${file}:${start}-${end}` }));
}

/**
 * A fault's name: the same text on every run while its line is unchanged.
 * A fault over several lines has no end in its name, so an edit further down keeps it.
 * `location` is zero-based, `text` is the fault's first line.
 */
export function faultText({ mutatorName, replacement, location }, text) {
  const indent = text.length - text.trimStart().length;
  const { start, end } = location;
  return `${mutatorName}@${start.column - indent}+${end.line === start.line ? `0:${end.column - indent}` : 'more'} ${replacement.replace(/\s+/g, ' ')}`;
}

/** One of a line's faults, picked by the file's path and the line's text. */
export function chooseFault(faults, file, text) {
  const sorted = [...new Set(faults)].sort();
  const hash = createHash('sha1').update(`${file}\0${text.trim()}`).digest();
  return sorted[hash.readUInt32BE(0) % sorted.length];
}

/** The line that holds the `occurrence`th (from 1) copy of `text` in the whole file, or null. */
export function findLine(lines, text, occurrence) {
  let seen = 0;
  const at = lines.findIndex((line) => line.trim() === text.trim() && ++seen === occurrence);
  return at < 0 ? null : at + 1;
}

export const STATUS = { Killed: 'caught', Survived: 'missed', Timeout: 'timeout', RuntimeError: 'error', CompileError: 'error', NoCoverage: 'unreached' };

export const NOT_CHOSEN = 'not the fault chosen for its line';

/** The names of the tests a Stryker log says failed before any fault ran, or null. */
export function failedTests(log) {
  const at = log.search(/One or more tests (?:failed in the initial test run|resulted in an error):/);
  if (at < 0) return null;
  const rest = log.slice(at).split(/\r?\n/).slice(1);
  const end = rest.findIndex((line) => line.trim() && !line.startsWith('\t'));
  return rest.slice(0, end < 0 ? rest.length : end).filter((line) => /^\t[^\t]/.test(line)).map((line) => line.trim());
}

export const relative = (root, file) => path.relative(root, file).split(path.sep).join('/');
