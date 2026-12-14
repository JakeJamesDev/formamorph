/** How an item reads on its page. */
import { worthText } from '@/lib/currency';
import { itemStackable, stateWord, WHEN_EMPTY_PROMPT_LABEL, whenEmptyOf } from '@/lib/items';
import { ITEM_PANEL_TABS, type ItemPanelTab } from '@/views/itemPanelTabs';
import type { Item, ItemWhenEmpty } from '@/types';
import { ownedPlaceholderLines } from '../ownedPlaceholders';
import { block, fact, flag, rows, text, variantText, type FieldTable, type VariantTables } from './fieldTable';
import { itemModifierText } from './itemModifierFields';
import { bullets } from './pageText';
import { scriptsText } from './scriptFields';
import { skip, temporarySkip } from './skips';

const WHEN_EMPTY_FIELDS: VariantTables<ItemWhenEmpty> = {
  stays: { kind: () => WHEN_EMPTY_PROMPT_LABEL.stays },
  gone: { kind: () => WHEN_EMPTY_PROMPT_LABEL.gone },
  becomes: {
    kind: () => WHEN_EMPTY_PROMPT_LABEL.becomes,
    // A target outside this world goes unnamed.
    itemId: (empty, page) => page.world.items?.find((item) => item.id === empty.itemId)?.name ?? 'another item',
  },
  changesState: {
    kind: () => WHEN_EMPTY_PROMPT_LABEL.changesState,
    state: (empty) => `to ${empty.state.trim() || 'none'}`,
  },
};

const REQUIREMENTS = temporarySkip('07', 'The equip requirements');

export const ITEM_FIELDS: FieldTable<Item, ItemPanelTab> = {
  tabs: ITEM_PANEL_TABS,
  noFacts: { requirements: REQUIREMENTS },
  fields: {
    id: skip('An id'),
    name: 'title',
    unidentifiedName: text('profile', 'Unidentified Name', (item) => item.unidentifiedName),
    images: temporarySkip('07', 'The images with a Visibility rule'),
    imageTags: skip('Media: image tags'),
    icon: skip('Media: the icon'),
    playerDescription: text('descriptions', 'Player Description', (item) => item.playerDescription),
    unidentifiedDescription: text('descriptions', 'Unidentified Description', (item) => item.unidentifiedDescription),
    aiDescription: text('descriptions', 'AI Description', (item) => item.aiDescription),
    aiSummary: text('descriptions', 'AI Summary', (item) => item.aiSummary),
    value: fact('properties', 'Value', (item, { world }) => (item.value === undefined ? undefined : worthText(item, world.currencies ?? [], world.items ?? []) ?? item.value)),
    currencyId: { in: 'value' },
    stackable: flag('properties', 'Stackable', itemStackable, 'Not stackable'),
    uses: fact('properties', 'Uses', (item) => item.uses),
    state: fact('properties', 'State', (item) => stateWord(item.state)),
    whenEmpty: fact('properties', 'When Empty', (item, page) => (item.uses === undefined ? undefined : variantText(WHEN_EMPTY_FIELDS, whenEmptyOf(item), page))),
    bound: flag('properties', 'Bound', (item) => item.bound),
    slotRule: temporarySkip('07', 'The slots it equips into'),
    modifiers: rows('effects', (item, page) => bullets(item.modifiers.map((row) => itemModifierText(row, page))) ?? 'None'),
    equipRequires: REQUIREMENTS,
    scripts: block('scripts', (item, page) => scriptsText(item.scripts, page)),
    placeholders: rows('placeholders', (item, page) => ownedPlaceholderLines(item.placeholders, page)),
    groupId: skip('The editor folder it sits in'),
    order: skip('Sibling order in the editor’s list'),
  },
};
