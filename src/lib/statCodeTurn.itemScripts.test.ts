/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { opsOf } from '@/lib/inventory/scriptCalls';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyInventoryOps, type ItemScriptEvent } from './inventory';
import { ITEM_EVENT_DEPTH, runItemScripts, type ApplyInventory, type SettleInstances, type StatCodeTurn } from './statCodeTurn';
import type { Entity, Item, ItemInstance, ItemScriptTiming, PlayerStat } from '@/types';
import { statCodeTurnOf, type FlatStatCodeTurn } from '@/test/statCodeTurnFixture';

const gold: PlayerStat = {
  id: 'gold', name: 'Gold', type: 'number', description: '', min: 0, max: 100, value: 0, regen: 0, descriptors: [],
  baseMin: 0, baseMax: 100, baseRegen: 0,
};
const keeper = { id: 'e-keeper', name: 'Keeper', description: '', locations: ['loc-vault'] } as Entity;

const item = (id: string, name: string, scripts: [ItemScriptTiming, string][]): Item => ({
  id, name, stackable: false, modifiers: [], equipRequires: [],
  scripts: scripts.map(([timing, code], i) => ({ id: `${id}-${i}`, timing, code })),
});

const instance = (id: string, itemId: string, where: ItemInstance['where']): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where, quantity: 1, visibility: 'visible' });

const turnOf = (items: Item[], instances: ItemInstance[], over: Partial<FlatStatCodeTurn> = {}): StatCodeTurn => statCodeTurnOf({
  stats: [gold], enabled: {}, previous: [gold], asks: [], regenApplied: {}, clock: {},
  ownerTraits: { acquired: [], disabledTraitIds: [], appliedValues: {}, world: { traits: [], groups: [] }, entities: [keeper] },
  places: { locations: [{ id: 'loc-vault', name: 'Vault' }], location: { id: 'loc-vault', name: 'Vault' } },
  items, itemInstances: instances, statNameOf: (s) => s.name, traitNameOf: (t) => t.name, ...over,
});

let ids = 0;
const applyWith = (items: Item[]) => (instances: Parameters<ApplyInventory>[0], ops: Parameters<ApplyInventory>[1]) =>
  applyInventoryOps(instances, ops, { world: { items }, source: 'script', newId: () => `new-${(ids += 1)}`, runtimeItems: [] });

const event = (timing: ItemScriptTiming, itemId: string, instanceId: string, where: ItemInstance['where']): ItemScriptEvent =>
  ({ timing, itemId, instanceId, where, quantity: 1, by: 'story' });

