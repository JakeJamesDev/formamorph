// Catalog tooling for translation corrections: string states, language summaries, the snapshot body.
// Plain functions over catalog folders (`<folder>/<namespace>.json`); `cli.mjs` wraps them. No app code imports this.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const STATUS_FILE = 'status.json';
export const TERMS_NAMESPACE = 'terms';
export const STORED_STATES = ['draft', 'reviewed'];

/** The catalog folders of the repo. A language lives in one of them; English lives in the first. */
export const CATALOG_ROOTS = ['src/i18n/locales', 'src/i18n/testLocales'];
export const ENGLISH_FOLDER = 'src/i18n/locales/en';

const PLURAL_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];
const PLURAL_SUFFIX = new RegExp(`_((?:ordinal_)?(?:${PLURAL_FORMS.join('|')}))$`);
const formRank = (form) => (form.startsWith('ordinal_') ? PLURAL_FORMS.length : 0) + PLURAL_FORMS.indexOf(form.replace('ordinal_', ''));

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** The namespaces of a catalog folder, the status file left out. */
export function namespacesIn(folder) {
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json') && name !== STATUS_FILE)
    .map((name) => name.slice(0, -'.json'.length))
    .sort();
}

/** One namespace as its strings: dotted key without plural suffix → `{ text }` or `{ forms }`, forms in CLDR order. */
export function stringsOf(catalog) {
  const out = {};
  const walk = (node, prefix) => {
    for (const [name, value] of Object.entries(node)) {
      const key = prefix ? `${prefix}.${name}` : name;
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) walk(value, key);
      else {
        const plural = key.match(PLURAL_SUFFIX);
        if (!plural) out[key] = { text: String(value) };
        else {
          const base = key.slice(0, plural.index);
          out[base] = { forms: { ...out[base]?.forms, [plural[1]]: String(value) } };
        }
      }
    }
  };
  walk(catalog, '');
  for (const entry of Object.values(out)) {
    if (entry.forms) entry.forms = Object.fromEntries(Object.entries(entry.forms).sort(([a], [b]) => formRank(a) - formRank(b)));
  }
  return out;
}

/** Every namespace of a folder as its strings. */
export function readStrings(folder) {
  return Object.fromEntries(namespacesIn(folder).map((namespace) => [namespace, stringsOf(readJson(join(folder, `${namespace}.json`)))]));
}

/** The hash of a string's English text that a translation records. */
export function englishHash(entry) {
  const source = 'forms' in entry ? JSON.stringify(entry.forms) : entry.text;
  return createHash('sha256').update(source).digest('hex').slice(0, 16);
}

/** The status file of a language folder, `{}` when it has none. */
export function readStatus(folder) {
  const file = join(folder, STATUS_FILE);
  return existsSync(file) ? readJson(file) : {};
}

const keyName = (namespace, key) => `${namespace}:${key}`;

/** Every disagreement between English, a language's catalogs and its status file, one line each. */
function problemsOf(english, strings, status, language) {
  const problems = [];
  for (const [namespace, entries] of Object.entries(strings)) {
    for (const key of Object.keys(entries)) {
      if (!english[namespace]?.[key]) problems.push(`The ${language} catalog holds ${keyName(namespace, key)}, which English does not.`);
    }
  }
  for (const [namespace, entries] of Object.entries(status)) {
    for (const [key, entry] of Object.entries(entries)) {
      const name = keyName(namespace, key);
      if (!english[namespace]?.[key]) problems.push(`The ${language} status file names ${name}, which English does not hold.`);
      else if (!strings[namespace]?.[key]) problems.push(`The ${language} status file names ${name}, which the ${language} catalog does not hold.`);
      if (!STORED_STATES.includes(entry?.state)) problems.push(`The ${language} status file gives ${name} the state "${entry?.state}"; a stored state is ${STORED_STATES.join(' or ')}.`);
      if (typeof entry?.hash !== 'string') problems.push(`The ${language} status file gives ${name} no hash.`);
    }
  }
  return problems;
}

/** A language's catalogs and status file, checked against English; throws with every problem, each naming its key. */
function readLanguage(englishFolder, folder) {
  const english = readStrings(englishFolder);
  const strings = readStrings(folder);
  const status = readStatus(folder);
  const language = folder.split(/[\\/]/).filter(Boolean).at(-1);
  const problems = problemsOf(english, strings, status, language);
  if (problems.length) throw new Error(problems.join('\n'));
  return { english, strings, status };
}

const stateOf = (stored, englishEntry) => {
  if (!stored) return 'draft';
  return stored.hash === englishHash(englishEntry) ? stored.state : 'needs-review';
};

