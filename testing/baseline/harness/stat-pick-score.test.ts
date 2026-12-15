import { describe, expect, it } from 'vitest';
import { gradePick, readPick } from './stat-pick-score';

const owners = { 'Global Stats': ['Vigor'], Bram: ['Trust', 'Stock'] };

describe('readPick', () => {
  it('reads each form into stat ids', () => {
    expect(readPick('list', '{"stats": ["Bram/Trust", "Global Stats/Vigor"]}', owners)).toEqual(['Bram/Trust', 'Global Stats/Vigor']);
    expect(readPick('flags', '```json\n{"Global Stats": {"Vigor": false}, "Bram": {"Trust": true, "Stock": false}}\n```', owners)).toEqual(['Bram/Trust']);
    expect(readPick('text', '- Bram / Trust\nGlobal Stats/Vigor', owners)).toEqual(['Bram/Trust', 'Global Stats/Vigor']);
  });

  it('reads an empty pick in each form', () => {
    expect(readPick('list', '{"stats": []}', owners)).toEqual([]);
    expect(readPick('flags', '{"Bram": {"Trust": false}}', owners)).toEqual([]);
    expect(readPick('text', 'NONE', owners)).toEqual([]);
  });

  it.each([
    ['list', '{"stats": ["Bram/Grit"]}'], ['list', '["Bram/Trust"]'], ['flags', '{"Odette": {"Trust": true}}'],
    ['flags', '{"Bram": {"Trust": 1}}'], ['text', 'Trust'], ['text', ''],
  ] as const)('reads %s reply %s as unreadable', (form, raw) => {
    expect(readPick(form, raw, owners)).toBeNull();
  });
});

describe('gradePick', () => {
  it('counts every pick on an idle turn as invented, and none on a moved one', () => {
    expect(gradePick(['Bram/Trust'], 'no').invented).toEqual(['Bram/Trust']);
    expect(gradePick(['Bram/Trust'], 'yes').invented).toEqual([]);
  });

  it('grades gold cells by owner and stat, whatever the direction', () => {
    const gold = { expect: { player: { Vigor: '-' }, 'ent-bram': { Trust: '+' } }, allow: { 'ent-bram': { Stock: '-' } } } as const;
    expect(gradePick(['Global Stats/Vigor', 'Bram/Stock', 'Bram/Vigor'], 'yes', gold)).toEqual({ hits: 1, cells: 2, invented: ['Bram/Vigor'] });
  });
});
