import { describe, expect, it } from 'vitest';
import type { DictionaryEntry, Entity, GameLocation } from '@/types';
import { readText, recordUses, type RecordSource } from './records';
import { freshRecords, isNamed, type PastTurn } from './shapes';

const source: RecordSource = {
  locations: [{ id: 'mill', name: 'The Old Mill' }, { id: 'ford', name: 'The Ford' }] as GameLocation[],
  entities: [{ id: 'me', name: 'Rowan' }, { id: 'tobin', name: 'Tobin Reed', aliases: ['the miller'] }] as Entity[],
  lore: [
    { id: 'tithe', name: 'The Grain Tithe', key: ['tithe', 'grain tax'], value: '' },
    { id: 'war', name: 'The Border War', key: ['border war'], value: '', enabled: false },
  ] as DictionaryEntry[],
  played: (e) => e.id === 'me',
};
const told = (narration: string | null, digest: string | null = null, action = 'I wait.'): PastTurn => ({ action, narration, digest });
const uses = (past: PastTurn[], action = 'I wait.') => Object.fromEntries(recordUses(source, past, action).map((r) => [r.id, r]));

describe('recordUses', () => {
  it('marks a record used when a past narration names it', () => {
    expect(uses([told('You reach The Old Mill at dusk.')]).mill.status).toBe('used');
  });

  it('marks a record used by an alias, and a lore record by a key', () => {
    const after = uses([told('You pay the miller his grain tax.')]);
    expect([after.tobin.status, after.tithe.status]).toEqual(['used', 'used']);
  });

  it('leaves a record no narration names unused, a word inside another word included', () => {
    const after = uses([told('You afford nothing and mill about.')]);
    expect([after.ford.status, after.mill.status, after.tobin.status, after.tithe.status]).toEqual(['unused', 'unused', 'unused', 'unused']);
  });

  it('reads every earlier narration, the opening included', () => {
    expect(uses([told('You wake at The Old Mill.'), told('It rains.'), told('It rains on.')]).mill.status).toBe('used');
  });

  it('reads the digest only where the narration is missing', () => {
    expect(uses([told(null, 'You met Tobin Reed.')]).tobin.status).toBe('used');
    expect(readText([told('It rains.', 'You met Tobin Reed.')])).toBe('It rains.');
  });

  it('takes no past action as narration', () => {
    expect(uses([told('It rains.', null, 'I ask for Tobin Reed.')]).tobin.status).toBe('unused');
  });

  it('marks what the current action names without calling it used', () => {
    expect(uses([told('It rains.')], 'I ask Tobin Reed about the weather.').tobin).toMatchObject({ status: 'unused', named: true });
  });

  it('lists lore the author turned off apart, named or not', () => {
    const after = uses([told('They speak of the border war.')], 'I ask about the border war.');
    expect(after.war.status).toBe('off');
    expect(isNamed({ records: [after.war] })).toBe(false);
    expect(freshRecords({ records: [after.war] })).toEqual([]);
  });

  it('leaves out the played persona', () => {
    expect(uses([told('It rains.')]).me).toBeUndefined();
  });
});
