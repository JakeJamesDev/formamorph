/** The starting-items world: a lantern placed on the player and on the Ferryman, and a hidden oar at the harbor. */
import { harborWorld } from '@/test/harborWorld';
import type { Entity, Item, Placement, World } from '@/types';

export const lantern: Item = { id: 'lantern', name: 'Lantern', modifiers: [], equipRequires: [] };
const oar: Item = { id: 'oar', name: 'Oar', stackable: false, modifiers: [], equipRequires: [] };
// eslint-disable-next-line formamorph/no-raw-entity-places -- an authored fixture, written as a world file holds it
const ferryman: Entity = { id: 'ferryman', name: 'Ferryman', persona: true, locations: ['harbor'] };
export const placements: Placement[] = [
  { id: 'p-you', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'lantern' } },
  { id: 'p-ferry', where: { kind: 'entity', id: 'ferryman' }, quantity: 2, source: { kind: 'item', itemId: 'lantern' } },
  { id: 'p-dock', where: { kind: 'location', id: 'harbor' }, quantity: 1, hidden: true, source: { kind: 'item', itemId: 'oar' } },
];

export const worldWith = (over: Partial<World> = {}): World =>
  ({ ...harborWorld({ entities: [ferryman] }), items: [lantern, oar], ...over });
