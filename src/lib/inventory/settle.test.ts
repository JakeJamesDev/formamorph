import { traitRows } from '@/test/traitRows';
import { describe, expect, it } from 'vitest';
import { setDeviceRegionForTests } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { bodyFixture } from '@/test/bodyFixture';
import { applyInventoryOps, equipRequirement, hasBrokenEquip, settleInventory, type InventoryOp, type InventorySettleWorld } from '.';
import { groupPickStates } from '@/lib/traitGates';
import { activeOwnedTraitIds } from '@/lib/ownedTraitsInPlay';
import { applyCodeTraitSwitches, seedStatBases, switchPlayerTrait, traitGateInput, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type {
  Body, Item, ItemInstance, ItemInstanceWhere, ItemEffectLedger, ItemModifierRow, ItemTiming, ModifierLedger, PlayerStat, Slot, StatChange, Trait, TraitGroup,
  Requirement,
} from '@/types';

const stat = (id: string, value: number, max = 10): PlayerStat => ({ id, name: id[0].toUpperCase() + id.slice(1), value, min: 0, max } as PlayerStat);
let r = 0;
const statRow = (statId: string, amount: number, when: ItemTiming = 'equipped'): ItemModifierRow =>
  ({ id: `s${r++}`, kind: 'stat', statId, facet: 'value', when, amount });
const grant = (traitId: string, when: ItemTiming): ItemModifierRow => ({ id: `t${r++}`, kind: 'trait', traitId, when });
const needs = (statId: string, value: number): Requirement[] =>
  [{ all: [{ kind: 'stat', id: statId, operator: '>=', value, unit: 'raw' }] }];
const item = (id: string, name: string, over: Partial<Item> = {}): Item =>
  ({ id, name, stackable: false, modifiers: [], equipRequires: [], ...over });
const trait = (id: string, over: Partial<Trait> = {}, statChanges: StatChange[] = []): Trait =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), modifiers: traitRows(statChanges), playerToggle: true, ...over });

const hand: Slot = { id: 'hand', name: 'Hand' };
const body: Slot = { id: 'body', name: 'Body' };
const finger: Slot = { id: 'finger', name: 'Finger' };
const humanoid: Body = bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand', capacity: 2 }, { slotId: 'body' }, { slotId: 'finger' }] });
const stance: TraitGroup = { id: 'stance', name: 'Stance', parentId: null, maxPicks: 1 } as TraitGroup;

const cursed = trait('cursed', {}, [{ statId: 'luck', value: -1, type: 'starting' }]);
const brave = trait('brave', { groupId: 'stance' });
const bold = trait('bold', { groupId: 'stance' }, [{ statId: 'luck', value: 1, type: 'starting' }]);
const blessed = trait('blessed', { requires: needs('luck', 3) });
const fated = trait('fated', { mode: 'alwaysOn', requires: needs('luck', 99) });
const heroTraits = [cursed, brave, bold, blessed, fated];

const ring = item('ring', 'Cursed Ring', { modifiers: [grant('cursed', 'owned')] });
const idol = item('idol', 'Idol', { modifiers: [grant('cursed', 'owned')] });
const charm = item('charm', 'Bold Charm', { modifiers: [grant('bold', 'owned')] });
const halo = item('halo', 'Halo', { modifiers: [grant('blessed', 'owned')] });
const relic = item('relic', 'Relic', { modifiers: [grant('cursed', 'firstObtain')] });
const fate = item('fate', 'Fate Coin', { modifiers: [grant('fated', 'owned')] });
const strongSword = item('strong', 'Strong Sword', { slotRule: { mode: 'either', slotIds: ['hand'] }, equipRequires: needs('strength', 5), modifiers: [statRow('strength', 2)] });
const weakSword = item('weak', 'Cursed Sword', { slotRule: { mode: 'either', slotIds: ['hand'] }, equipRequires: needs('strength', 5), modifiers: [statRow('strength', -2)] });
const band = item('band', 'Iron Band', { slotRule: { mode: 'either', slotIds: ['finger'] }, modifiers: [statRow('strength', 2)] });
const signet = item('signet', 'Signet', { slotRule: { mode: 'either', slotIds: ['finger'] }, equipRequires: needs('strength', 5) });
const gauntlet = item('gauntlet', 'Gauntlet', { slotRule: { mode: 'either', slotIds: ['body'] }, equipRequires: needs('luck', 1), modifiers: [statRow('strength', 2)] });
const veil = item('veil', 'Hex Veil', { unidentifiedName: 'Lace Veil', modifiers: [grant('cursed', 'owned')] });
const stat2 = (id: string, value: number) => ({ kind: 'stat' as const, id, operator: '>=' as const, value, unit: 'raw' as const });
const oathblade = item('oath', 'Oathblade', {
  slotRule: { mode: 'either', slotIds: ['hand'] },
  equipRequires: [{ all: [stat2('strength', 5), stat2('luck', 3)] }, { all: [stat2('luck', 9)] }],
});
const trident = item('trident', 'Trident', {
  slotRule: { mode: 'either', slotIds: ['hand'] },
  equipRequires: [{ all: [stat2('strength', 5)] }, { all: [stat2('luck', 9)] }, { all: [stat2('strength', 9)] }],
});
const items = [ring, idol, charm, halo, relic, fate, strongSword, weakSword, gauntlet, band, signet, veil, oathblade, trident];

