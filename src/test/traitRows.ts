// Modifier rows from the short Stat Change form fixtures write.

import type { ItemStatFacet, OptionModifierRow, StatChange, TraitRow, TraitStatRow } from '@/types';

const FACETS: Record<NonNullable<StatChange['type']>, ItemStatFacet> = { starting: 'value', min: 'min', max: 'max', regen: 'regen' };

/** An Option's row in the short form. */
export type OptionChange = StatChange & { ownerId?: string };

const statRow = (change: StatChange, index: number): TraitStatRow[] => (change.type
  ? [{ id: `r${index}`, kind: 'stat', statId: change.statId, facet: FACETS[change.type], amount: change.value }]
  : []);

/** `changes` as trait rows with ids `r0`, `r1`… by place. */
export const traitRows = (changes: readonly StatChange[]): TraitRow[] =>
  changes.flatMap((change, index) => statRow(change, index).map((row) => ({ ...row, ...(change.target && { target: change.target }) })));

/** `changes` as an Option value's rows with ids `r0`, `r1`… by place. */
export const optionRows = (changes: readonly OptionChange[]): OptionModifierRow[] =>
  changes.flatMap((change, index) => statRow(change, index).map(({ target: _side, duration: _time, ...row }) => ({ ...row, ...(change.ownerId && { ownerId: change.ownerId }) })));
