import { describe, expect, it } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { applyInventoryOps, settleInventory, type InventoryOp, type InventorySettleWorld } from '.';
import { activeOwnedTraitIds } from '@/lib/ownedTraitsInPlay';
import { effectLog, settleModifiers } from '@/lib/modifierSettle';
import { heldEffects } from '@/test/heldEffects';
import { migratedEffectId, migrateTimedRows } from '@/lib/timedRowMigration';
import { migrateItemRows } from '@/lib/itemRowMigration';
import { entityStatTraitsInForce, seedStatBases, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { Effect, ModifierLedger, Item, ItemInstance, ItemInstanceWhere, ItemEffectLedger, PlayerStat, StatChange, Trait } from '@/types';
import { traitRows } from '@/test/traitRows';

const stat = (id: string, value: number, max = 10): PlayerStat => ({ id, name: id[0].toUpperCase() + id.slice(1), value, min: 0, max } as PlayerStat);
let r = 0;
/** A row's duration as a world before Effects writes it. */
type Duration = { kind: 'permanent' } | { kind: 'time'; hours: number };
const hours = (n: number): Duration => ({ kind: 'time', hours: n });
const PERMANENT: Duration = { kind: 'permanent' };
/** An After Use stat row as 3.9.0 writes it. */
const after = (statId: string, amount: number, duration: Duration, facet: 'value' | 'min' | 'max' | 'regen' = 'value') =>
  ({ id: `s${r++}`, statId, facet, timing: 'used', duration, amount, op: 'add' });
/** An After Use trait row as 3.9.0 writes it. */
const grantAfter = (traitId: string, duration: Duration) => ({ id: `t${r++}`, traitId, timing: 'used', duration });
/** An item as 3.9.0 writes it, before the load migration. */
type RawItem = Omit<Partial<Item>, 'modifiers'> & { statEffects?: unknown[]; traitEffects?: unknown[] };
const item = (id: string, name: string, over: RawItem = {}): Item =>
  ({ id, name, modifiers: [], statEffects: [], traitEffects: [], equipRequires: [], ...over }) as unknown as Item;
const trait = (id: string, statChanges: StatChange[] = []): Trait =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), modifiers: traitRows(statChanges), playerToggle: true });

/** Items as a world before Effects writes them, after the load migration: timed After Use rows become Effects. */
function migrated(raw: Item[]): { items: Item[]; effects: Effect[] } {
  const world: Record<string, unknown> = JSON.parse(JSON.stringify({ items: raw }));
  migrateTimedRows(world);
  migrateItemRows(world);
  return { items: world.items as Item[], effects: (world.effects ?? []) as Effect[] };
}

const hasted = trait('hasted', [{ statId: 'speed', value: 3, type: 'starting' }]);
const might = item('might', 'Potion of Might', { uses: 1, statEffects: [after('strength', 2, hours(2))] });
const elixir = item('elixir', 'Elixir', { uses: 1, statEffects: [after('strength', 1, PERMANENT)] });
const giant = item('giant', 'Giant Draught', { uses: 1, statEffects: [after('strength', 5, hours(1), 'max')] });
const haste = item('haste', 'Haste Tonic', { uses: 1, traitEffects: [grantAfter('hasted', hours(2))] });
const wand = item('wand', 'Ash Wand', { uses: 3, whenEmpty: { kind: 'stays' }, statEffects: [after('strength', 1, hours(1))] });
const flask = item('flask', 'Triple Flask', { uses: 3, whenEmpty: { kind: 'gone' } });
const rock = item('rock', 'Rock');
const authored = migrated([might, elixir, giant, haste, wand, flask, rock]);
const items = authored.items;

const hero = { kind: 'entity', id: 'hero' } as const;
const room = { kind: 'location', id: 'room' } as const;
const owners = [{ id: 'hero', name: 'Hero', traits: [hasted], groups: [] }];
const traitWorld = (instances: readonly ItemInstance[] = []): TraitWorld => ({
  traits: [], groups: [], entities: [{ id: 'hero', name: 'Hero' }, { id: 'ally', name: 'Ally' }], persona: { source: 'world', entityId: 'hero' },
  global: { traits: [], groups: [] }, owners, items, itemInstances: instances,
});
const world = (list: readonly Item[], effects: readonly Effect[]): InventorySettleWorld =>
  ({ items: list, effects, traits: { ...traitWorld(), items: list } });

