import { act } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ENGLISH, i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { MAIN_MENU_CARD_OPTIONS } from './mainMenuTabs';

describe('the main menu card tabs', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage(ENGLISH));
  });

  it('read their labels in the UI Language at render, not at module load', async () => {
    const english = MAIN_MENU_CARD_OPTIONS.map(({ label }) => label);
    expect(english).toEqual(['Worlds', 'Entities', 'Dictionaries', 'Avatars']);
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    const switched = MAIN_MENU_CARD_OPTIONS.map(({ label }) => label);
    switched.forEach((label, i) => expect(label).not.toBe(english[i]));
  });
});
