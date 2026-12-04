import { setI18n } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGLISH, i18n } from '@/i18n/instance';
import { applyRootLanguage } from '@/i18n/uiLanguage';
import { TEST_LANGUAGE } from '@/test/testLanguage';

// Each side's real start module runs in a fresh module graph, as a page load on that surface would.
type Start = { i18n: typeof i18n; setUiLanguage: (tag: string | null, shipped: readonly string[]) => Promise<string> };

async function loadApp(): Promise<Start & { shipped: readonly string[] }> {
  vi.resetModules();
  const { SHIPPED_UI_LANGUAGES } = await import('@/i18n/app');
  return { ...(await import('@/i18n/instance')), ...(await import('@/i18n/uiLanguage')), shipped: SHIPPED_UI_LANGUAGES };
}

async function loadSite(): Promise<Start & { shipped: readonly string[] }> {
  vi.resetModules();
  const { SITE_UI_LANGUAGES } = await import('@/i18n/site');
  return { ...(await import('@/i18n/instance')), ...(await import('@/i18n/uiLanguage')), shipped: SITE_UI_LANGUAGES };
}

beforeEach(() => localStorage.clear());

afterEach(() => {
  localStorage.clear();
  // A fresh start registers its own instance with react-i18next; give the other tests theirs back.
  setI18n(i18n);
  applyRootLanguage(ENGLISH);
});

describe('the saved UI Language on one origin', () => {
  it('is written by the app and read by the site start', async () => {
    const app = await loadApp();
    await app.setUiLanguage(TEST_LANGUAGE, app.shipped);

    const site = await loadSite();
    await vi.waitFor(() => expect(site.i18n.language).toBe(TEST_LANGUAGE));
    expect(site.i18n.t(($) => $.site.notFound.title)).toBe('Þáĝé Ñöţ Ƒöûñð');
    expect(document.documentElement.lang).toBe(TEST_LANGUAGE);
  });

  it('is written on the site and read by the app start', async () => {
    const site = await loadSite();
    await site.setUiLanguage(TEST_LANGUAGE, site.shipped);

    const app = await loadApp();
    await vi.waitFor(() => expect(app.i18n.language).toBe(TEST_LANGUAGE));
    expect(app.i18n.t(($) => $.game.library.enterGroupName)).toBe('Ëñţéŕ á ĝŕöûþ ñáḿé.');
    expect(document.documentElement.lang).toBe(TEST_LANGUAGE);
  });

  it('leaves the site in English when nothing is saved', async () => {
    const site = await loadSite();
    await vi.waitFor(() => expect(document.documentElement.dir).toBe('ltr'));
    expect(site.i18n.t(($) => $.site.notFound.title)).toBe('Page Not Found');
  });
});
