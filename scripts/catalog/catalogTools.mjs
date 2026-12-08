// Catalog tooling for translation corrections: string states, language summaries, the snapshot body, drafts, the export.
// Plain functions over catalog folders (`<folder>/<namespace>.json`); `cli.mjs` wraps them. No app code imports this.
// A catalog is one folder, or a list of folders whose namespaces never overlap; a language's list runs parallel to English's.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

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

/** A catalog's folders as a list. */
const foldersOf = (catalog) => (Array.isArray(catalog) ? catalog : [catalog]);

/** Whether a catalog is English's own. */
const isEnglish = (englishCatalog, catalog) => foldersOf(catalog)[0] === foldersOf(englishCatalog)[0];

/** The namespaces of a catalog folder, the status file left out; none for a folder that does not exist yet. */
export function namespacesIn(folder) {
  if (!existsSync(folder)) return [];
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

/** Every namespace of a catalog as its raw nested JSON; throws when two folders hold one namespace. */
function readRaw(catalog) {
  const raw = {};
  for (const folder of foldersOf(catalog)) {
    for (const namespace of namespacesIn(folder)) {
      if (namespace in raw) throw new Error(`Two catalog folders hold the namespace ${namespace}; the second is ${folder}.`);
      raw[namespace] = readJson(join(folder, `${namespace}.json`));
    }
  }
  return raw;
}

/** Every namespace of a catalog as its strings. */
export function readStrings(catalog) {
  return Object.fromEntries(Object.entries(readRaw(catalog)).map(([namespace, raw]) => [namespace, stringsOf(raw)]));
}

/** The folder of a catalog that holds a namespace: the one parallel to the English folder that holds it, else the first. */
const homeOf = (englishCatalog, catalog, namespace) => {
  if (foldersOf(catalog).length !== foldersOf(englishCatalog).length) throw new Error(`A catalog needs one folder per English folder; ${foldersOf(catalog)[0]} has ${foldersOf(catalog).length}.`);
  const index = foldersOf(englishCatalog).findIndex((folder) => existsSync(join(folder, `${namespace}.json`)));
  return foldersOf(catalog)[Math.max(index, 0)];
};

/** The hash of a string's English text that a translation records. */
export function englishHash(entry) {
  const source = 'forms' in entry ? JSON.stringify(entry.forms) : entry.text;
  return createHash('sha256').update(source).digest('hex').slice(0, 16);
}

/** The status files of a language's folders, merged; `{}` when it has none. */
export function readStatus(catalog) {
  return Object.assign(
    {},
    ...foldersOf(catalog).map((folder) => {
      const file = join(folder, STATUS_FILE);
      return existsSync(file) ? readJson(file) : {};
    }),
  );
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
  const language = foldersOf(folder)[0].split(/[\\/]/).filter(Boolean).at(-1);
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
  const translations = isEnglish(englishFolder, folder) ? terms : (readStrings(folder)[TERMS_NAMESPACE] ?? {});
  return matchTerms(englishText, terms, translations);
}

/** `termsIn` over a term list already read. */
function matchTerms(englishText, terms, translations) {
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
  if (isEnglish(englishFolder, folder)) throw new Error('English has no status file.');
  const { english, strings, status } = readLanguage(englishFolder, folder);
  const missing = keys.filter(({ namespace, key }) => !strings[namespace]?.[key]).map(({ namespace, key }) => keyName(namespace, key));
  if (missing.length) throw new Error(`The catalog does not hold ${missing.join(', ')}.`);
  for (const { namespace, key } of keys) (status[namespace] ??= {})[key] = { state, hash: englishHash(english[namespace][key]) };
  // Each folder's status file holds the namespaces of that folder.
  for (const home of foldersOf(folder)) {
    const namespaces = Object.keys(status).filter((namespace) => homeOf(englishFolder, folder, namespace) === home).sort();
    if (!namespaces.length && !existsSync(join(home, STATUS_FILE))) continue;
    const sorted = Object.fromEntries(namespaces.map((namespace) => [namespace, Object.fromEntries(Object.keys(status[namespace]).sort().map((key) => [key, status[namespace][key]]))]));
    writeJson(join(home, STATUS_FILE), sorted);
  }
}

const writeJson = (file, value) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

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

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// The server's text rules, copied from FormamorphServer src/utils/translationText.js; exportCorrections.test.ts pins the two.
const PLACEHOLDER = /\{\{[^{}]*\}\}|<\/?[A-Za-z0-9_-]+\s*\/?>/g;
const placeholdersOf = (text) => [...new Set(text.match(PLACEHOLDER) ?? [])];
const isCount = (placeholder) => /^\{\{\s*-?\s*count\s*(,[^}]*)?\}\}$/.test(placeholder);

