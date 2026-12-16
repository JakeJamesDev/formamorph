import { describe, expect, it } from 'vitest';
import { commitGatedTraits, settleLive } from './storeSettle';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import { bold, strength, worn } from '@/test/scriptLandingFixture';
import type { Trait } from '@/types';

/** Bold held only at Strength 5 or more. */
const gatedBold: Trait = { ...bold, requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 5, unit: 'raw' }] }] };
/** A landing with Bold on and the sword (Strength 5 to wear) worn, at `value` Strength. */
const landingAt = (value: number) => fakeScriptLanding({
  stats: [strength(value)], instances: [worn], traits: [gatedBold], state: { globalTraits: [gatedBold] },
});

describe('a trait and item settle over the store', () => {
  it('finds nothing to settle while every gate still holds', () => {
    const fake = landingAt(6);
    expect(settleLive(fake.store.snapshot(), fake.landing.reads(fake.store.snapshot()), fake.landing.port)).toBeNull();
  });

  it('writes the traits and items it settled in one land step, names the cascade, and hands back the unequip', () => {
    const fake = landingAt(2);
    let events: readonly unknown[] = [];
    fake.landing.target.land((step) => {
      const reads = fake.landing.reads(step.state);
      const settled = settleLive(step.state, reads, fake.landing.port)!;
      events = commitGatedTraits(step, reads, fake.landing.port, settled.result, { kind: 'script' }, settled.from);
      // A later read in the same step sees the settle.
      expect(step.state.disabledTraitIds).toEqual(['bold']);
    });
    expect(fake.lands()).toBe(1);
    expect(fake.state().disabledTraitIds).toEqual(['bold']);
    expect(fake.state().itemInstances[0].equipped).toBeUndefined();
    expect(events).toEqual([expect.objectContaining({ timing: 'unequipped', itemId: 'sword' })]);
    expect(fake.log).toContain('Trait switched off: Bold');
    expect(fake.calls.find((call) => call.name === 'traitCascade')?.args[0]).toEqual({ off: ['Bold'], because: { kind: 'script' } });
  });
});
