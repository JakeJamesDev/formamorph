import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, parse } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENGLISH_CATALOG_FILE, TEMPLATE_FILE, generateLanding, holdsRepository, renderEnglishLanding, renderLanding } from './generate.mjs';

type Catalog = Record<string, unknown>;

const template = readFileSync(TEMPLATE_FILE, 'utf8');
const english = JSON.parse(readFileSync(ENGLISH_CATALOG_FILE, 'utf8')) as Catalog;

/** Every dotted key the template names, in order. */
const templateKeys = [...template.matchAll(/\{\{\s*(?:json\s+)?\$\.landing\.([\w.]+)/g)].map((match) => match[1]);

/** A copy of the catalog without one dotted key. */
const without = (catalog: Catalog, key: string): Catalog => {
  const copy = structuredClone(catalog);
  const parts = key.split('.');
  const parent = parts.slice(0, -1).reduce<Catalog>((node, part) => node[part] as Catalog, copy);
  delete parent[parts.at(-1) as string];
  return copy;
};

describe('the English landing page', () => {
  const page = renderLanding(template, english);

  it('fills every marker from the catalog', () => {
    expect(templateKeys.length).toBeGreaterThan(20);
    expect(page).not.toMatch(/\{\{\s*(?:json\s+)?\$\./);
    expect(page).toContain('<title>Formamorph — an AI text RPG that brings your world to life</title>');
    expect(page).toContain('<h2>Everything a Story Needs, <span class="grad-text">in One Place</span></h2>');
    expect(page).toContain('Android installs from the file, not the Play Store — <a href="https://github.com/JakeJamesDev/formamorph/wiki/Install-on-Android">how to install it</a>');
    expect(page).toContain('const VERSION_NOTE = "Desktop and Android {{tag}} — free on GitHub";');
  });

  it('fails for each key the template names that the namespace lacks', () => {
    for (const key of new Set(templateKeys)) {
      expect(() => renderLanding(template, without(english, key)), key).toThrow(`landing.${key}`);
    }
  });
});

describe('renderLanding', () => {
  it('escapes catalog text for HTML and for a script', () => {
    const catalog = { a: 'Fish & "chips" < 3 > 2', b: '</script ><script >alert(1)' };
    expect(renderLanding('<p title="{{$.landing.a}}">{{$.landing.a}}</p>', catalog)).toBe('<p title="Fish &amp; &quot;chips&quot; &lt; 3 &gt; 2">Fish &amp; &quot;chips&quot; &lt; 3 &gt; 2</p>');
    expect(renderLanding('<script>const B = {{json $.landing.b}};</script>', catalog)).toBe('<script>const B = "\\u003c/script >\\u003cscript >alert(1)";</script>');
  });

  it('swaps each named tag for the element the template maps it to', () => {
    const catalog = { s: 'Read <guide>the guide</guide> or <em>this</em> & go' };
    const marker = '{{$.landing.s <guide>=<a href="/g?x=1&amp;y=2"> <em>=<span class="e">}}';
    expect(renderLanding(marker, catalog)).toBe('Read <a href="/g?x=1&amp;y=2">the guide</a> or <span class="e">this</span> &amp; go');
  });

  it('refuses a tag the template does not map', () => {
    expect(() => renderLanding('{{$.landing.s}}', { s: 'a <b>bold</b> word' })).toThrow('<b>');
  });

  it('refuses a tag left open or closed out of order', () => {
    const marker = '{{$.landing.s <a>=<i> <b>=<em>}}';
    expect(() => renderLanding(marker, { s: 'how to <a>install it' })).toThrow('never closes <a>');
    expect(() => renderLanding(marker, { s: '<a>one <b>two</a></b>' })).toThrow('closes <a>');
    expect(() => renderLanding(marker, { s: 'two</a>' })).toThrow('closes <a>');
  });

  it('refuses a tag in text bound for a script', () => {
    expect(() => renderLanding('{{json $.landing.s}}', { s: 'a <guide>link</guide>' })).toThrow('landing.s');
  });

  it('refuses a key that holds a group, not text', () => {
    expect(() => renderLanding('{{$.landing.group}}', { group: { a: 'A' } })).toThrow('landing.group');
  });

  it('refuses a marker it cannot read', () => {
    expect(() => renderLanding('{{$.landing.a-b}}', { a: 'A' })).toThrow('{{$.landing.a-b}}');
  });
});

describe('generateLanding', () => {
  it('replaces whatever the output folder held', () => {
    const out = mkdtempSync(join(tmpdir(), 'landing-'));
    writeFileSync(join(out, 'stale.html'), 'old');
    generateLanding(out);
    expect(existsSync(join(out, 'stale.html'))).toBe(false);
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe(renderEnglishLanding());
  });

  it('treats the repository and the folders above it as off limits', () => {
    const root = dirname(dirname(TEMPLATE_FILE));
    expect([root, dirname(root), parse(root).root].map(holdsRepository)).toEqual([true, true, true]);
    expect([join(root, 'landing-dist'), join(tmpdir(), 'landing-out')].map(holdsRepository)).toEqual([false, false]);
  });

  it('leaves no page behind when the template names a missing key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'landing-'));
    const out = join(dir, 'out');
    const broken = join(dir, 'template.html');
    writeFileSync(broken, '<p>{{$.landing.notThere}}</p>');
    generateLanding(out);
    expect(() => generateLanding(out, { templateFile: broken })).toThrow('landing.notThere');
    expect(existsSync(join(out, 'index.html'))).toBe(false);
  });
});
