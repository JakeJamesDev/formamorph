import { describe, expect, it } from 'vitest';
import {
  fieldsWith, memoryRow, remadeWrites, stoppedRows, undoMemory, withLeftRows, withRowChanges, writeMemory, type MemoryFields, type MemoryRowChange,
} from './memoryUndo';
import type { MemoryWrite } from './statCodeExecutor';
import { withDiaryText, withMemoryDeleted, withMemoryText } from './turnTextEdits';

const START: MemoryFields = {
  pins: { t1: 'drop' }, textEdits: withDiaryText(withMemoryText({}, 't1', 'First.', 'player'), 't1', 'Mara', 'Hers.', 'player'),
  notes: [{ id: 'n1', text: 'Note.', anchorTurn: 2 }],
};
const WRITES: MemoryWrite[] = [
  { id: 't1', kind: 'edit', text: 'Script.', custom: false }, { id: 't2', kind: 'remove' }, { id: 't3', kind: 'forget' },
  { id: 'n1', kind: 'edit', text: 'Reworded.', custom: true },
];
const land = (fields: MemoryFields, record: MemoryRowChange[], writes: MemoryWrite[]) => {
  const landed = writeMemory(fields, writes);
  return { fields: landed.fields, record: withRowChanges(record, landed.changes) };
};

describe('the undo of a turn\'s row changes', () => {
  it('records one entry for each row a script changed, and puts every row back', () => {
    const { fields, record } = land(START, [], [...WRITES, { id: 't9', kind: 'edit', text: 'Gone.', custom: true }]);
    expect(record.map(({ id }) => id)).toEqual(['t1', 't2', 't3', 'n1']);
    const { rows, changed } = undoMemory(fields, record);
    expect(changed).toEqual([]);
    expect(fieldsWith(fields, rows)).toEqual(START);
  });

  it('joins a later write to the row\'s entry, over the first value before', () => {
    const first = land(START, [], WRITES);
    const { fields, record } = land(first.fields, first.record, [{ id: 't3', kind: 'pin' }, { id: 't3', kind: 'remove' }]);
    expect(record).toHaveLength(4);
    expect(record.find(({ id }) => id === 't3')).toEqual({ id: 't3', before: {}, after: { verdict: 'keep', edit: { source: 'player', deleted: true } } });
    expect(fieldsWith(fields, undoMemory(fields, record).rows)).toEqual(START);
  });

  it.each<[string, string, (fields: MemoryFields) => MemoryFields]>([
    ['edited', 't1', (f) => ({ ...f, textEdits: withMemoryText(f.textEdits, 't1', 'Mine.', 'player') })],
    ['restored', 't2', (f) => ({ ...f, textEdits: withMemoryDeleted(f.textEdits, 't2', false) })],
    ['re-judged', 't3', (f) => ({ ...f, pins: { ...f.pins, t3: 'keep' } })],
    ['judged, after a script\'s edit alone', 'n1', (f) => ({ ...f, textEdits: withMemoryDeleted(f.textEdits, 'n1', true) })],
  ])('leaves a row the player %s whole, and the replay off it', (_how, id, change) => {
    const { fields, record } = land(START, [], WRITES);
    const now = change(fields);
    const { rows, changed } = undoMemory(now, record);
    expect(changed).toEqual(record.filter((entry) => entry.id === id));
    expect(memoryRow(fieldsWith(now, rows), id)).toEqual(memoryRow(now, id));
    expect(remadeWrites(WRITES, changed).map((write) => write.id)).toEqual(WRITES.map((write) => write.id).filter((at) => at !== id));
  });

  it('puts the player\'s text back when a later script wrote over it, for every re-roll after', () => {
    const first = land(START, [], WRITES);
    const mine = { ...first.fields, textEdits: withMemoryText(first.fields.textEdits, 't1', 'Mine.', 'player') };
    const { fields, record } = land(mine, first.record, [{ id: 't1', kind: 'edit', text: 'Again.', custom: false }]);
    const { rows, changed } = undoMemory(fields, record);
    const undone = fieldsWith(fields, rows);
    expect(undone.textEdits.t1.memory?.text).toBe('Mine.');
    expect(changed).toEqual([expect.objectContaining({ id: 't1', own: true })]);
    const second = undoMemory(undone, changed);
    expect(second).toEqual({ rows: [], changed });
  });
});

describe('the rows of a stopped re-roll', () => {
  it('go back as they were, bar the part the player changed meanwhile', () => {
    const { fields: then, record } = land(START, [], WRITES);
    const { rows } = undoMemory(then, record);
    const reset = fieldsWith(then, rows);
    const left = withLeftRows({}, rows.map(({ id, row }) => ({ id, before: memoryRow(then, id), after: row })), then);
    const replay = writeMemory(reset, [{ id: 't3', kind: 'remove' }, { id: 't7', kind: 'pin' }]);
    const leftNow = withLeftRows(left, replay.changes, then);
    expect(fieldsWith(replay.fields, stoppedRows(replay.fields, then, leftNow))).toEqual(then);
    const played = { ...replay.fields, pins: { ...replay.fields.pins, t2: 'drop' as const } };
    expect(fieldsWith(played, stoppedRows(played, then, leftNow))).toEqual({ ...then, pins: { ...then.pins, t2: 'drop' } });
  });
});
