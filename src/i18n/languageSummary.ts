import summaries from 'virtual:language-summary';
import { GENERATED_LANGUAGE } from './generatedLanguage';

/** A language's review state: whether it holds a draft string, and its reviewed share from 0 to 1. */
export type LanguageSummary = { draft: boolean; reviewedShare: number };

// The generated test language is built from English at runtime, so no person reviewed any of it.
const GENERATED_SUMMARY: LanguageSummary = { draft: true, reviewedShare: 0 };

/** The build-time summary of a language, or null when it has none, as English never does. */
export function languageSummaryOf(tag: string): LanguageSummary | null {
  if (tag === GENERATED_LANGUAGE) return GENERATED_SUMMARY;
  return summaries[tag] ?? null;
}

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
