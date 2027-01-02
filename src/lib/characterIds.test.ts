import { describe, expect, it } from 'vitest';
import {
  editsUnderMovedNames, idUnder, isNumberedName, movedNames, nameOnTurn, onlyHolderIn, spokenName, storedUnder, underMovedNames, withIdsFor,
} from './characterIds';
import type { AITurnResult } from '@/types';

const GONE = { source: 'player' as const, deleted: true as const };
const guard = (name: string) => ({ id: 'guard', name });
const baker = (name: string) => ({ id: 'baker', name });

describe('a name on a turn with saved ids', () => {
  it('is found ignoring case, and tells an id, nobody and a name the turn does not hold apart', () => {
    const ids = { Grumald: 'guard', Thessaly: null };
    expect(['grumald', 'THESSALY', 'Vexora'].map((name) => idUnder(ids, name))).toEqual(['guard', null, undefined]);
  });

  it('is not taken from the object prototype', () => {
    expect(idUnder({}, 'constructor')).toBeUndefined();
  });
});

describe('the name a later write uses', () => {
  it('is the one the turn has for the character, else the current one', () => {
    expect(nameOnTurn({ Grumald: 'guard' }, 'guard', 'Vexora')).toBe('Grumald');
    expect(nameOnTurn({ Grumald: 'guard' }, 'baker', 'Thessaly')).toBe('Thessaly');
  });

  it('is the current one where the turn has the character under two', () => {
    expect(nameOnTurn({ Captain: 'guard', Grumald: 'guard' }, 'guard', 'grumald')).toBe('Grumald');
  });

  it('gets the first free number where another character has the name', () => {
    expect(nameOnTurn({ Grumald: 'guard' }, 'baker', 'grumald')).toBe('grumald (2)');
    expect(nameOnTurn({ Grumald: 'guard', 'Grumald (2)': 'cook' }, 'baker', 'Grumald')).toBe('Grumald (3)');
  });

  it('takes a name the turn has for nobody', () => {
    expect(nameOnTurn({ Grumald: null }, 'baker', 'Grumald')).toBe('Grumald');
  });
});

describe('an added number', () => {
  it('counts only where the turn holds the bare name', () => {
    expect(isNumberedName({ Grumald: 'guard', 'Grumald (2)': 'baker' }, 'Grumald (2)')).toBe(true);
    expect(isNumberedName({ 'Unit (2)': 'guard' }, 'Unit (2)')).toBe(false);
  });

  it('is left out of the name the story uses, unless it is part of the current name', () => {
    expect(spokenName('Grumald (2)', 'Grumald')).toBe('Grumald');
    expect(spokenName('Unit (2)', 'Unit (2)')).toBe('Unit (2)');
  });
});

describe('the ids a write adds', () => {
  it('go to names a character has now, and replace none the turn holds', () => {
    expect(withIdsFor({ Thessaly: null }, ['grumald', 'Thessaly', 'Vexora'], [guard('Grumald'), baker('Thessaly')]))
      .toEqual({ Thessaly: null, grumald: 'guard' });
  });

  it('leave the map as it was where there is nothing to add', () => {
    const ids = { Grumald: 'guard' };
    expect(withIdsFor(ids, ['Grumald', 'Vexora'], [guard('Grumald')])).toBe(ids);
  });

  it('store the current names of a story edit under the names the turn has', () => {
    const now = new Map([['Vexora', 'guard'], ['Grumald', 'baker']]);
    expect(storedUnder({ Grumald: 'guard' }, ['Vexora', 'Grumald', 'Doctor Vance'], (name) => now.get(name)))
      .toEqual({ names: ['Grumald', 'Grumald (2)', 'Doctor Vance'], ids: { Grumald: 'guard', 'Grumald (2)': 'baker' } });
  });
});

describe('the one holder of a name', () => {
  it('is found ignoring case, and is nobody where two characters have the name', () => {
    const holder = onlyHolderIn([guard('Grumald'), baker('Thessaly'), { id: 'twin', name: 'thessaly' }]);
    expect(['GRUMALD', 'Thessaly', 'Vexora'].map(holder)).toEqual(['guard', undefined, undefined]);
  });

  it('is one character listed twice', () => {
    expect(onlyHolderIn([guard('Grumald'), guard('Grumald')])('Grumald')).toBe('guard');
  });
});

