import { worldRules } from '../rules';
import type { World } from '@/types';

export const holdsOption = (id: string, { options }: Pick<World, 'options'>) => !!options?.some((held) => held.id === id);

export const optionsRules = worldRules(holdsOption);
