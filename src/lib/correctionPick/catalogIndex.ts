import type { i18n as I18n } from 'i18next';
import { ENGLISH } from '@/i18n/instance';
import { NON_UI_CATALOG_FILES } from '@/i18n/nonUiCatalogFiles.mjs';
import type { CorrectionEntry } from '@/types';

/** One catalog string a picked text can be. */
export interface PickCandidate {
  namespace: string;
  /** The dotted key, without a plural suffix. */
  key: string;
  english: CorrectionEntry;
  /** The text in the language on screen, English where that language lacks the key. */
  current: CorrectionEntry;
}

/** A text's catalog strings, from the screen's words back to their keys. */
export interface CatalogIndex {
  lookup(text: string): PickCandidate[];
  /** Sentences the index holds, plural forms counted one by one. */
  size: number;
}

const PLURAL_SUFFIX = /_(?:ordinal_)?(?:zero|one|two|few|many|other)$/;
const PLACEHOLDER = /\{\{[^}]*\}\}|\$t\([^)]*\)/g;
const PLACEHOLDER_TEST = new RegExp(PLACEHOLDER.source);
// The tags of a `Trans` sentence; the screen shows their inner text only.
const TAG = /<\/?[a-zA-Z0-9]+\s*\/?>/g;
// A template must keep this many letters besides its values, so `{{name}}` alone never matches every text.
const MIN_LITERAL_LETTERS = 2;

/** The screen group of a key: its namespace and the key's path without its last part. */
export function groupOf({ namespace, key }: Pick<PickCandidate, 'namespace' | 'key'>): string {
  const cut = key.lastIndexOf('.');
  return cut < 0 ? namespace : `${namespace}:${key.slice(0, cut)}`;
}

/** A key's full id, as the strings list shows it. */
export const idOf = ({ namespace, key }: Pick<PickCandidate, 'namespace' | 'key'>): string => `${namespace}:${key}`;

/** Whitespace folded, Unicode composed: the form both the screen and the catalog are compared in. */
const normalizeText = (text: string): string => text.normalize('NFC').replace(/\s+/g, ' ').trim();

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A count or a `number` value shows as a formatted number, so it never takes words.
const NUMBER_VALUE = /^\{\{\s*(?:count\b|[^,}]+,\s*number\b)/;
// eslint-disable-next-line no-restricted-syntax -- a regular expression source
const NUMBER_TEXT = '[\\p{Nd}][\\p{Nd}.,\\s\'’]*?';

/** The anchored pattern of a sentence with values, or null when it has no values or too few words of its own. */
function templatePattern(plain: string): RegExp | null {
  const values = [...plain.matchAll(PLACEHOLDER)];
  if (values.length === 0) return null;
  const literal = plain.split(PLACEHOLDER);
  if (literal.join('').replace(/[^\p{L}]/gu, '').length < MIN_LITERAL_LETTERS) return null;
  const source = literal.map((part, at) => {
    const value = values[at];
    if (!value) return escapeRegExp(part);
    return `${escapeRegExp(part)}(${NUMBER_VALUE.test(value[0]) ? NUMBER_TEXT : '.+?'})`;
  }).join('');
  return new RegExp(`^${source}$`, 'su');
}

type Leaves = Map<string, string>;

/** Every string leaf of a nested catalog object, by dotted key. */
function flatten(node: unknown, prefix: string, into: Leaves): Leaves {
  if (typeof node === 'string') into.set(prefix, node);
  else if (node && typeof node === 'object') {
    for (const [name, child] of Object.entries(node)) flatten(child, prefix ? `${prefix}.${name}` : name, into);
  }
  return into;
}

/** Leaves grouped by string: a plural key's forms under its base key, every other key on its own. */
function strings(leaves: Leaves): Map<string, CorrectionEntry> {
  const out = new Map<string, CorrectionEntry>();
  for (const [key, text] of leaves) {
    const base = key.replace(PLURAL_SUFFIX, '');
    if (base !== key && leaves.has(`${base}_other`)) {
      const held = out.get(base);
      const forms = held?.forms ?? {};
      forms[key.slice(base.length + 1)] = text;
      out.set(base, { forms });
    } else {
      out.set(key, { text });
    }
  }
  return out;
}

const textsOf = (entry: CorrectionEntry): string[] => (entry.forms ? Object.values(entry.forms) : [entry.text]);

interface Pattern {
  regex: RegExp;
  candidate: PickCandidate;
}

/**
 * Indexes every loaded UI namespace of `language` and English. A sentence without values is one map entry;
 * a sentence with values is one anchored pattern where each value matches any text. A lookup gives the
 * patterns only when no sentence without values reads as the text.
 */
export function buildCatalogIndex(i18n: I18n, language: string): CatalogIndex {
  const exact = new Map<string, PickCandidate[]>();
  const patterns: Pattern[] = [];
  let size = 0;
  const data = i18n.store.data;
  const english = data[ENGLISH] ?? {};
  const local = language === ENGLISH ? {} : (data[language] ?? {});

  for (const namespace of Object.keys(english)) {
    if (NON_UI_CATALOG_FILES.includes(namespace)) continue;
    const englishStrings = strings(flatten(english[namespace], '', new Map()));
    const localStrings = strings(flatten(local[namespace], '', new Map()));
    for (const [key, englishEntry] of englishStrings) {
      const candidate: PickCandidate = { namespace, key, english: englishEntry, current: localStrings.get(key) ?? englishEntry };
      for (const template of new Set(textsOf(candidate.current))) {
        size += 1;
        const plain = normalizeText(template.replace(TAG, ''));
        if (!PLACEHOLDER_TEST.test(plain)) {
          const held = exact.get(plain);
          if (held) { if (!held.includes(candidate)) held.push(candidate); } else exact.set(plain, [candidate]);
          continue;
        }
        const regex = templatePattern(plain);
        if (regex) patterns.push({ regex, candidate });
      }
    }
  }

  return {
    size,
    lookup(text) {
      const plain = normalizeText(text);
      if (!plain) return [];
      const found = [...(exact.get(plain) ?? [])];
      // A key that reads exactly as the text is the answer; a sentence with a value would only match it by chance.
      if (found.length > 0) return found;
      for (const { regex, candidate } of patterns) {
        if (!found.includes(candidate) && regex.test(plain)) found.push(candidate);
      }
      return found;
    },
  };
}

/**
 * The index for the language on screen, built on the first lookup and again after a namespace or a
 * language arrives. Nothing runs while nobody picks: the store events only mark it stale.
 */
export function lazyCatalogIndex(i18n: I18n): { get(): CatalogIndex; dispose(): void } {
  let index: CatalogIndex | null = null;
  const stale = () => { index = null; };
  i18n.store.on('added', stale);
  i18n.store.on('removed', stale);
  i18n.on('languageChanged', stale);
  return {
    get: () => (index ??= buildCatalogIndex(i18n, i18n.resolvedLanguage ?? i18n.language ?? ENGLISH)),
    dispose: () => {
      i18n.store.off('added', stale);
      i18n.store.off('removed', stale);
      i18n.off('languageChanged', stale);
    },
  };
}
