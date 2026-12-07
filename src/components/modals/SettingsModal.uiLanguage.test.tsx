// Storage is real (in-memory): SettingsProvider and the modal both read it on mount.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { ThemeProvider } from '@/components/theme-provider';
import { GENERATED_LANGUAGE } from '@/i18n/generatedLanguage';
import { i18n } from '@/i18n/instance';
import { SAVED_UI_LANGUAGE_KEY } from '@/i18n/uiLanguage';
import { HAND_WRITTEN_TEST_LANGUAGE } from '@/test/testLanguage';
import { SettingsModal } from './SettingsModal';

const build = vi.hoisted(() => ({
  shipped: ['en', 'qaa'] as readonly string[],
  summaries: {} as Record<string, { draft: boolean; reviewedShare: number }>,
}));

vi.mock('@/i18n/app', () => ({
  get SHIPPED_UI_LANGUAGES() { return build.shipped; },
}));
vi.mock('virtual:language-summary', () => ({
  get default() { return build.summaries; },
}));
vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('@/lib/embeddingWorkerClient', () => ({
  loadEmbeddingModel: () => Promise.resolve(),
  disposeEmbeddingModel: () => {},
}));

const QAA = HAND_WRITTEN_TEST_LANGUAGE;

function openSettings() {
  return render(
    <ThemeProvider>
      <SettingsProvider>
        <SettingsModal isOpen onOpenChange={() => {}} initialTab="display" />
      </SettingsProvider>
    </ThemeProvider>,
  );
}

const picker = () => screen.queryByRole('combobox', { name: /App Language/ });

/** The timed tutorial swallows Escape if it lands over an open picker, so the picker opens after it. */
async function openPicker(user: ReturnType<typeof userEvent.setup>) {
  const tip = await screen.findByRole('dialog', { name: 'Simple vs. Advanced' });
  await user.click(picker()!);
  await waitFor(() => expect(tip).not.toBeInTheDocument());
  return screen.findByRole('listbox');
}

beforeEach(() => {
  localStorage.clear();
  build.shipped = ['en', QAA];
  build.summaries = { [QAA]: { draft: true, reviewedShare: 0.427 } };
});
afterEach(() => {
  delete (window as { formamorphDesktop?: unknown }).formamorphDesktop;
});

describe('Settings — App Language', () => {
  it('shows the picker once a second language ships', () => {
    openSettings();
    expect(picker()).toBeInTheDocument();
  });

  it('hides the picker while English is the only language', () => {
    build.shipped = ['en'];
    openSettings();
    expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
    expect(picker()).toBeNull();
  });

  it('marks a draft language with its reviewed share, and English with neither', async () => {
    const user = userEvent.setup();
    openSettings();
    const list = await openPicker(user);

    const qaa = within(list).getByRole('option', { name: /qaa/ });
    expect(within(qaa).getByText('AI Draft')).toBeInTheDocument();
    expect(within(qaa).getByText('42% checked')).toBeInTheDocument();

    const english = within(list).getByRole('option', { name: /English/ });
    expect(english).toHaveTextContent(/^English$/);
  });

  it('marks the generated test language as a draft no one checked', async () => {
    build.shipped = ['en', GENERATED_LANGUAGE];
    const user = userEvent.setup();
    openSettings();
    const qps = within(await openPicker(user)).getByRole('option', { name: new RegExp(GENERATED_LANGUAGE) });
    expect(within(qps).getByText('AI Draft')).toBeInTheDocument();
    expect(within(qps).getByText('0% checked')).toBeInTheDocument();
  });

  it('drops the draft mark once a language holds no draft', async () => {
    build.summaries = { [QAA]: { draft: false, reviewedShare: 1 } };
    const user = userEvent.setup();
    openSettings();
    const qaa = within(await openPicker(user)).getByRole('option', { name: /qaa/ });
    expect(within(qaa).queryByText('AI Draft')).toBeNull();
    expect(within(qaa).getByText('100% checked')).toBeInTheDocument();
  });

  it('shows the name alone in the closed picker', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, QAA);
    openSettings();
    expect(picker()).toHaveTextContent(/^qaa$/);
  });

  it('switches the UI Language, stores the choice and tells the desktop shell', async () => {
    const setShellLanguage = vi.fn(() => Promise.resolve(true));
    (window as { formamorphDesktop?: unknown }).formamorphDesktop = { setUiLanguage: setShellLanguage };
    const user = userEvent.setup();
    openSettings();
    await user.click(within(await openPicker(user)).getByRole('option', { name: /qaa/ }));

    expect(localStorage.getItem(SAVED_UI_LANGUAGE_KEY)).toBe(QAA);
    expect(setShellLanguage).toHaveBeenCalledWith(QAA);
    await waitFor(() => expect(i18n.language).toBe(QAA));
  });

  it('returns to the device language and clears the stored choice', async () => {
    localStorage.setItem(SAVED_UI_LANGUAGE_KEY, QAA);
    const user = userEvent.setup();
    openSettings();
    await user.click(within(await openPicker(user)).getByRole('option', { name: 'Device Language' }));

    expect(localStorage.getItem(SAVED_UI_LANGUAGE_KEY)).toBeNull();
    await waitFor(() => expect(i18n.language).toBe('en'));
  });
});
