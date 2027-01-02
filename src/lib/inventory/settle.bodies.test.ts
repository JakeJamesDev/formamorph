import { describe, expect, it } from 'vitest';
import { scriptCalls } from '@/lib/inventory/scriptCalls';
import { bodyFixture } from '@/test/bodyFixture';
import { applyInventoryOps, settleInventory, type InventoryOp, type InventorySettleWorld } from '.';
import { bodyPicksInPlay } from './settle';
import { bodyReadingOf } from '@/lib/bodies';
import { settleModifiers } from '@/lib/modifierSettle';
import { seedStatBases, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { Body, BodyPick, BodyRuntime, Effect, Item, ItemTiming, ItemInstance, ItemInstanceWhere, ItemEffectLedger, ModifierLedger, PersonaRef, PlayerStat, RuntimeItem, Slot, Trait } from '@/types';

const stat = (id: string, value: number): PlayerStat => ({ id, name: 'Strength', value, min: 0, max: 20 } as PlayerStat);
const item = (id: string, name: string, over: Partial<Item> = {}): Item =>
  ({ id, name, stackable: false, modifiers: [], equipRequires: [], ...over });
/** A trait; `body` becomes its Body row. */
const trait = (id: string, { body, ...over }: Partial<Trait> & { body?: { pick?: BodyPick } } = {}): Trait =>
  ({ id, name: id, modifiers: body ? [{ id: `${id}:body`, kind: 'body', ...body }] : [], playerToggle: true, ...over });
const sets = (id: string): { pick: BodyPick } => ({ pick: { kind: 'body', id } });

const slots: Slot[] = [
  { id: 'hand', name: 'Hand' }, { id: 'head', name: 'Head' }, { id: 'collar', name: 'Collar' }, { id: 'main', name: 'Main Hand' }, { id: 'off', name: 'Off Hand' },
];
const bodies: Body[] = [
  bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand', capacity: 2 }, { slotId: 'head' }] }),
  bodyFixture({ id: 'wolf', name: 'Wolf', entries: [{ slotId: 'collar' }] }),
  bodyFixture({ id: 'cat', name: 'Cat', entries: [{ slotId: 'head' }] }),
  bodyFixture({ id: 'tiny', name: 'Tiny', entries: [{ slotId: 'hand' }, { slotId: 'head' }] }),
  bodyFixture({ id: 'knight', name: 'Knight', entries: [{ slotId: 'main' }, { slotId: 'off' }] }),
  bodyFixture({ id: 'maimed', name: 'Maimed', entries: [{ slotId: 'main' }] }),
  bodyFixture({ id: 'gripless', name: 'Gripless', entries: [{ slotId: 'off' }] }),
];
const sword = item('sword', 'Sword', { slotRule: { mode: 'either', slotIds: ['hand'] }, modifiers: [{ id: 'e1', kind: 'stat', statId: 'strength', facet: 'value', when: 'equipped', amount: 3 }] });
const dagger = item('dagger', 'Dagger', { slotRule: { mode: 'either', slotIds: ['hand'] } });
const helm = item('helm', 'Helm', { slotRule: { mode: 'either', slotIds: ['head'] } });
const greatsword = item('greatsword', 'Greatsword', { slotRule: { mode: 'all', slotIds: ['main', 'off'] } });
const knife = item('knife', 'Knife', { slotRule: { mode: 'either', slotIds: ['main', 'off'] } });
const items = [sword, dagger, helm, greatsword, knife];

const rexTraits = [
  trait('wolfForm', { body: sets('wolf') }), trait('catCurse', { body: sets('cat') }), trait('shrink', { body: sets('tiny') }),
  trait('ghost', { body: { pick: { kind: 'none' } } }), trait('blank', { body: {} }),
  trait('elfEars', { morphPins: [{ name: 'Ear Shape', value: 1 }] }),
  trait('drowSkin', { colorPins: [{ channel: 'skin', color: '#606070' }] }),
];
// Hidden acts as Automatic: on exactly while the moon is full.
const moonlit = trait('moonlit', {
  body: sets('wolf'), mode: 'hidden', requires: [{ all: [{ kind: 'stat', id: 'moon', operator: '>=', value: 10, unit: 'raw' }] }],
});
const wolfSkin = trait('wolfSkin', { body: sets('wolf') });
const catSkin = trait('catSkin', { body: sets('cat') });
const worldTraits = [moonlit, wolfSkin, catSkin];
const sirTraits = [trait('maim', { body: sets('maimed') }), trait('losesGrip', { body: sets('gripless') })];
const heroRef: PersonaRef = { source: 'world', entityId: 'hero' };
const otherRef: PersonaRef = { source: 'world', entityId: 'other' };
const entities = [
  { id: 'hero', name: 'Hero', persona: true }, { id: 'other', name: 'Other', persona: true, body: sets('cat').pick },
  { id: 'rex', name: 'Rex' }, { id: 'sir', name: 'Sir', body: sets('knight').pick },
];

const traitWorld = (persona: PersonaRef = heroRef): TraitWorld => ({
  traits: worldTraits, groups: [], entities, persona, items,
  global: { traits: worldTraits, groups: [] },
  owners: [
    { id: 'rex', name: 'Rex', traits: rexTraits, groups: [] }, { id: 'hero', name: 'Hero', traits: [], groups: [] },
    { id: 'other', name: 'Other', traits: [], groups: [] }, { id: 'sir', name: 'Sir', traits: sirTraits, groups: [] },
  ],
});
const settleWorld = (persona: PersonaRef = heroRef, previousPersona?: PersonaRef): InventorySettleWorld => ({
  items, traits: traitWorld(persona), entities, persona, bodies: { bodies, slots, entities },
  ...(previousPersona && { previousPersona }),
});

interface Play { instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers?: ModifierLedger; bodies: BodyRuntime }
type Settled = Play & ReturnType<typeof settleInventory>;

const rex = { kind: 'entity', id: 'rex' } as const;
const you = { kind: 'you' } as const;

/** Rex and the hero at Strength 5, nothing on. */
const start = (): Play => ({
  instances: [],
  traits: {
    stats: seedStatBases([stat('moon', 0)]), traits: [], disabledTraitIds: [], appliedValues: {},
    entityStats: { hero: seedStatBases([stat('strength', 5)]), rex: seedStatBases([stat('strength', 5)]) },
    ownedTraits: { rex: { chosen: [] } },
  },
  ledger: undefined, bodies: {},
});

const settle = (play: Play, world = settleWorld()): Settled => {
  const settled = settleInventory({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, bodies: play.bodies }, world);
  return { ...settled, ledger: settled.ledger };
};

/** Gains and equips `itemIds` on `to` in order, then settles. */
function wear(play: Play, to: ItemInstanceWhere, ...itemIds: string[]): Settled {
  let instances = play.instances;
  let n = instances.length;
  for (const itemId of itemIds) {
    const gained = applyInventoryOps(instances, [{ kind: 'gain', itemId, quantity: 1, to }], {
      world: { items, slots, bodies, entities }, source: 'script', newId: () => `c${n++}`, runtimeItems: [], persona: heroRef,
    }).instances;
    const instance = gained.find((c) => !instances.some((o) => o.id === c.id))!;
    const equip: InventoryOp = { kind: 'equip', instanceId: instance.id };
    const equipped = applyInventoryOps(gained, [equip], { world: { items, slots, bodies, entities }, source: 'script', newId: () => `c${n++}`, runtimeItems: [], persona: heroRef });
    expect(equipped.diagnostics).toEqual([]);
    instances = equipped.instances;
  }
  return settle({ ...play, instances });
}

/** Rex's chosen traits set to `ids`, as a switch leaves them, then settled. */
const rexOn = (play: Play, ids: string[]): Settled =>
  settle({ ...play, traits: { ...play.traits, ownedTraits: { rex: { chosen: ids } } } });

const worn = (play: Play, where: ItemInstanceWhere) => play.instances
  .filter((c) => c.equipped && JSON.stringify(c.where) === JSON.stringify(where))
  .map((c) => (c.item.kind === 'item' ? c.item.itemId : '')).sort();
const strength = (play: Play, owner: string) => play.traits.entityStats![owner].find((s) => s.id === 'strength')!.value;

describe("a script chain's Body line", () => {
  const landing = (instances: readonly ItemInstance[], body: string, chainOff: readonly ItemInstance[]) => settleInventory(
    { instances, traits: start().traits, ledger: undefined, bodies: {}, baseWrites: { '': { kind: 'body', id: body } }, chainOff }, settleWorld(),
  );

  it('names what the chain took off, once, and fires nothing for it', () => {
    const [on] = wear(start(), you, 'helm').instances;
    const { equipped: _on, ...off } = on;
    const landed = landing([off], 'wolf', [on, on]);
    expect(landed.bodyLog).toEqual(['Body: Wolf. Unequipped Helm']);
    expect(landed.events).toEqual([]);
    expect(landed.bodyUnequipped).toBe(0);
  });

  it('names the item under its owner when the Body ends unchanged', () => {
    const { instances } = wear(start(), rex, 'sword');
    const off = instances.map(({ equipped: _on, ...instance }) => instance);
    const landed = landing(off, 'humanoid', instances);
    expect(landed.bodyLog).toEqual(["Rex's Body: Humanoid. Unequipped Sword"]);
  });

  it('leaves out an instance the chain equipped again', () => {
    const { instances } = wear(start(), you, 'helm');
    const landed = landing(instances, 'cat', instances);
    expect(worn({ ...start(), instances: landed.instances }, you)).toEqual(['helm']);
    expect(landed.bodyLog).toEqual(['Body: Cat']);
  });
});

describe('trait Body rows', () => {
  it("changes an entity's Body, unequips what it lacks, reverses the effects exactly and fires When Unequipped", () => {
    const armed = wear(start(), rex, 'sword', 'helm');
    expect(strength(armed, 'rex')).toBe(8);
    const wolf = rexOn(armed, ['wolfForm']);
    expect(worn(wolf, rex)).toEqual([]);
    expect(strength(wolf, 'rex')).toBe(5);
    expect(wolf.bodyLog).toEqual(["Rex's Body: Wolf. Unequipped Sword, Helm"]);
    expect(wolf.events.map((e) => [e.timing, e.itemId])).toEqual([['unequipped', 'sword'], ['unequipped', 'helm']]);
    expect(wolf.bodyUnequipped).toBe(2);
    expect(wolf.instances.every((c) => c.where.kind === 'entity')).toBe(true);
  });

  it("unequips a runtime item whose Slot Rule the new Body lacks, and keeps one it still fits", () => {
    const cap: RuntimeItem = { id: 'rt-cap', name: 'Felt Cap', slotRule: { mode: 'either', slotIds: ['head'] } };
    const glove: RuntimeItem = { id: 'rt-glove', name: 'Work Glove', slotRule: { mode: 'either', slotIds: ['hand'] } };
    const on = (id: string, runtimeItemId: string, slotId: string, order: number): ItemInstance =>
      ({ id, item: { kind: 'runtime', runtimeItemId }, where: rex, quantity: 1, visibility: 'visible', equipped: { slotId, order } });
    const play: Play = { ...start(), instances: [on('c', 'rt-cap', 'head', 1), on('g', 'rt-glove', 'hand', 2)] };
    const cat = settleInventory({ ...play, traits: { ...play.traits, ownedTraits: { rex: { chosen: ['catCurse'] } } }, runtimeItems: [cap, glove] }, settleWorld());
    expect(cat.instances.filter((c) => c.equipped).map((c) => c.id)).toEqual(['c']);
    expect(cat.bodyLog).toEqual(["Rex's Body: Cat. Unequipped Work Glove"]);
    expect(cat.bodyUnequipped).toBe(1);
  });

  it('changes the played Persona through a global trait, a Hidden one included', () => {
    const armed = wear(start(), you, 'helm');
    expect(worn(armed, you)).toEqual(['helm']);
    const full = { ...armed, traits: { ...armed.traits, stats: seedStatBases([stat('moon', 10)]) } };
    const wolf = settle(full);
    expect(wolf.traits.traits.map((t) => t.id)).toEqual(['moonlit']);
    expect(worn(wolf, you)).toEqual([]);
    expect(wolf.bodyLog).toEqual(['Body: Wolf. Unequipped Helm']);
  });

  it('lets the latest switch-on win, and unwinds in order back to the authored Body', () => {
    const cat = rexOn(start(), ['catCurse']);
    expect(cat.bodyLog).toEqual(["Rex's Body: Cat"]);
    const wolf = rexOn(cat, ['catCurse', 'wolfForm']);
    expect(wolf.bodyLog).toEqual(["Rex's Body: Wolf"]);
    expect(wolf.bodies.sourcesOn).toEqual([{ kind: 'trait', ownerId: 'rex', traitId: 'catCurse' }, { kind: 'trait', ownerId: 'rex', traitId: 'wolfForm' }]);
    const back = rexOn(wolf, ['catCurse']);
    expect(back.bodyLog).toEqual(["Rex's Body: Cat"]);
    const cured = rexOn(back, []);
    expect(cured.bodyLog).toEqual(["Rex's Body: Humanoid"]);
    expect(cured.bodies.sourcesOn).toBeUndefined();
  });

  it('breaks a same-commit tie by trait tree order: the later trait wins', () => {
    expect(rexOn(start(), ['catCurse', 'wolfForm']).bodyLog).toEqual(["Rex's Body: Cat"]);
    // Acquired Cat first, Wolf second, in one commit: the tree still puts Cat last.
    const both = settle({ ...start(), traits: { ...start().traits, traits: [catSkin, wolfSkin] } });
    expect(both.bodyLog).toEqual(['Body: Cat']);
  });

  it('keeps the switch-on order through a save, so a load restores the same Body', () => {
    // Switched on Cat, then Wolf: tree order alone would pick Cat.
    const wolf = rexOn(rexOn(start(), ['catCurse']), ['catCurse', 'wolfForm']);
    expect(wolf.bodyLog).toEqual(["Rex's Body: Wolf"]);
    const saved: BodyRuntime = JSON.parse(JSON.stringify(wolf.bodies));
    const loaded = settle({ ...wolf, bodies: saved });
    expect(loaded.bodyLog).toEqual([]);
    expect(loaded.bodies).toEqual(saved);
    const ending = rexOn({ ...wolf, bodies: saved }, ['catCurse']);
    expect(ending.bodyLog).toEqual(["Rex's Body: Cat"]);
  });

  it('keeps a trait with only slider pins in the switch-on order, and leaves Body picks alone', () => {
    const cat = rexOn(start(), ['catCurse']);
    const eared = rexOn(cat, ['catCurse', 'elfEars']);
    expect(eared.bodies.sourcesOn).toEqual([{ kind: 'trait', ownerId: 'rex', traitId: 'catCurse' }, { kind: 'trait', ownerId: 'rex', traitId: 'elfEars' }]);
    expect(eared.bodyLog).toEqual([]);
    const cured = rexOn(eared, ['elfEars']);
    expect(cured.bodyLog).toEqual(["Rex's Body: Humanoid"]);
    expect(cured.bodies.sourcesOn).toEqual([{ kind: 'trait', ownerId: 'rex', traitId: 'elfEars' }]);
  });

  it('keeps a trait with only color pins in the switch-on order, and leaves Body picks alone', () => {
    const cat = rexOn(start(), ['catCurse']);
    const drow = rexOn(cat, ['catCurse', 'drowSkin']);
    expect(drow.bodies.sourcesOn).toEqual([{ kind: 'trait', ownerId: 'rex', traitId: 'catCurse' }, { kind: 'trait', ownerId: 'rex', traitId: 'drowSkin' }]);
    expect(drow.bodyLog).toEqual([]);
  });

  it('unequips the most recently equipped instance first when a capacity drops', () => {
    const armed = wear(start(), rex, 'sword', 'dagger');
    const tiny = rexOn(armed, ['shrink']);
    expect(worn(tiny, rex)).toEqual(['sword']);
    expect(tiny.bodyLog).toEqual(["Rex's Body: Tiny. Unequipped Dagger"]);
  });

  it('logs None for a None pick, and a blank row sets no Body', () => {
    const armed = wear(start(), rex, 'helm');
    const ghost = rexOn(armed, ['ghost']);
    expect(worn(ghost, rex)).toEqual([]);
    expect(ghost.bodyLog).toEqual(["Rex's Body: None. Unequipped Helm"]);
    const blank = rexOn(armed, ['blank']);
    expect(worn(blank, rex)).toEqual(['helm']);
    expect(blank.bodyLog).toEqual([]);
    expect(blank.bodies.sourcesOn).toBeUndefined();
  });

  it('settles a persona change onto the new persona\'s Body', () => {
    const armed = wear(start(), you, 'sword');
    const moved = settle(armed, settleWorld(otherRef, heroRef));
    expect(worn(moved, you)).toEqual([]);
    expect(moved.bodyLog).toEqual(['Body: Cat. Unequipped Sword']);
  });

  it('leaves Bodies alone without a Body world', () => {
    const armed = wear(start(), rex, 'helm');
    const settled = settleInventory(
      { instances: armed.instances, traits: { ...armed.traits, ownedTraits: { rex: { chosen: ['wolfForm'] } } }, ledger: armed.ledger },
      { ...settleWorld(), bodies: undefined },
    );
    expect(worn(settled, rex)).toEqual(['helm']);
    expect(settled.bodyLog).toEqual([]);
  });
});

describe('a script-written base Body', () => {
  const wolfBase = { rex: { kind: 'body', id: 'wolf' } } as const;
  const baseOn = (play: Play, baseWrites: NonNullable<Parameters<typeof settleInventory>[0]['baseWrites']>): Settled =>
    ({ ...play, ...settleInventory({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, bodies: play.bodies, baseWrites }, settleWorld()) }) as Settled;

  it('sets the base, unequips what it lacks, reverses the effects exactly and fires When Unequipped', () => {
    const armed = wear(start(), rex, 'sword', 'helm');
    const wolf = baseOn(armed, wolfBase);
    expect(worn(wolf, rex)).toEqual([]);
    expect(strength(wolf, 'rex')).toBe(5);
    expect(wolf.bodyLog).toEqual(["Rex's Body: Wolf. Unequipped Sword, Helm"]);
    expect(wolf.events.map((e) => e.timing)).toEqual(['unequipped', 'unequipped']);
    expect(wolf.bodies.base).toEqual(wolfBase);
  });

  it('writes nothing for a base that changes no Body in force', () => {
    const armed = wear(start(), rex, 'helm');
    const same = baseOn(armed, { rex: { kind: 'body', id: 'humanoid' } });
    expect(worn(same, rex)).toEqual(['helm']);
    expect(same.bodyLog).toEqual([]);
  });

  it('lets an active trait Body win over the base, and returns the base when the trait ends', () => {
    const forced = rexOn(start(), ['catCurse']);
    const armed = wear(forced, rex, 'helm');
    const under = baseOn(armed, wolfBase);
    expect(worn(under, rex)).toEqual(['helm']);
    expect(under.bodyLog).toEqual([]);
    const ended = rexOn(under, []);
    expect(ended.bodyLog).toEqual(["Rex's Body: Wolf. Unequipped Helm"]);
    expect(worn(ended, rex)).toEqual([]);
  });

  it('keeps the base through a save: a load settle changes nothing', () => {
    const wolf = baseOn(start(), wolfBase);
    const saved: BodyRuntime = JSON.parse(JSON.stringify(wolf.bodies));
    const loaded = settle({ ...wolf, bodies: saved });
    expect(loaded.bodyLog).toEqual([]);
    expect(loaded.bodies).toEqual(saved);
    expect(loaded.bodies.base).toEqual(wolfBase);
  });

  it('settles the played Persona through the empty owner key', () => {
    const armed = wear(start(), you, 'helm');
    const wolf = baseOn(armed, { '': { kind: 'body', id: 'wolf' } });
    expect(worn(wolf, you)).toEqual([]);
    expect(wolf.bodyLog).toEqual(['Body: Wolf. Unequipped Helm']);
  });
});

describe('the Slot Rule in the Body settle', () => {
  const sir = { kind: 'entity', id: 'sir' } as const;
  const sirOn = (play: Play, ids: string[]): Settled =>
    settle({ ...play, traits: { ...play.traits, ownedTraits: { sir: { chosen: ids } } } });

  it('takes a whole All of item off when the Body loses any of its slots, and fires When Unequipped', () => {
    const on = wear(start(), sir, 'greatsword');
    expect(worn(on, sir)).toEqual(['greatsword']);
    // The stored slot survives this Body: only the listed slot it lost takes the item off.
    const after = sirOn(on, ['maim']);
    expect(worn(after, sir)).toEqual([]);
    expect(after.events.map((e) => [e.timing, e.itemId])).toEqual([['unequipped', 'greatsword']]);
    expect(after.bodyLog).toEqual(["Sir's Body: Maimed. Unequipped Greatsword"]);
  });

  it('takes it off when the stored slot is the one lost, too', () => {
    const after = sirOn(wear(start(), sir, 'greatsword'), ['losesGrip']);
    expect(worn(after, sir)).toEqual([]);
  });

  it('keeps an Either of instance whose own slot stays, and takes off the one whose slot went', () => {
    const on = wear(start(), sir, 'knife', 'knife');
    expect(on.instances.map((c) => c.equipped?.slotId)).toEqual(['main', 'off']);
    const after = sirOn(on, ['maim']);
    expect(after.instances.map((c) => c.equipped?.slotId)).toEqual(['main', undefined]);
  });

  it('keeps an Either of instance in its slot across a save round trip', () => {
    const on = wear(start(), sir, 'knife', 'knife');
    const reloaded = settle({ ...on, instances: JSON.parse(JSON.stringify(on.instances)) as ItemInstance[] });
    expect(reloaded.instances.map((c) => c.equipped?.slotId)).toEqual(['main', 'off']);
    expect(reloaded.events).toEqual([]);
  });

  describe('after an author edits the rule', () => {
    const reruled = (rule: Item['slotRule']): InventorySettleWorld => {
      const edited = items.map((i) => (i.id === 'knife' || i.id === 'greatsword' ? { ...i, slotRule: rule } : i));
      return { ...settleWorld(), items: edited };
    };

    it('takes off an Either of instance whose stored slot the rule left (Q55)', () => {
      const on = wear(start(), sir, 'knife');
      const after = settle(on, reruled({ mode: 'either', slotIds: ['off'] }));
      expect(worn(after, sir)).toEqual([]);
      expect(after.events.map((e) => e.timing)).toEqual(['unequipped']);
    });

    it('takes off an instance whose item lost its rule', () => {
      const after = settle(wear(start(), sir, 'knife'), reruled(undefined));
      expect(worn(after, sir)).toEqual([]);
    });

    it('reads an All of instance from the rule, so it stays when its first slot leaves and the rest still fit', () => {
      const after = settle(wear(start(), sir, 'greatsword'), reruled({ mode: 'all', slotIds: ['off'] }));
      expect(worn(after, sir)).toEqual(['greatsword']);
    });

    it('keeps an All of instance when only the order changed', () => {
      const after = settle(wear(start(), sir, 'greatsword'), reruled({ mode: 'all', slotIds: ['off', 'main'] }));
      expect(worn(after, sir)).toEqual(['greatsword']);
      expect(after.events).toEqual([]);
    });
  });
});

describe('Body Modifiers from items and Effects', () => {
  const cat = sets('cat').pick;
  const bodyRow = (id: string, when: ItemTiming, pick: BodyPick, hours?: number) =>
    ({ id, when, kind: 'body' as const, pick, ...(hours !== undefined && { duration: { kind: 'time' as const, hours } }) });
  // A hood that holds the Cat Body while worn; a charm that holds it while owned.
  const catHood = item('catHood', 'Cat Hood', { slotRule: { mode: 'either', slotIds: ['head'] }, modifiers: [bodyRow('h1', 'equipped', cat)] });
  const catCharm = item('catCharm', 'Cat Charm', { modifiers: [bodyRow('m1', 'owned', cat)] });
  const catDraught = item('catDraught', 'Cat Draught', { modifiers: [bodyRow('d1', 'used', cat, 2)] });
  const wolfElixir = item('wolfElixir', 'Wolf Elixir', { modifiers: [bodyRow('w1', 'used', sets('wolf').pick)] });
  const shrinkHex: Effect = {
    id: 'shrinkHex', name: 'Shrink Hex', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [{ id: 'x1', kind: 'body', pick: sets('tiny').pick }],
  };
  const moreItems = [...items, catHood, catCharm, catDraught, wolfElixir];
  const world = (): InventorySettleWorld => ({ ...settleWorld(), items: moreItems, effects: [shrinkHex] });
  const gain = (play: Play, itemId: string, to: ItemInstanceWhere, equip = false): Settled => {
    const n = play.instances.length;
    const gained = applyInventoryOps(play.instances, [{ kind: 'gain', itemId, quantity: 1, to }], {
      world: { items: moreItems, slots, bodies, entities }, source: 'script', newId: () => `g${n}`, runtimeItems: [], persona: heroRef,
    }).instances;
    const instances = equip
      ? applyInventoryOps(gained, [{ kind: 'equip', instanceId: `g${n}` }], { world: { items: moreItems, slots, bodies, entities }, source: 'script', newId: () => `g${n}x`, runtimeItems: [], persona: heroRef }).instances
      : gained;
    return settleAt({ ...play, instances }, 0);
  };
  const settleAt = (play: Play, now: number, extra: Partial<Parameters<typeof settleInventory>[0]> = {}): Settled => {
    const settled = settleInventory({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, bodies: play.bodies, now, ...extra }, world());
    return { ...settled, ledger: settled.ledger };
  };
  const rexTraitsOn = (play: Play, ids: string[]): Settled => settleAt({ ...play, traits: { ...play.traits, ownedTraits: { rex: { chosen: ids } } } }, 0);
  const hexRex = (play: Play, now: number): Settled => settleAt(play, now, { calls: scriptCalls([], [{ kind: 'apply', effectId: 'shrinkHex', holder: rex }]) });
  /** The turn's expiry at `now`, then the settle that follows it, as a commit runs them. */
  const expireAt = (play: Play, now: number): Settled => {
    const expiry = settleModifiers({ ledger: play.modifiers, entityStats: play.traits.entityStats ?? {}, now, expire: true }, { effects: [shrinkHex], items: moreItems }, () => []);
    return settleAt({ ...play, modifiers: expiry.ledger, traits: { ...play.traits, entityStats: expiry.entityStats } }, now);
  };
  const use = (play: Play, itemId: string, where: ItemInstanceWhere, now: number): Settled =>
    settleAt(play, now, { itemUses: [{ itemId, where, hidden: false }] });

  it('sets the Body while an equipped row holds, unequips what the Body lacks, and restores the base when it comes off', () => {
    const armed = wear(start(), rex, 'sword');
    const hooded = gain(armed, 'catHood', rex, true);
    expect(hooded.bodyLog).toEqual(["Rex's Body: Cat. Unequipped Sword"]);
    expect(worn(hooded, rex)).toEqual(['catHood']);
    const off = settleAt({ ...hooded, instances: hooded.instances.map(({ equipped: _off, ...c }) => c) }, 0);
    expect(off.bodyLog).toEqual(["Rex's Body: Humanoid"]);
  });

  it('lets the most recent source win across traits and items, and falls back to the next most recent', () => {
    const wolf = rexTraitsOn(start(), ['wolfForm']);
    const charmed = gain(wolf, 'catCharm', rex);
    expect(charmed.bodyLog).toEqual(["Rex's Body: Cat"]);
    // The trait goes off under the newer charm: the charm still holds.
    const traitOff = rexTraitsOn(charmed, []);
    expect(traitOff.bodyLog).toEqual([]);
    // The charm leaves while the trait holds: the trait takes over again.
    const dropped = settleAt({ ...charmed, instances: [] }, 0);
    expect(dropped.bodyLog).toEqual(["Rex's Body: Wolf"]);
  });

  it('changes the Body while an Effect with a Body row holds and restores the prior Body when it ends; misfits unequip', () => {
    const armed = wear(start(), rex, 'sword', 'dagger');
    const cursed = hexRex(armed, 0);
    expect(cursed.bodyLog).toEqual(["Rex's Body: Tiny. Unequipped Dagger"]);
    expect(worn(cursed, rex)).toEqual(['sword']);
    const wolf = rexTraitsOn(cursed, ['wolfForm']);
    expect(wolf.bodyLog).toEqual(["Rex's Body: Wolf. Unequipped Sword"]);
    // The Hex ends under the newer trait: Wolf stays.
    expect(expireAt(wolf, 2).bodyLog).toEqual([]);
    // With no trait, its end restores the base Body.
    const plain = rexTraitsOn(cursed, []);
    expect(expireAt(plain, 2).bodyLog).toEqual(["Rex's Body: Humanoid"]);
  });

  it('makes an accepted re-application of a held Effect the most recent Body', () => {
    const wolf = rexTraitsOn(hexRex(start(), 0), ['wolfForm']);
    expect(wolf.bodyLog).toEqual(["Rex's Body: Wolf"]);
    const again = hexRex(wolf, 1);
    expect(again.bodyLog).toEqual(["Rex's Body: Tiny"]);
  });

  it('holds a timed After Use Body row for its hours, then restores the base', () => {
    const owned = gain(start(), 'catDraught', you);
    const drunk = use(owned, 'catDraught', you, 0);
    expect(drunk.bodyLog).toEqual(['Body: Cat']);
    expect(expireAt(drunk, 1).bodyLog).toEqual([]);
    expect(expireAt(drunk, 2).bodyLog).toEqual(['Body: Humanoid']);
  });

  it('writes no base Body from a used item’s equipped row', () => {
    const used = use(gain(start(), 'catHood', rex), 'catHood', rex, 0);
    expect(used.bodies.base?.rex).toBeUndefined();
    expect(used.bodyLog).toEqual([]);
  });

  it('writes the base Body for good from an Instant After Use row, under any Body Modifier in force', () => {
    const owned = gain(start(), 'wolfElixir', rex);
    const drunk = use(owned, 'wolfElixir', rex, 0);
    expect(drunk.bodyLog).toEqual(["Rex's Body: Wolf"]);
    expect(drunk.bodies.base).toEqual({ rex: sets('wolf').pick });
    const cursed = rexTraitsOn(drunk, ['catCurse']);
    expect(cursed.bodyLog).toEqual(["Rex's Body: Cat"]);
    // The trait ends: the written base holds, not the authored Humanoid.
    expect(rexTraitsOn(cursed, []).bodyLog).toEqual(["Rex's Body: Wolf"]);
  });

  it('writes the base Body for good from an Effect applied as Instant, keeping no copy', () => {
    const cursed = settleAt(start(), 0, { calls: scriptCalls([], [{ kind: 'apply', effectId: 'shrinkHex', holder: rex, duration: { kind: 'instant' } }]) });
    expect(cursed.bodyLog).toEqual(["Rex's Body: Tiny"]);
    expect(cursed.bodies.base).toEqual({ rex: sets('tiny').pick });
    expect(cursed.modifiers).toEqual({});
  });

  it('keeps an earlier Body through an Instant Effect that sets none', () => {
    const calls = scriptCalls([], [
      { kind: 'apply', effectId: 'shrinkHex', holder: rex, duration: { kind: 'instant' } },
      { kind: 'apply', effectId: 'sting', holder: rex, duration: { kind: 'instant' } },
    ]);
    const sting: Effect = { id: 'sting', name: 'Sting', description: '', duration: { kind: 'instant' }, modifiers: [] };
    const settled = settleInventory({ ...start(), bodies: {}, now: 0, calls }, { ...world(), effects: [shrinkHex, sting] });
    expect(settled.bodies.base).toEqual({ rex: sets('tiny').pick });
  });

  it('reads as locked to a script while an item holds the Body', () => {
    const charmed = gain(start(), 'catCharm', rex);
    const picks = bodyPicksInPlay(charmed.bodies, charmed.traits, world().traits, world());
    expect(bodyReadingOf({ bodies, entities, modifierPicks: picks }, rex, heroRef)).toEqual({ id: 'cat', locked: true });
    expect(bodyReadingOf({ bodies, entities }, rex, heroRef)).toEqual({ id: 'humanoid', locked: false });
  });
});
