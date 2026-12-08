import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, parse } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANDING_NAMESPACES, LOCALES_DIR, TEMPLATE_FILE, generateLanding, holdsRepository, readLandingCatalogs, renderEnglishLanding, renderLanding, renderLandingPages } from './generate.mjs';
import { TEST_MARK, markedCatalog } from './testHelpers';
import { TEST_LANGUAGE } from '../src/test/testLanguage';

type Catalog = Record<string, unknown>;

const template = readFileSync(TEMPLATE_FILE, 'utf8');
const english = readLandingCatalogs() as Catalog;

/** A locales folder holding only the given languages' landing namespaces. */
const localesWith = (languages: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), 'landing-locales-'));
  for (const language of languages) {
    mkdirSync(join(dir, language));
    for (const namespace of LANDING_NAMESPACES) copyFileSync(join(LOCALES_DIR, language, `${namespace}.json`), join(dir, language, `${namespace}.json`));
  }
  return dir;
};

/** English only, so these cases do not depend on which languages the repo opens. */
const englishOnly = localesWith(['en']);

/** Every dotted key the template names, in order. */
const templateKeys = [...template.matchAll(/\{\{\s*(?:json\s+)?\$\.((?:landing|site)\.[\w.]+)/g)].map((match) => match[1]);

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

  it('takes the whole title, the social titles included, from one key that places the product name', () => {
    const title = 'Formamorph — an AI text RPG that brings your world to life';
    expect(page).toContain(`<meta property="og:title" content="${title}">`);
    expect(page).toContain(`<meta name="twitter:title" content="${title}">`);
    const placed = structuredClone(english) as { landing: { meta: { title: string } } };
    placed.landing.meta.title = 'Ein Rollenspiel: {{name}}';
    const moved = renderLanding(template, placed);
    expect(moved).toContain('<title>Ein Rollenspiel: Formamorph</title>');
    expect(moved.match(/Ein Rollenspiel: Formamorph/g)).toHaveLength(3);
  });

  it('is the only page while English is the only language, with no links to other versions', () => {
    const pages = renderLandingPages({ localesDir: englishOnly });
    expect(pages.map(({ path }) => path)).toEqual(['index.html']);
    expect(pages[0].html).toBe(page);
    expect(page).not.toContain('hreflang');
    expect(page).toContain('<html lang="en">');
    expect(page).toContain('<link rel="canonical" href="https://formamorph.ai/">\n');
  });

  it('fails for each key the template names that the namespace lacks', () => {
    for (const key of new Set(templateKeys)) {
      expect(() => renderLanding(template, without(english, key)), key).toThrow(key);
    }
  });
});

