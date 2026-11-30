import type { TraitRow, TraitStatRow } from '@/types';

export const isTraitStatRow = (row: TraitRow): row is TraitStatRow => row.kind === 'stat';

/** A trait's stat rows. */
export const traitStatRows = (trait: { modifiers: readonly TraitRow[] }): TraitStatRow[] => trait.modifiers.filter(isTraitStatRow);
