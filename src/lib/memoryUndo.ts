// What a turn's scripts changed on memory rows with their edits, removals and verdicts, and the undo a stat re-roll
// starts from (Q35, Q41).

import type { MemoryNote } from './memoryOverrides';
import { notesAfter, pinsAfter, textEditsAfter } from './memoryWrites';
import type { MemoryPinMap } from './milestoneMemory';
import type { MemoryWrite } from './statCodeExecutor';
import { withMemory, type TextEdit, type TurnTextEdits } from './turnTextEdits';

/** The save fields a script's memory verbs land on. */
export interface MemoryFields {
  pins: MemoryPinMap;
  textEdits: TurnTextEdits;
  notes: MemoryNote[];
}

/** One memory row on those fields. A part the row has none of is absent. */
export interface MemoryRowState {
  verdict?: 'keep' | 'drop';
  edit?: TextEdit;
  /** A Custom line's text. */
  note?: string;
}

/** A row the turn's scripts changed. */
export interface MemoryRowChange {
  id: string;
  before: MemoryRowState;
  after: MemoryRowState;
  /** The player changed the row between two script writes, and `before` is their row. */
  own?: true;
}

/** A row and the state it takes. */
export interface RowState {
  id: string;
  row: MemoryRowState;
}

// eslint-disable-next-line no-restricted-syntax -- row field names, not text
const PARTS = ['verdict', 'edit', 'note'] as const;

const samePart = (a: MemoryRowState[typeof PARTS[number]], b: MemoryRowState[typeof PARTS[number]]): boolean => {
  if (typeof a !== 'object' || typeof b !== 'object') return a === b;
  return a.text === b.text && a.source === b.source && a.deleted === b.deleted;
};

const sameRow = (a: MemoryRowState, b: MemoryRowState): boolean => PARTS.every((part) => samePart(a[part], b[part]));

/** The row `id` as `fields` hold it. */
export function memoryRow({ pins, textEdits, notes }: MemoryFields, id: string): MemoryRowState {
  const edit = textEdits[id]?.memory;
  const note = notes.find((held) => held.id === id)?.text;
  return { ...(pins[id] ? { verdict: pins[id] } : {}), ...(edit ? { edit } : {}), ...(note !== undefined ? { note } : {}) };
}

/** `pins` with `rows` laid on. */
export function pinsWith(pins: MemoryPinMap, rows: readonly RowState[]): MemoryPinMap {
  const out = { ...pins };
  for (const { id, row } of rows) {
    if (row.verdict) out[id] = row.verdict;
    else delete out[id];
  }
  return out;
}

/** `layer` with `rows` laid on. Diary changes stay. */
export const textEditsWith = (layer: TurnTextEdits, rows: readonly RowState[]): TurnTextEdits =>
  rows.reduce((at, { id, row }) => withMemory(at, id, row.edit), layer);

/** `notes` with the texts of `rows`. A row whose note is gone makes none. */
export function notesWith(notes: MemoryNote[], rows: readonly RowState[]): MemoryNote[] {
  const texts = new Map(rows.flatMap(({ id, row }) => (row.note !== undefined ? [[id, row.note] as const] : [])));
  return notes.map((note) => {
    const text = texts.get(note.id);
    return text === undefined || text === note.text ? note : { ...note, text };
  });
}

export const fieldsWith = ({ pins, textEdits, notes }: MemoryFields, rows: readonly RowState[]): MemoryFields =>
  ({ pins: pinsWith(pins, rows), textEdits: textEditsWith(textEdits, rows), notes: notesWith(notes, rows) });

/** `fields` after a script's `writes`, and every row they changed. */
export function writeMemory(fields: MemoryFields, writes: readonly MemoryWrite[]): { fields: MemoryFields; changes: MemoryRowChange[] } {
  const after: MemoryFields = {
    pins: pinsAfter(fields.pins, writes), textEdits: textEditsAfter(fields.textEdits, writes), notes: notesAfter(fields.notes, writes),
  };
  const changes = [...new Set(writes.map(({ id }) => id))]
    .map((id) => ({ id, before: memoryRow(fields, id), after: memoryRow(after, id) }))
    .filter((change) => !sameRow(change.before, change.after));
  return { fields: after, changes };
}

/** `record` with later `changes` joined: one entry for each row. */
export function withRowChanges(record: readonly MemoryRowChange[], changes: readonly MemoryRowChange[]): MemoryRowChange[] {
  const out = new Map(record.map((change) => [change.id, change]));
  for (const change of changes) {
    const held = out.get(change.id);
    if (!held) out.set(change.id, change);
    else if (sameRow(held.after, change.before)) out.set(change.id, { ...held, after: change.after });
    // Something other than a script moved the row since, so the undo goes back to that.
    else out.set(change.id, { ...change, own: true });
  }
  return [...out.values()];
}

/** The undo of `record` over `fields`: the rows to put back, and the entries of the rows the player changed, which the
 *  replay leaves alone and the next record keeps. */
export function undoMemory(fields: MemoryFields, record: readonly MemoryRowChange[]): { rows: RowState[]; changed: MemoryRowChange[] } {
  const isHeld = ({ id, after }: MemoryRowChange) => sameRow(memoryRow(fields, id), after);
  return {
    rows: record.filter(isHeld).map(({ id, before }) => ({ id, row: before })),
    changed: record.filter((change) => change.own || !isHeld(change)),
  };
}

/** `writes` that touch no row the player changed. */
export const remadeWrites = (writes: readonly MemoryWrite[] | undefined, changed: readonly MemoryRowChange[]): MemoryWrite[] =>
  (writes ?? []).filter(({ id }) => !changed.some((row) => row.id === id));
