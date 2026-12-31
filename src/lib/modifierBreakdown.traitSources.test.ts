import { describe, expect, it } from 'vitest';
import { scriptCalls } from '@/lib/inventory/scriptCalls';
import { settleInventory, type InventorySettleWorld } from '@/lib/inventory';
import { grantKey } from '@/lib/inventory/grants';
import { lookupOf } from '@/lib/modifierSettle';
import { seedStatBases, switchPlayerTrait, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import { grantedTraitSources, type TraitSourceOf } from './modifierBreakdown';
import type { Effect, Item, ItemInstance, ModifierLedger, PlayerStat, Trait, TraitRow } from '@/types';

const stat = (id: string): PlayerStat => ({ id, name: id, value: 10, min: 0, max: 20 } as PlayerStat);
const grants = (traitId: string): TraitRow => ({ id: `g-${traitId}`, kind: 'trait', traitId });
const trait = (id: string, modifiers: TraitRow[] = []): Trait => ({ id, name: id[0].toUpperCase() + id.slice(1), modifiers, playerToggle: true });

const moonlit: Effect = { id: 'moon', name: 'Moonlit', description: '', duration: { kind: 'time', hours: 4 }, modifiers: [{ id: 'm', kind: 'trait', traitId: 'scent' }] };
const veiled: Effect = { ...moonlit, id: 'veil', name: 'Veiled', hidden: true, modifiers: [{ id: 'v', kind: 'trait', traitId: 'warm' }] };
const effects = [moonlit, veiled];
const fang: Item = { id: 'fang', name: 'Wolf Fang', unidentifiedName: 'Old Tooth', equipRequires: [], modifiers: [{ id: 'f', kind: 'trait', traitId: 'howl', when: 'owned' }] };
const charm: Item = { id: 'charm', name: 'Charm', equipRequires: [], modifiers: [{ id: 'c', kind: 'trait', traitId: 'lucky', when: 'firstObtain' }] };
const items = [fang, charm];

const wolfTraits = [
  trait('pack', [grants('howl')]), trait('howl'), trait('alpha', [grants('beta')]), trait('elder', [grants('beta')]), trait('beta'), trait('lucky'),
];
const heroTraits = [trait('scent'), trait('warm')];
const persona = { source: 'world', entityId: 'hero' } as const;
const traitWorld = (instances: readonly ItemInstance[]): TraitWorld => ({
  traits: [], groups: [], entities: [{ id: 'hero', name: 'Hero' }, { id: 'wolf', name: 'Wolf' }], persona,
  global: { traits: [], groups: [] },
  owners: [{ id: 'hero', name: 'Hero', traits: heroTraits, groups: [] }, { id: 'wolf', name: 'Wolf', traits: wolfTraits, groups: [] }],
  items, itemInstances: instances,
});
const settleWorld = (instances: readonly ItemInstance[]): InventorySettleWorld =>
  ({ items, effects, traits: traitWorld(instances), persona, entities: [{ id: 'hero' }, { id: 'wolf' }] });
const lookup = lookupOf({ effects, items });
const traitName: TraitSourceOf = (_owner, traitId) => ({ name: [...wolfTraits, ...heroTraits].find((t) => t.id === traitId)?.name ?? null });

const instance = (id: string, itemId: string, look: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, quantity: 1, where: { kind: 'entity', id: 'wolf' }, ...look } as ItemInstance);

interface Play { traits: TraitRuntimeState; instances: readonly ItemInstance[]; modifiers: ModifierLedger | undefined; firstObtainTraits?: Record<string, string[]> }

/** The Wolf with `picks` switched on, holding `instances`, after the real settle; the hero under `applied` Effects. */
function play(picks: string[], instances: ItemInstance[], applied: string[] = []): Play {
  let traits: TraitRuntimeState = {
    stats: [], traits: [], disabledTraitIds: [], appliedValues: {},
    entityStats: { hero: seedStatBases([stat('health')]), wolf: seedStatBases([stat('health')]) },
    ownedTraits: { hero: { chosen: [] }, wolf: { chosen: [] } },
  };
  for (const id of picks) traits = switchPlayerTrait(traits, id, true, traitWorld([]), (t) => t.name, 'wolf')!.state;
  const settled = settleInventory({
    instances, traits, ledger: undefined, modifiers: undefined, now: 0,
    calls: scriptCalls([], applied.map((effectId) => ({ kind: 'apply' as const, effectId, holder: { kind: 'you' as const } }))),
  }, settleWorld(instances));
  return { traits: settled.traits, instances: settled.instances, modifiers: settled.modifiers, firstObtainTraits: settled.ledger.firstObtainTraits };
}

const sourcesOf = (p: Play, ownerId: string, traitId: string, now = 1) =>
  (grantedTraitSources({ traits: p.traits, instances: p.instances, ledger: p.modifiers, firstObtainTraits: p.firstObtainTraits, now }, traitWorld(p.instances), lookup, traitName)
    .get(grantKey(ownerId, traitId)) ?? []).map(({ source, time }) => ({ source, time }));

describe('grantedTraitSources', () => {
  it('lists every source of a grant: the item, then each trait whose rows grant it', () => {
    const p = play(['pack', 'alpha', 'elder'], [instance('i1', 'fang')]);
    expect(sourcesOf(p, 'wolf', 'howl')).toEqual([
      { source: { name: 'Wolf Fang' }, time: { kind: 'held' } },
      { source: { name: 'Pack' }, time: { kind: 'held' } },
    ]);
    expect(sourcesOf(p, 'wolf', 'beta').map((line) => line.source.name)).toEqual(['Alpha', 'Elder']);
  });

  it('folds an item\'s Item Instances into one line, named as the log names them', () => {
    const hidden = { visibility: 'hidden' } as Partial<ItemInstance>;
    const name = (instances: ItemInstance[]) => sourcesOf(play([], instances), 'wolf', 'howl').map((line) => line.source.name);
    expect(name([instance('i1', 'fang', hidden), instance('i2', 'fang')])).toEqual(['Wolf Fang']);
    expect(name([instance('i1', 'fang', hidden), instance('i2', 'fang', hidden)])).toEqual(['An item']);
    expect(name([instance('i1', 'fang', { state: { unidentified: true } } as Partial<ItemInstance>)])).toEqual(['Old Tooth']);
  });

  it('names an Effect with its time left, and a Hidden one as Unknown source', () => {
    const p = play([], [], ['moon', 'veil']);
    expect(sourcesOf(p, 'hero', 'scent')).toEqual([{ source: { name: 'Moonlit' }, time: { kind: 'timed', hoursLeft: 3 } }]);
    expect(sourcesOf(p, 'hero', 'warm')).toEqual([{ source: { name: null, hidden: true }, time: { kind: 'timed', hoursLeft: 3 } }]);
  });

  it('shows no source for a grant for good or a picked trait', () => {
    const p = play(['pack'], [instance('i1', 'charm')]);
    expect(p.firstObtainTraits?.wolf).toContain('lucky');
    expect(sourcesOf(p, 'wolf', 'lucky')).toEqual([]);
    expect(sourcesOf(p, 'wolf', 'pack')).toEqual([]);
  });

  it('drops a source once it stops holding', () => {
    expect(sourcesOf(play([], []), 'wolf', 'howl')).toEqual([]);
  });
});
