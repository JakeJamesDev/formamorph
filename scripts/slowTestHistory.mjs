// The slow-test reporter's history file, in the git folder that every worktree shares. Runs that end together take turns
// through a lock file. A save swaps the file in one step and keeps the save before it, so a file that cannot be read
// costs one run's times and never the history.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** The history's place in a checkout without git, and the source of the one move to the git folder. */
const OLD_FILE = 'node_modules/.cache/formamorph-slow-tests.json';

const RETRIES = 20;
const RETRY_MS = 50;
const LOCK_WAIT_MS = 10_000;
/** A save takes under a second, so an older lock is from a run that died, even when its process id is in use again. */
const LOCK_OLD_MS = 60_000;
/** The codes Windows gives while another process creates, reads or deletes the lock. */
const LOCK_HELD = new Set(['EEXIST', 'EPERM', 'EACCES', 'EBUSY']);
const LOG_LIMIT = 5_000_000;

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function retry(action, retries, isFinal = () => false) {
  for (let left = retries; ; left--) {
    try {
      return action();
    } catch (error) {
      if (!left || isFinal(error)) throw error;
      pause(RETRY_MS);
    }
  }
}

const isMissing = (error) => error.code === 'ENOENT';
export const emptyHistory = () => ({ calibrationMs: undefined, tests: {}, suite: {} });
const previousOf = (file) => `${file}.previous`;

/** The history file of the checkout at `cwd`, and the `old` file it moves from; both are the same place outside git. */
export function historyPlace(cwd = process.cwd()) {
  const old = path.resolve(cwd, OLD_FILE);
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return { file: path.join(common, 'test-suite-times.json'), old };
  } catch {
    return { file: old };
  }
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const holdsRuns = (value) => isRecord(value) && Object.values(value).every(Array.isArray);

function parse(text) {
  const { calibrationMs, tests, suite = {} } = JSON.parse(text);
  if (!holdsRuns(tests) || !isRecord(suite) || !Object.values(suite).every(holdsRuns)) throw new Error('it holds no test history');
  return { calibrationMs, tests, suite };
}

/**
 * The first readable of the history and its previous save, or the old file when neither exists, with its text; the broken
 * files passed on the way; and no history when none is readable. Throws when the file system refuses a read, since that content may be fine.
 */
function load({ file, old }, retries) {
  const broken = [];
  for (const candidate of [file, previousOf(file), old]) {
    if (!candidate || (candidate === old && broken.length)) continue;
    try {
      return { broken, ...retry(() => {
        const text = readFileSync(candidate, 'utf8');
        return { history: parse(text), text };
      }, retries, isMissing) };
    } catch (error) {
      if (isMissing(error)) continue;
      if (error.code) throw error;
      broken.push(candidate);
    }
  }
  return { broken };
}

/** The history at `place`, empty when there is none. Throws when every copy of it is unreadable. */
export function readHistory(place, retries = RETRIES) {
  const { history, broken } = load(place, retries);
  if (!history && broken.length) throw new Error(`no readable test history in ${broken.join(', ')}`);
  return history ?? emptyHistory();
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}

function isAbandoned(lock) {
  try {
    const pid = Number(readFileSync(lock, 'utf8'));
    // A lock with no id yet belongs to a run that is writing it now.
    return Date.now() - statSync(lock).mtimeMs > LOCK_OLD_MS || (pid > 0 && !isAlive(pid));
  } catch {
    return false;
  }
}

/**
 * Removes an abandoned lock and says whether it did. One run at a time judges the lock, so a late one never removes the lock
 * of the run that took over.
 */
function clearAbandoned(lock) {
  const guard = `${lock}.takeover`;
  try {
    writeFileSync(guard, '', { flag: 'wx' });
  } catch {
    // The takeover itself takes no time, so an old guard is from a run that died inside it.
    if (isAbandoned(guard)) rmSync(guard, { force: true });
    return false;
  }
  try {
    if (!isAbandoned(lock)) return false;
    rmSync(lock, { force: true });
    return true;
  } finally {
    retry(() => rmSync(guard, { force: true }), RETRIES);
  }
}

/** Runs `action` while no other run holds the file's lock. */
function withLock(file, action, waitMs) {
  const lock = `${file}.lock`;
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      writeFileSync(lock, String(process.pid), { flag: 'wx' });
      break;
    } catch (error) {
      if (!LOCK_HELD.has(error.code)) throw error;
      if (isAbandoned(lock) && clearAbandoned(lock)) continue;
      if (Date.now() >= deadline) throw new Error(`another run holds ${lock}`, { cause: error });
      pause(20);
    }
  }
  try {
    return action();
  } finally {
    retry(() => rmSync(lock, { force: true }), RETRIES);
  }
}

function swapIn(file, text, retries) {
  const next = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(next, text, { flush: true }); // a power cut after the swap must not leave an empty file
    retry(() => renameSync(next, file), retries); // Windows refuses the swap while another process has the file open
  } finally {
    rmSync(next, { force: true });
  }
}

/**
 * Saves `change` applied to the history at `place`, which takes over the old file on its first save. A broken history is
 * set aside as a dated copy and the save before it goes on. Returns what was wrong, or null. A refused read or a held
 * lock throws and changes nothing.
 */
export function updateHistory(place, change, { retries = RETRIES, waitMs = LOCK_WAIT_MS } = {}) {
  const { file, old } = place;
  mkdirSync(path.dirname(file), { recursive: true });
  return withLock(file, () => {
    const { history, text, broken } = load(place, retries);
    // An older checkout may still use the old file, so it stays where it is.
    const aside = broken.filter((name) => name !== old).map((name) => {
      const copy = `${name}.broken-${Date.now()}`;
      renameSync(name, copy);
      return copy;
    });
    if (history) swapIn(previousOf(file), text, retries);
    swapIn(file, JSON.stringify(change(history ?? emptyHistory())), retries);
    if (!broken.length) return null;
    return `The test history was unreadable${aside.length ? ` and is now ${aside.join(', ')}` : ''}. ${history ? 'An earlier save goes on.' : 'A new one starts.'}`;
  }, waitMs);
}

/** Adds one run's record to the log beside the history. A full log becomes the `.old` one. */
export function logRun({ file }, record) {
  const log = file.replace(/\.json$/, '-runs.jsonl');
  try {
    if (statSync(log).size > LOG_LIMIT) renameSync(log, `${log}.old`);
  } catch {
    // No log yet, or another run is moving it.
  }
  appendFileSync(log, `${JSON.stringify(record)}\n`);
}
