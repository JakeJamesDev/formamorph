// Each test file's suite reference: what the file took in its first green suite runs. It never moves, so a file that gets
// slower a little at a time still shows. A file over its reference is only named as one to time alone.

/** Suite runs that make a reference. */
export const REFERENCE_RUNS = 5;
/** More files than this over their reference in one run have a shared cause. */
export const SHARED_FILES = 10;
/** A file is over at this multiple of its reference and this many ms past it, both. */
const OVER_TIMES = 2;
const OVER_MS = 500;
/** The part of a file that is no test: its once-per-file setup. */
export const SETUP = '';

export const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const sum = (values) => values.reduce((total, value) => total + value, 0);
export const hundredths = (value) => Math.round(value * 100) / 100;

/** The recorded runs of one part of a file; a test may be named like an object's own method. */
function runsOf(suite, file, part) {
  const parts = Object.hasOwn(suite, file) ? suite[file] : {};
  return Object.hasOwn(parts, part) ? parts[part] : [];
}

/**
 * The files over their reference, worst first, and how many had one. `files` are `{ file, parts }`, with the idle ms of
 * each test by name and of SETUP. Only parts with a full set of runs count on both sides, so an added test is no slowdown.
 */
export function judgeFiles(files, suite) {
  const over = [];
  let judged = 0;
  for (const { file, parts } of files) {
    const held = Object.keys(parts).filter((part) => runsOf(suite, file, part).length === REFERENCE_RUNS);
    if (!held.length) continue;
    judged++;
    const usual = median(Array.from({ length: REFERENCE_RUNS }, (_, run) => sum(held.map((part) => runsOf(suite, file, part)[run]))));
    const idle = sum(held.map((part) => parts[part]));
    if (idle >= usual * OVER_TIMES && idle >= usual + OVER_MS) over.push({ file, idle, usual, times: idle / Math.max(usual, 0.01) });
  }
  over.sort((a, b) => b.times - a.times);
  return { over, judged };
}

/** The references with this run added to every part that is short of REFERENCE_RUNS. */
export function addSuiteRun(suite, files) {
  const next = { ...suite };
  for (const { file, parts } of files) {
    const grown = Object.entries(parts).map(([part, ms]) => [part, runsOf(suite, file, part), ms])
      .filter(([, runs]) => runs.length < REFERENCE_RUNS)
      .map(([part, runs, ms]) => [part, [...runs, hundredths(ms)]]);
    if (grown.length) next[file] = { ...next[file], ...Object.fromEntries(grown) };
  }
  return next;
}

export const isShared = (filesOver) => filesOver > SHARED_FILES;

/**
 * The warning rows to show, from every row of a run. With a shared cause, one row stands for all the slow files and
 * tests. New tests over budget stay, since their budget has nothing to do with earlier runs.
 */
export function shownRows(rows) {
  const files = rows.filter(({ list }) => list === 'file');
  if (!isShared(files.length)) return rows;
  const worst = files.reduce((a, b) => (b.times > a.times ? b : a));
  const line = `Shared cause: ${files.length} files are over twice their usual suite time in one run. Worst: ${worst.detail}  ${worst.test}`;
  return [...rows.filter(({ list }) => list === 'new'), { list: 'file', test: 'shared cause', line }];
}
