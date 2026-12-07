// The reader of one run's per-file and per-test results, from its JUnit report and its outcome file.
import { suites, testCases } from './testRetry.mjs';

/** The suite vitest's JUnit report adds for unhandled errors. It is no test file; the outcome counts them. */
const UNHANDLED_SUITE = 'vitest unhandled errors';

/** Whether the run ran to its end. */
const finished = (outcome) => outcome?.reason === 'passed' || outcome?.reason === 'failed';

/**
 * The verdict of a run, as `{ failed, passedFiles, reported, unhandled, finished }`. `first` and `rerun` are each
 * `{ junit, outcome }`; `rerun` also names the `files` it retried, and its verdict replaces the first for them.
 * A rerun whose `logged` is false left no trace, so its files did not pass. `reported` holds each file in a report.
 * `failed` holds `{ test, file, name, message }`. A file passed only when its suite carries no failure or error
 * and at least one test ran. An unhandled error or an unfinished run leaves `passedFiles` empty.
 */
export function readResults(first, rerun) {
  const runs = rerun ? [first, rerun] : [first];
  const unhandled = runs.reduce((sum, { outcome }) => sum + (outcome?.unhandled ?? 0), 0);
  const complete = runs.every(({ outcome }) => finished(outcome));
  // A retried file the rerun never reported keeps its first verdict. The rerun's names filter by substring, so
  // it can run another file too: that one's verdict counts only when it is red.
  const replaced = new Set((rerun ? suites(rerun.junit) : [])
    .filter(({ file, clean }) => !clean || rerun.files.includes(file))
    .map(({ file }) => file));
  const verdicts = [
    { junit: first.junit, keep: (file) => !replaced.has(file) },
    ...(rerun ? [{ junit: rerun.junit, keep: (file) => replaced.has(file) }] : []),
  ];

  const failed = [];
  const ran = new Set();
  const unclean = new Set();
  for (const { junit, keep } of verdicts) {
    for (const { file, clean } of suites(junit)) if (keep(file) && !clean) unclean.add(file);
    for (const { test, file, name, failed: red, ran: didRun, message } of testCases(junit)) {
      if (file === UNHANDLED_SUITE || !keep(file)) continue;
      // The suite's own count already marks a file with a red case unclean.
      if (red) failed.push({ test, file, name, message });
      else if (didRun) ran.add(file);
    }
  }
  const trusted = complete && unhandled === 0;
  const untraced = rerun?.logged === false ? rerun.files : [];
  const passedFiles = trusted ? [...ran].filter((file) => !unclean.has(file) && !untraced.includes(file)) : [];
  const reported = [...new Set(runs.flatMap(({ junit }) => suites(junit).map(({ file }) => file)))].filter((file) => file !== UNHANDLED_SUITE);
  return { failed, passedFiles, reported, unhandled, finished: complete };
}

/** The verdict of two vitest calls of one gate run, each read by `readResults`. */
export const mergeResults = (a, b) => ({
  failed: [...a.failed, ...b.failed],
  passedFiles: [...new Set([...a.passedFiles, ...b.passedFiles])],
  reported: [...new Set([...a.reported, ...b.reported])],
  unhandled: a.unhandled + b.unhandled,
  finished: a.finished && b.finished,
});