const hero = { kind: 'entity', id: 'hero' } as const;
const you = { kind: 'you' } as const;
const owners = [{ id: 'hero', name: 'Hero', traits: heroTraits, groups: [stance] }];
const traitWorld = (instances: readonly ItemInstance[] = []): TraitWorld => ({
  traits: [], groups: [], entities: [{ id: 'hero', name: 'Hero' }], persona: { source: 'world', entityId: 'hero' },
  global: { traits: [], groups: [] }, owners, items, itemInstances: instances,
});
const world = (cap?: number): InventorySettleWorld => ({ items, traits: traitWorld(), ...(cap && { cap }) });

interface Play {
  instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers?: ModifierLedger; log: string[]; skipped: string[];
}

const start = (stats: PlayerStat[], picks: string[] = []): Play => ({
  instances: [],
  traits: {
    stats: [], traits: [], disabledTraitIds: [], appliedValues: {},
    entityStats: { hero: seedStatBases(stats) }, ownedTraits: { hero: { chosen: picks } },
  },
  ledger: undefined, log: [], skipped: [],
});

/** Every writer's path: the validator with the equip check, then the inventory settle. */
function act(play: Play, ops: InventoryOp[], cap?: number): Play {
  let n = play.instances.length;
  const check = equipRequirement({ traits: play.traits, ledger: play.ledger, modifiers: play.modifiers }, world());
  const { instances, diagnostics } = applyInventoryOps(play.instances, ops, {
    world: { items, slots: [hand, body, finger], bodies: [humanoid] }, source: 'script', newId: () => `c${n++}`, runtimeItems: [], requirement: check,
  });
  const settled = settleInventory({ instances, previous: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers }, world(cap));
  return { instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, log: settled.log, skipped: diagnostics };
}
const gain = (itemId: string, to: ItemInstanceWhere = hero): InventoryOp => ({ kind: 'gain', itemId, quantity: 1, to });
const instanceOf = (play: Play, itemId: string) => play.instances.find((c) => c.item.kind === 'item' && c.item.itemId === itemId)!;
const lose = (play: Play, itemId: string): InventoryOp => ({ kind: 'lose', instanceId: instanceOf(play, itemId).id });
const equip = (play: Play, itemId: string): InventoryOp => ({ kind: 'equip', instanceId: instanceOf(play, itemId).id });
const on = (play: Play) => activeOwnedTraitIds(play.traits.ownedTraits ?? {}).hero ?? [];
const heroStat = (play: Play, id: string) => play.traits.entityStats!.hero.find((s) => s.id === id)!.value;
/** Moves a stat's value as the stat pass would. */
const withStat = (play: Play, id: string, value: number): Play => ({
  ...play,
  traits: { ...play.traits, entityStats: { hero: play.traits.entityStats!.hero.map((s) => (s.id === id ? { ...s, value } : s)) } },
});
const settle = (play: Play, cap?: number): Play => {
  const settled = settleInventory({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers }, world(cap));
  return { ...play, instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, log: settled.log };
};

