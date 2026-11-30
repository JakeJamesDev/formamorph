import { describe, expect, it } from 'vitest';
import { parseEffects, withoutEntityEffectApplies, withoutTraitEffectApplies } from './effects';
import type { Entity, Trait } from '@/types';

describe('removing an Effect from the traits that apply it', () => {
  const blessed: Trait = {
    id: 'b', name: 'Blessed', modifiers: [{ id: 'e1', kind: 'effect', effectId: 'gone' }, { id: 'e2', kind: 'effect', effectId: 'kept' }, { id: 't', kind: 'trait', traitId: 'x' }],
  };
  const plain: Trait = { id: 'p', name: 'Plain', modifiers: [] };

  it("drops only that Effect's rows, from world traits and entities' own traits", () => {
    expect(withoutTraitEffectApplies([blessed, plain], 'gone')).toEqual([{ ...blessed, modifiers: blessed.modifiers.slice(1) }, plain]);
    const knight: Entity = { id: 'k', name: 'Knight', traits: [blessed] };
    expect(withoutEntityEffectApplies([knight], 'gone')[0].traits![0].modifiers).toEqual(blessed.modifiers.slice(1));
  });

  it('hands back the same lists when nothing applies it', () => {
    const traits = [blessed, plain];
    const entities: Entity[] = [{ id: 'k', name: 'Knight', traits }];
    expect(withoutTraitEffectApplies(traits, 'none')).toBe(traits);
    expect(withoutEntityEffectApplies(entities, 'none')).toBe(entities);
  });
});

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
