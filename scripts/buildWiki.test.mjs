// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { docHeadings, plainText } from '../src/lib/docs/headingAnchors.ts';
import { buildWiki, collapseSections, groupSections, pageSections, parseSidebar, publishWiki, renderSidebar, withOpeningLinks, withSectionList } from './buildWiki.mjs';
import { TOPIC_PAGES } from './wikiTopics.mjs';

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
    const page = withSectionList('Library', LONG);
    expect(page.split('\n').slice(0, 4)).toEqual(['# Title', '<!-- keywords: a, b -->', '', '<details><summary>On this page</summary>']);
    expect(page).toContain('<a href="#inner-x--y">Inner x &amp; y</a>');
    expect(docHeadings(page).map((h) => h.anchor)).toEqual(docHeadings(LONG).map((h) => h.anchor));
  });

  it('leaves a short page alone', () => {
    expect(withSectionList('Glossary', PAGES.Glossary)).toBe(PAGES.Glossary);
  });
});

describe('collapseSections', () => {
  const PAGE = '# T\n\n## A\n\nOpen.\n\n### One\n<!-- keywords: x -->\n\nBody.\n\n```\n### code\n```\n\n#### Deep\n\n### Two\n\n## Related\n\n- Link\n';
  /** The heading and body text of each closed section. */
  const closed = (page) => [...page.matchAll(/<details><summary>\n\n(.*)\n\n<\/summary>\n\n([\s\S]*?)\n<\/details>\n/g)].map((m) => [m[1], m[2]]);

  it('closes each section at the level, with its deeper headings and a link to the top', () => {
    const sections = closed(collapseSections(PAGE, 3));
    expect(sections.map(([heading]) => heading)).toEqual(['### One', '### Two']);
    expect(sections[0][1]).toMatch(/^<!-- keywords: x -->\n\nBody\.[\s\S]*### code[\s\S]*\n#### Deep\n[\s\S]*<a href="#top">↑ Back to top<\/a><\/p>\n$/);
  });

  it('leaves the Related section open', () => {
    const page = collapseSections(PAGE, 2);
    expect(closed(page).map(([heading]) => heading)).toEqual(['## A']);
    expect(page.endsWith('</details>\n\n## Related\n\n- Link\n')).toBe(true);
  });

  it('keeps every anchor', () => {
    for (const level of [2, 3]) expect(docHeadings(collapseSections(PAGE, level)).map((h) => h.anchor)).toEqual(docHeadings(PAGE).map((h) => h.anchor));
  });
});

describe('groupSections', () => {
  const PAGE = '# T\n\nIntro.\n\n## Table\n\nCells.\n\n## Calls\n\nLead.\n\n### `One`\n\nFirst.\n\n#### Deep\n\n```\n### code\n```\n\n### Two\n\nSecond.\n\n### Three\n\nThird.\n\n## Samples\n\n### Long\n\nSample.\n\n## Related\n\n- Link\n';
  const LAYOUT = {
    section: 'Calls',
    tasks: [['Start', ['Two', 'Gone']], ['Skip', ['Gone']]],
    topics: [['Basics', ['Two', 'One', 'Gone']], ['Empty', ['Gone']]],
  };
  /** The page as nested [heading, content…] lists, one list per closed section. */
  const outline = (markdown) => {
    const stack = [[]];
    for (const line of markdown.split('\n')) {
      if (line === '<details><summary>') stack.push([]);
      else if (line === '</details>') { const done = stack.pop(); stack.at(-1).push(done); }
      else if (line !== '' && line !== '</summary>' && !line.includes('href="#top"')) stack.at(-1).push(line);
    }
    return stack[0];
  };

  it('puts the tasks on top, sorts the section into topics, and keeps the headings no topic lists', () => {
    expect(outline(groupSections(PAGE, LAYOUT))).toEqual([
      '# T', 'Intro.', '| I want to… | Go to |', '| --- | --- |', '| Start | [Two](#two) |',
      ['## Table', 'Cells.'],
      '## Calls', 'Lead.',
      ['### Basics', 'Two · One', ['#### Two', 'Second.'], ['#### `One`', 'First.', '##### Deep', '```', '### code', '```']],
      ['### Three', 'Third.'],
      ['## Samples', 'Long', ['### Long', 'Sample.']],
      '## Related', '- Link',
    ]);
  });

  it('keeps the page when the docs lack the section the layout names', () => {
    expect(outline(groupSections('# T\n\n## Other\n\n### One\n\nFirst.\n', LAYOUT))).toEqual(['# T', ['## Other', 'One', ['### One', 'First.']]]);
    expect(groupSections('# T\n\nText.\n', LAYOUT)).toBe('# T\n\nText.\n');
  });
});

describe('withOpeningLinks', () => {
  it('points only links into a collapsed page at the real heading id', () => {
    const text = '[a](#one) [b](WorldFormat#two) [c](Library#three) [d](WorldFormat) [e](https://example.com/x#y)';
    expect(withOpeningLinks('Library', text)).toBe(text.replace('WorldFormat#', 'WorldFormat#user-content-'));
    expect(withOpeningLinks('WorldFormat', text)).toBe(text.replace('WorldFormat#', 'WorldFormat#user-content-').replace('(#', '(#user-content-'));
  });

  it('leaves code alone', () => {
    expect(withOpeningLinks('WorldFormat', '```\n[a](#one)\n```')).toBe('```\n[a](#one)\n```');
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

describe('the collapsed lookup pages', () => {
  const docs = Object.fromEntries(
    ['_Sidebar', 'Scripts-Reference', 'WorldFormat', 'ScriptsGuide'].map((page) => [page, readFileSync(join('docs', `${page}.md`), 'utf8')]),
  );
  const files = buildWiki(docs);

  it.each(['Scripts-Reference', 'WorldFormat'])('%s: every link on the page and its sidebar reaches a real heading id', (page) => {
    const [body, sidebar] = [files[`page-${page}/${page}.md`], files[`page-${page}/_Sidebar.md`]];
    const ids = new Set(docHeadings(body).map((h) => `#user-content-${h.anchor}`));
    const links = [...hrefs(body), ...hrefs(sidebar), ...[...body.matchAll(/\]\((#[^)\s]+)\)/g)].map((m) => m[1])].filter((href) => href.startsWith('#') && href !== '#top');
    expect(links.length).toBeGreaterThan(20);
    expect(links.filter((href) => !ids.has(href))).toEqual([]);
    expect(body.match(/<details>/g).length).toBeGreaterThan(20);
  });

  it('keeps every heading, anchor and line of the docs page', () => {
    const body = files['page-Scripts-Reference/Scripts-Reference.md'];
    const anchors = new Set(docHeadings(body).map((h) => h.anchor));
    expect(docHeadings(docs['Scripts-Reference']).map((h) => h.anchor).filter((anchor) => !anchors.has(anchor))).toEqual([]);
    const plain = (line) => line.replaceAll('#user-content-', '#').replace(/^#+ /, '');
    const built = new Set(body.split(/\r?\n/).map(plain));
    expect(docs['Scripts-Reference'].split(/\r?\n/).map(plain).filter((line) => !built.has(line))).toEqual([]);
  });

  it.each([...TOPIC_PAGES])('%s: one topic lists each heading of its section, and the sidebar lists the topics', (page, { section, tasks, topics }) => {
    const headings = docHeadings(docs[page]);
    const start = headings.findIndex((h) => h.level === 2 && plainText(h.text) === section);
    const rest = headings.slice(start + 1);
    const names = rest.slice(0, rest.findIndex((h) => h.level === 2)).filter((h) => h.level === 3).map((h) => plainText(h.text));
    const members = topics.flatMap(([, list]) => list);
    expect([...members].sort()).toEqual([...names].sort());
    expect(tasks.flatMap(([, list]) => list).filter((name) => !names.includes(name))).toEqual([]);
    for (const [topic] of topics) expect(files[`page-${page}/_Sidebar.md`]).toContain(`>${topic}</a>`);
    expect(files[`page-${page}/${page}.md`]).not.toContain('On this page');
  });

  it('leaves other pages open', () => {
    expect(files['page-ScriptsGuide/ScriptsGuide.md'].match(/<details>/g)).toHaveLength(1);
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
