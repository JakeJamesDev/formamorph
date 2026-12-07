export type Catalog = { [key: string]: string | Catalog };

/** One key path a source reads: the namespace, then each segment. */
export type KeyRead = { file: string; path: string[] };

// A selector body or a template marker. The guide names a selector's argument `$`, so other arrows are not reads.
const SELECTOR = /(?:=>|\{\{(?:\s*json)?)\s*\$((?:\s*\.\s*[\w$]+)+)/g;

const PLURAL = /^(.*?)(_ordinal)?_(zero|one|two|few|many|other)$/;

/** Every key path the sources read through a selector or a template marker. */
export function catalogKeysRead(sources: Record<string, string>): KeyRead[] {
  return Object.entries(sources).flatMap(([file, text]) =>
    [...text.matchAll(SELECTOR)].map((match) => ({ file, path: match[1].split('.').map((part) => part.trim()).filter(Boolean) })));
}

/** The English plural categories, cardinal and ordinal. */
const categories = (ordinal: boolean): string[] => new Intl.PluralRules('en', { type: ordinal ? 'ordinal' : 'cardinal' }).resolvedOptions().pluralCategories;

/** Whether a group holds every plural form of a key. */
const pluralIn = (group: Catalog, key: string, ordinal: boolean) => categories(ordinal).every((form) => typeof group[`${key}_${form}`] === 'string');

/** Whether a node holds the path as a text, a group read whole, or a plural key's forms. */
function resolves(node: Catalog | string | undefined, path: readonly string[]): boolean {
  let at: Catalog | string | undefined = node;
  for (const [index, segment] of path.entries()) {
    if (typeof at !== 'object') return false;
    const last = index === path.length - 1;
    if (last && at[segment] === undefined) return pluralIn(at, segment, false) || pluralIn(at, `${segment}_ordinal`, true);
    at = at[segment];
  }
  return at !== undefined;
}

/** Each read of these namespaces that the catalogs cannot resolve, as `file: namespace.key`. */
export function unresolvedReads(reads: readonly KeyRead[], catalogs: Record<string, Catalog>): string[] {
  return reads
    .filter(({ path: [namespace] }) => namespace in catalogs)
    .filter(({ path: [namespace, ...key] }) => !resolves(catalogs[namespace], key))
    .map(({ file, path }) => `${file}: ${path.join('.')}`);
}

/** Every text in a catalog, with its dotted key. */
const leafTexts = (node: Catalog, prefix = ''): [key: string, text: string][] => Object.entries(node).flatMap(([key, value]) => {
  const path = prefix ? `${prefix}.${key}` : key;
  return typeof value === 'string' ? [[path, value] as [string, string]] : leafTexts(value, path);
});

/** Every text's dotted key in a catalog. */
const leafKeys = (node: Catalog): string[] => leafTexts(node).map(([key]) => key);

/** Each plural form an English plural key lacks, as `namespace.key_form`. */
export function missingPluralForms(namespace: string, catalog: Catalog): string[] {
  const keys = new Set(leafKeys(catalog));
  const plurals = new Map<string, boolean>();
  for (const key of keys) {
    const match = PLURAL.exec(key);
    if (match) plurals.set(`${match[1]}${match[2] ?? ''}`, Boolean(match[2]));
  }
  return [...plurals].flatMap(([base, ordinal]) => categories(ordinal).filter((form) => !keys.has(`${base}_${form}`)).map((form) => `${namespace}.${base}_${form}`));
}

// A plural key's count is always a quantity; a placeholder of another name can hold a year or an id, so only review sees those.
const RAW_COUNT = /\{\{\s*count\s*\}\}/;

/** Each text that shows `{{count}}` without `, number`, as `namespace.key`. */
export function unformattedCounts(namespace: string, catalog: Catalog): string[] {
  return leafTexts(catalog).filter(([, text]) => RAW_COUNT.test(text)).map(([key]) => `${namespace}.${key}`);
}

/** Each key of a namespace that no read names, itself, as a plural or through a group read whole. */
export function unreadKeys(namespace: string, catalog: Catalog, reads: readonly KeyRead[]): string[] {
  const read = new Set(reads.filter(({ path }) => path[0] === namespace).map(({ path }) => path.slice(1).join('.')));
  const named = (key: string) => {
    const segments = key.replace(PLURAL, '$1').split('.');
    return segments.some((_, index) => read.has(segments.slice(0, index + 1).join('.')));
  };
  return leafKeys(catalog).filter((key) => !named(key)).map((key) => `${namespace}.${key}`);
}

const TAG = /<\/?[A-Za-z][\w-]*(?=[\s/>])[^<>]*>/g;

/** A text's named tags, opening, closing and self-closing, by name only, sorted. */
const tagsOf = (text: string): string[] => [...text.matchAll(TAG)].map(([tag]) => tag.replace(/^(<\/?[\w-]+)[^>]*?(\/?)>$/, '$1$2>')).sort();

/**
 * Each key of a translated namespace whose named tags differ from English, as `namespace.key`. A plural form
 * English lacks (`_few`) is compared with English's `_other`.
 */
export function tagMismatches(namespace: string, english: Catalog, translated: Catalog): string[] {
  const englishTexts = new Map(leafTexts(english));
  return leafTexts(translated).flatMap(([key, text]) => {
    const source = englishTexts.get(key) ?? englishTexts.get(key.replace(PLURAL, '$1$2_other'));
    if (source === undefined) return [];
    return tagsOf(source).join() === tagsOf(text).join() ? [] : [`${namespace}.${key}`];
  });
}
