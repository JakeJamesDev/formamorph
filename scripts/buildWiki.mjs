// Builds the GitHub wiki's files from docs/: `node scripts/buildWiki.mjs <docsDir> <wikiDir>` (publish-wiki.yml).
// GitHub shows the `_Sidebar.md` in a page's own folder before the root one, and page URLs ignore folders. So each
// page docs/_Sidebar.md lists gets a folder with its own sidebar, and unlisted pages use the root sidebar.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { docHeadings, forEachProseLine, KEYWORD_LINE, plainText } from '../src/lib/docs/headingAnchors.ts';

const SIDEBAR = '_Sidebar';
// The wiki's landing page must stay at the root.
const HOME = 'Home';
const FOLDER_PREFIX = 'page-';
const MIN_SECTIONS = 3;
const SKIPPED_HEADINGS = new Set(['Related']);
// Lookup pages, each with the heading level whose sections start closed.
const COLLAPSED = new Map([['Scripts-Reference', 3], ['WorldFormat', 2]]);
// GitHub's real heading id. A browser opens a closed section only for a link to the real id.
const ID_PREFIX = 'user-content-';
const BACK_TO_TOP = '<p align="right"><a href="#top">↑ Back to top</a></p>';
const SECTION_LINK = /\]\(([^)#\s]*)#([^)\s]+)\)/g;

const ITEM = /^( *)- \[(.+)\]\(([^)\s]+)\)\s*$/;
const GROUP = /^\*\*(.+)\*\*\s*$/;

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (href, text) => `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
const sectionHash = (page, anchor) => `#${COLLAPSED.has(page) ? ID_PREFIX : ''}${anchor}`;
const list = (items) => `<ul>\n${items.join('\n')}\n</ul>`;
const details = (open, summary, body) => `<details${open ? ' open' : ''}><summary>${summary}</summary>\n${body}\n</details>`;

/** docs/_Sidebar.md as { title, blocks }: a block is a rule, or a list of items with an optional group name. */
export function parseSidebar(markdown) {
  let title = '';
  const blocks = [];
  markdown.split(/\r?\n/).forEach((line, index) => {
    if (line.trim() === '') return;
    const item = ITEM.exec(line);
    const group = GROUP.exec(line);
    if (line.startsWith('### ')) title = line.slice(4).trim();
    else if (line.trim() === '---') blocks.push({ rule: true });
    else if (group) blocks.push({ name: group[1], items: [] });
    else if (item) {
      const entry = { label: item[2], href: item[3], children: [] };
      if (!blocks.at(-1)?.items) blocks.push({ name: null, items: [] });
      const { items } = blocks.at(-1);
      if (item[1] === '') items.push(entry);
      else if (item[1].length === 2 && items.length > 0) items.at(-1).children.push(entry);
      else throw new Error(`${SIDEBAR}:${index + 1} is nested too deep: ${line.trim()}`);
    } else throw new Error(`${SIDEBAR}:${index + 1} is not a group, link or rule: ${line.trim()}`);
  });
  return { title, blocks };
}

/** A page's `##` sections with their `###` children. A `###` name the page repeats tells the reader nothing, so it is left out. */
export function pageSections(markdown) {
  const headings = docHeadings(markdown).map((h) => ({ level: h.level, text: plainText(h.text), anchor: h.anchor, children: [] }));
  const uses = new Map();
  for (const { text } of headings) uses.set(text, (uses.get(text) ?? 0) + 1);
  const sections = [];
  for (const heading of headings) {
    if (heading.level === 2) sections.push(heading);
    else if (heading.level === 3 && sections.length > 0 && uses.get(heading.text) === 1) sections.at(-1).children.push(heading);
  }
  return sections.filter((section) => !SKIPPED_HEADINGS.has(section.text));
}

/** The collapsible section list of a page, or '' when the page is too short to need one. */
function sectionList(page, markdown) {
  const sections = pageSections(markdown);
  const count = sections.reduce((sum, section) => sum + 1 + section.children.length, 0);
  if (count < MIN_SECTIONS) return '';
  const row = ({ anchor, text, children }) =>
    `<li>${link(sectionHash(page, anchor), text)}${children.length > 0 ? `\n${list(children.map(row))}\n` : ''}</li>`;
  return details(false, 'On this page', list(sections.map(row)));
}

const holds = (item, page) => page !== null && (item.href === page || item.children.some((child) => holds(child, page)));

/**
 * The sidebar as `page` shows it: its group open, its name marked, and its subpages or else its main sections listed.
 * Only groups collapse, because GitHub shows a bullet beside a collapsible row. A null page marks nothing and opens every group.
 */
export function renderSidebar(sidebar, page = null, markdown = '') {
  const sections = pageSections(markdown);
  const sectionRows = sections.length < MIN_SECTIONS ? [] : sections.map(({ anchor, text }) => `<li>${link(sectionHash(page, anchor), text)}</li>`);
  const row = (item) => {
    const current = item.href === page;
    const name = current ? `<mark><b>&nbsp;${escapeHtml(item.label)}&nbsp;</b></mark>` : link(item.href, item.label);
    const rows = item.children.length > 0 ? (holds(item, page) ? item.children.map(row) : []) : current ? sectionRows : [];
    return `<li>${name}${rows.length > 0 ? `\n${list(rows)}\n` : ''}</li>`;
  };
  const blocks = sidebar.blocks.map((block) => {
    if (block.rule) return '<hr>';
    const items = list(block.items.map(row));
    return block.name === null ? items : details(page === null || block.items.some((item) => holds(item, page)), `<h3>${escapeHtml(block.name)}</h3>`, items);
  });
  return `### ${sidebar.title}\n\n${blocks.join('\n\n')}\n`;
}

/** The page with its section list under the title. GitHub puts the sidebar below the page on a mobile screen. */
export function withSectionList(page, markdown) {
  const sections = sectionList(page, markdown);
  const title = docHeadings(markdown).find((heading) => heading.level === 1);
  if (sections === '' || !title) return markdown;
  const lines = markdown.split(/\r?\n/);
  const at = title.line + (KEYWORD_LINE.test(lines[title.line + 1] ?? '') ? 2 : 1);
  return [...lines.slice(0, at), '', sections, '', ...lines.slice(at)].join('\n');
}

/** The page with each section at `level` closed under its heading, and a link to the top at its end. */
export function collapseSections(markdown, level) {
  const lines = markdown.split(/\r?\n/);
  const headings = docHeadings(markdown).filter((heading) => heading.level <= level);
  const out = lines.slice(0, headings[0]?.line);
  headings.forEach((heading, index) => {
    const section = lines.slice(heading.line, headings[index + 1]?.line);
    if (heading.level < level || SKIPPED_HEADINGS.has(plainText(heading.text))) out.push(...section);
    // GitHub reads markdown inside HTML only between blank lines.
    else out.push('<details><summary>', '', section[0], '', '</summary>', '', ...section.slice(1), '', BACK_TO_TOP, '', '</details>', '');
  });
  return out.join('\n');
}

/** The page with its links into collapsed pages pointed at the real heading ids. */
export function withOpeningLinks(page, markdown) {
  const lines = markdown.split(/\r?\n/);
  forEachProseLine(markdown, (source, line) => {
    lines[line] = source.replace(SECTION_LINK, (_, target, anchor) => `](${target}${sectionHash(target || page, anchor)})`);
  });
  return lines.join('\n');
}

/** Every wiki file by its path in the wiki repository, from the docs pages by page name. */
export function buildWiki(pages) {
  const sidebar = parseSidebar(pages[SIDEBAR]);
  const listed = new Set(sidebar.blocks.flatMap((block) => block.items ?? []).flatMap((item) => [item.href, ...item.children.map((child) => child.href)]));
  const files = { [`${SIDEBAR}.md`]: renderSidebar(sidebar) };
  for (const [page, source] of Object.entries(pages)) {
    if (page === SIDEBAR) continue;
    const linked = withOpeningLinks(page, source);
    const markdown = COLLAPSED.has(page) ? collapseSections(linked, COLLAPSED.get(page)) : linked;
    if (page === HOME || !listed.has(page)) {
      files[`${page}.md`] = markdown;
      continue;
    }
    files[`${FOLDER_PREFIX}${page}/${page}.md`] = withSectionList(page, markdown);
    files[`${FOLDER_PREFIX}${page}/${SIDEBAR}.md`] = renderSidebar(sidebar, page, markdown);
  }
  return files;
}

/** Replaces the wiki's pages with the docs folder's. Other files in the wiki stay. */
export function publishWiki(docsDir, wikiDir) {
  const pages = Object.fromEntries(
    readdirSync(docsDir).filter((file) => file.endsWith('.md')).map((file) => [file.slice(0, -'.md'.length), readFileSync(join(docsDir, file), 'utf8')]),
  );
  const files = buildWiki(pages);
  for (const entry of readdirSync(wikiDir, { withFileTypes: true })) {
    const generated = entry.isDirectory() ? entry.name.startsWith(FOLDER_PREFIX) : entry.name.endsWith('.md');
    if (generated) rmSync(join(wikiDir, entry.name), { recursive: true });
  }
  for (const [path, content] of Object.entries(files)) {
    const target = join(wikiDir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return Object.keys(files).length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [docsDir, wikiDir] = process.argv.slice(2);
  if (!docsDir || !wikiDir) throw new Error('Usage: node scripts/buildWiki.mjs <docsDir> <wikiDir>');
  console.log(`Wrote ${publishWiki(docsDir, wikiDir)} wiki files.`);
}
