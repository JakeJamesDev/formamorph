import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';

/** The line of a dropped kind of write, or none when no names are left. */
export const droppedLine = (lead: string, names: readonly string[] | undefined): string[] =>
  (names?.length ? [i18n.t(($) => $.game.droppedWrites.line, { lead, names: formatList(names, 'unit') })] : []);

/** The line of the read-only fields a run wrote, or none. Test Code and a user Tool's Try It list them alike (Q44). */
export const readOnlyWritesLines = (paths: readonly string[] | undefined): string[] =>
  droppedLine(i18n.t(($) => $.game.droppedWrites.readOnlyFields), paths);
