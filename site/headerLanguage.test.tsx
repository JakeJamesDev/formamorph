import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { setI18n } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGLISH, i18n } from '@/i18n/instance';
import qaaSite from '@/i18n/testLocales/qaa/site.json';
import { languageOwnName } from '@/i18n/languageOwnName';
import { applyRootLanguage, SAVED_UI_LANGUAGE_KEY } from '@/i18n/uiLanguage';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { readLandingCatalogs, renderLanding, TEMPLATE_FILE } from '../landing/generate.mjs';
import { SiteHeader } from './components/SiteHeader';
import { landingRootOf } from './landingRoot';
import { safeNextPath } from './nextPath';

const englishSite = readLandingCatalogs().site as { header: Record<string, string> };

/** A page that hosts the header entry, as the landing and privacy pages do. */
function hostPage(lang: string, path: string) {
  document.documentElement.lang = lang;
  window.history.replaceState(null, '', path);
  const host = document.createElement('div');
  host.setAttribute('data-site-header', '');
  document.body.append(host);
  return host;
}

beforeEach(() => localStorage.clear());

afterEach(() => {
  document.querySelectorAll('[data-site-header]').forEach((host) => host.remove());
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  // A fresh start registers its own instance with react-i18next; give the other tests theirs back.
  setI18n(i18n);
  applyRootLanguage(ENGLISH);
});

describe('the header text', () => {
  it('comes from one key for the fallback header and the loaded header', () => {
    const changed = structuredClone(englishSite);
    changed.header.community = 'Gathering Place';
    const fallback = renderLanding(readFileSync(TEMPLATE_FILE, 'utf8'), { ...readLandingCatalogs(), site: changed });
    expect(fallback).toContain('<a href="/community">Gathering Place</a>');

    i18n.addResourceBundle(ENGLISH, 'site', changed, true, true);
    try {
      render(<SiteHeader />);
      expect(screen.getByRole('link', { name: 'Gathering Place' })).toBeTruthy();
    } finally {
      i18n.addResourceBundle(ENGLISH, 'site', englishSite, true, true);
    }
  });
});

describe('the header on a landing page', () => {
  it('shows the page language while the saved choice names another', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, ENGLISH);
    const host = hostPage(TEST_LANGUAGE, `/${TEST_LANGUAGE}/`);
    host.textContent = 'static fallback';
    const shown: string[] = [];
    new MutationObserver(() => shown.push(host.textContent ?? '')).observe(host, { childList: true, subtree: true, characterData: true });
    vi.resetModules();
    await import('./header');

    await vi.waitFor(() => expect(host.textContent).toContain(qaaSite.header.community));
    // The fallback gives way straight to the page language, never to an English header first.
    expect(shown.filter((text) => text.includes(englishSite.header.community))).toEqual([]);
    expect(host.textContent).toContain(qaaSite.header.signIn);
    expect(host.querySelector('.fm-brand')?.getAttribute('href')).toBe(`/${TEST_LANGUAGE}/`);
    expect(host.querySelector('.fm-sign-in')?.getAttribute('href')).toBe(`/login?next=/${TEST_LANGUAGE}/`);
    expect(document.documentElement.lang).toBe(TEST_LANGUAGE);
  });

  it('stays English on an English page while the saved choice names another language', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, TEST_LANGUAGE);
    const host = hostPage(ENGLISH, '/');
    vi.resetModules();
    const { i18n: started } = await import('@/i18n/instance');
    await import('./header');

    await vi.waitFor(() => expect(host.textContent).toContain(englishSite.header.community));
    expect(started.language).toBe(ENGLISH);
    expect(host.querySelector('.fm-sign-in')?.getAttribute('href')).toBe('/login?next=/');
  });
});

describe('the header on an account page', () => {
  it('follows the saved choice', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, TEST_LANGUAGE);
    window.history.replaceState(null, '', '/account');
    vi.resetModules();
    const { i18n: started } = await import('@/i18n/instance');
    await import('@/i18n/site');
    await vi.waitFor(() => expect(started.language).toBe(TEST_LANGUAGE));
    const { SiteHeader: FreshHeader } = await import('./components/SiteHeader');

    render(<FreshHeader />);
    expect(screen.getByRole('link', { name: qaaSite.header.community })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Formamorph' }).getAttribute('href')).toBe('/');
  });
});

/** Opens the header's language menu and returns its choices. */
function openLanguageMenu(host: ParentNode = document) {
  const trigger = host.querySelector<HTMLButtonElement>('.fm-language-button');
  if (!trigger) throw new Error('no language menu');
  fireEvent.click(trigger);
  return screen.getByRole('dialog', { name: englishSite.header.language });
}

