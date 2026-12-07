// The note a gate hands the ticket gate runner for its run log entry, through the file `GATE_NOTE` names.
import { writeFileSync } from 'node:fs';

/** Failed test names a note keeps; `failedCount` holds the full count. */
export const NOTED_FAILURES = 20;

/** The test gate's note: its selection line, the failed tests of a red run, and the tests the timeout rerun turned green. */
export function testNote(selection, { failed }, rerunGreen) {
  const names = failed.map(({ test }) => test);
  return {
    selection,
    ...(names.length ? { failed: names.slice(0, NOTED_FAILURES), failedCount: names.length } : {}),
    ...(rerunGreen.length ? { rerunGreen } : {}),
  };
}

/** Writes the note when the runner asked for one. A failed write never fails the gate: the runner reads a missing note as none. */
export function writeGateNote(note) {
  if (!process.env.GATE_NOTE) return;
  try {
    writeFileSync(process.env.GATE_NOTE, JSON.stringify(note));
  } catch (error) {
    console.log(`Could not write the gate note: ${error instanceof Error ? error.message : error}`);
  }
}
