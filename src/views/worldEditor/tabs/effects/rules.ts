import { worldRules } from '../rules';
import type { World } from '@/types';

/** An Effect or one of its groups. */
export const holdsEffect = (id: string, { effects, effectGroups }: Pick<World, 'effects' | 'effectGroups'>) =>
  !!effects?.some((held) => held.id === id) || !!effectGroups?.some((group) => group.id === id);

export const effectsRules = worldRules(holdsEffect);