/** The cardinal plural forms a language needs, as i18next picks them at runtime. */
export const pluralFormsOf = (language) => new Intl.PluralRules(language).resolvedOptions().pluralCategories;

/** Why an entry does not fit its string's English, as the server's coded refusal, or null when it fits. */
export function placeholderProblem(english, entry, language) {
  if (!('forms' in english)) {
    if (typeof entry.text !== 'string' || !entry.text.trim()) return { code: 'CORRECTION_TEXT_REQUIRED', params: {} };
    const missing = placeholdersOf(english.text).find((placeholder) => !entry.text.includes(placeholder));
    return missing ? { code: 'CORRECTION_PLACEHOLDER_MISSING', params: { placeholder: missing } } : null;
  }
  const sent = entry.forms;
  if (!isObject(sent)) return { code: 'CORRECTION_FORMS_REQUIRED', params: {} };
  const needed = pluralFormsOf(language);
  const unknown = Object.keys(sent).find((form) => !needed.includes(form));
  if (unknown) return { code: 'CORRECTION_UNKNOWN_FORM', params: { form: unknown } };
  const absent = needed.find((form) => typeof sent[form] !== 'string' || !sent[form].trim());
  if (absent) return { code: 'CORRECTION_FORM_MISSING', params: { form: absent } };
  // Every English placeholder in every form, except a count that only the `other` form must keep.
  const required = placeholdersOf(Object.values(english.forms).join('\n'));
  for (const form of needed) {
    const missing = required.find((placeholder) => (form === 'other' || !isCount(placeholder)) && !sent[form].includes(placeholder));
    if (missing) return { code: 'CORRECTION_FORM_PLACEHOLDER_MISSING', params: { placeholder: missing, form } };
  }
  return null;
}

const PROBLEM_TEXT = {
  CORRECTION_TEXT_REQUIRED: () => 'English is not a plural string, and the text has no plain text',
  CORRECTION_FORMS_REQUIRED: () => 'English is a plural string, and the text has no plural forms',
  CORRECTION_UNKNOWN_FORM: ({ form }) => `the language has no "${form}" form`,
  CORRECTION_FORM_MISSING: ({ form }) => `the "${form}" form is missing`,
  CORRECTION_PLACEHOLDER_MISSING: ({ placeholder }) => `the text drops ${placeholder} of the English`,
  CORRECTION_FORM_PLACEHOLDER_MISSING: ({ placeholder, form }) => `the "${form}" form drops ${placeholder} of the English`,
};

const sameEntry = (a, b) => {
  if (!a || !b || 'forms' in a !== 'forms' in b) return false;
  const norm = (text) => text.trim().normalize('NFC');
  if (!('forms' in a)) return norm(a.text) === norm(b.text);
  const forms = Object.keys(a.forms);
  return forms.length === Object.keys(b.forms).length && forms.every((form) => typeof b.forms[form] === 'string' && norm(a.forms[form]) === norm(b.forms[form]));
};

/** Whether a JSON name is one leaf of a key: the key itself, or one of its plural forms. */
const isLeafOf = (name, last) => {
  if (name === last) return true;
  const plural = name.match(PLURAL_SUFFIX);
  return Boolean(plural) && name.slice(0, plural.index) === last;
};

