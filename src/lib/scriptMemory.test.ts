import { describe, expect, it } from 'vitest';
import { remadePins, withLaterMemory, withoutTurnMemory, withTurnMemoryBack } from './scriptMemory';
import { addNamedWrites, playerEdit } from './namedMemories';
import { addScriptPins } from './scriptPins';
import type { MemoryNote } from './memoryOverrides';
import type { AITurnResult } from '@/types';

const TURN: AITurnResult = { narration: 'n', choices: [], stat_changes: [], turnId: 't' } as AITurnResult;

const A = { place: 0, call: 0, text: 'A' };

describe('withLaterMemory', () => {
  it('records the pins of a later run past the turn\'s own', () => {
    const notes = addScriptPins([], 't', ['A'], 2);
    expect(withLaterMemory({ ...TURN, scriptMemory: { pins: [A] } }, { pins: ['B'] }, notes, 't').scriptMemory)
      .toEqual({ pins: [A, { place: 1, call: 0, text: 'B', later: true }] });
  });

  it('starts a record on a turn that holds no script memory, and none on a turn saved with some', () => {
    expect(withLaterMemory(TURN, { memory: ['x'] }, [], 't').scriptMemory).toEqual({});
    for (const [turn, notes] of [
      [TURN, addScriptPins([], 't', ['A'], 2)], [TURN, addNamedWrites([], [], 't', [{ name: 'L', text: 'x' }], 2)],
      [{ ...TURN, codeMemory: ['x'] }, []], [{ ...TURN, codeDiaries: { Mara: ['x'] } }, []],
    ] as [AITurnResult, MemoryNote[]][]) {
      expect(withLaterMemory(turn, { pins: ['B'] }, notes, 't')).toBe(turn);
    }
  });

  it('leaves a turn alone when the run wrote no turn memory', () => {
    expect(withLaterMemory(TURN, { minutes: 5 }, [], 't')).toBe(TURN);
  });
});

describe('withTurnMemoryBack', () => {
  const older = addNamedWrites([], [], 's', [{ name: 'Ledger', text: 'Sealed.' }], 2);
  const then = addScriptPins(addNamedWrites(older, [], 't', [{ name: 'Ledger', text: 'Open.' }, { name: 'Door', text: 'Ajar.' }], 4), 't', ['A'], 4);
  const { notes: reset } = withoutTurnMemory(then, [], 't', { pins: [A] });

  it('puts every note back over what the re-roll already landed', () => {
    const landed = addScriptPins(addNamedWrites(reset, [], 't', [{ name: 'Ledger', text: 'Burned.' }, { name: 'New', text: 'x' }], 4), 't', ['B'], 4);
    expect(reset).toEqual(older);
    expect(withTurnMemoryBack(landed, then, reset, 't')).toEqual(then);
  });

  it('keeps a note the player wrote and an edit they made during the re-roll', () => {
    const note = { id: 'n1', text: 'Mine.', anchorTurn: 4 };
    const now = [...playerEdit(reset, reset[0].id, 'By hand.'), note];
    const back = withTurnMemoryBack(now, then, reset, 't');
    expect(back.find(({ name }) => name === 'Ledger')?.text).toBe('By hand.');
    expect(back.map(({ text }) => text)).toEqual(['By hand.', 'Ajar.', 'A', 'Mine.']);
  });
});

describe('remadePins', () => {
  const pin = (place: number, text: string, call = place) => ({ place, text, call });
  const landing = (lines: string[], pins: ReturnType<typeof pin>[], untouched: ReturnType<typeof pin>[]) =>
    remadePins(lines, { pins, untouched, names: [] }).map(({ text }) => text);

  it('takes out the line of a changed pin by its call, wherever its note stands', () => {
    // A first re-roll moved A to place 2 and C to 3 behind the edited B; the player then edited A.
    expect(landing(['A', 'B 2', 'C 2'], [pin(1, 'B'), pin(2, 'A', 0)], [pin(3, 'C', 2)])).toEqual(['C 2']);
    expect(landing(['A 2', 'B 2', 'C 2'], [pin(1, 'B'), pin(2, 'A', 0)], [pin(3, 'C', 2)])).toEqual(['C 2']);
  });

  it('leaves a line whose call made another pin of the turn', () => {
    expect(landing(['B 2'], [pin(0, 'A')], [pin(1, 'B', 0)])).toEqual(['B 2']);
  });

  it('takes out one of two lines with one text', () => {
    expect(landing(['A', 'A'], [pin(0, 'A')], [pin(1, 'A')])).toEqual(['A']);
  });

  it('matches no line of the batch to a pin a later run made', () => {
    const changes = { pins: [{ ...pin(1, 'N', 0), later: true as const }], untouched: [pin(0, 'A')], names: [] };
    expect(remadePins(['A 2', 'B 2'], changes).map(({ text }) => text)).toEqual(['A 2', 'B 2']);
    expect(remadePins(['N 2', 'M'], changes, true)).toEqual([{ text: 'M', call: 1 }]);
  });
});
