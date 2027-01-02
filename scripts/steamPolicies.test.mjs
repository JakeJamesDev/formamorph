import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Every link and resource a Steam policy page may carry. Valve refuses links to another store or payment page. */
const ALLOWED_TARGETS = new Set([
  '/steam/terms', '/steam/privacy', 'mailto:privacy@formamorph.ai',
  '/steam/page.css', '/theme.js', '/site/icon.png',
]);

describe.each(['terms', 'privacy'])('/steam/%s', (name) => {
  const html = readFileSync(new URL(`../hosting/steam/${name}/index.html`, import.meta.url), 'utf8');

  it('points nowhere outside the Steam pages', () => {
    const targets = [...html.matchAll(/\b(?:href|src)\s*=\s*["']([^"']*)["']/g)].map((match) => match[1]);
    expect(targets).toContain('/steam/page.css');
    expect(targets.filter((target) => !ALLOWED_TARGETS.has(target))).toEqual([]);
    expect(html).not.toMatch(/patreon|formamorph account/i);
  });

  it('shows the version it declares', () => {
    const declared = /name="policy-version" content="([1-9]\d*)"/.exec(html)?.[1];
    const shown = /<strong>Version (\d+)<\/strong>/.exec(html)?.[1];
    expect(declared).toBeDefined();
    expect(shown).toBe(declared);
  });

  it('holds no unfinished text', () => {
    expect(html).not.toMatch(/<mark>|OWNER TO DECIDE/);
  });
});
