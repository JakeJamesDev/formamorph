/** How the Equipment page reads: the world's slots, its Bodies, its Currencies and the player's starting items. */
import { entryCapacity } from '@/lib/bodies';
import type { Body, BodyEntry, Currency, CurrencyBacking, CurrencyItem, Slot } from '@/types';
import { rowText, variantText, type RowTable, type VariantTables } from './fieldTable';
import { UNNAMED_SLOT_LABEL } from './itemFields';
import type { PageContext } from './pageContext';
import { startingItemsText, UNNAMED_ITEM_LABEL } from './startingItems';
import { skip } from './skips';
import { bullets } from './pageText';

// The editor's names for a row with none; a test pins them to the English catalog.
export const UNNAMED_BODY_LABEL = 'Unnamed Body';
export const UNNAMED_CURRENCY_LABEL = 'Currency';
/** The Default mark the editor puts on the first Body and Currency. */
const DEFAULT_MARK = ' (Default)';

const SLOT_FIELDS: RowTable<Slot> = {
  id: skip('An id'),
  name: ({ name }) => name || UNNAMED_SLOT_LABEL,
};

const slotName = (id: string, page: PageContext): string => page.world.slots?.find((slot) => slot.id === id)?.name || UNNAMED_SLOT_LABEL;

const ENTRY_FIELDS: RowTable<BodyEntry> = {
  slotId: ({ slotId }, page) => slotName(slotId, page),
  capacity: (entry) => `×${entryCapacity(entry)}`,
  boxes: skip('Layout: where the slot sits on the figure'),
};

const BODY_FIELDS: RowTable<Body> = {
  id: skip('An id'),
  name: ({ name }) => name || UNNAMED_BODY_LABEL,
  entries: ({ entries }, page) => entries.map((entry) => rowText(ENTRY_FIELDS, entry, page)).join(', ') || 'no slots',
  backdrop: skip('Layout: the figure the slots sit on'),
  aspect: skip('Layout: the figure’s shape'),
};

const CURRENCY_ITEM_FIELDS: RowTable<CurrencyItem> = {
  itemId: ({ itemId }, page) => page.world.items?.find((item) => item.id === itemId)?.name || UNNAMED_ITEM_LABEL,
  worth: ({ worth }) => `worth ${worth}`,
};

const BACKING_FIELDS: VariantTables<CurrencyBacking> = {
  stat: { kind: () => 'held by the stat', statId: ({ statId }, page) => page.statName(statId) },
  items: {
    kind: () => 'held as items:',
    items: ({ items }, page) => items.map((row) => rowText(CURRENCY_ITEM_FIELDS, row, page)).join(', ') || 'none',
  },
  name: { kind: () => 'a name only, nothing holds it' },
};

const CURRENCY_FIELDS: RowTable<Currency> = {
  id: skip('An id'),
  name: ({ name }) => name || UNNAMED_CURRENCY_LABEL,
  backing: ({ backing }, page) => variantText(BACKING_FIELDS, backing, page),
};

/** "Name (Default): rest" for one Body or Currency. The editor marks the first. */
function marked<T>(table: RowTable<T & { name: string }>, row: T & { name: string }, index: number, page: PageContext): string {
  const [name, ...rest] = rowText(table, row, page, '\n').split('\n');
  return `${name}${index === 0 ? DEFAULT_MARK : ''}: ${rest.join(' ')}`;
}

const section = (label: string, list: string | undefined): string => (list ? `**${label}:**\n${list}` : `**${label}:** none`);

export function equipmentText(page: PageContext): string {
  const { slots = [], bodies = [], currencies = [] } = page.world;
  return [
    section('Slots', bullets(slots.map((slot) => rowText(SLOT_FIELDS, slot, page)))),
    section('Bodies', bullets(bodies.map((body, index) => marked(BODY_FIELDS, body, index, page)))),
    section('Currencies', bullets(currencies.map((currency, index) => marked(CURRENCY_FIELDS, currency, index, page)))),
    startingItemsText({ kind: 'you' }, page),
  ].join('\n\n');
}
