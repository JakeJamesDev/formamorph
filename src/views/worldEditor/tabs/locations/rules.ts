import type { World } from '@/types';
import { worldRules } from '../rules';

export const holdsLocation = (id: string, { locations }: Pick<World, 'locations'>) => locations.some((held) => held.id === id);

export const locationsRules = worldRules(holdsLocation);