describe('item trait grants', () => {
  it('turns a While Owned trait on, applies its stat changes, and reverses them when the item leaves', () => {
    let play = act(start([stat('luck', 5)]), [gain('ring')]);
    expect(on(play)).toEqual(['cursed']);
    expect(heroStat(play, 'luck')).toBe(4);
    expect(play.log).toContain('Trait switched on: Cursed (by Cursed Ring)');
    play = act(play, [lose(play, 'ring')]);
    expect(on(play)).toEqual([]);
    expect(heroStat(play, 'luck')).toBe(5);
    expect(play.log).toContain('Trait switched off: Cursed (by Cursed Ring)');
  });

  it('keeps the trait on while another item still grants it', () => {
    let play = act(start([stat('luck', 5)]), [gain('ring'), gain('idol')]);
    play = act(play, [lose(play, 'ring')]);
    expect(on(play)).toEqual(['cursed']);
    expect(heroStat(play, 'luck')).toBe(4);
  });

  it('leaves a trait the owner picked on when the granting item leaves', () => {
    let play = act(start([stat('luck', 5)], ['cursed']), [gain('ring')]);
    play = act(play, [lose(play, 'ring')]);
    expect(on(play)).toEqual(['cursed']);
    expect(play.log).toEqual([]);
  });

  it('switches off no group sibling and counts toward no Pick Count', () => {
    const play = act(start([], ['brave']), [gain('charm')]);
    expect(on(play)).toEqual(['brave', 'bold']);
    const input = traitGateInput(play.traits, traitWorld(play.instances));
    expect(groupPickStates(input).owners.hero.get('stance')).toMatchObject({ count: 1, full: true });
  });

  it('keeps a picked and granted sibling on, stats and all, when a pick retires the sibling', () => {
    const play = act(start([stat('luck', 5)], ['bold']), [gain('charm')]);
    const switched = switchPlayerTrait(play.traits, 'brave', true, traitWorld(play.instances), undefined, 'hero')!;
    expect(activeOwnedTraitIds(switched.state.ownedTraits ?? {}).hero).toEqual(['brave', 'bold']);
    expect(switched.state.entityStats!.hero.find((s) => s.id === 'luck')!.value).toBe(heroStat(play, 'luck'));
  });

  it('lets stat code pick a granted trait, so it stays when the item leaves', () => {
    let play = act(start([stat('luck', 5)]), [gain('charm')]);
    const coded = applyCodeTraitSwitches(play.traits, [{ traitId: 'bold', enabled: true, by: 'Luck', ownerId: 'hero' }], traitWorld(play.instances));
    play = act({ ...play, traits: coded.state }, [lose(play, 'charm')]);
    expect(on(play)).toEqual(['bold']);
    expect(heroStat(play, 'luck')).toBe(6);
  });

  it('refuses the player switching off a granted trait', () => {
    const play = act(start([]), [gain('charm')]);
    expect(switchPlayerTrait(play.traits, 'bold', false, traitWorld(play.instances), undefined, 'hero')).toBeNull();
  });

  it('waits on a granted trait gate that fails, and turns it on once the gate holds', () => {
    let play = act(start([stat('luck', 1)]), [gain('halo')]);
    expect(on(play)).toEqual([]);
    play = settle(withStat(play, 'luck', 4));
    expect(on(play)).toEqual(['blessed']);
    expect(play.traits.cascadeOffTraitIds?.owners?.hero ?? []).toEqual([]);
  });

  it('keeps an On First Obtain trait after the item leaves', () => {
    let play = act(start([stat('luck', 5)]), [gain('relic')]);
    play = act(play, [lose(play, 'relic')]);
    expect(on(play)).toEqual(['cursed']);
    expect(play.ledger?.firstObtainTraits).toEqual({ hero: ['cursed'] });
  });

  it('names no item for a hidden Item Instance', () => {
    let play = start([stat('luck', 5)]);
    play = { ...play, instances: [{ id: 'h', item: { kind: 'item', itemId: 'ring' }, where: hero, quantity: 1, visibility: 'hidden' }] };
    expect(settle(play).log).toContain('Trait switched on: Cursed (by An item)');
  });

  it('names an unidentified Item Instance by its unidentified face, on and off (Q17)', () => {
    let play = start([stat('luck', 5)]);
    play = { ...play, instances: [{ id: 'v', item: { kind: 'item', itemId: 'veil' }, where: hero, quantity: 1, visibility: 'visible', state: { unidentified: true } }] };
    play = settle(play);
    expect(play.log).toContain('Trait switched on: Cursed (by Lace Veil)');
    play = act(play, [lose(play, 'veil')]);
    expect(play.log).toContain('Trait switched off: Cursed (by Lace Veil)');
  });

  it('names the true item once any Item Instance behind a grant is identified', () => {
    const veilInstance = (id: string, unidentified: boolean): ItemInstance => ({
      id, item: { kind: 'item', itemId: 'veil' }, where: hero, quantity: 1, visibility: 'visible', ...(unidentified && { state: { unidentified: true as const } }),
    });
    const play = settle({ ...start([stat('luck', 5)]), instances: [veilInstance('a', true), veilInstance('b', false)] });
    expect(play.log).toContain('Trait switched on: Cursed (by Hex Veil)');
  });

  it('keeps the unidentified face while the only identified instance is hidden (Q39)', () => {
    const instances: ItemInstance[] = [
      { id: 'h', item: { kind: 'item', itemId: 'veil' }, where: hero, quantity: 1, visibility: 'hidden' },
      { id: 'v', item: { kind: 'item', itemId: 'veil' }, where: hero, quantity: 1, visibility: 'visible', state: { unidentified: true } },
    ];
    expect(settle({ ...start([stat('luck', 5)]), instances }).log).toContain('Trait switched on: Cursed (by Lace Veil)');
  });

  it('skips an Automatic trait and a trait the owner lacks, with a diagnostic', () => {
    const lacking = item('odd', 'Odd Stone', { modifiers: [grant('missing', 'owned')] });
    const play = act(start([]), [gain('fate')]);
    expect(play.log).toContain('Item Fate Coin: trait Fated is Automatic');
    const odd = settleInventory(
      { instances: [{ id: 'o', item: { kind: 'item', itemId: 'odd' }, where: hero, quantity: 1, visibility: 'visible' }], traits: start([]).traits, ledger: undefined },
      { ...world(), items: [...items, lacking] },
    );
    expect(odd.log).toContain('Item Odd Stone: owner hero has no trait missing');
  });

  it('reverses the effects and grants of an Item Instance the load dropped, from the ledger it left (Q60)', () => {
    const owned = act(start([stat('luck', 5), stat('strength', 5)]), [gain('ring'), gain('strong')]);
    const play = act(owned, [equip(owned, 'strong')]);
    expect([on(play), heroStat(play, 'strength')]).toEqual([['cursed'], 7]);
    const loaded = settle({ ...play, instances: [] });
    expect([on(loaded), heroStat(loaded, 'luck'), heroStat(loaded, 'strength')]).toEqual([[], 5, 5]);
    expect(loaded.ledger).toEqual({});
  });

  it('grants a `you` Item Instance from the played entity tree', () => {
    const play = act(start([stat('luck', 5)]), [gain('ring', you)]);
    expect(on(play)).toEqual(['cursed']);
  });
});