describe('the header language menu', () => {
  it('links every landing page in its own name, and saves the pick on the way', async () => {
    const host = hostPage(ENGLISH, '/');
    vi.resetModules();
    await import('./header');
    await vi.waitFor(() => expect(host.querySelector('.fm-language-button')).toBeTruthy());
    // jsdom cannot navigate; the pick's own handler still runs.
    const stay = (event: Event) => event.preventDefault();
    document.addEventListener('click', stay);
    try {
      const menu = openLanguageMenu(host);
      const deutsch = within(menu).getByRole('link', { name: 'Deutsch' });
      expect(deutsch.getAttribute('href')).toBe('/de/');
      expect(deutsch.getAttribute('hreflang')).toBe('de');
      expect(within(menu).getByRole('link', { name: 'English' }).getAttribute('aria-current')).toBe('page');
      fireEvent.click(deutsch);
    } finally {
      document.removeEventListener('click', stay);
    }
    expect(localStorage.getItem(SAVED_UI_LANGUAGE_KEY)).toBe('de');
  });

  it('saves the pick on a page with one language and leaves the page in it', async () => {
    const host = hostPage(ENGLISH, '/privacy');
    vi.resetModules();
    const { i18n: started } = await import('@/i18n/instance');
    await import('./header');
    await vi.waitFor(() => expect(host.querySelector('.fm-language-button')).toBeTruthy());

    fireEvent.click(within(openLanguageMenu(host)).getByRole('button', { name: 'Русский' }));
    expect(localStorage.getItem(SAVED_UI_LANGUAGE_KEY)).toBe('ru');
    expect(started.language).toBe(ENGLISH);
    expect(host.textContent).toContain(englishSite.header.community);
    expect(host.querySelector('.fm-language-name')?.textContent).toBe('Русский');
  });

  it('switches an account page in place', async () => {
    window.history.replaceState(null, '', '/account');
    vi.resetModules();
    const { i18n: started } = await import('@/i18n/instance');
    await import('@/i18n/site');
    await vi.waitFor(() => expect(started.language).toBe(ENGLISH));
    const { SiteHeader: FreshHeader } = await import('./components/SiteHeader');
    render(<FreshHeader />);

    const menu = openLanguageMenu();
    expect(within(menu).queryAllByRole('link')).toEqual([]);
    fireEvent.click(within(menu).getByRole('button', { name: languageOwnName(TEST_LANGUAGE) }));
    await vi.waitFor(() => expect(screen.getByRole('link', { name: qaaSite.header.community })).toBeTruthy());
    expect(localStorage.getItem(SAVED_UI_LANGUAGE_KEY)).toBe(TEST_LANGUAGE);
  });
});

describe('the account pages’ request language', () => {
  it('stays unset until the first UI Language applies, then names it', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, TEST_LANGUAGE);
    window.history.replaceState(null, '', '/account');
    vi.resetModules();
    const { i18n: started } = await import('@/i18n/instance');
    const change = started.changeLanguage.bind(started);
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    vi.spyOn(started, 'changeLanguage').mockImplementation(async (language) => {
      if (language === TEST_LANGUAGE) await held;
      return change(language);
    });
    const { appliedUiLanguage } = await import('@/i18n/site');
    const { whenUiLanguageApplied } = await import('@/i18n/uiLanguage');

    expect(appliedUiLanguage()).toBeUndefined();
    release();
    await whenUiLanguageApplied();
    expect(appliedUiLanguage()).toBe(TEST_LANGUAGE);
  });
});

describe('landingRootOf', () => {
  const shipped = [ENGLISH, TEST_LANGUAGE];

  it('names the English root and the root of a shipped language, in the dev preview too', () => {
    expect(['/', '/landing/', `/${TEST_LANGUAGE}/`, `/landing/${TEST_LANGUAGE}/`].map((path) => landingRootOf(path, shipped)))
      .toEqual(['/', '/', `/${TEST_LANGUAGE}/`, `/${TEST_LANGUAGE}/`]);
  });

  it('refuses an unknown prefix, English as a prefix, and every other page', () => {
    expect(['/zz/', '/en/', '/account', `/${TEST_LANGUAGE}`, `/${TEST_LANGUAGE}/x`, '/community/'].map((path) => landingRootOf(path, shipped)))
      .toEqual([null, null, null, null, null, null]);
  });

  it('gives a return address the sign-in guard keeps, while the guard still refuses an outside address', () => {
    expect(safeNextPath(landingRootOf(`/${TEST_LANGUAGE}/`, shipped))).toBe(`/${TEST_LANGUAGE}/`);
    expect(safeNextPath('//evil.test/')).toBe('/');
    expect(safeNextPath('https://evil.test/')).toBe('/');
  });
});
