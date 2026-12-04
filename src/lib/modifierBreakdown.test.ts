import { describe, expect, it } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { lookupOf, settleModifiers, type ModifierSettleState } from '@/lib/modifierSettle';
import { seedStatBases } from '@/lib/traitRuntime';
import { recordKey } from '@/lib/ownedTraitState';
import { GLOBAL_STATS_HOLDER, withTraitCopies } from '@/lib/traitCopies';
import { bodySourceChain, statBreakdowns, type BodyBreakdownWorld, type TraitSourceOf } from './modifierBreakdown';
import type { BodySourceOn, Effect, EntityStatValues, Item, ItemInstance, ModifierLedger, PlayerStat, Trait, StatModifierRow } from '@/types';

const stat = (id: string, value: number, max = 20): PlayerStat => ({ id, name: id, value, min: 0, max } as PlayerStat);
let r = 0;
const row = (statId: string, amount: number, facet: StatModifierRow['facet'] = 'value'): StatModifierRow => ({ id: `r${r++}`, kind: 'stat', statId, facet, amount });
const effect = (id: string, name: string, over: Partial<Effect> = {}): Effect =>
  ({ id, name, description: '', duration: { kind: 'time', hours: 2 }, modifiers: [], ...over });

const blessed = effect('blessed', 'Blessed', { modifiers: [row('strength', 2)] });
const curse = effect('curse', 'Curse', { hidden: true, duration: { kind: 'permanent' }, modifiers: [row('strength', -1)] });
const tonic = effect('tonic', 'Tonic', { modifiers: [row('health', 3, 'regen')] });
const ring: Item = {
  id: 'ring', name: 'Ring', unidentifiedName: 'Odd Ring', stackable: false, equipRequires: [],
  modifiers: [
    { id: 'ring:str', kind: 'stat', statId: 'strength', facet: 'value', when: 'equipped', amount: 3 },
    { id: 'ring:hp', kind: 'stat', statId: 'health', facet: 'max', when: 'equipped', amount: 5 },
  ],
};
const world = { effects: [blessed, curse, tonic], items: [ring] };
const lookup = lookupOf(world);
const strong: Trait = {
  id: 'strong', name: 'Strong', playerToggle: true,
  modifiers: [{ id: 's1', kind: 'stat', statId: 'health', facet: 'max', amount: 2 }, { id: 's2', kind: 'stat', statId: 'strength', facet: 'value', amount: 1 }],
};
const traitName: TraitSourceOf = (_owner, traitId) => ({ name: traitId === 'strong' ? 'Strong' : null });

const settle = (state: Partial<ModifierSettleState> & Pick<ModifierSettleState, 'entityStats' | 'now'>) =>
  settleModifiers({ ledger: undefined, ...state }, world, () => []);

/** The hero after a Blessing, a Hidden curse, a Tonic, the ring equipped as `sighting` shows it, and a Narration change. */
function play(sighting: { hidden?: boolean; unidentified?: boolean } = {}) {
  const stats: EntityStatValues = { hero: seedStatBases([stat('strength', 5), stat('health', 10)]) };
  const applied = settle({
    entityStats: stats, now: 0,
    applications: [{ holderId: 'hero', effectId: 'blessed' }, { holderId: 'hero', effectId: 'curse' }, { holderId: 'hero', effectId: 'tonic' }],
    held: [{ holderId: 'hero', source: { itemId: 'ring', when: 'equipped', instanceId: 'i1' }, sighting }],
  });
  return settle({ entityStats: applied.entityStats, ledger: applied.ledger, now: 0.5, instants: [{ holderId: 'hero', source: { kind: 'ai' }, values: { strength: 4 } }] });
}

const lineSum = (lines: readonly { amount: number }[] | undefined) => (lines ?? []).reduce((n, line) => n + line.amount, 0);

