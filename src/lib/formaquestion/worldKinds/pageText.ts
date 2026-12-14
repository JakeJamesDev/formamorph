/** The text parts every world page is made of. */
import { docHeadings, FENCE } from '@/lib/docs/headingAnchors';
import { openFence } from '@/lib/docs/sectionParts';
import { rowAmountShown, rowPerText } from '@/lib/regenUnits';
import type { DictionaryEntry } from '@/types';

/** Builds the markdown of one item from its lines; blank and missing lines drop out. */
export const lines = (...parts: (string | false | undefined | null)[]): string => parts.filter((part): part is string => !!part && part.trim() !== '').join('\n\n');

/** A labeled field, or nothing when the value is blank. */
export const field = (label: string, value: string | undefined): string | undefined => (value?.trim() ? `**${label}:** ${value.trim()}` : undefined);

/** The facts line: the parts that hold a value, joined. */
export const facts = (...parts: (string | false | undefined | null)[]): string => parts.filter(Boolean).join(' · ');

/** A switch with both states said, so "off" does not read as "not listed". */
export const onOff = (label: string, on: boolean | undefined): string => `${label}: ${on ? 'on' : 'off'}`;

/** A bullet per row, or nothing for no rows. */
export const bullets = (rows: readonly string[]): string | undefined => (rows.length > 0 ? rows.map((row) => `- ${row}`).join('\n') : undefined);

/** A code fence longer than any backtick run in the code, so the code never closes it. */
export function fenced(code: string): string {
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}js\n${code}\n${fence}`;
}

/** A stat row's amount: "+30", "-5 per minute". */
export const signed = (row: Parameters<typeof rowAmountShown>[0]): string => `${rowAmountShown(row) > 0 ? '+' : ''}${rowAmountShown(row)}${rowPerText(row)}`;

/** A dictionary entry's display name: its name, else its first keyword. */
export const entryName = (entry: DictionaryEntry): string => entry.name || entry.key[0] || 'Entry';

/** The heading level of an editor tab: below the levels where the search index splits every page. */
const TAB_LEVEL = 3;
const tabHeading = (label: string): string => `${'#'.repeat(TAB_LEVEL)} ${label}`;

/** One editor tab's facts under its name. */
export const underTab = (label: string, body: string): string => `${tabHeading(label)}\n${body}`;

/** Whether a page section starts at the tab's heading. */
export const startsAtTab = (markdown: string, label: string): boolean => markdown.split('\n', 1)[0] === tabHeading(label);

/**
 * Authored text that cannot disturb the tabs of its page: its heading lines move below the tab headings, words
 * unchanged, and a code fence it leaves open is closed.
 */
export function belowTabs(authored: string): string {
  const source = authored.split('\n');
  for (const { level, line } of docHeadings(authored)) source[line] = source[line].replace(/#+/, '#'.repeat(Math.min(6, level + TAB_LEVEL)));
  const fence = openFence(source);
  return [...source, ...(fence ? [fence] : [])].join('\n');
}

/** A labeled field of authored text. Text that starts with a code fence starts on its own line, or the fence would not open. */
export function authoredField(label: string, value: string | undefined): string | undefined {
  const shown = value?.trim();
  return shown ? belowTabs(`**${label}:**${FENCE.test(shown) ? '\n' : ' '}${shown}`) : undefined;
}