describe('pages in a second language', () => {
  const pages = renderLandingPages({ localesDir: englishOnly, extra: { [TEST_LANGUAGE]: markedCatalog(english) } });
  const [root, prefixed] = pages;
  const alternates = [
    '<link rel="alternate" hreflang="en" href="https://formamorph.ai/">',
    `<link rel="alternate" hreflang="${TEST_LANGUAGE}" href="https://formamorph.ai/${TEST_LANGUAGE}/">`,
    '<link rel="alternate" hreflang="x-default" href="https://formamorph.ai/">',
  ];
  const links = (html: string) => html.match(/<link rel="alternate"[^>]*>/g);

  it('writes English at the root and the other language under its tag', () => {
    expect(pages.map(({ language, path }) => [language, path])).toEqual([['en', 'index.html'], [TEST_LANGUAGE, `${TEST_LANGUAGE}/index.html`]]);
    expect(prefixed.html).toContain(`<html lang="${TEST_LANGUAGE}">`);
    expect(prefixed.html).toContain(`<title>${TEST_MARK} Formamorph — an AI text RPG`);
    expect(prefixed.html).toContain(`<link rel="canonical" href="https://formamorph.ai/${TEST_LANGUAGE}/">`);
    expect(prefixed.html).toContain(`<meta property="og:url" content="https://formamorph.ai/${TEST_LANGUAGE}/">`);
  });

  it('links each page to every version and names English as the default', () => {
    expect(links(root.html)).toEqual(alternates);
    expect(links(prefixed.html)).toEqual(alternates);
  });

  it('writes the fallback header in the page language, pointing at that page', () => {
    const header = prefixed.html.slice(prefixed.html.indexOf('<div data-site-header>'), prefixed.html.indexOf('</header>'));
    expect(header).toContain(`<a class="fm-brand" href="/${TEST_LANGUAGE}/"`);
    expect(header).toContain(`<a class="fm-sign-in" href="/login?next=/${TEST_LANGUAGE}/">${TEST_MARK} Sign In</a>`);
    expect(header).toContain(`<a href="/community">${TEST_MARK} Community</a>`);
  });

  it('gives a right-to-left language its direction on the root element', () => {
    const [, rtl] = renderLandingPages({ localesDir: englishOnly, extra: { ar: markedCatalog(english) } });
    expect(rtl.html).toContain('<html lang="ar" dir="rtl">');
  });

  it('falls back to English for a key the language lacks', () => {
    const partial = without(markedCatalog(english), 'landing.hero.play');
    const [, page] = renderLandingPages({ localesDir: englishOnly, extra: { [TEST_LANGUAGE]: partial } });
    const play = (html: string) => html.match(/<a class="btn btn-play"[^>]*>([^<]*)</)?.[1];
    expect(play(page.html)).toBe(play(root.html));
    expect(play(prefixed.html)).toContain(TEST_MARK);
  });

  it('writes every page to the output folder', () => {
    const out = mkdtempSync(join(tmpdir(), 'landing-'));
    generateLanding(out, { localesDir: englishOnly, extra: { [TEST_LANGUAGE]: markedCatalog(english) } });
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe(root.html);
    expect(readFileSync(join(out, TEST_LANGUAGE, 'index.html'), 'utf8')).toBe(prefixed.html);
  });
});

describe('renderLanding', () => {
  it('fills a value the template names, and refuses one the text never places', () => {
    expect(renderLanding('{{$.landing.t name=Formamorph}}', { landing: { t: 'Play {{name}} & win' } })).toBe('Play Formamorph &amp; win');
    expect(() => renderLanding('{{$.landing.t name=Formamorph}}', { landing: { t: 'Play' } })).toThrow('{{name}}');
  });

  it('refuses a page value it does not know', () => {
    expect(() => renderLanding('{{page.nope}}', { landing: {} })).toThrow('{{page.nope}}');
  });

  it('escapes catalog text for HTML and for a script', () => {
    const catalog = { a: 'Fish & "chips" < 3 > 2', b: '</script ><script >alert(1)' };
    expect(renderLanding('<p title="{{$.landing.a}}">{{$.landing.a}}</p>', { landing: catalog })).toBe('<p title="Fish &amp; &quot;chips&quot; &lt; 3 &gt; 2">Fish &amp; &quot;chips&quot; &lt; 3 &gt; 2</p>');
    expect(renderLanding('<script>const B = {{json $.landing.b}};</script>', { landing: catalog })).toBe('<script>const B = "\\u003c/script >\\u003cscript >alert(1)";</script>');
  });

  it('swaps each named tag for the element the template maps it to', () => {
    const catalog = { s: 'Read <guide>the guide</guide> or <em>this</em> & go' };
    const marker = '{{$.landing.s <guide>=<a href="/g?x=1&amp;y=2"> <em>=<span class="e">}}';
    expect(renderLanding(marker, { landing: catalog })).toBe('Read <a href="/g?x=1&amp;y=2">the guide</a> or <span class="e">this</span> &amp; go');
  });

  it('refuses a tag the template does not map', () => {
    expect(() => renderLanding('{{$.landing.s}}', { landing: { s: 'a <b>bold</b> word' } })).toThrow('<b>');
  });

  it('refuses a tag left open or closed out of order', () => {
    const marker = '{{$.landing.s <a>=<i> <b>=<em>}}';
    expect(() => renderLanding(marker, { landing: { s: 'how to <a>install it' } })).toThrow('never closes <a>');
    expect(() => renderLanding(marker, { landing: { s: '<a>one <b>two</a></b>' } })).toThrow('closes <a>');
    expect(() => renderLanding(marker, { landing: { s: 'two</a>' } })).toThrow('closes <a>');
  });

  it('refuses a tag in text bound for a script', () => {
    expect(() => renderLanding('{{json $.landing.s}}', { landing: { s: 'a <guide>link</guide>' } })).toThrow('landing.s');
  });

  it('refuses a key that holds a group, not text', () => {
    expect(() => renderLanding('{{$.landing.group}}', { landing: { group: { a: 'A' } } })).toThrow('landing.group');
  });

  it('refuses a marker it cannot read', () => {
    expect(() => renderLanding('{{$.landing.a-b}}', { landing: { a: 'A' } })).toThrow('{{$.landing.a-b}}');
  });
});