/** Reorders an object's own names in place, by their place in English; names English lacks keep their order at the end. */
const orderLike = (node, englishNode) => {
  if (!isObject(englishNode)) return;
  const englishNames = Object.keys(englishNode);
  const rank = (name) => {
    const index = englishNames.findIndex((englishName) => englishName === name || (isLeafOf(englishName, name.replace(PLURAL_SUFFIX, '')) && isLeafOf(name, englishName.replace(PLURAL_SUFFIX, ''))));
    return index === -1 ? englishNames.length : index;
  };
  const entries = Object.entries(node).map((entry, index) => ({ entry, index })).sort((a, b) => rank(a.entry[0]) - rank(b.entry[0]) || a.index - b.index);
  for (const name of Object.keys(node)) delete node[name];
  for (const { entry: [name, value] } of entries) node[name] = value;
};

/** Writes one string's entry into a nested catalog, in the place of its old leaves, or in English's order when new. */
function setEntry(catalog, englishCatalog, key, entry) {
  const parts = key.split('.');
  const last = parts.pop();
  let node = catalog;
  let englishNode = englishCatalog;
  for (const part of parts) {
    if (!isObject(node[part])) {
      node[part] = {};
      orderLike(node, englishNode);
    }
    node = node[part];
    englishNode = isObject(englishNode) ? englishNode[part] : undefined;
  }
  const leaves = 'forms' in entry ? Object.fromEntries(Object.entries(entry.forms).map(([form, text]) => [`${last}_${form}`, text])) : { [last]: entry.text };
  const rebuilt = {};
  let placed = false;
  for (const [name, value] of Object.entries(node)) {
    if (!isLeafOf(name, last)) rebuilt[name] = value;
    else if (!placed) {
      Object.assign(rebuilt, leaves);
      placed = true;
    }
  }
  if (!placed) Object.assign(rebuilt, leaves);
  for (const name of Object.keys(node)) delete node[name];
  Object.assign(node, rebuilt);
  if (!placed) orderLike(node, englishNode);
}

/** The hash of the English a decision was made against, its forms put in CLDR order first. */
const decidedHash = (entry) =>
  englishHash('forms' in entry ? { forms: Object.fromEntries(Object.entries(entry.forms).sort(([a], [b]) => formRank(a) - formRank(b))) } : entry);

const problemText = (problem) => PROBLEM_TEXT[problem.code](problem.params);

/**
 * Writes accepted corrections into the catalogs and marks each written or confirmed string `reviewed`.
 * English goes first; a translation decided against English other than the catalog's at write time is not written.
 * `folderOf(language)` gives a language's catalog (parallel to `englishFolder`) or null; `testsFor(keys)` gives `namespace:key` → test files.
 * Returns the change report: one entry per item, in the list's order.
 */