interface Play {
  instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers: ModifierLedger;
  log: string[]; skipped: string[]; now: number;
}

const start = (stats: PlayerStat[]): Play => ({
  instances: [],
  traits: { stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats: { hero: seedStatBases(stats) }, ownedTraits: { hero: { chosen: [] } } },
  ledger: undefined, modifiers: {}, log: [], skipped: [], now: 0,
});

/** Every writer's path: the validator, then the inventory settle with its uses at the play's clock. */
function act(play: Play, ops: InventoryOp[], list: readonly Item[] = items, effects: readonly Effect[] = authored.effects, log: string[] = []): Play {
  let n = play.instances.length;
  const { instances, itemUses, diagnostics } = applyInventoryOps(play.instances, ops, { world: { items: list }, source: 'panel', newId: () => `c${n++}-${play.now}`, runtimeItems: [] });
  const settled = settleInventory(
    { instances, previous: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, itemUses, now: play.now }, world(list, effects),
  );
  return { ...play, instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, log: [...log, ...settled.log], skipped: diagnostics };
}
/** The clock advances, the Turn Landing ends the copies it reached, then the inventory settle runs. */
const advance = (play: Play, by: number, list: readonly Item[] = items, effects: readonly Effect[] = authored.effects): Play => {
  const now = play.now + by;
  const tw = { ...world(list, effects).traits, itemInstances: play.instances };
  const expired = settleModifiers(
    { ledger: play.modifiers, entityStats: play.traits.entityStats ?? {}, now, expire: true }, { effects, items: list },
    (id) => entityStatTraitsInForce(play.traits.ownedTraits, tw, id),
  );
  return act({ ...play, now, modifiers: expired.ledger, traits: { ...play.traits, entityStats: expired.entityStats } }, [], list, effects, effectLog(expired));
};
const gain = (itemId: string, quantity = 1, to: ItemInstanceWhere = hero): InventoryOp => ({ kind: 'gain', itemId, quantity, to });
const instancesOf = (play: Play, itemId: string) => play.instances.filter((c) => c.item.kind === 'item' && c.item.itemId === itemId);
const use = (play: Play, itemId: string, at = 0): InventoryOp => ({ kind: 'use', instanceId: instancesOf(play, itemId)[at].id });
const heroStat = (play: Play, id: string) => play.traits.entityStats!.hero.find((s) => s.id === id)!;
const on = (play: Play) => activeOwnedTraitIds(play.traits.ownedTraits ?? {}).hero ?? [];

describe('using an item', () => {
  it('leaves two of a stack of three and starts its After Use effects', () => {
    let play = act(start([stat('strength', 3)]), [gain('might', 3)]);
    play = act(play, [use(play, 'might')]);
    expect(instancesOf(play, 'might').map((c) => c.quantity)).toEqual([2]);
    expect(heroStat(play, 'strength').value).toBe(5);
    expect(play.log).toContain('Potion of Might: Strength +2');
  });

  it('removes the last one of a stack', () => {
    let play = act(start([stat('strength', 3)]), [gain('might')]);
    play = act(play, [use(play, 'might')]);
    expect(instancesOf(play, 'might')).toEqual([]);
  });

  it('skips an item that can’t be used, and one lying at a location', () => {
    let play = act(start([]), [gain('rock'), gain('might', 1, room)]);
    play = act(play, [use(play, 'rock'), use(play, 'might')]);
    expect(play.skipped).toEqual([
      `Inventory (panel) skipped use: Item Instance ${instancesOf(play, 'rock')[0].id} can't be used`,
      `Inventory (panel) skipped use: Item Instance ${instancesOf(play, 'might')[0].id} has no owner`,
    ]);
    expect(instancesOf(play, 'might')[0].quantity).toBe(1);
  });
});

