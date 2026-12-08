// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import type { ResourceKey } from 'i18next';
import { catalogsByKey, ENGLISH, i18n, shippedLanguages } from './instance';
import { applyRootLanguage, applyUiLanguage, pickUiLanguage, readSavedUiLanguage, SAVED_UI_LANGUAGE_KEY, setUiLanguage, textDirection } from './uiLanguage';

const shipped = ['en', 'de', 'fr', 'pt-BR'];

describe('pickUiLanguage', () => {
  it('returns a saved choice that is shipped, over the platform and the device', () => {
    expect(pickUiLanguage({ saved: 'fr', platform: 'de', device: ['de-DE'], shipped })).toBe('fr');
  });

  it('ignores a saved choice that is not shipped', () => {
    expect(pickUiLanguage({ saved: 'ja', device: ['de-AT'], shipped })).toBe('de');
  });

  it('matches a regional device tag to its plain language', () => {
    expect(pickUiLanguage({ device: ['fr-CA'], shipped })).toBe('fr');
  });

  it('prefers the exact regional tag when it is shipped', () => {
    expect(pickUiLanguage({ device: ['pt-BR'], shipped })).toBe('pt-BR');
    expect(pickUiLanguage({ device: ['pt_br'], shipped })).toBe('pt-BR');
  });

  it('tries the second device entry before English', () => {
    expect(pickUiLanguage({ device: ['ja-JP', 'de-CH'], shipped })).toBe('de');
  });

  it('falls back to English when nothing matches', () => {
    expect(pickUiLanguage({ saved: 'ja', platform: 'ko', device: ['zh-CN', 'pt-PT'], shipped })).toBe('en');
    expect(pickUiLanguage({ shipped: ['en'] })).toBe('en');
  });

  it('ranks the platform value over the device list and under the saved choice', () => {
    expect(pickUiLanguage({ platform: 'de', device: ['fr-FR'], shipped })).toBe('de');
    expect(pickUiLanguage({ saved: 'fr', platform: 'de', shipped })).toBe('fr');
  });

  // The same glob shape as the app's start, so a case fails when its language's catalog folder is gone.
  const repoShipped = shippedLanguages(catalogsByKey(import.meta.glob<ResourceKey>('./locales/*/game.json', { import: 'default' })));

  it('starts a Russian device in Russian, from the catalogs this repo ships', () => {
    expect(pickUiLanguage({ device: ['ru-RU', 'en-US'], shipped: repoShipped })).toBe('ru');
    expect(pickUiLanguage({ device: ['ru'], shipped: repoShipped })).toBe('ru');
  });

  it('starts a Spanish device in Spanish from Spain or Latin America, from the catalogs this repo ships', () => {
    for (const tag of ['es', 'es-ES', 'es-419', 'es-MX']) {
      expect(pickUiLanguage({ device: [tag, 'en-US'], shipped: repoShipped }), tag).toBe('es');
    }
  });

  it('starts a German device in German from Germany or Austria, from the catalogs this repo ships', () => {
    for (const tag of ['de', 'de-DE', 'de-AT']) {
      expect(pickUiLanguage({ device: [tag, 'en-US'], shipped: repoShipped }), tag).toBe('de');
    }
  });
});

describe('textDirection', () => {
  it('reads right to left for a right-to-left tag and left to right otherwise', () => {
    expect(textDirection('ar')).toBe('rtl');
    expect(textDirection('he-IL')).toBe('rtl');
    expect(textDirection('en-US')).toBe('ltr');
    expect(textDirection(TEST_LANGUAGE)).toBe('ltr');
  });

  it('uses its own list on an engine without Intl.Locale text info', () => {
    const proto = Intl.Locale.prototype as unknown as Record<string, unknown>;
    const getTextInfo = Object.getOwnPropertyDescriptor(proto, 'getTextInfo');
    const textInfo = Object.getOwnPropertyDescriptor(proto, 'textInfo');
    delete proto.getTextInfo;
    delete proto.textInfo;
    try {
      expect(typeof (new Intl.Locale('ar') as unknown as Record<string, unknown>).getTextInfo).toBe('undefined');
      expect(textDirection('fa-IR')).toBe('rtl');
      expect(textDirection('de')).toBe('ltr');
      // Kurmanji is written in Latin script.
      expect(textDirection('ku')).toBe('ltr');
    } finally {
      if (getTextInfo) Object.defineProperty(proto, 'getTextInfo', getTextInfo);
      if (textInfo) Object.defineProperty(proto, 'textInfo', textInfo);
    }
  });
});

