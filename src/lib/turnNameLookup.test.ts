import { describe, expect, it } from 'vitest';
import { meaningOf, mentionMeaning, savedIdsOf, storedMeaning, type LookupCast } from './turnNameLookup';
import { serializeTurnContent } from './turnDigest';
import type { AITurnResult, CharacterIds, ChatMessage } from '@/types';

type Row = [id: string, name: string];
const rows = (list: Row[]) => list.map(([id, name]) => ({ id, name }));
const castOf = (list: Row[], unnamed: string[] = []): LookupCast => ({
  named: rows(list), isHeld: (id) => unnamed.includes(id) || list.some(([held]) => held === id),
});
const history = (...turns: (CharacterIds | undefined)[]): ChatMessage[] => turns.map((characterIds, at) => ({
  role: 'assistant', content: serializeTurnContent({ narration: 'Text.', turnId: `t${at + 1}`, ...(characterIds && { characterIds }) } as AITurnResult),
}));

describe('a name whose id is in the cast', () => {
  it('is that character, under its name of now, whoever has the old name', () => {
    expect(meaningOf('Grumald', 'guard', castOf([['baker', 'Grumald'], ['guard', 'Vexora']]), [])).toEqual({ id: 'guard', name: 'Vexora' });
  });

  it('is a persona whose name is not known', () => {
    expect(meaningOf('Wren', 'l-wren', castOf([['other', 'Wren']], ['l-wren']), [])).toEqual({ id: 'l-wren', name: undefined });
  });
});

describe('a name with no character by its id', () => {
  const given = rows([['guard', 'Grumald'], ['gone', 'Thessaly']]);

  it('goes to who has it now before who had it', () => {
    const cast = castOf([['guard', 'Vexora'], ['baker', 'Grumald']]);
    expect(meaningOf('Grumald', undefined, cast, given)).toMatchObject({ id: 'baker' });
  });

  it('goes to who has a longer form of it now before who had the same one', () => {
    expect(meaningOf('Grumald', undefined, castOf([['guard', 'Vexora'], ['captain', 'Captain Grumald']]), given)).toMatchObject({ id: 'captain' });
  });

  it('goes to who had it before, and not where the reader leaves the old names out', () => {
    const cast = castOf([['guard', 'Vexora']]);
    expect(meaningOf('Grumald', undefined, cast, given)).toEqual({ id: 'guard', name: 'Vexora' });
    expect(meaningOf('Grumald', undefined, cast, given, false)).toBe('new');
  });

  it('goes to the character the latest turn gave it to', () => {
    const cast = castOf([['guard', 'Vexora'], ['baker', 'Ilsa']]);
    const { given: saved } = savedIdsOf(history({ Grumald: 'guard' }, { Grumald: 'baker' }));
    expect(meaningOf('Grumald', undefined, cast, saved)).toMatchObject({ id: 'baker' });
  });

  it('goes to who had the same name before who had a longer one', () => {
    const cast = castOf([['captain', 'Vexora'], ['guard', 'Ilsa']]);
    expect(meaningOf('Grumald', undefined, cast, rows([['captain', 'Captain Grumald'], ['guard', 'Grumald']]))).toMatchObject({ id: 'guard' });
  });

  it('is a deleted character\'s, also with the old names left out', () => {
    expect(meaningOf('thessaly', undefined, castOf([['guard', 'Vexora']]), given, false)).toBe('deleted');
  });

  it('is new, or nobody where its turn says so', () => {
    expect(meaningOf('Doctor Vance', undefined, castOf([]), given)).toBe('new');
    expect(meaningOf('Doctor Vance', null, castOf([]), given)).toBe('nobody');
  });
});

describe('a name of a deleted character', () => {
  it('goes only to who has the same name now', () => {
    expect(meaningOf('Guard', 'gone', castOf([['new', 'guard']]), [])).toMatchObject({ id: 'new' });
    expect(meaningOf('Guard', 'gone', castOf([['ilsa', 'Guard Captain Ilsa']]), [])).toBe('deleted');
  });

  it('does not go to who had it before', () => {
    expect(meaningOf('Grumald', 'gone', castOf([['guard', 'Vexora']]), rows([['guard', 'Grumald']]))).toBe('deleted');
  });
});

describe('a name of before made of everyday words', () => {
  it('matches as a whole only', () => {
    const cast = castOf([['guard', 'Vexora']]);
    const given = rows([['guard', 'Guard'], ['gone', 'Hope']]);
    expect(meaningOf('guard', undefined, cast, given)).toMatchObject({ id: 'guard' });
    expect(meaningOf('Guard Captain Ilsa', undefined, cast, given)).toBe('new');
    expect(meaningOf('Hope Ilsa', undefined, cast, given)).toBe('new');
  });

  it('leaves the looser match of any other name', () => {
    expect(meaningOf('Captain Grumald', undefined, castOf([['guard', 'Vexora']]), rows([['guard', 'Grumald']]))).toMatchObject({ id: 'guard' });
  });
});

describe('where the name comes from', () => {
  const cast = castOf([['guard', 'Vexora'], ['baker', 'Grumald']]);
  const given = rows([['guard', 'Grumald']]);

  it('reads a stored name by its turn, and a mention of a current name as who has it now', () => {
    expect(storedMeaning('Grumald', { Grumald: 'guard' }, cast, given, false)).toMatchObject({ id: 'guard' });
    expect(mentionMeaning('Grumald', { Grumald: 'guard' }, cast, given)).toMatchObject({ id: 'baker' });
  });

  it('leaves the old names out of a stored name that the turn has no id for, by the caller\'s choice only', () => {
    const renamed = castOf([['guard', 'Vexora']]);
    expect(storedMeaning('Grumald', {}, renamed, given, false)).toBe('new');
    expect(storedMeaning('Grumald', {}, renamed, given, true)).toMatchObject({ id: 'guard' });
    expect(storedMeaning('Grumald', { Grumald: null }, renamed, given, false)).toMatchObject({ id: 'guard' });
    expect(mentionMeaning('Grumald', {}, renamed, given)).toMatchObject({ id: 'guard' });
  });
});

describe('the saved ids of a history', () => {
  it('tell a turn with no map from one with an empty map', () => {
    const saved = savedIdsOf(history(undefined, {}));
    expect([saved.of('t1'), saved.of('t2')]).toEqual([undefined, {}]);
  });

  it('give each name a character had once, the latest turn first, without nobody and added numbers', () => {
    const saved = savedIdsOf(history({ Grumald: 'guard', Vance: null }, { grumald: 'guard' }, { Vexora: 'guard', 'Vexora (2)': 'baker' }));
    expect(saved.given).toEqual(rows([['guard', 'Vexora'], ['guard', 'grumald']]));
  });
});