describe('runItemScripts', () => {
  beforeEach(() => {
    ids = 0;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('chains a When Gained gift to depth 3, then stops firing with a diagnostic while the write lands', async () => {
    const box = item('i-box', 'Gift Box', [['gained', 'stats.Gold.value += 1; self.give(locations.Vault);']]);
    const start = [instance('c-0', 'i-box', { kind: 'location', id: 'loc-vault' })];
    const out = await runItemScripts(
      turnOf([box], start), [event('gained', 'i-box', 'c-0', { kind: 'location', id: 'loc-vault' })], { items: [box], apply: applyWith([box]), itemNameOf: (i) => i.name },
    );
    // Levels 1, 2 and 3 run; each gives one box, so the level-4 event lands its box but runs nothing.
    expect(out.result?.stats.find((s) => s.id === 'gold')?.value).toBe(ITEM_EVENT_DEPTH);
    expect(out.instances).toHaveLength(1 + ITEM_EVENT_DEPTH);
    expect(out.diagnostics).toEqual(['Item scripts nested past 3 levels; When Gained of Gift Box did not run']);
  });

  describe('automatic unequips', () => {
    const box = item('i-box', 'Gift Box', [['gained', 'stats.Gold.value += 1; self.give(locations.Vault);']]);
    const ring = item('i-ring', 'Ring', [['unequipped', 'stats.Gold.value += 10;']]);
    const worn: ItemInstance = { ...instance('c-ring', 'i-ring', { kind: 'you' }), equipped: { slotId: 'finger', order: 1 } };
    const unequip = (instances: readonly ItemInstance[]) => {
      const held = instances.find((c) => c.id === 'c-ring');
      if (!held?.equipped) return { instances, events: [], log: [] };
      return {
        instances: instances.map((c) => (c === held ? instance('c-ring', 'i-ring', { kind: 'you' }) : c)),
        events: [event('unequipped', 'i-ring', 'c-ring', { kind: 'you' })],
        log: [unequipLine],
      };
    };
    const unequipLine = 'Unequipped Ring: requirement no longer holds';
    /** A settle whose Ring Requirements fail once `boxes` Gift Boxes exist. */
    const settleAt = (boxes: number): SettleInstances => (instances) =>
      (instances.filter((c) => c.item.kind === 'item' && c.item.itemId === 'i-box').length < boxes ? { instances, events: [], log: [] } : unequip(instances));
    const runWith = (settle: SettleInstances) => runItemScripts(
      turnOf([box, ring], [instance('c-0', 'i-box', { kind: 'location', id: 'loc-vault' }), worn]),
      [event('gained', 'i-box', 'c-0', { kind: 'location', id: 'loc-vault' })], { items: [box, ring], apply: applyWith([box, ring]), itemNameOf: (i) => i.name, settle },
    );
    const unequipOp = { kind: 'unequip', instanceId: 'c-ring' };

    it('fires an unequip that a depth-2 write caused at depth 3', async () => {
      // The depth-1 write makes the second box; the depth-2 write makes the third, which unequips the Ring.
      const out = await runWith(settleAt(3));
      expect(out.result?.stats.find((s) => s.id === 'gold')?.value).toBe(ITEM_EVENT_DEPTH + 10);
      expect(out.instances.find((c) => c.id === 'c-ring')?.equipped).toBeUndefined();
      expect(opsOf(out.calls).filter((op) => op.kind === 'unequip')).toEqual([unequipOp]);
      expect(out.diagnostics).toEqual([unequipLine, 'Item scripts nested past 3 levels; When Gained of Gift Box did not run']);
    });

    it('settles over the stats the runs so far wrote', async () => {
      // Gold reaches 2 in the depth-2 run, so its write unequips the Ring.
      const out = await runWith((instances, _doses, so) => ((so.stats.find((s) => s.id === 'gold')?.value ?? 0) < 2 ? { instances, events: [], log: [] } : unequip(instances)));
      expect(out.result?.stats.find((s) => s.id === 'gold')?.value).toBe(ITEM_EVENT_DEPTH + 10);
    });

    it('stops an unequip that a depth-3 write caused, with a diagnostic', async () => {
      const out = await runWith(settleAt(4));
      expect(out.result?.stats.find((s) => s.id === 'gold')?.value).toBe(ITEM_EVENT_DEPTH);
      expect(out.instances.find((c) => c.id === 'c-ring')?.equipped).toBeUndefined();
      expect(opsOf(out.calls).filter((op) => op.kind === 'unequip')).toEqual([unequipOp]);
      expect(out.diagnostics).toEqual([
        unequipLine,
        'Item scripts nested past 3 levels; When Gained of Gift Box did not run',
        'Item scripts nested past 3 levels; When Unequipped of Ring did not run',
      ]);
    });
  });

  it('hands a When Lost script the Item Instance that left, as it stood', async () => {
    const coin = item('i-coin', 'Coin', [['lost', 'stats.Gold.value += instance.quantity;']]);
    const start = [{ ...instance('c-1', 'i-coin', { kind: 'you' }), quantity: 4 }];
    const lost = applyWith([coin])(start, [{ kind: 'lose', instanceId: 'c-1' }]);
    const out = await runItemScripts(turnOf([coin], lost.instances), lost.events, { items: [coin], apply: applyWith([coin]), itemNameOf: (i) => i.name });
    expect(out.result?.stats.find((s) => s.id === 'gold')?.value).toBe(4);
  });

  describe('instance and args', () => {
    const run = (items: Item[], start: ItemInstance[], ops: Parameters<ApplyInventory>[1]) => {
      const done = applyWith(items)(start, ops);
      return runItemScripts(turnOf(items, done.instances), done.events, { items, apply: applyWith(items), itemNameOf: (i) => i.name });
    };
    const gold = (out: Awaited<ReturnType<typeof run>>) => out.result?.stats.find((s) => s.id === 'gold')?.value;

    it('reads how many a gain moved as args.quantity, with no self.event and no use target', async () => {
      const gem = { ...item('i-gem', 'Gem', [['gained', `
        if (self.event !== undefined || 'target' in args || 'to' in args) throw new Error('surface');
        stats.Gold.value += args.quantity * 10 + (instance.quantity === args.quantity ? 1 : 0);
      `]]), stackable: true };
      const out = await run([gem], [], [{ kind: 'gain', itemId: 'i-gem', to: { kind: 'you' }, quantity: 3 }]);
      expect(out.diagnostics).toEqual([]);
      expect(gold(out)).toBe(31);
    });

    it('reads the Item Instance a use acted on as args.target, and the used one as instance', async () => {
      const oil = item('i-oil', 'Oil', [['used', `
        if (instance.id !== 'c-oil' || args.target.id !== 'c-lamp') throw new Error('target');
        args.target.setState('lit');
      `]]);
      const lamp = item('i-lamp', 'Lamp', []);
      const start = [instance('c-oil', 'i-oil', { kind: 'you' }), instance('c-lamp', 'i-lamp', { kind: 'you' })];
      const out = await run([oil, lamp], start, [{ kind: 'use', instanceId: 'c-oil', targetInstanceId: 'c-lamp' }]);
      expect(out.diagnostics).toEqual([]);
      expect(out.instances.find((c) => c.id === 'c-lamp')?.state).toEqual({ state: 'lit' });
    });

    it('reads a use with no target as args.target null', async () => {
      const oil = item('i-oil', 'Oil', [['used', 'stats.Gold.value += args.target === null ? 1 : 100;']]);
      const out = await run([oil], [instance('c-oil', 'i-oil', { kind: 'you' })], [{ kind: 'use', instanceId: 'c-oil' }]);
      expect(gold(out)).toBe(1);
    });
  });

  it('starts at the depth it is given, and lists the writes it landed', async () => {
    const box = item('i-box', 'Gift Box', [['gained', 'self.give(locations.Vault);']]);
    const start = [instance('c-0', 'i-box', { kind: 'location', id: 'loc-vault' })];
    const out = await runItemScripts(
      turnOf([box], start), [event('gained', 'i-box', 'c-0', { kind: 'location', id: 'loc-vault' })], { items: [box], apply: applyWith([box]), itemNameOf: (i) => i.name }, { depth: ITEM_EVENT_DEPTH },
    );
    expect(opsOf(out.calls)).toEqual([{ kind: 'gain', itemId: 'i-box', to: { kind: 'location', id: 'loc-vault' }, quantity: 1 }]);
    expect(out.diagnostics).toEqual(['Item scripts nested past 3 levels; When Gained of Gift Box did not run']);
  });

  it('runs only the scripts of the event’s timing, once per event', async () => {
    const ring = item('i-ring', 'Ring', [['equipped', 'stats.Gold.value += 10;'], ['lost', 'stats.Gold.value += 1;']]);
    const out = await runItemScripts(
      turnOf([ring], [instance('c-1', 'i-ring', { kind: 'you' })]),
      [event('equipped', 'i-ring', 'c-1', { kind: 'you' })], { items: [ring], apply: applyWith([ring]), itemNameOf: (i) => i.name },
    );
    expect(out.result?.stats.find((s) => s.id === 'gold')?.value).toBe(10);
  });

  it('reads the Item Instance’s owner as owner, and none while it lies at a location', async () => {
    const lamp = item('i-lamp', 'Lamp', [['gained', 'stats.Gold.value += owner.name === "Keeper" ? 5 : owner.name === "" ? 1 : 100;']]);
    const held = await runItemScripts(
      turnOf([lamp], [instance('c-1', 'i-lamp', { kind: 'entity', id: 'e-keeper' })]),
      [event('gained', 'i-lamp', 'c-1', { kind: 'entity', id: 'e-keeper' })], { items: [lamp], apply: applyWith([lamp]), itemNameOf: (i) => i.name },
    );
    expect(held.result?.stats.find((s) => s.id === 'gold')?.value).toBe(5);
    const lying = await runItemScripts(
      turnOf([lamp], [instance('c-1', 'i-lamp', { kind: 'location', id: 'loc-vault' })]),
      [event('gained', 'i-lamp', 'c-1', { kind: 'location', id: 'loc-vault' })], { items: [lamp], apply: applyWith([lamp]), itemNameOf: (i) => i.name },
    );
    expect(lying.result?.stats.find((s) => s.id === 'gold')?.value).toBe(1);
  });

  it('removes a Bound Item Instance, since Bound stops the panel only', async () => {
    const curse = { ...item('i-curse', 'Curse', [['gained', 'instance.lose();']]), bound: true };
    const out = await runItemScripts(
      turnOf([curse], [instance('c-1', 'i-curse', { kind: 'you' })]),
      [event('gained', 'i-curse', 'c-1', { kind: 'you' })], { items: [curse], apply: applyWith([curse]), itemNameOf: (i) => i.name },
    );
    expect(out.instances).toEqual([]);
    expect(out.diagnostics).toEqual([]);
  });

  it('reads an instance’s State and sets it through the validator', async () => {
    const lantern = item('i-lantern', 'Lantern', [['gained', `
      const lamp = self.instances[0];
      if (lamp.state !== 'unlit') throw new Error('state ' + lamp.state);
      lamp.setState('lit');
    `]]);
    const start = [{ ...instance('c-0', 'i-lantern', { kind: 'you' }), state: { state: 'unlit' } }];
    const out = await runItemScripts(turnOf([lantern], start), [event('gained', 'i-lantern', 'c-0', { kind: 'you' })], { items: [lantern], apply: applyWith([lantern]), itemNameOf: (i) => i.name });
    expect(out.diagnostics).toEqual([]);
    expect(out.instances.map((c) => c.state)).toEqual([{ state: 'lit' }]);
  });

  it('gives an item script both faces and the flag, and its reveal() identifies the instance (Q19)', async () => {
    const ring = {
      ...item('i-ring', 'Ring of Curses', [['gained', `
        if (self.unidentifiedName !== 'Plain Ring' || instance.unidentified !== true) throw new Error('faces');
        instance.reveal();
      `]]), unidentifiedName: 'Plain Ring',
    };
    const start = [{ ...instance('c-1', 'i-ring', { kind: 'you' }), state: { unidentified: true as const } }];
    const out = await runItemScripts(turnOf([ring], start), [event('gained', 'i-ring', 'c-1', { kind: 'you' })], { items: [ring], apply: applyWith([ring]), itemNameOf: (i) => i.name });
    expect(out.diagnostics).toEqual([]);
    expect(out.instances).toEqual([instance('c-1', 'i-ring', { kind: 'you' })]);
  });

  it('names an unidentified instance’s item by its unidentified face in a run’s lines (Q17)', async () => {
    const ring = { ...item('i-ring', 'Ring of Curses', [['gained', 'self.give(persona);']]), unidentifiedName: 'Plain Ring' };
    const start = [{ ...instance('c-1', 'i-ring', { kind: 'you' }), state: { unidentified: true as const } }];
    const out = await runItemScripts(turnOf([ring], start), [event('gained', 'i-ring', 'c-1', { kind: 'you' })], { items: [ring], apply: applyWith([ring]), itemNameOf: (i) => i.name }, { depth: ITEM_EVENT_DEPTH + 1 });
    expect(out.diagnostics).toEqual(['Item scripts nested past 3 levels; When Gained of Plain Ring did not run']);
  });

  describe('item event order', () => {
    // Each script appends its digit to Tally, so Tally reads the order the scripts ran in.
    const tally: PlayerStat = { ...gold, id: 'tally', name: 'Tally', max: 1000, baseMax: 1000 };
    const charm = (orders: (number | undefined)[]): Item => {
      const base = item('i-charm', 'Charm', [1, 2, 3].map((digit): [ItemScriptTiming, string] => ['gained', `stats.Tally.value = stats.Tally.value * 10 + ${digit};`]));
      return { ...base, scripts: base.scripts!.map((s, i) => (orders[i] === undefined ? s : { ...s, order: orders[i] })) };
    };
    const tallyAfter = async (orders: (number | undefined)[], over: Partial<FlatStatCodeTurn> = {}) => {
      const charmItem = charm(orders);
      const out = await runItemScripts(
        turnOf([charmItem], [instance('c-1', 'i-charm', { kind: 'you' })], { stats: [tally], previous: [tally], ...over }),
        [event('gained', 'i-charm', 'c-1', { kind: 'you' })], { items: [charmItem], apply: applyWith([charmItem]), itemNameOf: (i) => i.name },
      );
      return out.result?.stats.find((s) => s.id === 'tally')?.value;
    };
    // The game passes the Turn view's row keys; an item's scripts have no row there.
    const inGame = { rowOrder: ['world|weather'] };

    it('runs one item’s scripts at one event in their order', async () => {
      expect(await tallyAfter([2, 0, 1])).toBe(231);
      expect(await tallyAfter([2, 0, 1], inGame)).toBe(231);
    });

    it('runs scripts with no order after the ordered ones, in stored order', async () => {
      expect(await tallyAfter([undefined, 0, undefined], inGame)).toBe(213);
    });

    it('runs an item with no order in stored order', async () => {
      expect(await tallyAfter([undefined, undefined, undefined], inGame)).toBe(123);
      expect(await tallyAfter([undefined, undefined, undefined])).toBe(123);
    });
  });

  it('runs nothing and keeps the instances when the item has no script for the timing', async () => {
    const plain = item('i-plain', 'Plain', []);
    const start = [instance('c-1', 'i-plain', { kind: 'you' })];
    const out = await runItemScripts(turnOf([plain], start), [event('gained', 'i-plain', 'c-1', { kind: 'you' })], { items: [plain], apply: applyWith([plain]), itemNameOf: (i) => i.name });
    expect(out).toEqual({ result: null, instances: start, diagnostics: [], calls: [], offByBody: [] });
  });
});
