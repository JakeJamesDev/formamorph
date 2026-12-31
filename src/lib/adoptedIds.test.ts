import { describe, expect, it } from 'vitest';
import { isIntroducedAfter, namesAtEnd, withAdoptedIds, type AdoptingCast } from './adoptedIds';
import { parseTurnContent, serializeTurnContent } from './turnDigest';
import type { AITurnResult, CharacterIds, ChatMessage } from '@/types';

const turn = (turnId: string, characterIds: CharacterIds | undefined, over: Partial<AITurnResult> = {}): ChatMessage => ({
  role: 'assistant', content: serializeTurnContent({ narration: 'Text.', turnId, ...(characterIds && { characterIds }), ...over } as AITurnResult),
});
const idsOf = (history: readonly ChatMessage[]) => history.map(({ content }) => parseTurnContent(content)!.characterIds);
const cast = (named: [id: string, name: string][], over: Partial<AdoptingCast> = {}): AdoptingCast => ({
  named: named.map(([id, name]) => ({ id, name })), isHeld: (id) => named.some(([held]) => held === id), sourceTurnOf: () => undefined, ...over,
});

describe('adoption', () => {
  it('gives the one character with the name each name that has no id in the cast', () => {
    const history = [turn('t1', { Grumald: 'gone' }), turn('t2', { grumald: null }), turn('t3', {}, { entities: ['Grumald'] })];
    expect(idsOf(withAdoptedIds(history, cast([['guard', 'Grumald']])))).toEqual([{ Grumald: 'guard' }, { grumald: 'guard' }, { Grumald: 'guard' }]);
  });

  it('reads the names of diaries, script diary lines and the player\'s diary edits', () => {
    const history = [turn('t1', {}, { diaries: { Grumald: 'I sat.' }, codeDiaries: { Thessaly: ['I ran.'] } })];
    const edits = { t1: { diaries: { Vexora: { source: 'player' as const, deleted: true as const } } } };
    expect(idsOf(withAdoptedIds(history, cast([['guard', 'Grumald'], ['baker', 'Thessaly'], ['cook', 'Vexora']], { edits }))))
      .toEqual([{ Grumald: 'guard', Thessaly: 'baker', Vexora: 'cook' }]);
  });

  it('leaves a name whose character is in the cast under another name', () => {
    const history = [turn('t1', { Grumald: 'guard' })];
    expect(withAdoptedIds(history, cast([['guard', 'Vexora'], ['baker', 'Grumald']]))).toBe(history);
  });

  it('leaves a persona whose name is not loaded', () => {
    const history = [turn('t1', { Wren: 'l-wren' })];
    expect(withAdoptedIds(history, cast([['other', 'Wren']], { isHeld: () => true }))).toBe(history);
  });

  it('leaves a name that two characters have, a longer name, and a turn without the map', () => {
    const history = [turn('t1', { Grumald: 'gone', Ilsa: 'gone-2' }), turn('t2', undefined, { entities: ['Thessaly'] })];
    expect(withAdoptedIds(history, cast([['a', 'Grumald'], ['b', 'grumald'], ['c', 'Captain Ilsa'], ['d', 'Thessaly']]))).toBe(history);
  });

  it('gives a character that a turn introduced only that turn and later ones', () => {
    const history = ['t1', 't2', 't3'].map((id) => turn(id, {}, { entities: ['Doctor Vance'] }));
    const adopted = withAdoptedIds(history, cast([['vance', 'Doctor Vance']], { sourceTurnOf: () => 't2' }));
    expect(idsOf(adopted)).toEqual([{}, { 'Doctor Vance': 'vance' }, { 'Doctor Vance': 'vance' }]);
  });
});

describe('a character that a turn introduced', () => {
  it('came after an earlier turn only', () => {
    const history = ['t1', 't2', 't3'].map((id) => turn(id, {}));
    expect(['t1', 't2', 't3'].map((id) => isIntroducedAfter(history, id, 't2'))).toEqual([true, false, false]);
    expect(isIntroducedAfter(history, 't1', undefined)).toBe(false);
    expect(isIntroducedAfter(history, 't1', 'rolled-back')).toBe(false);
  });
});

describe('the names a turn ends with', () => {
  const rows = [{ name: 'Grumald', revealed: true }, { name: 'Doctor Vance', revealed: false }];
  const before = [{ id: 'guard', name: 'Grumald' }];
  const after = [{ id: 'guard', name: 'Vexora' }];

  it('move the latest turn, the player\'s edits on it and its on-screen rows', () => {
    const history = [turn('t1', { Grumald: 'guard' }), turn('t2', { Grumald: 'guard' }, { entities: ['Grumald'] })];
    const edits = { t2: { diaries: { Grumald: { source: 'player' as const, deleted: true as const } } } };
    const end = namesAtEnd({ history, edits, rows }, before, after);
    expect(idsOf(end.history)).toEqual([{ Grumald: 'guard' }, { Vexora: 'guard' }]);
    expect(parseTurnContent(end.history[1].content)!.entities).toEqual(['Vexora']);
    expect(end.edits).toEqual({ t2: { diaries: { Vexora: { source: 'player', deleted: true } } } });
    expect(end.rows.map(({ name }) => name)).toEqual(['Vexora', 'Doctor Vance']);
  });

  it('give an on-screen row that the turn does not hold its id', () => {
    const end = namesAtEnd({ history: [turn('t1', {})], edits: {}, rows }, before, after);
    expect(idsOf(end.history)).toEqual([{ Vexora: 'guard' }]);
    expect(end.rows[0].name).toBe('Vexora');
  });

  it('leave a turn without the map as it is', () => {
    const history = [turn('t1', undefined, { entities: ['Grumald'] })];
    expect(namesAtEnd({ history, edits: {}, rows }, before, after)).toEqual({ history, edits: {}, rows });
  });
});
