import { expect, it } from 'vitest';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { ENGLISH, i18n } from './instance';

// Its own file: any earlier switch in the same file would have loaded the language already.
it('starts with English only and loads another language when it is picked', async () => {
  expect(i18n.hasResourceBundle(ENGLISH, 'game')).toBe(true);
  expect(i18n.hasResourceBundle(TEST_LANGUAGE, 'game')).toBe(false);
  await i18n.changeLanguage(TEST_LANGUAGE);
  expect(i18n.hasResourceBundle(TEST_LANGUAGE, 'game')).toBe(true);
});
