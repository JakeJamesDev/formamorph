import { describe, it, expect } from 'vitest';
import { phValues } from '@/test/placeholderValues';
import { optionRows } from '@/test/traitRows';
import type { ChoiceWorldOption, Entity, Placeholder, Stat, Trait } from '@/types';
import { buildLens, lensStartingStats, type LensWorld } from './lens';

/** The lens seeds stats through the opening's steps: Option starts, entity trait starts, cast global rows (Q27, Q29). */

const hair: Placeholder = { id: 'ph-hair', name: 'Hair Color', values: phValues(['ash', 'copper']) };
const gold: Stat = { id: 'gold', name: 'Gold', type: 'number', description: '', min: 0, max: 100, value: 10, regen: 0, descriptors: [] };

// Health ≤ 30 pins hair to ash: the start sits in the band at 10, and leaves it at 30 + 1.
const health: Stat = {
  id: 'health', name: 'Health', type: 'number', description: '', min: 0, max: 100, value: 15, regen: 0,
  descriptors: [{ id: 'd-low', threshold: 30, description: 'Hurt', placeholderPins: [{ placeholderId: 'ph-hair', value: 'ash' }] }],
};

const easy = (modifiers: ChoiceWorldOption['values'][number]['modifiers']): ChoiceWorldOption => ({
  id: 'diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: true, default: 'easy',
  values: [{ id: 'easy', name: 'Easy', modifiers }],
});

const dragon = (over: Partial<Entity> = {}): Entity => ({ id: 'dragon', name: 'Dragon', stats: [health], ...over } as Entity);

const worldOf = (over: Partial<LensWorld>): LensWorld => ({
  traits: [], traitGroups: [], locations: [], placeholders: [hair], stats: [gold], ...over,
});

const lensOf = (w: LensWorld) => buildLens(w, { personaId: null, pickedTraitId: null, locationId: null });

describe('the lens opening starts', () => {
  it('pins a stat band from the value the picked Option row raises (Q29)', () => {
    // 15 is in the ≤ 30 band; Easy's "Health starting +20" lifts it to 35, out of the band.
    const options = [easy(optionRows([{ statId: 'health', ownerId: 'dragon', type: 'starting', value: 20 }]))];
    expect(lensOf(worldOf({ entities: [dragon()], options: [easy([])] })).pins).toEqual({ 'ph-hair': 'ash' });
    expect(lensOf(worldOf({ entities: [dragon()], options })).pins).toEqual({});
  });

  it('reads the Option value the author picked over the default', () => {
    const options: ChoiceWorldOption[] = [{
      ...easy([]), default: 'easy',
      values: [
        { id: 'easy', name: 'Easy', modifiers: [] },
        { id: 'boost', name: 'Boost', modifiers: optionRows([{ statId: 'health', ownerId: 'dragon', type: 'starting', value: 20 }]) },
      ],
    }];
    const w = worldOf({ entities: [dragon()], options });
    expect(lensOf(w).pins).toEqual({ 'ph-hair': 'ash' });
    expect(buildLens(w, { personaId: null, locationId: null, optionValues: { diff: 'boost' } }).pins).toEqual({});
  });

  it('applies an entity’s default trait start to its stats', () => {
    const vigor: Trait = { id: 't-vigor', name: 'Vigor', isDefault: true, modifiers: [{ id: 'r0', kind: 'stat', statId: 'health', facet: 'value', amount: 20 }] };
    expect(lensOf(worldOf({ entities: [dragon({ traits: [vigor] })] })).pins).toEqual({});
    expect(lensOf(worldOf({ entities: [dragon({ traits: [{ ...vigor, isDefault: false }] })] })).pins).toEqual({ 'ph-hair': 'ash' });
  });

  it('applies a cast entity’s default global row to the global stats', () => {
    const boast: Trait = { id: 't-boast', name: 'Boast', isDefault: true, playerToggle: true, modifiers: [{ id: 'r0', kind: 'stat', statId: 'gold', facet: 'value', amount: 7 }] };
    const w = (traits: Trait[]) => worldOf({ entities: [dragon({ stats: [], traits })] });
    expect(lensStartingStats(w([boast]), [gold], { personaId: null }).find((s) => s.id === 'gold')?.value).toBe(17);
    expect(lensStartingStats(w([{ ...boast, isDefault: false }]), [gold], { personaId: null }).find((s) => s.id === 'gold')?.value).toBe(10);
  });

  it('switches a global stat gated on a cast entity’s default trait', () => {
    const hunger: Stat = { ...gold, id: 'hunger', name: 'Hunger', enabledWhen: [{ all: [{ kind: 'trait', id: 't-famine', owner: { kind: 'entity', id: 'dragon' } }] }] };
    const famine: Trait = { id: 't-famine', name: 'Famine', isDefault: true, modifiers: [] };
    const w = (traits: Trait[]) => worldOf({ stats: [gold, hunger], entities: [dragon({ stats: [], traits })] });
    expect(lensOf(w([famine])).statEnabled.hunger).toBe(true);
    expect(lensOf(w([{ ...famine, isDefault: false }])).statEnabled.hunger).toBe(false);
  });
});
