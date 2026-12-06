import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';

/** What a delete does to the records that use the one it deletes: a kind with its counts or names. */
export type UsedBy =
  /** A stat or trait's links; a stat's delete also makes the Currencies it backs Name Only. */
  | { kind: 'links'; links: number; nameOnly?: readonly string[] }
  /** The Currencies a delete makes Name Only. */
  | { kind: 'nameOnly'; names: readonly string[] }
  /** The Currencies an item's delete removes its item row from. */
  | { kind: 'itemRow'; names: readonly string[] }
  /** A slot's Body entries, and the items it leaves without a slot. */
  | { kind: 'slot'; entries: number; items: number }
  /** A Body's picks that go back to Default, and the Body rows it clears. */
  | { kind: 'body'; picks: number; rows: number }
  /** The items priced in a Currency. */
  | { kind: 'currency'; items: number };

/** Currency names as a list; an unnamed one reads as "a Currency". */
const namesText = (names: readonly string[]): string =>
  formatList(names.map((name) => name || i18n.t(($) => $.game.usedBy.unnamedCurrency)), 'conjunction');

/** The in-use delete confirm line: "This also deletes its link." or "This also deletes its 2 Body entries and
 *  clears the slot on 3 items." Null when nothing uses the record, so no confirm. */
export function usedByText(used: UsedBy): string | null {
  switch (used.kind) {
    case 'links': {
      const names = used.nameOnly ?? [];
      if (!used.links) return names.length ? i18n.t(($) => $.game.usedBy.nameOnly, { names: namesText(names) }) : null;
      return names.length
        ? i18n.t(($) => $.game.usedBy.linksNameOnly, { count: used.links, names: namesText(names) })
        : i18n.t(($) => $.game.usedBy.links, { count: used.links });
    }
    case 'nameOnly': return used.names.length ? i18n.t(($) => $.game.usedBy.nameOnly, { names: namesText(used.names) }) : null;
    case 'itemRow': return used.names.length ? i18n.t(($) => $.game.usedBy.itemRow, { names: namesText(used.names) }) : null;
    case 'slot': {
      if (!used.items) return used.entries ? i18n.t(($) => $.game.usedBy.slotEntries, { count: used.entries }) : null;
      if (!used.entries) return i18n.t(($) => $.game.usedBy.slotItems, { count: used.items });
      const items = i18n.t(($) => $.game.usedBy.itemCount, { count: used.items });
      return i18n.t(($) => $.game.usedBy.slotBoth, { count: used.entries, items });
    }
    case 'body': {
      if (!used.rows) return used.picks ? i18n.t(($) => $.game.usedBy.bodyPicks, { count: used.picks }) : null;
      if (!used.picks) return i18n.t(($) => $.game.usedBy.bodyRows, { count: used.rows });
      const rows = i18n.t(($) => $.game.usedBy.bodyRowCount, { count: used.rows });
      return i18n.t(($) => $.game.usedBy.bodyBoth, { count: used.picks, rows });
    }
    case 'currency': return used.items ? i18n.t(($) => $.game.usedBy.currency, { count: used.items }) : null;
  }
}