/** The states of a read language: namespace → key → `draft`, `reviewed` or `needs-review`. */
const statesOf = ({ english, strings, status }) =>
  Object.fromEntries(
    Object.entries(strings).map(([namespace, entries]) => [
      namespace,
      Object.fromEntries(Object.keys(entries).map((key) => [key, stateOf(status[namespace]?.[key], english[namespace][key])])),
    ]),
  );

/** The state of every string a language translates: namespace → key → `draft`, `reviewed` or `needs-review`. */
export function languageStatus(englishFolder, folder) {
  return statesOf(readLanguage(englishFolder, folder));
}

/** Whether a language holds any draft string, and its reviewed share of all English strings without the term list. */
export function languageSummary(englishFolder, folder) {
  const language = readLanguage(englishFolder, folder);
  const states = Object.entries(statesOf(language));
  const total = Object.entries(language.english).filter(([namespace]) => namespace !== TERMS_NAMESPACE).reduce((sum, [, entries]) => sum + Object.keys(entries).length, 0);
  const reviewed = states.filter(([namespace]) => namespace !== TERMS_NAMESPACE).flatMap(([, entries]) => Object.values(entries)).filter((state) => state === 'reviewed').length;
  return { draft: states.some(([, entries]) => Object.values(entries).includes('draft')), reviewedShare: total ? reviewed / total : 0 };
}

/** The term list entries whose English term is a whole word or phrase of a string's English text or forms, ignoring case. */
export function termsIn(englishText, englishFolder, folder) {
  const terms = readStrings(englishFolder)[TERMS_NAMESPACE] ?? {};
  const translations = folder === englishFolder ? terms : (readStrings(folder)[TERMS_NAMESPACE] ?? {});
  const texts = typeof englishText === 'string' ? [englishText] : Object.values(englishText);
  return Object.entries(terms)
    .filter(([, entry]) => {
      const term = 'text' in entry ? entry.text : entry.forms.other;
      const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'iu');
      return texts.some((text) => pattern.test(text));
    })
    .map(([key, entry]) => ({ key, english: 'text' in entry ? entry.text : entry.forms, translation: (translations[key] && ('text' in translations[key] ? translations[key].text : translations[key].forms)) ?? null }));
}

/** Records a state for each named string against its current English hash, and rewrites the status file sorted. */
export function markStrings(englishFolder, folder, keys, state) {
  if (!STORED_STATES.includes(state)) throw new Error(`"${state}" is no stored state; use ${STORED_STATES.join(' or ')}.`);
  if (folder === englishFolder) throw new Error('English has no status file.');
  const { english, strings, status } = readLanguage(englishFolder, folder);
  const missing = keys.filter(({ namespace, key }) => !strings[namespace]?.[key]).map(({ namespace, key }) => keyName(namespace, key));
  if (missing.length) throw new Error(`The catalog does not hold ${missing.join(', ')}.`);
  for (const { namespace, key } of keys) (status[namespace] ??= {})[key] = { state, hash: englishHash(english[namespace][key]) };
  const sorted = Object.fromEntries(
    Object.keys(status).sort().map((namespace) => [namespace, Object.fromEntries(Object.keys(status[namespace]).sort().map((key) => [key, status[namespace][key]]))]),
  );
  writeFileSync(join(folder, STATUS_FILE), `${JSON.stringify(sorted, null, 2)}\n`);
}

/** Every string a language translates, as `{ namespace, key }`. */
export function translatedKeys(folder) {
  return Object.entries(readStrings(folder)).flatMap(([namespace, entries]) => Object.keys(entries).map((key) => ({ namespace, key })));
}

/** The snapshot upload body: English with `text` or `forms`, every other language with its `state` too. */
export function catalogSnapshot(release, englishFolder, languages) {
  const body = { release, languages: { en: readStrings(englishFolder) } };
  for (const [language, folder] of Object.entries(languages)) {
    const read = readLanguage(englishFolder, folder);
    const { strings } = read;
    const states = statesOf(read);
    body.languages[language] = Object.fromEntries(
      Object.entries(strings).map(([namespace, entries]) => [
        namespace,
        Object.fromEntries(Object.entries(entries).map(([key, entry]) => [key, { ...entry, state: states[namespace][key] }])),
      ]),
    );
  }
  return body;
}

/** The languages of one catalog root other than English: code → folder. */
export function languagesIn(root) {
  if (!existsSync(root)) return {};
  return Object.fromEntries(
    readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== 'en')
      .map((entry) => [entry.name, join(root, entry.name)]),
  );
}