describe('statBreakdowns', () => {
  it('lists each Modifier on the value with its source and time, and a Base that makes the lines add up', () => {
    const played = play();
    const hero = played.entityStats.hero;
    const views = statBreakdowns({ stats: hero, copies: played.ledger.hero, statTraits: [], now: 0.5 }, lookup, traitName);
    const strength = views.strength;
    expect(strength.facets.value?.map(({ source, amount, time }) => ({ source, amount, time }))).toEqual([
      { source: { name: 'Ring' }, amount: 3, time: { kind: 'held' } },
      { source: { name: 'Blessed' }, amount: 2, time: { kind: 'timed', hoursLeft: 1.5 } },
      { source: { name: null, hidden: true }, amount: -1, time: { kind: 'permanent' } },
    ]);
    // Narration's +4 is Instant: it keeps no line and sits in Base.
    expect(strength.base).toBe(9);
    expect(strength.base + lineSum(strength.facets.value)).toBe(hero.find((s) => s.id === 'strength')!.value);
  });

  it('groups bound Modifiers by facet, from copies and from the traits in force', () => {
    const played = play();
    const views = statBreakdowns({ stats: played.entityStats.hero, copies: played.ledger.hero, statTraits: [{ ownerId: 'hero', trait: strong }], now: 0.5 }, lookup, traitName);
    const health = views.health;
    expect(health.facets.value).toBeUndefined();
    expect(health.facets.max?.map(({ source, amount, time }) => ({ source, amount, time }))).toEqual([
      { source: { name: 'Ring' }, amount: 5, time: { kind: 'held' } },
      { source: { name: 'Strong' }, amount: 2, time: { kind: 'held' } },
    ]);
    expect(health.facets.regen?.map((line) => [line.source.name, line.amount])).toEqual([['Tonic', 3]]);
    // A trait's value row moved the value once; only its copy names it.
    expect(views.strength.facets.value?.some((line) => line.source.name === 'Strong')).toBe(false);
  });

  it("carries a stat's Regen unit off hours, and none on an hourly stat", () => {
    const played = play();
    const stats = played.entityStats.hero.map((one) => (one.id === 'health' ? { ...one, regenUnit: 'minutes' as const } : one));
    const views = statBreakdowns({ stats, copies: played.ledger.hero, statTraits: [], now: 0.5 }, lookup, traitName);
    expect(views.health.regenUnit).toBe('minutes');
    expect(views.strength).not.toHaveProperty('regenUnit');
  });

  it('names a hidden item as the log does, and an unidentified one by its face', () => {
    const name = (sighting: { hidden?: boolean; unidentified?: boolean }) => {
      const played = play(sighting);
      return statBreakdowns({ stats: played.entityStats.hero, copies: played.ledger.hero, statTraits: [], now: 0.5 }, lookup, traitName)
        .strength.facets.value?.find((line) => line.amount === 3)?.source.name;
    };
    expect(name({ hidden: true })).toBe('An item');
    expect(name({ unidentified: true })).toBe('Odd Ring');
  });

  it('names a trait value copy by its trait', () => {
    const ledger = withTraitCopies(undefined, { [recordKey(null, 'strong')]: { strength: 1 } }) as ModifierLedger;
    const views = statBreakdowns({ stats: [stat('strength', 6)], copies: ledger[GLOBAL_STATS_HOLDER], statTraits: [], now: 0 }, lookup, traitName);
    expect(views.strength.facets.value?.map((line) => [line.source.name, line.amount, line.time.kind])).toEqual([['Strong', 1, 'held']]);
    expect(views.strength.base).toBe(5);
  });
});

