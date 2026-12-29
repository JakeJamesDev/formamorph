import { describe, expect, it } from 'vitest';

import {
  castNamesAtSend, castNamesIn, followCast, formsOf, looseNamesIn, nameNow, placeNamed, renamedCharacters, storedNameNow, storedNamesOf,
} from './castNames';
import type { Entity, GameLocation } from '@/types';

/** The names a turn finds its characters and places by while its Scripts rename them. */

const cast = (names: Record<string, string>) => Object.entries(names).map(([id, name]) => ({ id, name }) as Entity);
const places = (names: Record<string, string>) => Object.entries(names).map(([id, name]) => ({ id, name }) as GameLocation);
const sent = castNamesAtSend('t2', { characters: cast({ guard: 'Grumald', cook: 'Thessaly' }), places: places({ hall: 'Mudhut', yard: 'Yard' }) });
const after = (characters: Record<string, string>, at: Record<string, string> = { hall: 'Mudhut', yard: 'Yard' }) =>
  followCast(sent, { characters: cast(characters), places: places(at) });
const renamed = after({ guard: 'Vexora', cook: 'Thessaly' });
/** The cook took the guard's old name. */
const taken = after({ guard: 'Vexora', cook: 'Grumald' });

describe('followCast', () => {
  it('keeps the same names when no Script renamed anyone', () => {
    expect(after({ guard: 'Grumald', cook: 'Thessaly' })).toBe(sent);
  });

  it('follows a new alias and a new Stranger Name as it follows a new name', () => {
    const characters = [{ ...cast({ guard: 'Grumald' })[0], aliases: ['Grum'] }, { ...cast({ cook: 'Thessaly' })[0], strangerName: 'a cook' }];
    expect(followCast(sent, { ...sent.current, characters }).former.characters.map((e) => e.id)).toEqual(['guard', 'cook']);
  });

  it('finds a character by each name of a turn that renamed them twice', () => {
    const twice = followCast(renamed, { ...renamed.current, characters: cast({ guard: 'Oriel', cook: 'Thessaly' }) });
    expect(['Grumald', 'Vexora', 'Oriel'].map((name) => nameNow(twice, name))).toEqual(['Oriel', 'Oriel', 'Oriel']);
    expect(renamedCharacters(twice)).toEqual({ guard: 'Oriel' });
  });

  it('leaves a stored name that two characters shared with the one who keeps it', () => {
    const shared = castNamesAtSend('t2', { characters: cast({ guard: 'Guard', cook: 'Guard' }), places: [] });
    const one = followCast(shared, { characters: cast({ guard: 'Captain', cook: 'Guard' }), places: [] });
    expect(storedNameNow(one, 'Guard', 't1')).toBe('Guard');
    const swapped = after({ guard: 'Thessaly', cook: 'Grumald' });
    expect(storedNameNow(swapped, 'Grumald', 't1')).toBe('Thessaly');
  });

  it('gives a name back to the character who had it', () => {
    const back = followCast(renamed, sent.current);
    expect(nameNow(back, 'Grumald')).toBe('Grumald');
    expect(nameNow(back, 'Vexora')).toBe('Grumald');
  });
});

describe('a name from a reply', () => {
  it('finds the renamed character by the old and the new name', () => {
    const { current, former } = renamed;
    expect(castNamesIn('Grumald nods.', current.characters, former.characters)).toEqual(['Vexora']);
    expect(castNamesIn('Vexora nods to Grumald.', current.characters, former.characters)).toEqual(['Vexora']);
    expect(looseNamesIn('Grumald nods.', ['Vexora', 'Thessaly'], current.characters, former.characters)).toEqual(['Vexora']);
    expect(formsOf('Vexora', current.characters, former.characters)).toEqual(['Vexora', 'Grumald']);
  });

  it('finds only the character who holds the name now', () => {
    const { current, former } = taken;
    expect(castNamesIn('Grumald nods.', current.characters, former.characters)).toEqual(['Grumald']);
    expect(looseNamesIn('Grumald nods.', ['Vexora'], current.characters, former.characters)).toEqual([]);
    expect(nameNow(taken, 'Grumald')).toBe('Grumald');
  });

  it('does not read an old name inside a longer current one', () => {
    const longer = after({ guard: 'Vexora', cook: 'Grumald Stone' });
    const { current, former } = longer;
    expect(castNamesIn('Grumald Stone nods.', current.characters, former.characters)).toEqual(['Grumald Stone']);
    expect(castNamesIn('Grumald Stone nods to Grumald.', current.characters, former.characters)).toEqual(['Grumald Stone', 'Vexora']);
  });
});

describe('a name from the history', () => {
  it('means whoever held it at the send', () => {
    expect(storedNameNow(taken, 'Grumald', 't1')).toBe('Vexora');
    expect(storedNameNow(taken, 'Thessaly', 't1')).toBe('Grumald');
  });

  it('is current already in the message of the turn itself', () => {
    expect(storedNameNow(taken, 'Grumald', 't2')).toBe('Grumald');
  });

  it('is looked up for a character by the name they had then', () => {
    expect(storedNamesOf(renamed, 'Vexora')).toEqual(['Vexora', 'Grumald']);
    // "Grumald" in the history is the guard, so the cook who has the name now is Thessaly there.
    expect(storedNamesOf(taken, 'Grumald')).toEqual(['Thessaly']);
  });
});

describe('placeNamed', () => {
  it('finds a renamed place by both names, and gives a taken name to its new holder', () => {
    const moved = after({ guard: 'Grumald', cook: 'Thessaly' }, { hall: 'Skyhall', yard: 'Yard' });
    const find = (names: typeof moved, name: string) => placeNamed(names.current.places, names.former.places, name)?.id;
    expect([find(moved, 'Skyhall'), find(moved, 'Mudhut'), find(moved, 'Nowhere')]).toEqual(['hall', 'hall', undefined]);
    expect(find(after({ guard: 'Grumald', cook: 'Thessaly' }, { hall: 'Skyhall', yard: 'Mudhut' }), 'Mudhut')).toBe('yard');
  });
});
