// The slow-test reporter's history file. Parallel runs in every worktree share it, so a save swaps the whole file in
// one step, and a file that cannot be read is retried and never overwritten.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const RETRIES = 20;
const RETRY_MS = 50;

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

/** The history in `file`, empty when there is none. Throws when the file stays unreadable. */
export function readHistory(file, retries = RETRIES) {
  try {
    const { calibrationMs, tests } = retry(() => JSON.parse(readFileSync(file, 'utf8')), retries, isMissing);
    return { calibrationMs, tests: tests ?? {} };
  } catch (error) {
    if (isMissing(error)) return { calibrationMs: undefined, tests: {} };
    throw error;
  }
}

/** Saves `change` applied to the history on disk. A broken file is set aside first; a locked one throws and stays as it is. */
export function updateHistory(file, change, retries = RETRIES) {
  mkdirSync(path.dirname(file), { recursive: true });
  let history;
  try {
    history = readHistory(file, retries);
  } catch (error) {
    if (error.code) throw error; // the file system refused the read, so the content may be fine
    renameSync(file, `${file}.broken-${Date.now()}`);
    history = { calibrationMs: undefined, tests: {} };
  }
  const next = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(next, JSON.stringify(change(history)));
    retry(() => renameSync(next, file), retries); // Windows refuses the swap while another process has the file open
  } finally {
    rmSync(next, { force: true });
  }
}
