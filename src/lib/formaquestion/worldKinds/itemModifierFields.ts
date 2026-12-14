/** How an item's Modifier rows read: one table per kind of row. */
import { ITEM_WHEN_PROMPT_LABEL } from '@/lib/items';
import { durationText } from '@/lib/timedRowMigration';
import type { ItemModifierRow, PlainRowDuration } from '@/types';
import { variantText, type VariantTables } from './fieldTable';
import type { PageContext } from './pageContext';
import { signed } from './pageText';
import { skip, temporarySkip } from './skips';

const ID = skip('An id');
const when = (row: Pick<ItemModifierRow, 'when'>) => `${ITEM_WHEN_PROMPT_LABEL[row.when]}:`;
/** How long the row lasts. The engine reads it only where a row acts once. */
const span = (row: Pick<ItemModifierRow, 'when'> & { duration?: PlainRowDuration }) =>
  (row.duration && (row.when === 'used' || row.when === 'firstObtain') ? `for ${durationText(row.duration.hours)}` : undefined);

const ITEM_MODIFIER_FIELDS: VariantTables<ItemModifierRow> = {
  stat: {
    id: ID,
    when,
    kind: { in: 'statId' },
    statId: (row, page) => page.statName(row.statId),
    facet: (row) => `(${row.facet})`,
    amount: signed,
    regenUnit: { in: 'amount' },
    duration: span,
  },
  trait: {
    id: ID,
    when,
    kind: { in: 'traitId' },
    traitId: (row, page) => `Trait ${page.traitName(row.traitId)}`,
    duration: span,
  },
  effect: {
    id: ID,
    when,
    kind: { in: 'effectId' },
    effectId: (row, page) => `Effect ${page.effectName(row.effectId)}`,
    power: (row) => (row.power !== undefined ? `at power ${row.power}` : undefined),
    duration: temporarySkip('09', 'How long an Effect row lasts'),
  },
  body: {
    id: ID,
    when,
    kind: { in: 'pick' },
    pick: (row, page) => `Body ${page.bodyName(row.pick)}`,
    duration: span,
  },
};

/** One row: "While Equipped: Health (value) +30". */
export const itemModifierText = (row: ItemModifierRow, page: PageContext): string => variantText(ITEM_MODIFIER_FIELDS, row, page);
