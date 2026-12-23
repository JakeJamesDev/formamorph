import { expect, it } from 'vitest';
import { idsNamed } from './idNames';

it('names whole ids only, the longest first', () => {
  const named = idsNamed(new Map([['stat-1', 'Health'], ['stat-1-b', 'Mana'], ['a.b', 'Bram']]));
  expect(named('a.b has no stat-1-b, stat-1 or stat-12; axb stays')).toBe('Bram has no Mana, Health or stat-12; axb stays');
  expect(idsNamed(new Map())('stat-1')).toBe('stat-1');
});
