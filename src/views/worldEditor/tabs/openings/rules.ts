import { resolveOwnerKey } from '@/lib/openingsTab';
import { interimRules, type TabRules } from '../rules';

/** History asks the world alone, so an owner the list hides still opens. */
export const openingsRules: TabRules = { ...interimRules, opens: (id, { world }) => !!resolveOwnerKey(id, world.locations, world.entities) };
