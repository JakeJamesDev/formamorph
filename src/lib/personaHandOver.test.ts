import { describe, expect, it } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { heldWants, settleInventory } from '@/lib/inventory';
import { inPlayOwners } from './ownedTraitsInPlay';
import { traitGateInput, type TraitRuntimeState } from './traitRuntime';
import {
  fallbackSeededOwners, handOverPersona, openingSeededOwners, type PersonaHandOverState, type PersonaHandOverWorld,
} from './personaHandOver';
import type { Entity, Item, ItemInstance, ItemModifierRow, PersonaRef, Placement, PlayerStat, Trait } from '@/types';

const statRow = (statId: string): ItemModifierRow => ({ id: `r-${statId}`, kind: 'stat', statId, facet: 'value', when: 'owned', amount: 1 });
const item = (id: string, over: Partial<Item> = {}): Item => ({ id, name: id, modifiers: [], equipRequires: [], ...over });
const sword = item('sword', { stackable: false, slotRule: { mode: 'either', slotIds: ['main'] } });
const tailRing = item('tailRing', { stackable: false, slotRule: { mode: 'either', slotIds: ['tail'] } });
const coin = item('coin');
const amulet = item('amulet', { stackable: false, modifiers: [statRow('might')] });
const charm = item('charm', { stackable: false, modifiers: [statRow('might')] });

const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [], isDefault: true };
const shy: Trait = { id: 'shy', name: 'Shy', modifiers: [] };
const ash = { id: 'ash', name: 'Ash', persona: true } as Entity;
const bram = { id: 'bram', name: 'Bram', persona: true } as Entity;
const pia = { id: 'pia', name: 'Pia', persona: true, personaOnly: true, traits: [brave, shy] } as Entity;
const self = { id: 'self', name: 'Self', customPersona: true, body: { kind: 'body', id: 'serpent' } } as Entity;
const entities = [ash, bram, pia, self];

const atWorld = (id: string): PersonaRef => ({ source: 'world', entityId: id });
const library: PersonaRef = { source: 'library', entityId: 'lib' };
const none: PersonaRef = { source: 'none' };
const you = { kind: 'you' } as const;
const on = (id: string) => ({ kind: 'entity', id }) as const;
const held = (id: string, itemId: string, where: ItemInstance['where'], over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where, quantity: 1, visibility: 'visible', ...over });

const placements: Placement[] = [
  { id: 'p-coin', where: on('pia'), quantity: 3, source: { kind: 'item', itemId: 'coin' } },
  { id: 'p-sword', where: on('pia'), quantity: 1, equipped: true, source: { kind: 'item', itemId: 'sword' } },
  { id: 'p-self', where: on('self'), quantity: 1, source: { kind: 'item', itemId: 'coin' } },
];
const noTraits: TraitRuntimeState = { stats: [], traits: [], disabledTraitIds: [], appliedValues: {} };

/** The authored world under `to`, its gates read as play reads them. */
const worldUnder = (to: PersonaRef): PersonaHandOverWorld => ({
  items: [sword, tailRing, coin, amulet, charm], entities, placements, locations: [],
  slots: [{ id: 'main', name: 'Main Hand' }, { id: 'tail', name: 'Tail' }],
  bodies: [
    bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'main' }] }),
    bodyFixture({ id: 'serpent', name: 'Serpent', entries: [{ slotId: 'tail' }] }),
  ],
  gates: traitGateInput(noTraits, { traits: [], groups: [], entities, persona: to, ...inPlayOwners({ traits: [], traitGroups: [], entities }, to) }),
});
const ids = () => { let n = 0; return () => `new${n++}`; };
const switchTo = (state: PersonaHandOverState, from: PersonaRef, to: PersonaRef, newId = ids()) =>
  handOverPersona(state, from, to, worldUnder(to), newId);
const startUnder = (persona: PersonaRef, instances: ItemInstance[] = []): PersonaHandOverState =>
  ({ instances, ownedTraits: {}, seededOwnerIds: openingSeededOwners(entities, persona) });
const whereOf = (instances: readonly ItemInstance[]) => Object.fromEntries(instances.map((c) => [c.id, c.where]));

