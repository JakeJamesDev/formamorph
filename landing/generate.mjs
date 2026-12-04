// Builds the formamorph.ai landing page, one page per language, from its template and the catalog.
//
//   node landing/generate.mjs [--out landing-dist]
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const { textDirection } = createRequire(import.meta.url)('../electron/uiLanguage.cjs');

export const TEMPLATE_FILE = join(HERE, 'template.html');
export const LOCALES_DIR = join(HERE, '../src/i18n/locales');
export const ENGLISH = 'en';
export const SITE_ORIGIN = 'https://formamorph.ai';

/** The namespaces a landing page reads: its own, and the account site's for the header. */
export const LANDING_NAMESPACES = ['landing', 'site'];

// `{{$.landing.a.b}}`, `{{json $.site.a.b}}`, `{{$.landing.a.b <tag>=<a href="…">}}` with one pair per named tag,
// and `name=Value` for each named value the text places.
const MARKER = /\{\{\s*(json\s+)?\$\.(landing|site)((?:\.[A-Za-z0-9_]+)+)((?:\s+(?:<[A-Za-z]+>=<[^<>]+>|[A-Za-z]+=[^\s{}<>]+))*)\s*\}\}/g;
const TAG_PAIR = /<([A-Za-z]+)>=(<([A-Za-z]+)[^<>]*>)/g;
const VALUE_PAIR = /(?:^|\s)([A-Za-z]+)=([^\s{}<>]+)/g;
const NAMED_TAG = /<(\/?)([A-Za-z]+)>/g;
// `{{page.lang}}` and the other values of the page being written.
const PAGE_MARKER = /\{\{\s*page\.([A-Za-z]+)\s*\}\}/g;

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The text at a dotted key, from the page's language or else English; a key neither has throws. */
function lookup(catalogs, namespace, key) {
  for (const catalog of catalogs) {
    const value = key.split('.').reduce((node, part) => (node !== null && typeof node === 'object' ? node[part] : undefined), catalog?.[namespace]);
    if (typeof value === 'string') return value;
  }
  throw new Error(`The ${namespace} namespace has no text at "${namespace}.${key}".`);
}

/** The text with each `{{name}}` the template gives a value for filled in; a value the text never places throws. */
function withValues(text, id, values) {
  let out = text;
  for (const [name, value] of values) {
    const placeholder = `{{${name}}}`;
    if (!out.includes(placeholder)) throw new Error(`"${id}" has no {{${name}}} for the value the template gives.`);
    out = out.split(placeholder).join(value);
  }
  return out;
}

/** Escaped text with each named tag swapped for the element the template maps it to; tags must pair and nest. */
function withTags(text, id, elements) {
  let out = '';
  let last = 0;
  const open = [];
  for (const match of text.matchAll(NAMED_TAG)) {
    const [whole, closing, name] = match;
    const element = elements.get(name);
    if (!element) throw new Error(`"${id}" uses the tag <${name}>, which the template does not map.`);
    if (closing && open.pop() !== name) throw new Error(`"${id}" closes <${name}> where it is not open.`);
    if (!closing) open.push(name);
    out += escapeHtml(text.slice(last, match.index)) + (closing ? `</${element.tag}>` : element.start);
    last = match.index + whole.length;
  }
  if (open.length) throw new Error(`"${id}" never closes <${open.at(-1)}>.`);
  return out + escapeHtml(text.slice(last));
}

/** A language's page path from the site root: English at the root, another language under its tag. */
const landingRoot = (language) => (language === ENGLISH ? '/' : `/${language}/`);

/** The head links that name every language version, and English as the default; none with one language. */
function alternateLinks(languages) {
  if (languages.length < 2) return '';
  const link = (hreflang, language) => `\n<link rel="alternate" hreflang="${escapeHtml(hreflang)}" href="${SITE_ORIGIN}${landingRoot(language)}">`;
  return languages.map((language) => link(language, language)).join('') + link('x-default', ENGLISH);
}

/** The values a page marker gives for one language's page. */
function pageValues(language, languages) {
  const direction = textDirection(language);
  return {
    lang: escapeHtml(language),
    dir: direction === 'ltr' ? '' : ` dir="${direction}"`,
    root: landingRoot(language),
    url: `${SITE_ORIGIN}${landingRoot(language)}`,
    alternates: alternateLinks(languages),
  };
}

/**
 * One language's page: every marker in the template replaced by its catalog text. The options name the page's
 * language, every language with a page, and the English namespaces a missing key falls back to.
 *
 * @param catalogs - The page language's landing namespaces
 */
