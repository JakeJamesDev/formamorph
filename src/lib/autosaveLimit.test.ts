import { describe, expect, it } from 'vitest';
import type { SaveRecord } from '@/types';
import { autosaveMark, autosavesOverLimit, type MarkedSave } from './autosaveLimit';

const auto = (id: string, time: number, worldId?: string, worldName: string | null = 'Fen'): MarkedSave =>
  ({ id, autosave: { worldId, worldName, time } });
const over = (stored: MarkedSave[], incoming: MarkedSave[], kept: number) => [...autosavesOverLimit(stored, incoming, kept)].sort();

describe('autosavesOverLimit', () => {
  it('counts each world on its own, by id or by name when a save has no world id', () => {
    const incoming = [auto('a1', 1, 'w1'), auto('a2', 2, 'w1'), auto('b1', 1, 'w2'), auto('n1', 1), auto('n2', 2), auto('m1', 1, undefined, 'Moor')];
    expect(over([], incoming, 1)).toEqual(['a1', 'n1']);
  });

  it('counts a shared id once, at the stored copy’s time', () => {
    expect(over([auto('both', 1, 'w1')], [auto('both', 9, 'w1'), auto('b', 5, 'w1'), auto('c', 4, 'w1')], 2)).toEqual([]);
    expect(over([auto('new', 8, 'w1'), auto('both', 6, 'w1')], [auto('both', 6, 'w1'), auto('b', 5, 'w1')], 3)).toEqual([]);
  });

  it('never drops a shared id', () => {
    expect(over([auto('new', 8, 'w1'), auto('both', 1, 'w1')], [auto('both', 1, 'w1')], 1)).toEqual([]);
  });

  it('puts the stored autosave first on a tie, and one without a time last', () => {
    expect(over([auto('here', 5, 'w1')], [auto('there', 5, 'w1')], 1)).toEqual(['there']);
    expect(over([], [auto('none', 0, 'w1'), auto('timed', 1, 'w1')], 1)).toEqual(['none']);
  });

  it('never drops a save that is not an autosave', () => {
    expect(over([{ id: 'x' }], [{ id: 'y' }, { id: 'z' }], 1)).toEqual([]);
  });

  it('keeps at least one, as the trim does', () => {
    expect(over([], [auto('a', 1, 'w1'), auto('b', 2, 'w1')], 0)).toEqual(['a']);
  });
});

describe('autosaveMark', () => {
  const record = (fields: object) => ({ id: 's', ...fields }) as unknown as SaveRecord;

  it('reads the world and time of an autosave only', () => {
    const currentState = { worldName: 'Fen', timestamp: '2026-12-20T00:00:00.000Z' };
    expect(autosaveMark(record({ isAutosave: true, worldId: 'w1', currentState }))).toEqual({ worldId: 'w1', worldName: 'Fen', time: Date.UTC(2026, 11, 20) });
    expect(autosaveMark(record({ worldId: 'w1', currentState }))).toBeUndefined();
  });

  it('reads a missing or broken time as 0', () => {
    expect(autosaveMark(record({ isAutosave: true }))).toEqual({ worldId: undefined, worldName: null, time: 0 });
    expect(autosaveMark(record({ isAutosave: true, currentState: { worldName: 'Fen', timestamp: 'soon' } }))?.time).toBe(0);
  });
});
