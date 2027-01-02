import { describe, expect, it } from 'vitest';
import { sceneRowsNow, sceneRowsUnder } from './sceneEntities';
import { namesAsStored } from './turnParticipants';

const row = (name: string, revealed = true) => ({ name, revealed });

describe('an on-screen list', () => {
  it('reads by the names of now, without a deleted character', () => {
    const participants = {
      ...namesAsStored, nameNow: (name: string) => (name === 'Grumald' ? 'Vexora' : name), isDeleted: (name: string) => name === 'Thessaly',
    };
    expect(sceneRowsNow([row('Grumald', false), row('Thessaly'), row('Doctor Vance')], 't1', participants)).toEqual([row('Vexora', false), row('Doctor Vance')]);
  });

  it('is stored under the names its turn has, numbered where another character has one', () => {
    const now = new Map([['Vexora', 'guard'], ['Grumald', 'baker']]);
    expect(sceneRowsUnder({ Grumald: 'guard' }, [row('Vexora', false), row('Grumald'), row('Doctor Vance')], (name) => now.get(name))).toEqual({
      rows: [row('Grumald', false), row('Grumald (2)'), row('Doctor Vance')], ids: { Grumald: 'guard', 'Grumald (2)': 'baker' },
    });
  });

  it('stores two rows of one character once, revealed when either is', () => {
    const both = (first: boolean, second: boolean) => (
      sceneRowsUnder({ Grumald: 'guard' }, [row('Grumald', first), row('Vexora', second)], (name) => (name === 'Vexora' ? 'guard' : undefined)).rows);
    expect([both(false, true), both(true, false)]).toEqual([[row('Grumald')], [row('Grumald')]]);
  });
});