describe('bodySourceChain', () => {
  const bodies = [bodyFixture({ id: 'wolf', name: 'Wolf Form', entries: [] }), bodyFixture({ id: 'cat', name: 'Cat Form', entries: [] })];
  const wolfTrait: Trait = { id: 'wolfTrait', name: 'Lycan', playerToggle: true, modifiers: [{ id: 'b', kind: 'body', pick: { kind: 'body', id: 'wolf' } }] };
  const moon = effect('moon', 'Moonlit Curse', { duration: { kind: 'time', hours: 6 }, modifiers: [{ id: 'mb', kind: 'body', pick: { kind: 'body', id: 'cat' } }] });
  const hiddenMoon = { ...moon, id: 'hiddenMoon', hidden: true };
  const bodyWorld = (ledger: ModifierLedger, instances: ItemInstance[] = []): BodyBreakdownWorld => ({
    bodies, ledger, instances, now: 2, traitName: (_owner, id) => ({ name: id === 'wolfTrait' ? 'Lycan' : null }),
    modifierLookup: lookupOf({ effects: [moon, hiddenMoon], items: [ring] }), effects: [moon, hiddenMoon], items: [ring],
    traitOf: ({ traitId }) => (traitId === 'wolfTrait' ? wolfTrait : undefined), played: ['hero'],
  });
  const applied = (effectId: string) => settleModifiers(
    { ledger: undefined, entityStats: { hero: [] }, now: 0, applications: [{ holderId: 'hero', effectId }] }, { effects: [moon, hiddenMoon] }, () => [],
  ).ledger;

  it('puts the most recent source first, then what takes over when it ends', () => {
    const ledger = applied('moon');
    const sourcesOn: BodySourceOn[] = [
      { kind: 'trait', ownerId: 'hero', traitId: 'wolfTrait' },
      { kind: 'copy', holderId: 'hero', copyId: ledger.hero[0].copyId, pick: { kind: 'body', id: 'cat' } },
    ];
    expect(bodySourceChain(sourcesOn, '', bodyWorld(ledger))).toEqual([
      { bodyName: 'Cat Form', source: { name: 'Moonlit Curse' }, time: { kind: 'timed', hoursLeft: 4 } },
      { bodyName: 'Wolf Form', source: { name: 'Lycan' }, time: { kind: 'held' } },
    ]);
    // Another owner's sources are not this one's.
    expect(bodySourceChain(sourcesOn, 'rex', bodyWorld(ledger))).toEqual([]);
  });

  it('reads a Hidden Effect as unknown, and names nothing when the winner sets no Body', () => {
    const ledger = applied('hiddenMoon');
    const copy: BodySourceOn = { kind: 'copy', holderId: 'hero', copyId: ledger.hero[0].copyId, pick: { kind: 'body', id: 'cat' } };
    expect(bodySourceChain([copy], '', bodyWorld(ledger))[0].source).toEqual({ name: null, hidden: true });
    const none: BodySourceOn = { kind: 'copy', holderId: 'hero', copyId: 'gone', pick: { kind: 'none' } };
    expect(bodySourceChain([copy, none], '', bodyWorld(ledger))).toEqual([]);
  });

  it('names a held item by the face its Item Instance shows', () => {
    const equipped: BodySourceOn = { kind: 'item', owner: '', source: { itemId: 'ring', when: 'equipped', instanceId: 'i1' }, rowId: 'rb' };
    const bodyRing: Item = { ...ring, modifiers: [{ id: 'rb', kind: 'body', when: 'equipped', pick: { kind: 'body', id: 'wolf' } }] };
    const instance = (visibility?: 'hidden'): ItemInstance => ({ id: 'i1', item: { kind: 'item', itemId: 'ring' }, quantity: 1, where: { kind: 'you' }, equipped: { slotId: 'hand', order: 0 }, ...(visibility && { visibility }) } as ItemInstance);
    const worldWith = (inst: ItemInstance) => ({ ...bodyWorld({}, [inst]), items: [bodyRing], modifierLookup: lookupOf({ items: [bodyRing] }) });
    expect(bodySourceChain([equipped], '', worldWith(instance()))[0].source.name).toBe('Ring');
    expect(bodySourceChain([equipped], '', worldWith(instance('hidden')))[0].source.name).toBe('An item');
  });
});
