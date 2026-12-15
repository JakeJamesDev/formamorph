/**
 * The field table: how one authored type reads on its page. Each field prints under an editor tab, prints inside
 * another field's line, or is skipped with a reason. The table is the page renderer, so a field cannot claim to
 * be covered and not print. A new field on the type fails typecheck until it has an entry.
 */
import type { PageContext } from './pageContext';
import { authoredField, belowTabs, facts, lines, underTab } from './pageText';
import type { Skip } from './skips';

type Print<T> = (value: T, page: PageContext) => string | undefined;

/** A field's text and its place: in the tab's facts line, or below it. */
interface Printed<T, Tab extends string> { tab: Tab; place: 'facts' | 'body'; print: Print<T> }
/** The field prints inside the line of another one. */
interface PrintedIn<Field> { in: Field }
export interface FieldTable<T, Tab extends string> {
  /** The editor's own tab definitions: they give the headings and their order. A library editor hides each `worldOnly` one. */
  tabs: readonly { value: Tab; label: string; worldOnly?: boolean }[];
  /** The tabs no field prints under. */
  noFacts: Partial<Record<Tab, Skip>>;
  fields: { [K in keyof T]-?: Printed<T, Tab> | PrintedIn<Exclude<keyof T, K>> | 'title' | Skip };
  /** What the page reads from other lists of the world, so no field of the type holds it. */
  also?: readonly Printed<T, Tab>[];
}

/** The tab of a table whose panel has no tab strip, so its page has no headings. */
export const UNTABBED = 'page';
export type PlainTable<T> = Pick<FieldTable<T, typeof UNTABBED>, 'fields' | 'also'>;

/** Words of their own in the facts line. */
export const word = <T, Tab extends string>(tab: Tab, print: Print<T>): Printed<T, Tab> => ({ tab, place: 'facts', print });

/** A block below the facts line, exactly as printed. */
export const block = <T, Tab extends string>(tab: Tab, print: Print<T>): Printed<T, Tab> => ({ tab, place: 'body', print });

/** "Label: value" in the facts line. */
export const fact = <T, Tab extends string>(tab: Tab, label: string, print: (value: T, page: PageContext) => string | number | undefined): Printed<T, Tab> =>
  ({ tab, place: 'facts', print: (value, page) => { const shown = print(value, page); return shown === undefined ? undefined : `${label}: ${shown}`; } });

/** The label alone in the facts line while the field is on, and `off` while it is not. */
export const flag = <T, Tab extends string>(tab: Tab, label: string, on: (value: T) => boolean | undefined, off?: string): Printed<T, Tab> =>
  ({ tab, place: 'facts', print: (value) => (on(value) ? label : off) });

/** Authored text after its label. */
export const text = <T, Tab extends string>(tab: Tab, label: string, print: (value: T) => string | undefined): Printed<T, Tab> =>
  ({ tab, place: 'body', print: (value) => authoredField(label, print(value)) });

/** The rows that are the tab's content, so the heading is their label. */
export const rows = <T, Tab extends string>(tab: Tab, print: Print<T>): Printed<T, Tab> =>
  ({ tab, place: 'body', print: (value, page) => belowTabs(print(value, page) ?? '') });

/** The entries of the table that print under a tab. */
export const printedFields = <T, Tab extends string>({ fields, also = [] }: Pick<FieldTable<T, Tab>, 'fields' | 'also'>): Printed<T, Tab>[] => [
  ...Object.values<unknown>(fields).filter((entry): entry is Printed<T, Tab> => typeof entry === 'object' && entry !== null && 'print' in entry),
  ...also,
];

/** The facts line, then the blocks below it. */
function placed<T, Tab extends string>(entries: readonly Printed<T, Tab>[], value: T, page: PageContext, lead?: string): string {
  const shown = (place: Printed<T, Tab>['place']) => entries.filter((entry) => entry.place === place).map((entry) => entry.print(value, page));
  return lines(facts(lead, ...shown('facts')), ...shown('body'));
}

/** The item's facts on a page with no tabs, after `lead` in the facts line. */
export const plainFacts = <T>(table: PlainTable<T>, value: T, page: PageContext, lead?: string): string =>
  placed(printedFields(table), value, page, lead);

/** The item's facts under the editor's tabs, in the editor's order. A tab with no facts, or one the editor hides, gets no heading. */
export function tabbedFacts<T, Tab extends string>(table: FieldTable<T, Tab>, value: T, page: PageContext): string {
  const printed = printedFields(table);
  const shown = table.tabs.filter((tab) => !(page.library && tab.worldOnly));
  return lines(...shown.map((tab) => {
    const body = placed(printed.filter((entry) => entry.tab === tab.value), value, page);
    return body && underTab(tab.label, body);
  }));
}

/** How one nested row reads, part by part in table order. A new field on the row fails typecheck until it has an entry. */
export type RowTable<T> = { [K in keyof T]-?: Print<T> | PrintedIn<Exclude<keyof T, K>> | Skip };

/** One row as its parts, blank ones left out. */
export function rowText<T>(table: RowTable<T>, row: T, page: PageContext, between = ' '): string {
  const parts = Object.values<unknown>(table).filter((part): part is Print<T> => typeof part === 'function');
  return parts.map((part) => part(row, page)).filter(Boolean).join(between);
}

/** One table per variant, since a table over the whole union sees only the shared fields. */
export type VariantTables<U extends { kind: string }> = { [K in U['kind']]: RowTable<Extract<U, { kind: K }>> };

/** One row of a type with variants, by its variant's table. */
export function variantText<U extends { kind: string }>(tables: VariantTables<U>, row: U, page: PageContext, between?: string): string {
  // The row's own kind picks its table, which TypeScript cannot follow over a union.
  return rowText(tables[row.kind as U['kind']] as unknown as RowTable<U>, row, page, between);
}
