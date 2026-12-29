import { worldRules } from '../rules';
import type { World } from '@/types';

/** A Skill or one of its groups. */
export const holdsSkill = (id: string, { skills, skillGroups }: Pick<World, 'skills' | 'skillGroups'>) =>
  !!skills?.some((held) => held.id === id) || !!skillGroups?.some((group) => group.id === id);

export const skillsRules = worldRules(holdsSkill);