describe("the repo's pages", () => {
  const pages = renderLandingPages();
  const russian = pages.find(({ language }) => language === 'ru');
  const dropAlternates = (html: string) => html.replace(/<link rel="alternate"[^>]*>\n?/g, '');
  const title = (html = '') => html.match(/<title>([^<]*)<\/title>/)?.[1];

  it('writes the Russian page under its tag, in Russian', () => {
    expect(russian?.path).toBe('ru/index.html');
    expect(russian?.html).toContain('<html lang="ru">');
    expect(russian?.html).toContain('<link rel="canonical" href="https://formamorph.ai/ru/">');
    expect(title(russian?.html)).toMatch(/[А-Яа-яЁё]/);
  });

  it('writes the Spanish page under its tag, in Spanish', () => {
    const spanish = pages.find(({ language }) => language === 'es');
    expect(spanish?.path).toBe('es/index.html');
    expect(spanish?.html).toContain('<html lang="es">');
    expect(spanish?.html).toContain('<link rel="canonical" href="https://formamorph.ai/es/">');
    expect(title(spanish?.html)).not.toBe(title(pages.find(({ language }) => language === 'en')?.html));
    expect(spanish?.html).toMatch(/[áéíóúñ¿¡]/);
  });

  it('keeps the English page at the root, the same apart from the links to other versions', () => {
    const root = pages.find(({ language }) => language === 'en');
    expect(root?.path).toBe('index.html');
    expect(dropAlternates(root?.html ?? '')).toBe(renderLandingPages({ localesDir: englishOnly })[0].html);
  });

  it('renders the Russian page as it renders without Spanish, apart from the links to other versions', () => {
    const withoutSpanish = renderLandingPages({ localesDir: localesWith(['en', 'ru']) }).find(({ language }) => language === 'ru');
    expect(dropAlternates(russian?.html ?? '')).toBe(dropAlternates(withoutSpanish?.html ?? ''));
  });

  it('links the English and Russian pages to the Spanish page', () => {
    for (const language of ['en', 'ru']) {
      expect(pages.find((page) => page.language === language)?.html, language).toContain('hreflang="es" href="https://formamorph.ai/es/"');
    }
  });

  it('writes the German page under its tag, in German', () => {
    const german = pages.find(({ language }) => language === 'de');
    expect(german?.path).toBe('de/index.html');
    expect(german?.html).toContain('<html lang="de">');
    expect(german?.html).toContain('<link rel="canonical" href="https://formamorph.ai/de/">');
    expect(title(german?.html)).not.toBe(title(pages.find(({ language }) => language === 'en')?.html));
    expect(german?.html).toMatch(/[äöüßÄÖÜ]/);
  });

  it('renders the Russian and Spanish pages as they render without German, apart from the links to other versions', () => {
    const withoutGerman = renderLandingPages({ localesDir: localesWith(['en', 'ru', 'es']) });
    for (const language of ['ru', 'es']) {
      const page = pages.find((candidate) => candidate.language === language);
      expect(dropAlternates(page?.html ?? ''), language).toBe(dropAlternates(withoutGerman.find((candidate) => candidate.language === language)?.html ?? ''));
    }
  });

  it('links the English, Russian and Spanish pages to the German page', () => {
    for (const language of ['en', 'ru', 'es']) {
      expect(pages.find((page) => page.language === language)?.html, language).toContain('hreflang="de" href="https://formamorph.ai/de/"');
    }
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
