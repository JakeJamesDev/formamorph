import { worldRules } from '../rules';
import type { World } from '@/types';

/** An entity or one of its groups. */
export const holdsEntity = (id: string, { entities, entityGroups }: Pick<World, 'entities' | 'entityGroups'>) =>
  !!entities?.some((held) => held.id === id) || !!entityGroups?.some((group) => group.id === id);

export const entitiesRules = worldRules(holdsEntity);