export function renderLanding(template, catalogs, { language = ENGLISH, languages = [ENGLISH], fallback } = {}) {
  const chain = [catalogs, fallback];
  const values = pageValues(language, languages);
  const html = template
    .replace(PAGE_MARKER, (marker, name) => {
      if (!Object.hasOwn(values, name)) throw new Error(`The template has a page value the generator does not know: ${marker}`);
      return values[name];
    })
    .replace(MARKER, (_, json, namespace, path, pairs) => {
      const key = path.slice(1);
      const id = `${namespace}.${key}`;
      const elements = new Map([...pairs.matchAll(TAG_PAIR)].map(([, name, start, tag]) => [name, { start, tag }]));
      const named = [...pairs.replace(TAG_PAIR, '').matchAll(VALUE_PAIR)].map(([, name, value]) => [name, value]);
      const text = withValues(lookup(chain, namespace, key), id, named);
      if (json) {
        if (text.match(NAMED_TAG)) throw new Error(`"${id}" has a tag, which a script string cannot hold.`);
        // `<` is escaped so the text can never close the script element.
        return JSON.stringify(text).replace(/</g, '\\u003c');
      }
      return withTags(text, id, elements);
    });
  const stray = html.match(/\{\{\s*(?:json\s+)?\$\.[^}]*\}\}/);
  if (stray) throw new Error(`The template has a marker the generator cannot read: ${stray[0]}`);
  return html;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** One language's landing namespaces from a locales folder. */
export const readLandingCatalogs = (language = ENGLISH, localesDir = LOCALES_DIR) =>
  Object.fromEntries(LANDING_NAMESPACES.map((namespace) => [namespace, readJson(join(localesDir, language, `${namespace}.json`))]));

/** The languages with a landing page: every catalog language that has each landing namespace, English first. */
export function landingLanguages(localesDir = LOCALES_DIR) {
  const others = readdirSync(localesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== ENGLISH)
    .map((entry) => entry.name)
    .filter((language) => LANDING_NAMESPACES.every((namespace) => existsSync(join(localesDir, language, `${namespace}.json`))))
    .sort();
  return [ENGLISH, ...others];
}

/**
 * The template and every language's catalogs, ready to render one page each.
 *
 * @param extra - In-memory catalogs per language, added beside the folder's; the landing tests build the test language this way
 */
function loadLanding({ templateFile = TEMPLATE_FILE, localesDir = LOCALES_DIR, extra = {} } = {}) {
  const template = readFileSync(templateFile, 'utf8');
  const catalogs = new Map([...landingLanguages(localesDir).map((language) => [language, readLandingCatalogs(language, localesDir)]), ...Object.entries(extra)]);
  const languages = [...catalogs.keys()];
  const fallback = catalogs.get(ENGLISH);
  return { languages, render: (language) => renderLanding(template, catalogs.get(language), { language, languages, fallback }) };
}

/** Every language's page, with its path under the output folder. */
export function renderLandingPages(files = {}) {
  const { languages, render } = loadLanding(files);
  return languages.map((language) => ({ language, path: language === ENGLISH ? 'index.html' : `${language}/index.html`, html: render(language) }));
}

/** One language's page from the template and catalogs on disk, or undefined when that language has none. */
export function renderLandingPage(language = ENGLISH, files = {}) {
  const { languages, render } = loadLanding(files);
  return languages.includes(language) ? render(language) : undefined;
}

/** The English page from the template and catalogs on disk. */
export const renderEnglishLanding = (files = {}) => renderLandingPage(ENGLISH, files);

/** Whether a folder is the repository or one above it, which the generator must never clear. */
export function holdsRepository(folder) {
  const fromFolder = relative(resolve(folder), REPO_ROOT);
  return fromFolder === '' || (!fromFolder.startsWith('..') && !isAbsolute(fromFolder));
}

/** Writes every language's page under `out`, after clearing it so no earlier page survives a failure. Returns the files written. */
export function generateLanding(out, files = {}) {
  if (holdsRepository(out)) throw new Error(`Refusing to clear ${out}: it holds the repository.`);
  rmSync(out, { recursive: true, force: true });
  const pages = renderLandingPages(files);
  for (const { path, html } of pages) {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), html);
  }
  return pages.map(({ path }) => join(out, path));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const flag = process.argv.indexOf('--out');
  const out = resolve(flag >= 0 && process.argv[flag + 1] ? process.argv[flag + 1] : 'landing-dist');
  for (const file of generateLanding(out)) console.log(`landing: ${file}`);
}