describe('applyRootLanguage', () => {
  afterEach(() => applyRootLanguage(ENGLISH));

  it('sets the root lang and dir from the language', () => {
    applyRootLanguage('ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    applyRootLanguage('en');
    expect(document.documentElement.dir).toBe('ltr');
  });
});

describe('setUiLanguage', () => {
  const testShipped = [ENGLISH, TEST_LANGUAGE];
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
  });
  afterEach(() => {
    localStorage.clear();
    applyRootLanguage(ENGLISH);
    vi.restoreAllMocks();
  });

  it('saves the choice and switches the text and the root element without a restart', async () => {
    await setUiLanguage(TEST_LANGUAGE, testShipped);
    expect(readSavedUiLanguage()).toBe(TEST_LANGUAGE);
    expect(localStorage.getItem(SAVED_UI_LANGUAGE_KEY)).toBe(TEST_LANGUAGE);
    expect(i18n.language).toBe(TEST_LANGUAGE);
    expect(i18n.t(($) => $.game.library.enterGroupName)).toBe('Ëñţéŕ á ĝŕöûþ ñáḿé.');
    expect(document.documentElement.lang).toBe(TEST_LANGUAGE);
  });

  it('returns to the device pick when the choice is cleared', async () => {
    await setUiLanguage(TEST_LANGUAGE, testShipped);
    await setUiLanguage(null, testShipped);
    expect(readSavedUiLanguage()).toBeNull();
    expect(i18n.language).toBe(ENGLISH);
    expect(i18n.t(($) => $.game.library.enterGroupName)).toBe('Enter a group name.');
  });

  it('keeps a saved choice that is not shipped stored, and picks around it', async () => {
    await setUiLanguage('ja', testShipped);
    expect(readSavedUiLanguage()).toBe('ja');
    expect(i18n.language).toBe(ENGLISH);
  });

  it('starts in the saved choice, as a reload does', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, TEST_LANGUAGE);
    await applyUiLanguage(testShipped);
    expect(i18n.t(($) => $.game.library.enterGroupName)).toBe('Ëñţéŕ á ĝŕöûþ ñáḿé.');
    expect(document.documentElement.lang).toBe(TEST_LANGUAGE);
  });

});

describe('UI Language and AI Language', () => {
  let settings: ReturnType<typeof useSettings> | null = null;
  function SettingsHandle() {
    settings = useSettings();
    return null;
  }
  const storedAiLanguage = () => localStorage.getItem('language');

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
  });
  afterEach(() => {
    localStorage.clear();
    applyRootLanguage(ENGLISH);
    vi.restoreAllMocks();
  });

  it('a UI Language change leaves the AI Language as stored, and the reverse', async () => {
    render(<SettingsProvider><SettingsHandle /></SettingsProvider>);
    act(() => settings!.setLanguage('French'));
    expect(storedAiLanguage()).toContain('French');
    expect(readSavedUiLanguage()).toBeNull();
    expect(i18n.language).toBe(ENGLISH);

    await act(() => setUiLanguage(TEST_LANGUAGE, [ENGLISH, TEST_LANGUAGE]));
    expect(i18n.language).toBe(TEST_LANGUAGE);
    expect(settings!.language).toBe('French');
    expect(storedAiLanguage()).toContain('French');

    act(() => settings!.setLanguage('German'));
    expect(readSavedUiLanguage()).toBe(TEST_LANGUAGE);
    expect(i18n.language).toBe(TEST_LANGUAGE);
  });
});