describe('timed After Use rows, migrated to Effects', () => {
  it('ends a two-hour effect once the clock passes two hours, reversing exactly what it moved', () => {
    let play = act(start([stat('strength', 9)]), [gain('might')]);
    play = act(play, [use(play, 'might')]);
    // The cap held the raise to 1, so expiry gives back 1.
    expect(heroStat(play, 'strength').value).toBe(10);
    play = advance(play, 1);
    expect(heroStat(play, 'strength').value).toBe(10);
    expect(play.modifiers.hero).toHaveLength(1);
    play = advance(play, 1);
    expect(heroStat(play, 'strength').value).toBe(9);
    expect(play.modifiers).toEqual({});
    expect(play.log).toContain('Potion of Might: Strength -1');
  });

  it('never ends a Permanent effect, and applies it on every use', () => {
    let play = act(start([stat('strength', 3)]), [gain('elixir', 2)]);
    play = act(play, [use(play, 'elixir')]);
    play = act(play, [use(play, 'elixir')]);
    play = advance(play, 10000);
    expect(heroStat(play, 'strength').value).toBe(5);
    expect(play.modifiers).toEqual({});
  });

  it('applies a use once when it sets off an unequip', () => {
    const sword = item('sword', 'Sword', { slotRule: { mode: 'either', slotIds: ['hand'] }, equipRequires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 5, unit: 'raw' }] }] });
    const sap = item('sap', 'Weakening Sap', { uses: 1, statEffects: [after('strength', -1, PERMANENT)] });
    const list = [...items, ...migrated([sword, sap]).items];
    let n = 0;
    const slots = [{ id: 'hand', name: 'Hand' }];
    let play = act(start([stat('strength', 5)]), [gain('sword'), gain('sap')], list);
    const equipped = applyInventoryOps(play.instances, [{ kind: 'equip', instanceId: instancesOf(play, 'sword')[0].id }], { world: { items: list, slots, bodies: [bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand' }] })] }, source: 'panel', newId: () => `e${n++}`, runtimeItems: [] });
    play = { ...play, instances: equipped.instances };
    play = act(play, [use(play, 'sap')], list);
    expect(instancesOf(play, 'sword')[0].equipped).toBeUndefined();
    expect(heroStat(play, 'strength').value).toBe(4);
  });

  it('restarts the timer on a second use and does not stack the effect', () => {
    let play = act(start([stat('strength', 3)]), [gain('might', 2)]);
    play = act(play, [use(play, 'might')]);
    play = advance(play, 1);
    play = act(play, [use(play, 'might')]);
    expect(heroStat(play, 'strength').value).toBe(5);
    play = advance(play, 1.5);
    expect(heroStat(play, 'strength').value).toBe(5);
    play = advance(play, 0.5);
    expect(heroStat(play, 'strength').value).toBe(3);
  });

  it('raises a bound while it runs and drops it at the end', () => {
    let play = act(start([stat('strength', 3)]), [gain('giant')]);
    play = act(play, [use(play, 'giant')]);
    expect(heroStat(play, 'strength').max).toBe(15);
    play = advance(play, 1);
    expect(heroStat(play, 'strength').max).toBe(10);
  });

  it('grants a trait while it runs, refreshes it on a second use, and switches it off at the end', () => {
    let play = act(start([stat('speed', 1)]), [gain('haste', 2)]);
    play = act(play, [use(play, 'haste')]);
    expect(on(play)).toEqual(['hasted']);
    expect(heroStat(play, 'speed').value).toBe(4);
    play = advance(play, 1);
    play = act(play, [use(play, 'haste')]);
    play = advance(play, 1.5);
    expect(on(play)).toEqual(['hasted']);
    play = advance(play, 0.5);
    expect(on(play)).toEqual([]);
    expect(heroStat(play, 'speed').value).toBe(1);
    expect(play.log).toEqual(expect.arrayContaining(['Haste Tonic ended', 'Trait switched off: Hasted']));
  });

  it('grants a Permanent trait for good, and skips a trait the owner lacks', () => {
    const vow = migrated([item('vow', 'Vow Scroll', { uses: 1, traitEffects: [grantAfter('hasted', PERMANENT), grantAfter('missing', hours(1))] })]);
    const list = [...items, ...vow.items];
    const effects = [...authored.effects, ...vow.effects];
    let play = act(start([stat('speed', 1)]), [gain('vow')], list, effects);
    play = act(play, [use(play, 'vow')], list, effects);
    expect(play.log).toContain('Effect Vow Scroll: holder hero has no trait missing');
    play = advance(play, 10000, list, effects);
    expect(on(play)).toEqual(['hasted']);
    expect(play.ledger?.firstObtainTraits).toEqual({ hero: ['hasted'] });
  });

  it('lists the owner\'s running effects for the panel, soonest end first, hidden ones unnamed', () => {
    let play = act(start([stat('strength', 3), stat('speed', 1)]), [gain('might'), gain('haste')]);
    play = act(play, [use(play, 'haste')]);
    play = advance(play, 0.5);
    play = act(play, [use(play, 'might')]);
    const hiddenMight: ItemInstance = { id: 'hx', item: { kind: 'item', itemId: 'giant' }, where: hero, quantity: 1, visibility: 'hidden' };
    play = act({ ...play, instances: [...play.instances, hiddenMight] }, [{ kind: 'use', instanceId: 'hx' }]);
    const views = (holders: string[]) => heldEffects(play.modifiers, authored.effects, holders, play.now, items);
    expect(views(['hero']).map((v) => [v.name, v.changes, v.hoursLeft])).toEqual([
      ['An item', ['max strength 5'], 1], ['Haste Tonic', ['Trait hasted'], 1.5], ['Potion of Might', ['strength 2'], 2],
    ]);
    expect(views(['ally'])).toEqual([]);
  });

  it('names no item for a use from a hidden Item Instance', () => {
    const play = start([stat('strength', 3)]);
    const hidden: ItemInstance = { id: 'h', item: { kind: 'item', itemId: 'might' }, where: hero, quantity: 1, visibility: 'hidden' };
    const used = act({ ...play, instances: [hidden] }, [{ kind: 'use', instanceId: 'h' }]);
    expect(used.log).toEqual(['An item started', 'An item: Strength +2']);
  });

  it('names a use from an unidentified Item Instance by the item\'s unidentified face', () => {
    const vial = migrated([item('vial', 'Potion of Might', { uses: 1, unidentifiedName: 'Cloudy Vial', statEffects: [after('strength', 2, hours(2))] })]);
    const unknown: ItemInstance = { id: 'u', item: { kind: 'item', itemId: 'vial' }, where: hero, quantity: 1, visibility: 'visible', state: { unidentified: true } };
    const used = act({ ...start([stat('strength', 3)]), instances: [unknown] }, [{ kind: 'use', instanceId: 'u' }], vial.items, vial.effects);
    expect(used.log).toEqual(['Cloudy Vial started', 'Cloudy Vial: Strength +2']);
    expect(heldEffects(used.modifiers, vial.effects, ['hero'], 0, vial.items).map((v) => v.name)).toEqual(['Cloudy Vial']);
    const ended = advance(used, 2, vial.items, vial.effects);
    expect(ended.log.slice(0, 2)).toEqual(['Cloudy Vial ended', 'Cloudy Vial: Strength -2']);
  });

  it('survives a save round trip and still ends on time', () => {
    let play = act(start([stat('strength', 3)]), [gain('might')]);
    play = act(play, [use(play, 'might')]);
    const saved = JSON.parse(JSON.stringify({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers })) as Pick<Play, 'instances' | 'traits' | 'ledger' | 'modifiers'>;
    play = advance({ ...play, ...saved }, 2);
    expect(heroStat(play, 'strength').value).toBe(3);
  });

  it('ends a copy of a deleted Effect on time and gives back what it moved', () => {
    let play = act(start([stat('strength', 3)]), [gain('might')]);
    play = act(play, [use(play, 'might')]);
    const list = items.filter((i) => i.id !== 'might');
    const effects = authored.effects.filter((e) => e.id !== migratedEffectId('might', 2));
    play = advance(play, 1, list, effects);
    expect(heroStat(play, 'strength').value).toBe(5);
    play = advance(play, 1, list, effects);
    expect(heroStat(play, 'strength').value).toBe(3);
    expect(play.modifiers).toEqual({});
  });
});

