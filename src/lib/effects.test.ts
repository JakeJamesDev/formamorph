import { describe, expect, it } from 'vitest';
import { parseEffects } from './effects';

describe('parseEffects', () => {
  const base = { id: 'poison', name: 'Poison', duration: { kind: 'permanent' } };

  it('keeps an Effect\'s Each Turn scripts and drops what is not one', () => {
    const [effect] = parseEffects([{
      ...base,
      scripts: [
        { id: 'a', timing: 'eachTurn', code: 'owner.stats.Health.value -= 1;', name: 'Burn', order: 2 },
        { id: 'b', timing: 'after', code: 'x' },
        { id: 'c', timing: 'eachTurn' },
        'junk',
      ],
    }]);
    expect(effect.scripts).toEqual([{ id: 'a', timing: 'eachTurn', code: 'owner.stats.Health.value -= 1;', name: 'Burn', order: 2 }]);
  });

  it('reads an Instant duration and the per-source switch', () => {
    const [effect] = parseEffects([{ ...base, duration: { kind: 'instant' }, perSource: true }]);
    expect(effect).toMatchObject({ duration: { kind: 'instant' }, perSource: true });
    expect(parseEffects([{ ...base, perSource: 'yes' }])[0]).not.toHaveProperty('perSource');
  });

  it('stores no scripts field when none is left', () => {
    expect(parseEffects([{ ...base, scripts: [{ id: 'b', timing: 'after', code: 'x' }] }])[0]).not.toHaveProperty('scripts');
    expect(parseEffects([base])[0]).not.toHaveProperty('scripts');
  });
});
