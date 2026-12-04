// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGLISH, i18n } from '@/i18n/instance';
import { applyRootLanguage, readSavedUiLanguage, SAVED_UI_LANGUAGE_KEY } from '@/i18n/uiLanguage';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { UiLanguageDevRoute } from './UiLanguageDevRoute';

const readout = () => screen.getByTestId('ui-language-readout').textContent ?? '';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
});
afterEach(() => {
  localStorage.clear();
  applyRootLanguage(ENGLISH);
  vi.restoreAllMocks();
});

describe('UiLanguageDevRoute', () => {
  it('saves the route language, switches to it and reports it in the readout', async () => {
    render(<UiLanguageDevRoute route={{ uiLanguage: TEST_LANGUAGE, probe: 'uiLanguage' }} />);
    await waitFor(() => expect(readout()).toContain(`root lang / dir${TEST_LANGUAGE} / ltr`));
    expect(i18n.language).toBe(TEST_LANGUAGE);
    expect(readSavedUiLanguage()).toBe(TEST_LANGUAGE);
    expect(readout()).toContain(`picked${TEST_LANGUAGE}`);
    expect(readout()).toContain('en-US');
  });

  it('shows a cleared choice even when the picked language stays the same', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, 'ja');
    render(<UiLanguageDevRoute route={{ uiLanguage: 'none', probe: 'uiLanguage' }} />);
    await waitFor(() => expect(readout()).toContain('saved choice(none)'));
    expect(i18n.language).toBe(ENGLISH);
  });

  it('shows no readout without the probe', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, TEST_LANGUAGE);
    render(<UiLanguageDevRoute route={{ uiLanguage: 'none' }} />);
    await waitFor(() => expect(readSavedUiLanguage()).toBeNull());
    expect(screen.queryByTestId('ui-language-readout')).toBeNull();
  });
});
