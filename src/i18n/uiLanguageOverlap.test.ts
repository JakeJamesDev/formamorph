// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { ENGLISH, i18n } from './instance';
import { setUiLanguage } from './uiLanguage';

// Its own file: the first change must load the language fresh, so it is still pending when the second one finishes.
it('leaves the root element on the last call when two changes overlap', async () => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
  expect(i18n.hasResourceBundle(TEST_LANGUAGE, 'game')).toBe(false);
  const shipped = [ENGLISH, TEST_LANGUAGE];
  const first = setUiLanguage(TEST_LANGUAGE, shipped);
  const second = setUiLanguage(null, shipped);
  await Promise.all([first, second]);
  expect(i18n.language).toBe(ENGLISH);
  expect(document.documentElement.lang).toBe(ENGLISH);
  localStorage.clear();
});
