// Trait rows from the short Stat Change form fixtures write.

import { statChangeRows } from '@/lib/traitRowMigration';
import type { StatChange, TraitRow } from '@/types';

/** `changes` as trait rows with ids `r0`, `r1`… by place. */
export const traitRows = (changes: readonly StatChange[]): TraitRow[] => statChangeRows(changes, (index) => `r${index}`);