describe('equip requirements', () => {
  it('refuses an equip whose Requirements do not hold, with a diagnostic', () => {
    let play = act(start([stat('strength', 4)]), [gain('strong')]);
    play = act(play, [equip(play, 'strong')]);
    expect(instanceOf(play, 'strong').equipped).toBeUndefined();
    expect(play.skipped).toEqual(['Inventory (script) skipped equip: Strong Sword requires that your Strength is at least 5']);
  });

  it('keeps the refusal a script reads in fixed English under any UI Language (Q7)', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    let play = act(start([stat('strength', 1), stat('luck', 0)]), [gain('oath')]);
    play = act(play, [equip(play, 'oath')]);
    // The log line's frame is the Logs panel's; the reason after it is what the script reads.
    expect(play.skipped[0]).toMatch(/: Oathblade requires that your Strength is at least 5 and your Luck is at least 3, or your Luck is at least 9$/);
  });

  it('closes an "and" Requirement with a comma before "or" in the refusal', () => {
    let play = act(start([stat('strength', 1), stat('luck', 0)]), [gain('oath')]);
    play = act(play, [equip(play, 'oath')]);
    expect(play.skipped).toEqual(['Inventory (script) skipped equip: Oathblade requires that your Strength is at least 5 and your Luck is at least 3, or your Luck is at least 9']);
  });

  it('joins the refusal in the fixed locale on a device whose region drops the serial comma', () => {
    setDeviceRegionForTests('en-GB');
    let play = act(start([stat('strength', 1), stat('luck', 0)]), [gain('trident')]);
    play = act(play, [equip(play, 'trident')]);
    expect(play.skipped).toEqual(['Inventory (script) skipped equip: Trident requires that your Strength is at least 5, your Luck is at least 9, or your Strength is at least 9']);
  });

  it('reads the Requirements after the swap-out, so an item leaving the slot never counts', () => {
    let play = act(start([stat('strength', 3)]), [gain('band'), gain('signet')]);
    play = act(play, [equip(play, 'band')]);
    play = act(play, [equip(play, 'signet')]);
    expect(play.skipped).toEqual(['Inventory (script) skipped equip: Signet requires that your Strength is at least 5']);
    expect(instanceOf(play, 'band').equipped).toBeDefined();
    expect(instanceOf(play, 'signet').equipped).toBeUndefined();
  });

  it('never lets a +Strength sword keep itself equipped', () => {
    let play = act(start([stat('strength', 5)]), [gain('strong')]);
    play = act(play, [equip(play, 'strong')]);
    expect(heroStat(play, 'strength')).toBe(7);
    play = settle(withStat(play, 'strength', 6));
    expect(instanceOf(play, 'strong').equipped).toBeUndefined();
    expect(heroStat(play, 'strength')).toBe(4);
    expect(play.log).toContain('Unequipped Strong Sword: requirement no longer holds');
  });

  it('never lets a -Strength sword unequip itself', () => {
    let play = act(start([stat('strength', 6)]), [gain('weak')]);
    play = act(play, [equip(play, 'weak')]);
    expect(heroStat(play, 'strength')).toBe(4);
    play = settle(play);
    expect(instanceOf(play, 'weak').equipped).toBeDefined();
  });

  it('unequips an item whose Requirements stop holding and reverses its effects', () => {
    let play = act(start([stat('strength', 6)]), [gain('strong')]);
    play = act(play, [equip(play, 'strong')]);
    play = settle(withStat(play, 'strength', 4));
    expect(instanceOf(play, 'strong').equipped).toBeUndefined();
    expect(heroStat(play, 'strength')).toBe(2);
    expect(play.modifiers).toEqual({});
  });

  it('settles a two-item cascade', () => {
    let play = act(start([stat('strength', 3), stat('luck', 1)]), [gain('gauntlet'), gain('strong')]);
    play = act(play, [equip(play, 'gauntlet')]);
    play = act(play, [equip(play, 'strong')]);
    expect(heroStat(play, 'strength')).toBe(7);
    play = settle(withStat(play, 'luck', 0));
    expect(instanceOf(play, 'gauntlet').equipped).toBeUndefined();
    expect(instanceOf(play, 'strong').equipped).toBeUndefined();
    expect(heroStat(play, 'strength')).toBe(3);
  });

  it('stops a chain longer than the cap at the cap, with a diagnostic', () => {
    let play = act(start([stat('strength', 3), stat('luck', 1)]), [gain('gauntlet'), gain('strong')]);
    play = act(play, [equip(play, 'gauntlet')]);
    play = act(play, [equip(play, 'strong')]);
    play = settle(withStat(play, 'luck', 0), 2);
    expect(play.log).toContain('Inventory settle stopped after 2 passes');
    expect(instanceOf(play, 'strong').equipped).toBeDefined();
  });
});

