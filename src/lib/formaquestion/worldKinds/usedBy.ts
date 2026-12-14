/** The "Used by:" block of a page: who names the thing, one line each, cut when long. */

/** The most users one page lists. */
export const USED_BY_CAP = 30;

/** A user's details after its name: "(While Equipped, at power 2)", or nothing. */
export const parenthetical = (...parts: (string | undefined)[]): string => {
  const shown = parts.filter(Boolean).join(', ');
  return shown ? ` (${shown})` : '';
};

/** `none` says which users the page looked for, since a script can use the thing too. */
export function usedByText(users: readonly string[], none: string): string {
  if (!users.length) return `**Used by:**\n${none}`;
  const rows = users.slice(0, USED_BY_CAP).map((user) => `- ${user}`);
  if (users.length > USED_BY_CAP) rows.push(`- and ${users.length - USED_BY_CAP} more`);
  return `**Used by:**\n${rows.join('\n')}`;
}
