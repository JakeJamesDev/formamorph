import type { DictionaryEntry, Entity, GameLocation } from '@/types';
import type { ChipScene } from '../chipValues/chipScene';
import { namedPlacesOf, withMembership } from '../entityPlaces';

/** The story planning tests' small world: the player stands in the Tavern, which joins the Yard. The Mill and the Crypt are far. */
const places: GameLocation[] = [
  { id: 'town', name: 'The Town', aiDescription: 'Slate roofs on a hill. A wall goes around it.' },
  { id: 'tavern', name: 'The Tavern', parentId: 'town', aiDescription: 'Low beams and a long bar.' },
  { id: 'yard', name: 'The Yard', parentId: 'town', aiSummary: 'A walled yard with a well.', aiDescription: 'Cobbles, a well, and a locked gate. The gate key is lost.' },
  { id: 'mill', name: 'The Mill', aiDescription: 'A wheel that no longer turns.' },
  { id: 'crypt', name: "Osric's Crypt", aiDescription: 'A stair under the hill.' },
];

const entities: Entity[] = [
  withMembership<Entity>({ id: 'wren', name: 'Wren Hollis', aliases: ['Wren'], aiDescription: 'She keeps the bar. She waters the ale.' }, ['tavern']),
  withMembership<Entity>({ id: 'dunn', name: 'Dunn', aiDescription: 'A groom with a limp. He sold the gate key.', relationships: [{ targetId: 'wren', label: 'brother' }] }, ['yard']),
  withMembership<Entity>({ id: 'osric', name: 'Osric Pell', aliases: ['Osric', 'the old miller'], aiDescription: 'He ran The Mill until it stopped.' }, ['mill']),
  { id: 'ghost', name: 'Ilse', aiDescription: 'A drowned girl. Dunn still sets a lamp out for her.' },
];

export const lore: DictionaryEntry[] = [
  { id: 'ale', name: 'Black Ale', key: ['ale'], value: 'A bitter brew.\nIt is served in The Tavern alone.' },
  { id: 'flood', name: 'The Flood', key: ['flood'], value: 'The river took the lower town. Nine people drowned.' },
  { id: 'plot', name: 'The Plot', key: ['plot'], value: 'Wren means to burn The Yard.', enabled: false },
];

export const testScene = (over: Partial<ChipScene> = {}): ChipScene => ({
  overview: '', stats: [], traits: [], traitGroups: [], persona: null,
  location: places[1], locations: places, connections: [], entities, presentIds: ['wren'], inSceneIds: ['wren'],
  placesOf: namedPlacesOf, lore: [], notes: '', time: null, resolve: (text) => text, ...over,
});