describe('the check for a broken equip with no settle', () => {
  const equipped = (itemId: string, strength: number): Play => {
    let play = act(start([stat('strength', strength, 20), stat('luck', 5)]), [gain(itemId)]);
    play = act(play, [equip(play, itemId)]);
    expect(instanceOf(play, itemId).equipped).toBeTruthy();
    return play;
  };
  const broken = (play: Play) => hasBrokenEquip({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers }, world());

  it('reads a Requirement without the item’s own bonus on the required stat', () => {
    const play = equipped('strong', 6);
    expect(heroStat(play, 'strength')).toBe(8);
    expect(broken(play)).toBe(false);
    // 6 meets the need of 5, but 2 of it is the sword's own.
    expect(broken(withStat(play, 'strength', 6))).toBe(true);
  });

  it('reads without the item when its bonus holds up a trait that meets the Requirement', () => {
    const boots = item('boots', 'Boots', { equipRequires: needs('luck', 3), modifiers: [statRow('strength', 2)] });
    const mighty = trait('mighty', { mode: 'alwaysOn', requires: needs('strength', 5) }, [{ statId: 'luck', value: 2, type: 'starting' }]);
    const booted: InventorySettleWorld = { items: [boots], traits: { ...traitWorld(), items: [boots], entities: [{ id: 'hero', name: 'Hero' }], global: { traits: [], groups: [] }, owners: [{ id: 'hero', name: 'Hero', traits: [mighty], groups: [] }] } };
    const settleOver = (play: Play) => settleInventory({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers }, booted);
    const worn: Play = { ...start([stat('strength', 6, 20), stat('luck', 1)]), instances: [{ id: 'b', item: { kind: 'item', itemId: 'boots' }, where: hero, quantity: 1, equipped: { slotId: 'hand', order: 1 } } as ItemInstance] };
    const first = settleOver(worn);
    expect(first.instances[0].equipped).toBeTruthy();
    // 6 keeps the trait on, and the trait’s luck meets the need. 2 of the 6 is the boots’ own.
    const play = withStat({ ...worn, instances: first.instances, traits: first.traits, ledger: first.ledger, modifiers: first.modifiers }, 'strength', 6);
    expect(settleOver(play).instances[0].equipped).toBeFalsy();
    expect(hasBrokenEquip({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers }, booted)).toBe(true);
  });

  it('reads the stats as they stand for an item whose bonus is on another stat', () => {
    const play = equipped('gauntlet', 6);
    expect(broken(play)).toBe(false);
    expect(broken(withStat(play, 'luck', 0))).toBe(true);
  });
});