export function exportCorrections({ englishFolder, folderOf, items, skip = [], testsFor = () => ({}) }) {
  for (const item of items) {
    const fits = item && item.id != null && item.language && item.namespace && item.key && isObject(item.accepted) && ('text' in item.accepted || 'forms' in item.accepted);
    if (!fits) throw new Error(`An accepted item lacks an id, language, namespace, key or accepted text: ${JSON.stringify(item)}`);
  }
  const skipped = new Set(skip.map(String));
  const report = new Map();
  const place = (item) => ({ id: item.id, language: item.language, namespace: item.namespace, key: item.key });
  const notWritten = (item, reason) => report.set(item, { ...place(item), outcome: 'not-written', reason });
  /** Records the item's outcome against the catalog's current entry; true when its text must be written. */
  const decide = (item, current) => {
    if (sameEntry(current, item.accepted)) {
      report.set(item, { ...place(item), outcome: 'reviewed-no-change' });
      return false;
    }
    report.set(item, { ...place(item), outcome: 'changed', old: current, new: item.accepted, backTranslation: '' });
    return true;
  };

  const active = items.filter((item) => {
    if (!skipped.has(String(item.id))) return true;
    report.set(item, { ...place(item), outcome: 'skipped' });
    return false;
  });

  // English first, so each translation is checked against the English that ships with it.
  const englishRaw = readRaw(englishFolder);
  const englishChanges = [];
  for (const item of active.filter(({ language }) => language === 'en')) {
    const current = stringsOf(englishRaw[item.namespace] ?? {})[item.key];
    const problem = current && placeholderProblem(current, item.accepted, 'en');
    if (!current) notWritten(item, 'the key is gone');
    else if (item.english && decidedHash(item.english) !== englishHash(current)) notWritten(item, 'English changed');
    else if (problem) notWritten(item, problemText(problem));
    else if (decide(item, current)) {
      setEntry(englishRaw[item.namespace], englishRaw[item.namespace], item.key, item.accepted);
      englishChanges.push(report.get(item));
    }
  }
  for (const namespace of new Set(englishChanges.map(({ namespace }) => namespace))) writeJson(join(homeOf(englishFolder, englishFolder, namespace), `${namespace}.json`), englishRaw[namespace]);
  if (englishChanges.length) {
    const tests = testsFor(englishChanges.map(({ namespace, key }) => ({ namespace, key })));
    for (const change of englishChanges) change.tests = tests[keyName(change.namespace, change.key)] ?? [];
  }

  const english = readStrings(englishFolder);
  const byLanguage = new Map();
  for (const item of active.filter(({ language }) => language !== 'en')) {
    const folder = folderOf(item.language);
    const englishEntry = english[item.namespace]?.[item.key];
    const problem = englishEntry && placeholderProblem(englishEntry, item.accepted, item.language);
    if (!folder) notWritten(item, `no catalog folder for ${item.language}`);
    else if (!englishEntry) notWritten(item, 'the key is gone');
    else if (!item.english) notWritten(item, 'the server sent no English for the decision');
    else if (decidedHash(item.english) !== englishHash(englishEntry)) notWritten(item, 'English changed');
    else if (problem) notWritten(item, problemText(problem));
    else {
      if (!byLanguage.has(item.language)) byLanguage.set(item.language, { folder, items: [] });
      byLanguage.get(item.language).items.push(item);
    }
  }

  for (const [, { folder, items: languageItems }] of byLanguage) {
    const strings = readStrings(folder);
    const raw = {};
    for (const item of languageItems) {
      if (!decide(item, strings[item.namespace]?.[item.key] ?? null)) continue;
      const file = join(homeOf(englishFolder, folder, item.namespace), `${item.namespace}.json`);
      raw[item.namespace] ??= existsSync(file) ? readJson(file) : {};
      setEntry(raw[item.namespace], englishRaw[item.namespace], item.key, item.accepted);
    }
    for (const [namespace, catalog] of Object.entries(raw)) writeJson(join(homeOf(englishFolder, folder, namespace), `${namespace}.json`), catalog);
    markStrings(englishFolder, folder, languageItems.map(({ namespace, key }) => ({ namespace, key })), 'reviewed');
  }

  return { entries: items.map((item) => report.get(item)) };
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

/** The plural forms a string still lacks (`[]` for a plain string with no text), or null when it lacks nothing. */
const absentFormsOf = (englishEntry, current, needed) => {
  if (!current) return 'forms' in englishEntry ? needed : [];
  if (!('forms' in englishEntry) || !('forms' in current)) return null;
  const absent = needed.filter((form) => typeof current.forms[form] !== 'string' || !current.forms[form].trim());
  return absent.length ? absent : null;
};

/** English namespaces with the term list first, so drafts of the other strings can follow its terms. */
const draftOrder = (english) => Object.keys(english).sort((a, b) => Number(b === TERMS_NAMESPACE) - Number(a === TERMS_NAMESPACE) || a.localeCompare(b));

/** The strings a language lacks, term list first: English, the forms to write, the forms it keeps, and its terms. */
export function missingStrings(englishFolder, folder, language) {
  const { english, strings } = readLanguage(englishFolder, folder);
  const needed = pluralFormsOf(language);
  const terms = english[TERMS_NAMESPACE] ?? {};
  const translations = strings[TERMS_NAMESPACE] ?? {};
  const missing = [];
  for (const namespace of draftOrder(english)) {
    for (const [key, entry] of Object.entries(english[namespace])) {
      const current = strings[namespace]?.[key];
      const absent = absentFormsOf(entry, current, needed);
      if (!absent) continue;
      const source = 'forms' in entry ? entry.forms : entry.text;
      const found = matchTerms(source, terms, translations).filter((term) => namespace !== TERMS_NAMESPACE || term.key !== key);
      missing.push({
        namespace,
        key,
        english: source,
        ...('forms' in entry && { forms: absent }),
        ...(current?.forms && { present: current.forms }),
        terms: found,
      });
    }
  }
  return missing;
}

/** Writes drafts for strings with no translation (absent plural forms only) and marks them `draft`; the rest fail with a reason. */
export function writeDrafts({ englishFolder, folder, language, drafts }) {
  if (isEnglish(englishFolder, folder)) throw new Error('English takes no drafts.');
  const { english, strings } = readLanguage(englishFolder, folder);
  const needed = pluralFormsOf(language);
  const englishRaw = readRaw(englishFolder);
  const raw = {};
  const written = [];
  const failed = [];
  for (const draft of drafts) {
    const { namespace, key } = isObject(draft) ? draft : {};
    const fail = (reason) => failed.push({ namespace, key, reason });
    const englishEntry = english[namespace]?.[key];
    if (!englishEntry) {
      fail('English holds no such string');
      continue;
    }
    const current = strings[namespace]?.[key];
    if (!absentFormsOf(englishEntry, current, needed)) {
      fail('the string already has a translation');
      continue;
    }
    const drafted = 'forms' in draft ? { forms: isObject(draft.forms) && current?.forms ? { ...draft.forms, ...current.forms } : draft.forms } : { text: draft.text };
    const problem = placeholderProblem(englishEntry, drafted, language);
    if (problem) {
      fail(problemText(problem));
      continue;
    }
    if ('forms' in drafted) drafted.forms = Object.fromEntries(Object.entries(drafted.forms).sort(([a], [b]) => formRank(a) - formRank(b)));
    const file = join(homeOf(englishFolder, folder, namespace), `${namespace}.json`);
    raw[namespace] ??= existsSync(file) ? readJson(file) : {};
    setEntry(raw[namespace], englishRaw[namespace], key, drafted);
    (strings[namespace] ??= {})[key] = drafted;
    written.push({ namespace, key });
  }
  for (const [namespace, catalog] of Object.entries(raw)) writeJson(join(homeOf(englishFolder, folder, namespace), `${namespace}.json`), catalog);
  if (written.length) markStrings(englishFolder, folder, written, 'draft');
  return { written, failed };
}

/** Whether a change report entry takes a back-translation: a written change in a language other than English. */
export const needsBackTranslation = (entry) => entry?.outcome === 'changed' && entry.language !== 'en';

/** Fills back-translations into a change report in place, by entry id; returns the ids that still lack one. */
export function fillBackTranslations(report, texts) {
  const open = new Map(report.entries.filter(needsBackTranslation).map((entry) => [String(entry.id), entry]));
  const unknown = Object.keys(texts).filter((id) => !open.has(id));
  if (unknown.length) throw new Error(`No change outside English has the id ${unknown.join(', ')}.`);
  for (const [id, text] of Object.entries(texts)) {
    if (typeof text !== 'string' || !text.trim()) throw new Error(`The back-translation of ${id} is empty.`);
    open.get(id).backTranslation = text.trim();
  }
  return { missing: [...open.values()].filter((entry) => !entry.backTranslation?.trim()).map((entry) => entry.id) };
}
