import { describe, expect, it } from 'vitest';
import { oldNamesOf } from './oldNames';
import type { Entity } from '@/types';

const character = (id: string, name: string): Entity => ({ id, name }) as Entity;
const guard = character('guard', 'Ilsa');
const baker = character('baker', 'Thessaly');
/** The latest turn first. */
const given = [
  { id: 'baker', name: 'Grumald' }, { id: 'guard', name: 'Grumald' }, { id: 'guard', name: 'Guard' }, { id: 'guard', name: 'Rose Wolf' },
  { id: 'gone', name: 'Vance' }, { id: 'guard', name: 'Old Thessaly' },
];
const castOf = (characters: Entity[]) => ({ named: characters, isHeld: (id: string) => characters.some((c) => c.id === id) });
const names = (text: string) => oldNamesOf(given, castOf([guard, baker]), [guard, baker]).rowsIn(text).map((row) => `${row.name}>${row.id}`);

describe('the old names a reply can use', () => {
  it('give a name to the character the latest turn gave it to, and none to a deleted one', () => {
    // 'Old Thessaly' is a looser spelling of the baker's current name, so it is theirs.
    expect(names('Rain.')).toEqual(['Grumald>baker']);
    expect(oldNamesOf(given, castOf([guard, baker]), [guard, baker]).nameNow('Grumald Stone')).toBe('Thessaly');
    expect(oldNamesOf(given, castOf([guard, baker]), [guard, baker]).nameNow('Vance')).toBe('Vance');
  });

  it('leave a name that a character has now to that character', () => {
    const taken = [guard, baker, character('new', 'Grumald')];
    const old = oldNamesOf(given, castOf(taken), taken);
    expect(old.rowsIn('Grumald.').map((row) => row.name)).not.toContain('Grumald');
    expect(old.nameNow('Grumald')).toBe('Grumald');
    expect(old.holds('Grumald')).toBe(false);
  });

  it('leave a looser spelling of a current name to that character', () => {
    const taken = [guard, character('new', 'Captain Grumald')];
    const old = oldNamesOf(given, castOf(taken), taken);
    expect(old.nameNow('Grumald')).toBe('Grumald');
    expect(old.rowsIn('Grumald.').map((row) => row.name)).not.toContain('Grumald');
  });

  it.each([
    ['The Guard waits.', true],
    ['Guard Vorn waits.', false],
    ['Guard Vorn waits for the Guard.', true],
    ['A Rose grows.', false],
    ['Rose Wolf howls.', true],
  ])('count a name of everyday words only as a whole: %s', (text, counted) => {
    expect(names(text).some((row) => row.startsWith('Guard>') || row.startsWith('Rose Wolf>'))).toBe(counted);
  });

  it('keep a character that the reply is not read over, for a script, and give the reply no name of it', () => {
    const old = oldNamesOf(given, castOf([guard, baker]), [baker]);
    expect(old.holds('Rose Wolf')).toBe(true);
    expect(old.holds('Guard Vorn')).toBe(false);
    expect(old.nameNow('Rose Wolf')).toBe('Rose Wolf');
  });
});