describe('uses and When Empty', () => {
  it('keeps a three-use wand that Stays at zero, and refuses a fourth use', () => {
    let play = act(start([stat('strength', 3)]), [gain('wand')]);
    for (let i = 0; i < 3; i += 1) play = act(play, [use(play, 'wand')]);
    expect(instancesOf(play, 'wand').map((c) => c.state?.uses)).toEqual([0]);
    play = act(play, [use(play, 'wand')]);
    expect(play.skipped).toEqual([`Inventory (panel) skipped use: Item Instance ${instancesOf(play, 'wand')[0].id} has no uses left`]);
  });

  it('removes a three-use item that is Gone after the third use', () => {
    let play = act(start([]), [gain('flask')]);
    play = act(play, [use(play, 'flask')]);
    play = act(play, [use(play, 'flask')]);
    expect(instancesOf(play, 'flask').map((c) => c.state?.uses)).toEqual([1]);
    play = act(play, [use(play, 'flask')]);
    expect(instancesOf(play, 'flask')).toEqual([]);
  });

  it('reads a blank When Empty as Gone', () => {
    const scroll = item('scroll', 'Scroll', { uses: 2 });
    const list = [...items, scroll];
    let play = act(start([]), [gain('scroll')], list);
    play = act(play, [use(play, 'scroll')], list);
    play = act(play, [use(play, 'scroll')], list);
    expect(instancesOf(play, 'scroll')).toEqual([]);
  });

  it('keeps each wand its own count when one is given away', () => {
    let play = act(start([stat('strength', 3)]), [gain('wand', 2)]);
    play = act(play, [use(play, 'wand', 0), use(play, 'wand', 0)]);
    const [spent, full] = instancesOf(play, 'wand');
    play = act(play, [{ kind: 'transfer', instanceId: full.id, to: { kind: 'entity', id: 'ally' } }]);
    expect(play.instances.find((c) => c.id === spent.id)?.state?.uses).toBe(1);
    expect(play.instances.find((c) => c.id === full.id)).toMatchObject({ where: { kind: 'entity', id: 'ally' }, state: { uses: 3 } });
  });

  it('stacks an item with Uses 1 and keeps one with Uses 2 apart', () => {
    const pair = item('pair', 'Pair Charm', { uses: 2 });
    const list = [...items, pair];
    const play = act(start([]), [gain('might', 3), gain('pair', 2)], list);
    expect(instancesOf(play, 'might').map((c) => c.quantity)).toEqual([3]);
    expect(instancesOf(play, 'pair').map((c) => [c.quantity, c.state?.uses])).toEqual([[1, 2], [1, 2]]);
  });

  it('splits a spent Uses 1 instance that Stays off its stack, and merges a second spent one into it', () => {
    const lamp = item('lamp', 'Oil Lamp', { uses: 1, whenEmpty: { kind: 'stays' } });
    const list = [...items, lamp];
    let play = act(start([]), [gain('lamp', 3)], list);
    play = act(play, [use(play, 'lamp')], list);
    expect(instancesOf(play, 'lamp').map((c) => [c.quantity, c.state?.uses ?? 1])).toEqual([[2, 1], [1, 0]]);
    play = act(play, [use(play, 'lamp')], list);
    expect(instancesOf(play, 'lamp').map((c) => [c.quantity, c.state?.uses ?? 1])).toEqual([[1, 1], [2, 0]]);
    play = act(play, [use(play, 'lamp', 1)], list);
    expect(play.skipped).toEqual([`Inventory (panel) skipped use: Item Instance ${instancesOf(play, 'lamp')[1].id} has no uses left`]);
  });

  it('turns one instance of a stack into a carried instance of its Becomes target, seeded with its own Uses', () => {
    const bottle = item('bottle', 'Empty Bottle', { uses: 2, whenEmpty: { kind: 'stays' } });
    const potion = item('potion', 'Potion', { uses: 1, whenEmpty: { kind: 'becomes', itemId: 'bottle' }, statEffects: [after('strength', 1, PERMANENT)] });
    const list = [...items, ...migrated([bottle, potion]).items];
    let play = act(start([stat('strength', 3)]), [gain('potion', 2)], list);
    play = act(play, [use(play, 'potion')], list);
    expect(instancesOf(play, 'potion').map((c) => c.quantity)).toEqual([1]);
    expect(instancesOf(play, 'bottle')).toMatchObject([{ where: hero, quantity: 1, state: { uses: 2 } }]);
    expect(heroStat(play, 'strength').value).toBe(4);
  });

  it('keeps a hidden instance’s Becomes result hidden', () => {
    const bottle = item('bottle', 'Empty Bottle');
    const potion = item('potion', 'Potion', { uses: 1, whenEmpty: { kind: 'becomes', itemId: 'bottle' } });
    const list = [...items, ...migrated([bottle, potion]).items];
    const hidden: ItemInstance = { id: 'hp', item: { kind: 'item', itemId: 'potion' }, where: hero, quantity: 1, visibility: 'hidden' };
    const play = act({ ...start([]), instances: [hidden] }, [{ kind: 'use', instanceId: 'hp' }], list);
    expect(instancesOf(play, 'bottle')).toMatchObject([{ where: hero, visibility: 'hidden' }]);
  });

  it('carries the Becomes result even when the used instance was equipped', () => {
    const shard = item('shard', 'Cracked Gem');
    const gem = item('gem', 'Focus Gem', { slotRule: { mode: 'either', slotIds: ['hand'] }, stackable: false, uses: 1, whenEmpty: { kind: 'becomes', itemId: 'shard' } });
    const list = [...items, shard, gem];
    let n = 0;
    let play = act(start([]), [gain('gem')], list);
    const equipped = applyInventoryOps(play.instances, [{ kind: 'equip', instanceId: instancesOf(play, 'gem')[0].id }], { world: { items: list, slots: [{ id: 'hand', name: 'Hand' }], bodies: [bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand' }] })] }, source: 'panel', newId: () => `e${n++}`, runtimeItems: [] });
    play = { ...play, instances: equipped.instances };
    expect(instancesOf(play, 'gem')[0].equipped).toBeDefined();
    play = act(play, [use(play, 'gem')], list);
    expect(instancesOf(play, 'gem')).toEqual([]);
    expect(instancesOf(play, 'shard')).toMatchObject([{ where: hero, quantity: 1 }]);
    expect(instancesOf(play, 'shard')[0].equipped).toBeUndefined();
  });

  it('removes the instance as Gone with a diagnostic when its Becomes target is missing', () => {
    const potion = item('potion', 'Potion', { uses: 1, whenEmpty: { kind: 'becomes', itemId: 'gone-item' } });
    const list = [...items, potion];
    let play = act(start([]), [gain('potion')], list);
    const id = instancesOf(play, 'potion')[0].id;
    play = act(play, [use(play, 'potion')], list);
    expect(instancesOf(play, 'potion')).toEqual([]);
    expect(play.skipped).toEqual([`Inventory (panel) removed Item Instance ${id} as Gone: gain: no item gone-item`]);
  });

  it('fires the effects of an item with no Uses and leaves the instance as it was', () => {
    const horn = item('horn', 'War Horn', { statEffects: [after('strength', 1, PERMANENT)] });
    const list = [...items, ...migrated([horn]).items];
    let play = act(start([stat('strength', 3)]), [gain('horn')], list);
    const before = instancesOf(play, 'horn');
    play = act(play, [use(play, 'horn')], list);
    play = act(play, [use(play, 'horn')], list);
    expect(instancesOf(play, 'horn')).toEqual(before);
    expect(heroStat(play, 'strength').value).toBe(5);
  });

  it('lets a When Used script alone make an item usable', () => {
    const bell = item('bell', 'Bell', { scripts: [{ id: 'b', timing: 'used', code: '' }] });
    const list = [...items, bell];
    let play = act(start([]), [gain('bell')], list);
    play = act(play, [use(play, 'bell')], list);
    expect(play.skipped).toEqual([]);
    expect(instancesOf(play, 'bell')).toHaveLength(1);
  });

  it('removes one of a runtime item on use', () => {
    const runtimeItems = [{ id: 'rt-cake', name: 'Honey Cake' }];
    let n = 0;
    const call = { world: { items }, source: 'pass' as const, newId: () => `r${n++}`, runtimeItems };
    const gained = applyInventoryOps([], [{ kind: 'gain', itemId: 'rt-cake', quantity: 2, to: hero }], call);
    const used = applyInventoryOps(gained.instances, [{ kind: 'use', instanceId: gained.instances[0].id }], call);
    expect(used.instances.map((c) => c.quantity)).toEqual([1]);
    expect(used.itemUses).toEqual([]);
  });

  it('clamps setUses to the item’s Uses and merges a refilled instance back into its stack', () => {
    const lamp = item('lamp', 'Oil Lamp', { uses: 1, whenEmpty: { kind: 'stays' } });
    const list = [...items, lamp];
    let play = act(start([]), [gain('lamp', 2), gain('rock')], list);
    play = act(play, [use(play, 'lamp')], list);
    play = act(play, [{ kind: 'setUses', instanceId: instancesOf(play, 'lamp')[1].id, uses: 9 }], list);
    expect(instancesOf(play, 'lamp').map((c) => [c.quantity, c.state?.uses ?? 1])).toEqual([[2, 1]]);
    const rockId = instancesOf(play, 'rock')[0].id;
    play = act(play, [{ kind: 'setUses', instanceId: rockId, uses: 1 }], list);
    expect(play.skipped).toEqual([`Inventory (panel) skipped setUses: Item Instance ${rockId} has no Uses`]);
  });
});