describe('a rename at the end of a turn', () => {
  it('moves each field that holds names, the player\'s edits among them', () => {
    const turn = {
      narration: '', entities: ['Grumald', 'Doctor Vance'], diaries: { Grumald: 'I kept my watch.' }, codeDiaries: { grumald: ['I yawned.'] },
      characterIds: { Grumald: 'guard' },
    } as unknown as AITurnResult;
    const moves = movedNames(turn.characterIds!, [guard('Vexora')]);
    expect(underMovedNames(turn, moves)).toEqual({
      entities: ['Vexora', 'Doctor Vance'], diaries: { Vexora: 'I kept my watch.' }, codeDiaries: { Vexora: ['I yawned.'] },
      characterIds: { Vexora: 'guard' },
    });
    expect(editsUnderMovedNames({ t1: { diaries: { Grumald: GONE } }, t2: { diaries: { Grumald: GONE } } }, 't1', moves))
      .toEqual({ t1: { diaries: { Vexora: GONE } }, t2: { diaries: { Grumald: GONE } } });
  });

  it('joins two entries that meet under one name', () => {
    const turn = {
      narration: '', entities: ['Captain', 'Grumald'], diaries: { Captain: 'I woke.', Grumald: 'I slept.' }, codeDiaries: { Captain: ['One.'], Grumald: ['Two.'] },
      characterIds: { Captain: 'guard', Grumald: 'guard' },
    } as unknown as AITurnResult;
    expect(underMovedNames(turn, movedNames(turn.characterIds!, [guard('Vexora')]))).toEqual({
      entities: ['Vexora'], diaries: { Vexora: 'I woke. I slept.' }, codeDiaries: { Vexora: ['One.', 'Two.'] }, characterIds: { Vexora: 'guard' },
    });
  });

  it('keeps the diary text and the edit of the first where the other has none', () => {
    const turn = { narration: '', diaries: { Captain: '', Grumald: 'I slept.' }, characterIds: { Captain: 'guard', Grumald: 'guard' } } as unknown as AITurnResult;
    const moves = movedNames(turn.characterIds!, [guard('Vexora')]);
    expect(underMovedNames(turn, moves).diaries).toEqual({ Vexora: 'I slept.' });
    const kept = { source: 'player' as const, text: 'I woke.' };
    expect(editsUnderMovedNames({ t1: { diaries: { Captain: kept, Grumald: GONE } } }, 't1', moves)).toEqual({ t1: { diaries: { Vexora: kept } } });
  });

  it('numbers the second of two who move to one name', () => {
    expect([...movedNames({ Grumald: 'guard', Thessaly: 'baker' }, [guard('Vexora'), baker('Vexora')])])
      .toEqual([['Grumald', 'Vexora'], ['Thessaly', 'Vexora (2)']]);
  });

  it('takes a name that nobody had on the turn', () => {
    const turn = { narration: '', characterIds: { Vexora: null, Grumald: 'guard' } } as unknown as AITurnResult;
    expect(underMovedNames(turn, movedNames(turn.characterIds!, [guard('Vexora')])).characterIds).toEqual({ Vexora: 'guard' });
  });

  it('swaps two characters without a number', () => {
    expect([...movedNames({ Grumald: 'guard', Thessaly: 'baker' }, [guard('Thessaly'), baker('Grumald')])])
      .toEqual([['Grumald', 'Thessaly'], ['Thessaly', 'Grumald']]);
  });

  it('numbers a name that a character who stays has', () => {
    expect([...movedNames({ Grumald: 'guard', Thessaly: 'baker' }, [guard('Thessaly'), baker('Thessaly')])]).toEqual([['Grumald', 'Thessaly (2)']]);
  });

  it('leaves nobody and a character out of the cast where they are', () => {
    expect(movedNames({ Grumald: null, Thessaly: 'gone' }, [guard('Vexora')]).size).toBe(0);
  });
});
