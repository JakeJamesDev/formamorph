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

/** Sets `row`'s `part` as `from` holds it. */
const copyPart = <P extends typeof PARTS[number]>(row: MemoryRowState, part: P, from: MemoryRowState): void => { row[part] = from[part]; };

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

/** The rows a re-roll wrote, as it left them. */
export type LeftRows = Readonly<Record<string, MemoryRowState>>;

/** The memory fields as a stat re-roll found them, and what it left on the rows it wrote, for a Stop. */
export interface RerollMemory {
  then: MemoryFields;
  left: LeftRows;
}

/** `left` after one more write's `changes`; a part no write changed stays as `then` held it. */
export function withLeftRows(left: LeftRows, changes: readonly MemoryRowChange[], then: MemoryFields): LeftRows {
  const out = { ...left };
  for (const { id, before, after } of changes) {
    const row: MemoryRowState = { ...(out[id] ?? memoryRow(then, id)) };
    for (const part of PARTS) if (!samePart(before[part], after[part])) copyPart(row, part, after);
    out[id] = row;
  }
  return out;
}

/** The rows that put `then` back after a stopped re-roll left `left`. A part the player changed meanwhile stays. */
export function stoppedRows(now: MemoryFields, then: MemoryFields, left: LeftRows): RowState[] {
  return Object.entries(left).map(([id, leftRow]) => {
    const row: MemoryRowState = memoryRow(now, id);
    const was = memoryRow(then, id);
    for (const part of PARTS) if (samePart(row[part], leftRow[part])) copyPart(row, part, was);
    return { id, row };
  });
}
