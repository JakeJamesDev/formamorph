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
  it('keeps a Grant Skill row, and drops one with no readable Skill', () => {
    const modifiers = [{ id: 'g', kind: 'skill', skillId: 'smite' }, { id: 'h', kind: 'skill' }];
    expect(parseEffects([{ id: 'blessed', modifiers }])[0].modifiers).toEqual([modifiers[0]]);
  });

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

  it("keeps a Regen row's unit, and drops a unit that is unknown or on another facet", () => {
    const row = (id: string, facet: string, regenUnit?: string) => ({ id, kind: 'stat', statId: 'health', facet, amount: -300, ...(regenUnit && { regenUnit }) });
    const modifiers = [row('a', 'regen', 'minutes'), row('b', 'regen', 'fortnights'), row('c', 'max', 'days')];
    expect(parseEffects([{ ...base, modifiers }])[0].modifiers).toEqual([row('a', 'regen', 'minutes'), row('b', 'regen'), row('c', 'max')]);
  });

  it('reads one list of rows by kind, in order', () => {
    const modifiers = [
      { id: 't', kind: 'trait', traitId: 'brave' },
      { id: 'b', kind: 'body', pick: { kind: 'body', id: 'wolf' } },
      { id: 's', kind: 'stat', statId: 'health', facet: 'regen', amount: -1 },
    ];
    expect(parseEffects([{ ...base, modifiers }])[0].modifiers).toEqual(modifiers);
    expect(parseEffects([base])[0].modifiers).toEqual([]);
  });

  it('drops unknown kinds, Apply Effect rows and unusable rows', () => {
    expect(parseEffects([{
      ...base,
      modifiers: [
        'junk', { kind: 'trait', traitId: 'no-id' }, { id: 'a', kind: 'effect', effectId: 'poison' }, { id: 'b', kind: 'wings' }, { id: 'c', statId: 'health', facet: 'value', amount: 1 },
        { id: 'd', kind: 'stat', statId: 'health', facet: 'speed', amount: 1 }, { id: 'e', kind: 'stat', statId: 'health', facet: 'value', amount: '1' },
        { id: 'f', kind: 'trait' }, { id: 'kept', kind: 'trait', traitId: 'brave' },
      ],
    }])[0].modifiers).toEqual([{ id: 'kept', kind: 'trait', traitId: 'brave' }]);
  });

  it('drops a row duration', () => {
    const duration = { kind: 'time', hours: 2 };
    expect(parseEffects([{
      ...base,
      modifiers: [
        { id: 's', kind: 'stat', statId: 'health', facet: 'value', amount: 1, duration }, { id: 't', kind: 'trait', traitId: 'brave', duration },
        { id: 'b', kind: 'body', pick: { kind: 'none' }, duration },
      ],
    }])[0].modifiers).toEqual([
      { id: 's', kind: 'stat', statId: 'health', facet: 'value', amount: 1 }, { id: 't', kind: 'trait', traitId: 'brave' },
      { id: 'b', kind: 'body', pick: { kind: 'none' } },
    ]);
  });

  it('keeps only the first Body row, blank where its pick is unusable', () => {
    expect(parseEffects([{
      ...base, modifiers: [{ id: 'b1', kind: 'body', pick: { kind: 'wings' } }, { id: 't', kind: 'trait', traitId: 'brave' }, { id: 'b2', kind: 'body', pick: { kind: 'none' } }],
    }])[0].modifiers).toEqual([{ id: 'b1', kind: 'body' }, { id: 't', kind: 'trait', traitId: 'brave' }]);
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
