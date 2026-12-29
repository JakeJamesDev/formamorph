import { mediaHolds } from '@/lib/mediaIndex';
import { interimRules, type TabRules } from '../rules';

/** History asks the world alone; the selection also depends on the gallery's filter and blank cards. */
export const mediaRules: TabRules = { ...interimRules, opens: (id, { world }) => mediaHolds(world, id) };
