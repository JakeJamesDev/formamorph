import { describe, expect, it } from 'vitest';
import { GLOBAL_STATS_HOLDER, appliedValuesOf, savedRecordCopies, withTraitCopies, withoutTraitCopies } from './traitCopies';
import { seedEntityStats } from './entityStatSeed';
import { backfillEntityStats } from './entityStats';
import { isHeldCopy, modifierBoundDeltas, lookupOf, settleModifiers } from './modifierSettle';
import { heldEffects } from '@/test/heldEffects';
import type { ModifierCopy, ModifierLedger, PlayerStat, Stat } from '@/types';

const hp = { id: 'hp', name: 'Health', type: 'number', description: '', min: 0, max: 10, value: 5, regen: 0, descriptors: [] } as unknown as Stat;

describe('the global stats holder', () => {
  it('is a key no entity can hold stats under', () => {
    expect(Object.keys(seedEntityStats([{ id: GLOBAL_STATS_HOLDER, stats: [hp] }, { id: 'ash', stats: [hp] }]))).toEqual(['ash']);
    expect(Object.keys(backfillEntityStats({}, [{ id: GLOBAL_STATS_HOLDER, stats: [hp] }]))).toEqual([]);
  });
});

describe('trait copies', () => {
  const applied = { sworn: { hp: 5 }, 'ash/paladin': { hp: -2 }, 'ash/paladin/stats': { grit: 1 }, empty: {} };

  it('keep the global stats\' records under the global holder and an entity\'s own under its id', () => {
    const ledger = withTraitCopies(undefined, applied)!;
    expect(Object.keys(ledger).sort()).toEqual([GLOBAL_STATS_HOLDER, 'ash']);
    expect(ledger.ash.map((copy) => copy.origin)).toEqual([{ kind: 'trait', ownerId: 'ash', traitId: 'paladin' }]);
    expect(appliedValuesOf(ledger)).toEqual(applied);
  });

  it('sit beside the other copies and come apart from them', () => {
    const item: ModifierCopy = { copyId: 'held:sword', origin: { kind: 'held', itemId: 'sword', when: 'owned' }, startedAt: 0, values: { hp: 1 } };
    const ledger = withTraitCopies({ ash: [item] }, applied)!;
    expect(ledger.ash).toContainEqual(item);
    expect(withoutTraitCopies(ledger)).toEqual({ ash: [item] });
    expect(withTraitCopies(withTraitCopies(ledger, applied), applied)).toEqual(ledger);
  });

  it('convert a shipped save\'s records with the same reversal amounts', () => {
    const ledger = savedRecordCopies({ global: { sworn: { hp: 5 } }, owners: { ash: { paladin: { hp: -2 }, 'paladin/stats': { grit: 1 } } } });
    expect(appliedValuesOf(ledger)).toEqual({ sworn: { hp: 5 }, 'ash/paladin': { hp: -2 }, 'ash/paladin/stats': { grit: 1 } });
  });

  it('are held copies that the Modifier settle never ends, lists or derives bounds from', () => {
    const ledger: ModifierLedger = withTraitCopies(undefined, { 'ash/paladin/stats': { hp: 3 } })!;
    const [copy] = ledger.ash;
    expect(isHeldCopy(copy)).toBe(true);
    expect(modifierBoundDeltas(ledger.ash, lookupOf({}))).toEqual(new Map());
    expect(heldEffects(ledger, [], ['ash'], 0)).toEqual([]);
    const settled = settleModifiers({ ledger, entityStats: { ash: [{ ...hp, baseMin: 0, baseMax: 10, baseRegen: 0 } as PlayerStat] }, now: 99, expire: true, held: [] }, {}, () => []);
    expect(settled.ledger).toEqual(ledger);
  });
});
