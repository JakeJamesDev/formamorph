/** How an item's Modifier rows read: one table per kind of row. */
import { FACET_LABEL } from '@/lib/inventory/effects';
import { ITEM_WHEN_PROMPT_LABEL } from '@/lib/items';
import type { ItemModifierRow, PlainRowDuration } from '@/types';
import { variantText, type VariantTables } from './fieldTable';
import type { PageContext } from './pageContext';
import { actsOnce, bodyWord, effectWord, powerWord, skillWord, spanWord, traitWord } from './modifierText';
import { signed } from './pageText';
import { skip } from './skips';

const ID = skip('An id');
const when = (row: Pick<ItemModifierRow, 'when'>) => `${ITEM_WHEN_PROMPT_LABEL[row.when]}:`;
/** How long the row lasts. The engine reads it only where a row acts once. */
const span = (row: Pick<ItemModifierRow, 'when'> & { duration?: PlainRowDuration }) =>
  (row.duration && actsOnce(row) ? spanWord(row.duration) : undefined);

const ITEM_MODIFIER_FIELDS: VariantTables<ItemModifierRow> = {
  stat: {
    id: ID,
    when,
    kind: { in: 'statId' },
    statId: (row, page) => FACET_LABEL[row.facet](page.statName(row.statId)),
    facet: { in: 'statId' },
    amount: signed,
    regenUnit: { in: 'amount' },
    duration: span,
  },
  trait: {
    id: ID,
    when,
    kind: { in: 'traitId' },
    traitId: traitWord,
    duration: span,
  },
  effect: {
    id: ID,
    when,
    kind: { in: 'effectId' },
    effectId: effectWord,
    power: powerWord,
    // Where the row acts once, the game uses the row's duration, else the Effect's own.
    duration: (row, page) => {
      const duration = row.duration ?? page.world.effects?.find((effect) => effect.id === row.effectId)?.duration;
      return duration && actsOnce(row) ? spanWord(duration) : undefined;
    },
  },
  body: {
    id: ID,
    when,
    kind: { in: 'pick' },
    pick: bodyWord,
    duration: span,
  },
  skill: { id: ID, when, kind: { in: 'skillId' }, skillId: skillWord },
};

/** One row: "While Equipped: Max Health +30". */
export const itemModifierText = (row: ItemModifierRow, page: PageContext): string => variantText(ITEM_MODIFIER_FIELDS, row, page);