describe('handOverPersona: the swap', () => {
  it('moves the player slot to the outgoing entity and the incoming entity\'s items to the player, and back', () => {
    const start = startUnder(atWorld('ash'), [held('s', 'sword', you), held('c', 'coin', you, { quantity: 2 }), held('ch', 'charm', on('bram'))]);
    const toBram = switchTo(start, atWorld('ash'), atWorld('bram'));
    expect(whereOf(toBram.instances)).toEqual({ s: on('ash'), c: on('ash'), ch: you });
    const back = switchTo(toBram, atWorld('bram'), atWorld('ash'));
    expect(whereOf(back.instances)).toEqual({ s: you, c: you, ch: on('bram') });
  });

  it('keeps the player slot when the outgoing entity stays played, and hands over only the newly played one', () => {
    // None plays the Custom Persona entity, which a library persona still plays.
    const start = startUnder(none, [held('s', 'sword', you), held('l', 'coin', on('lib'))]);
    expect(whereOf(switchTo(start, none, library).instances)).toEqual({ s: you, l: you });
  });

  it('keeps the player slot with the player when there is no outgoing entity', () => {
    const noSelf = entities.filter((e) => e !== self);
    const world = { ...worldUnder(atWorld('ash')), entities: noSelf };
    const start = { ...startUnder(none, [held('c', 'coin', you, { quantity: 2 }), held('b', 'coin', on('ash'), { quantity: 3 })]), seededOwnerIds: ['ash'] };
    const result = handOverPersona(start, none, atWorld('ash'), world, ids());
    // The two carried coin stacks merge in the player slot.
    expect(result.instances).toEqual([held('c', 'coin', you, { quantity: 5 })]);
    const unknown = { ...start, instances: [start.instances[0], { ...start.instances[1], state: { unidentified: true as const } }] };
    expect(handOverPersona(unknown, none, atWorld('ash'), world, ids()).instances.map((c) => [c.id, c.quantity])).toEqual([['c', 2], ['b', 3]]);
  });

  it('applies item stat effects only from where the items are held after the switch', () => {
    const stats = { ash: [{ id: 'might', name: 'Might', value: 1, min: 0, max: 10 } as PlayerStat], bram: [{ id: 'might', name: 'Might', value: 1, min: 0, max: 10 } as PlayerStat] };
    const start = startUnder(atWorld('ash'), [held('am', 'amulet', you), held('ch', 'charm', on('bram'))]);
    const result = switchTo(start, atWorld('ash'), atWorld('bram'));
    const wants = heldWants(result.instances, { items: [amulet, charm], persona: atWorld('bram'), entities }, stats).held;
    expect(wants.map((w) => [w.source.itemId, w.holderId]).sort()).toEqual([['amulet', 'ash'], ['charm', 'bram']]);
  });
});

/** The hand-over, then the inventory settle play runs after it under `to`. */
const switchAndSettle = (state: PersonaHandOverState, from: PersonaRef, to: PersonaRef) => {
  const world = worldUnder(to);
  const { instances } = switchTo(state, from, to);
  const items = world.items ?? [];
  return settleInventory({ instances, traits: noTraits, ledger: undefined }, {
    items, persona: to, entities, traits: { traits: [], groups: [], entities, persona: to, items },
    bodies: { bodies: world.bodies, slots: world.slots, entities },
  });
};

describe('handOverPersona: equipped state', () => {
  it('keeps an item equipped where the new holder\'s Body has the slot', () => {
    const start = startUnder(atWorld('ash'), [held('s', 'sword', you, { equipped: { slotId: 'main', order: 1 } })]);
    const { instances, offByBody } = switchAndSettle(start, atWorld('ash'), atWorld('bram'));
    expect(instances[0]).toMatchObject({ where: on('ash'), equipped: { slotId: 'main', order: 1 } });
    expect(offByBody).toEqual([]);
  });

  it('unequips an item the outgoing entity\'s Body has no slot for, into its inventory', () => {
    // Under a library persona the player wears the Custom Persona entity's Serpent; the library entity takes the default.
    const start = startUnder(library, [held('t', 'tailRing', you, { equipped: { slotId: 'tail', order: 1 } })]);
    const { instances, events } = switchAndSettle(start, library, atWorld('ash'));
    expect(instances).toEqual([held('t', 'tailRing', on('lib'))]);
    expect(events.map((e) => [e.timing, e.instanceId])).toEqual([['unequipped', 't']]);
  });

  it('unequips an incoming item the player\'s new Body has no slot for, into the inventory', () => {
    const start = startUnder(atWorld('ash'), [held('s', 'sword', on('lib'), { equipped: { slotId: 'main', order: 1 } })]);
    // The Custom Persona entity also plays for the first time here, so its starting coin joins.
    expect(switchAndSettle(start, atWorld('ash'), library).instances.find((c) => c.id === 's')).toEqual(held('s', 'sword', you));
  });
});

