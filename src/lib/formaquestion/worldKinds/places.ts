/** The places an entity can be, as the entity's and the location's page read them. */
import type { PlacesWorld } from '@/lib/entityPlaces';
import type { PageContext } from './pageContext';

export const placesWorldOf = ({ world }: PageContext): PlacesWorld => ({ locations: world.locations, connections: world.connections ?? [] });
