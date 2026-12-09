/** A language's name in that language, its first letter uppercased by the language's own rules; the tag when unnamed. */
export function languageOwnName(tag: string): string {
  let name: string | undefined;
  try {
    name = new Intl.DisplayNames([tag], { type: 'language' }).of(tag);
  } catch {
    return tag;
  }
  // An unnamed language comes back as its own tag.
  if (!name || name.toLowerCase() === tag.toLowerCase()) return tag;
  const [first = '', ...rest] = name;
  return first.toLocaleUpperCase(tag) + rest.join('');
}
