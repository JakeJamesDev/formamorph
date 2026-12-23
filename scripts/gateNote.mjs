// The note a gate hands the ticket gate runner for its run log entry, through the file `GATE_NOTE` names.
import { writeFileSync } from 'node:fs';

/** Failed test names a note keeps; `failedCount` holds the full count. */
export const NOTED_FAILURES = 20;

/** Warning lines a note keeps before it counts the rest, and the bytes of the longest line. */
export const NOTED_WARNINGS = 10;
const WARNING_BYTES = 500;
const LIST_ORDER = ['new', 'regressed', 'loaded'];

/** A line on one row, cut to WARNING_BYTES: the note's limit counts bytes. */
function fit(line) {
  const flat = line.replace(/\s+/g, ' ');
  if (Buffer.byteLength(flat) <= WARNING_BYTES) return flat;
  let cut = flat.slice(0, WARNING_BYTES);
  while (Buffer.byteLength(cut) > WARNING_BYTES) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** The `warnings` field from the slow-test reporter's rows: one line per test, from its first list in LIST_ORDER. */
export function warningLines(rows) {
  const byTest = new Map();
  const ordered = [...rows].sort((a, b) => LIST_ORDER.indexOf(a.list) - LIST_ORDER.indexOf(b.list));
  for (const row of ordered) if (!byTest.has(row.test)) byTest.set(row.test, row);
  const lines = [...byTest.values()].map(({ line }) => fit(line));
  const rest = lines.length - NOTED_WARNINGS;
  return rest > 0 ? [...lines.slice(0, NOTED_WARNINGS), `… and ${rest} more`] : lines;
}

/**
 * The test gate's note: its selection line, the failed tests of a red run, the tests the timeout rerun turned green, and
 * the slow-test warnings.
 */
export function testNote(selection, { failed }, rerunGreen, warnings = []) {
  const names = failed.map(({ test }) => test);
  return {
    selection,
    ...(names.length ? { failed: names.slice(0, NOTED_FAILURES), failedCount: names.length } : {}),
    ...(rerunGreen.length ? { rerunGreen } : {}),
    ...(warnings.length ? { warnings: warningLines(warnings) } : {}),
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
