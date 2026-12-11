import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { docHeadings } from '../src/lib/docs/headingAnchors.ts';
import { buildWiki, pageSections, parseSidebar, publishWiki, renderSidebar, withSectionList } from './buildWiki.mjs';

const SIDEBAR = `### Guide

- [Home](Home)

**Playing**
- [Library](Library)
- [Settings](Settings)
  - [Prompts](Prompts)

**Reference**
- [Glossary](Glossary)

---
- [Repo](https://example.com)
`;
const LONG = '# Title\n<!-- keywords: a, b -->\n\nIntro.\n\n## One\n\n### Inner `x` & y\n\n## Two\n\n## Three\n\n## Related\n';
const PAGES = { _Sidebar: SIDEBAR, Home: '# Home\n', Library: LONG, Settings: LONG, Prompts: LONG, Glossary: '# Glossary\n\n## Only\n', Internal: LONG };

/** The names a sidebar shows open. */
const openNames = (html) => [...html.matchAll(/<details open><summary>(.*?)<\/summary>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
/** The link targets a sidebar shows, in order. */
const hrefs = (html) => [...html.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
/** The names a sidebar marks as the current page. */
const marked = (html) => [...html.matchAll(/<mark><b>&nbsp;(.*?)&nbsp;<\/b><\/mark>/g)].map((m) => m[1]);

describe('renderSidebar', () => {
  const sidebar = parseSidebar(SIDEBAR);

  it('opens only the current page’s group, marks the page and lists its main sections', () => {
    const html = renderSidebar(sidebar, 'Library', LONG);
    expect(openNames(html)).toEqual(['Playing']);
    expect(marked(html)).toEqual(['Library']);
    expect(hrefs(html)).toEqual(['Home', '#one', '#two', '#three', 'Settings', 'Glossary', 'https://example.com']);
    expect(html).toContain('<details><summary><h3>Reference</h3></summary>');
  });

  it('lists a nested page and its sections under the parent', () => {
    const html = renderSidebar(sidebar, 'Prompts', LONG);
    expect(marked(html)).toEqual(['Prompts']);
    expect(hrefs(html)).toEqual(['Home', 'Library', 'Settings', '#one', '#two', '#three', 'Glossary', 'https://example.com']);
  });

  it('lists the subpages of a parent page instead of its sections', () => {
    const html = renderSidebar(sidebar, 'Settings', LONG);
    expect(marked(html)).toEqual(['Settings']);
    expect(hrefs(html)).toEqual(['Home', 'Library', 'Prompts', 'Glossary', 'https://example.com']);
  });

  it('lists no sections for a short page', () => {
    expect(hrefs(renderSidebar(sidebar, 'Glossary', PAGES.Glossary))).toEqual(['Home', 'Library', 'Settings', 'https://example.com']);
  });

  it('marks no page and opens every group when no page is current', () => {
    const html = renderSidebar(sidebar);
    expect(openNames(html)).toEqual(['Playing', 'Reference']);
    expect(marked(html)).toEqual([]);
  });

  it('refuses a line it cannot show', () => {
    expect(() => parseSidebar('**Playing**\nLoose text\n')).toThrow('_Sidebar:2');
    expect(() => parseSidebar('- [A](A)\n  - [B](B)\n    - [C](C)\n')).toThrow('_Sidebar:3');
  });
});

describe('pageSections', () => {
  it('leaves out repeated sub-headings and the Related section', () => {
    const sections = pageSections('# T\n## A\n### Minor\n### Own\n## B\n### Minor\n## Related\n');
    expect(sections.map((s) => [s.text, s.children.map((c) => c.text)])).toEqual([['A', ['Own']], ['B', []]]);
  });
});

describe('withSectionList', () => {
  it('puts the list under the title and its keyword line, and keeps every anchor', () => {
    const page = withSectionList(LONG);
    expect(page.split('\n').slice(0, 4)).toEqual(['# Title', '<!-- keywords: a, b -->', '', '<details><summary>On this page</summary>']);
    expect(page).toContain('<a href="#inner-x--y">Inner x &amp; y</a>');
    expect(docHeadings(page).map((h) => h.anchor)).toEqual(docHeadings(LONG).map((h) => h.anchor));
  });

  it('leaves a short page alone', () => {
    expect(withSectionList(PAGES.Glossary)).toBe(PAGES.Glossary);
  });
});

describe('buildWiki', () => {
  it('gives each listed page its own folder, and keeps Home and unlisted pages at the root', () => {
    expect(Object.keys(buildWiki(PAGES)).sort()).toEqual(
      [
        '_Sidebar.md', 'Home.md', 'Internal.md',
        ...['Glossary', 'Library', 'Prompts', 'Settings'].flatMap((page) => [`page-${page}/${page}.md`, `page-${page}/_Sidebar.md`]),
      ].sort(),
    );
  });

  it('builds the real docs: every page once, marked in its own sidebar', () => {
    const pages = Object.fromEntries(
      readdirSync('docs').filter((f) => f.endsWith('.md')).map((f) => [f.slice(0, -3), readFileSync(join('docs', f), 'utf8')]),
    );
    const files = buildWiki(pages);
    const names = Object.keys(files).filter((path) => !path.endsWith('_Sidebar.md')).map((path) => path.split('/').at(-1).slice(0, -3));
    expect(names.sort()).toEqual(Object.keys(pages).filter((page) => page !== '_Sidebar').sort());
    const sidebars = Object.keys(files).filter((path) => path.endsWith('/_Sidebar.md'));
    expect(sidebars.length).toBeGreaterThan(0);
    const items = parseSidebar(pages._Sidebar).blocks.flatMap((block) => block.items ?? []).flatMap((item) => [item, ...item.children]);
    const labels = new Map(items.map((item) => [item.href, item.label]));
    for (const path of sidebars) {
      const page = path.slice('page-'.length, -'/_Sidebar.md'.length);
      expect(marked(files[path])).toEqual([labels.get(page)]);
      expect(files[path]).not.toContain(`href="${page}"`);
    }
  });
});

describe('publishWiki', () => {
  let dir;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('removes pages the docs dropped and keeps files that are not pages', () => {
    dir = mkdtempSync(join(tmpdir(), 'wiki-'));
    const [docs, wiki] = [join(dir, 'docs'), join(dir, 'wiki')];
    for (const folder of [docs, join(wiki, '.git'), join(wiki, 'images'), join(wiki, 'page-Gone')]) mkdirSync(folder, { recursive: true });
    for (const [page, markdown] of Object.entries(PAGES)) writeFileSync(join(docs, `${page}.md`), markdown);
    for (const file of ['Library.md', 'page-Gone/Gone.md', 'images/a.png', '.git/HEAD']) writeFileSync(join(wiki, file), 'old');
    publishWiki(docs, wiki);
    expect(['Library.md', 'page-Gone'].filter((path) => existsSync(join(wiki, path)))).toEqual([]);
    expect(readFileSync(join(wiki, 'images/a.png'), 'utf8') + readFileSync(join(wiki, '.git/HEAD'), 'utf8')).toBe('oldold');
    expect(readFileSync(join(wiki, 'page-Library/Library.md'), 'utf8')).toContain('On this page');
  });
});