describe('handOverPersona: a first-played owner\'s start', () => {
  it('seeds a persona-only entity\'s starting items the first time it is played, and never again', () => {
    const newId = ids();
    const first = switchTo(startUnder(atWorld('ash')), atWorld('ash'), atWorld('pia'), newId);
    expect(first.instances).toEqual([
      held('new0', 'coin', you, { quantity: 3 }), held('new1', 'sword', you, { equipped: { slotId: 'main', order: 1 } }),
    ]);
    expect(first.seededOwnerIds).toContain('pia');
    const away = switchTo(first, atWorld('pia'), atWorld('ash'), newId);
    expect(away.instances.every((c) => c.where.kind === 'entity' && c.where.id === 'pia')).toBe(true);
    const again = switchTo(away, atWorld('ash'), atWorld('pia'), newId);
    expect(again.instances.map((c) => [c.id, c.quantity, c.where.kind])).toEqual([['new0', 3, 'you'], ['new1', 1, 'you']]);
  });

  it('seeds the Custom Persona entity\'s starting items the first time it is played', () => {
    const result = switchTo(startUnder(atWorld('ash')), atWorld('ash'), none);
    expect(result.instances).toEqual([held('new0', 'coin', you)]);
  });

  it('gives an owner absent at the start its default picks once, and keeps its picks on a switch back', () => {
    const first = switchTo(startUnder(atWorld('ash')), atWorld('ash'), atWorld('pia'));
    expect(first.ownedTraits.pia).toEqual({ chosen: ['brave'] });
    const changed = { ...first, ownedTraits: { pia: { chosen: ['shy'] } } };
    const back = switchTo(switchTo(changed, atWorld('pia'), atWorld('ash')), atWorld('ash'), atWorld('pia'));
    expect(back.ownedTraits.pia).toEqual({ chosen: ['shy'] });
  });

  it('gives no picks to an owner present at the start', () => {
    const withBrave = entities.map((e) => (e === bram ? { ...bram, traits: [brave] } : e));
    const world = { ...worldUnder(atWorld('bram')), entities: withBrave };
    const start = { instances: [], ownedTraits: {}, seededOwnerIds: openingSeededOwners(withBrave, atWorld('ash')) };
    expect(handOverPersona(start, atWorld('ash'), atWorld('bram'), world, ids()).ownedTraits).toEqual({});
  });
});

describe('seeded owners', () => {
  it('counts every played and cast owner at the start, and no unpicked persona-only entity', () => {
    expect(openingSeededOwners(entities, atWorld('ash')).sort()).toEqual(['ash', 'bram']);
    expect(openingSeededOwners(entities, none).sort()).toEqual(['ash', 'bram', 'self']);
  });

  it('seeds from a save without the record: a persona-only entity once, and never the persona played on load', () => {
    // Played Pia before the record existed: on load she is the persona, so her start is already given.
    const loaded = { instances: [held('c', 'coin', you, { quantity: 3 })], ownedTraits: { pia: { chosen: [] } } };
    const asPia = { ...loaded, seededOwnerIds: fallbackSeededOwners(entities, atWorld('pia'), loaded.ownedTraits) };
    const back = switchTo(switchTo(asPia, atWorld('pia'), atWorld('ash')), atWorld('ash'), atWorld('pia'));
    expect(back.instances).toEqual([held('c', 'coin', you, { quantity: 3 })]);
    expect(back.ownedTraits.pia).toEqual({ chosen: [] });
    // Never played: the first switch to her seeds her start.
    const asAsh = { instances: [], ownedTraits: {}, seededOwnerIds: fallbackSeededOwners(entities, atWorld('ash'), {}) };
    const first = switchTo(asAsh, atWorld('ash'), atWorld('pia'));
    expect(first.instances.map((c) => [c.item.kind === 'item' && c.item.itemId, c.quantity])).toEqual([['coin', 3], ['sword', 1]]);
    expect(first.ownedTraits.pia).toEqual({ chosen: ['brave'] });
  });

  it('reads a save without the record as the persona on load and the saved picks', () => {
    expect(fallbackSeededOwners(entities, atWorld('ash'), {}).sort()).toEqual(['ash', 'bram']);
    expect(fallbackSeededOwners(entities, atWorld('bram'), { pia: { chosen: [] } }).sort()).toEqual(['ash', 'bram', 'pia']);
  });
});
