import { escapeRegExp } from '@/lib/utils';

/** Rewrites each whole id of `names` in a line as its name, so a diagnostic that names a holder or stat by id reads in words. */
export function idsNamed(names: ReadonlyMap<string, string>): (line: string) => string {
  const ids = [...names.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp);
  if (!ids.length) return (line) => line;
  const pattern = new RegExp(`(?<![\\w-])(?:${ids.join('|')})(?![\\w-])`, 'g');
  return (line) => line.replace(pattern, (id) => names.get(id) ?? id);
}
