// Builds the formamorph.ai landing page from its template and the landing namespace of the catalog.
//
//   node landing/generate.mjs [--out landing-dist]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');

export const TEMPLATE_FILE = join(HERE, 'template.html');
export const ENGLISH_CATALOG_FILE = join(HERE, '../src/i18n/locales/en/landing.json');

// `{{$.landing.a.b}}`, `{{json $.landing.a.b}}`, or `{{$.landing.a.b <tag>=<a href="…">}}` with one pair per named tag.
const MARKER = /\{\{\s*(json\s+)?\$\.landing((?:\.[A-Za-z0-9_]+)+)((?:\s+<[A-Za-z]+>=<[^<>]+>)*)\s*\}\}/g;
const TAG_PAIR = /<([A-Za-z]+)>=(<([A-Za-z]+)[^<>]*>)/g;
const NAMED_TAG = /<(\/?)([A-Za-z]+)>/g;

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The text at a dotted key of the namespace; a missing key or a non-text value throws. */
function lookup(catalog, key) {
  const value = key.split('.').reduce((node, part) => (node !== null && typeof node === 'object' ? node[part] : undefined), catalog);
  if (typeof value !== 'string') throw new Error(`The landing namespace has no text at "landing.${key}".`);
  return value;
}

/** Escaped text with each named tag swapped for the element the template maps it to; tags must pair and nest. */
function withTags(text, key, elements) {
  let out = '';
  let last = 0;
  const open = [];
  for (const match of text.matchAll(NAMED_TAG)) {
    const [whole, closing, name] = match;
    const element = elements.get(name);
    if (!element) throw new Error(`"landing.${key}" uses the tag <${name}>, which the template does not map.`);
    if (closing && open.pop() !== name) throw new Error(`"landing.${key}" closes <${name}> where it is not open.`);
    if (!closing) open.push(name);
    out += escapeHtml(text.slice(last, match.index)) + (closing ? `</${element.tag}>` : element.start);
    last = match.index + whole.length;
  }
  if (open.length) throw new Error(`"landing.${key}" never closes <${open.at(-1)}>.`);
  return out + escapeHtml(text.slice(last));
}

/** The page: every marker in the template replaced by its catalog text. */
export function renderLanding(template, catalog) {
  const html = template.replace(MARKER, (_, json, path, pairs) => {
    const key = path.slice(1);
    const text = lookup(catalog, key);
    if (json) {
      if (text.match(NAMED_TAG)) throw new Error(`"landing.${key}" has a tag, which a script string cannot hold.`);
      // `<` is escaped so the text can never close the script element.
      return JSON.stringify(text).replace(/</g, '\\u003c');
    }
    const elements = new Map([...pairs.matchAll(TAG_PAIR)].map(([, name, start, tag]) => [name, { start, tag }]));
    return withTags(text, key, elements);
  });
  const stray = html.match(/\{\{\s*(?:json\s+)?\$\.[^}]*\}\}/);
  if (stray) throw new Error(`The template has a marker the generator cannot read: ${stray[0]}`);
  return html;
}

/** The English page from the template and catalog on disk. */
export const renderEnglishLanding = ({ templateFile = TEMPLATE_FILE, catalogFile = ENGLISH_CATALOG_FILE } = {}) =>
  renderLanding(readFileSync(templateFile, 'utf8'), JSON.parse(readFileSync(catalogFile, 'utf8')));

/** Whether a folder is the repository or one above it, which the generator must never clear. */
export function holdsRepository(folder) {
  const fromFolder = relative(resolve(folder), REPO_ROOT);
  return fromFolder === '' || (!fromFolder.startsWith('..') && !isAbsolute(fromFolder));
}

/** Writes the English page to `<out>/index.html`, after clearing `out` so no earlier page survives a failure. */
export function generateLanding(out, files = {}) {
  if (holdsRepository(out)) throw new Error(`Refusing to clear ${out}: it holds the repository.`);
  rmSync(out, { recursive: true, force: true });
  const html = renderEnglishLanding(files);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'index.html'), html);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const flag = process.argv.indexOf('--out');
  const out = resolve(flag >= 0 && process.argv[flag + 1] ? process.argv[flag + 1] : 'landing-dist');
  generateLanding(out);
  console.log(`landing: ${join(out, 'index.html')}`);
}
