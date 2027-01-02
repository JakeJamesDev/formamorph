import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onFakeClock, passTime } from '@/test/fakeClock';
import { renderMainMenu } from '@/test/mainMenu';
import { markTutorialSeen, resetTutorials, TUTORIAL_APPEAR_DELAY_MS, TUTORIALS } from '@/lib/tutorials';
import { useSettings } from '@/contexts/SettingsContext';
import { i18n } from '@/i18n/instance';
import { resetTranslationNoticeForTests, TRANSLATION_NOTICE_DISMISSED_KEY } from '@/components/menu/TranslationNotice';

const build = vi.hoisted(() => ({ summaries: {} as Record<string, { draft: boolean; reviewedShare: number }> }));
vi.mock('virtual:language-summary', () => ({
  get default() { return build.summaries; },
}));
vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), update: vi.fn(), isActive: vi.fn(() => false) },
  ToastContainer: () => null,
}));
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

const answer = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

/** Shows the AI Language the settings hold. */
function AiLanguage() {
  return <output data-testid="ai-language">{useSettings().language}</output>;
}

const notice = () => screen.queryByRole('region', { name: 'New Translation' });
/** The player already read the main menu's tour. */
const readMenuTour = () => TUTORIALS.filter((t) => t.screen === 'mainMenu').forEach((t) => markTutorialSeen(t.id));
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

async function startIn(language: string) {
  await act(() => i18n.changeLanguage(language));
  const view = renderMainMenu({}, { children: <AiLanguage /> });
  await settle();
  return view;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetTutorials();
  readMenuTour();
  resetTranslationNoticeForTests();
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', vi.fn(async () => answer({ data: [] })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // English carries a share too, so only the English check keeps its card away.
  build.summaries = {
    en: { draft: true, reviewedShare: 0 },
    ru: { draft: true, reviewedShare: 0.12 },
    de: { draft: true, reviewedShare: 0.3 },
  };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the new-translation notice on the main menu', () => {
  it('shows for a language reviewed under half, with its name and share', async () => {
    await startIn('ru');
    const card = await screen.findByRole('region', { name: 'New Translation' });
    expect(card).toHaveTextContent('Русский Translation (WIP)');
    expect(card).toHaveTextContent('reviewed 12% of the text');
    expect(card).toHaveTextContent('choose Correct Text');
  });

  it('waits for the main menu tour, then shows', async () => {
    resetTutorials();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    await act(() => i18n.changeLanguage('ru'));
    renderMainMenu({}, { children: <AiLanguage /> });
    // The tour's appear delay: the tip is not on screen yet, but it is due.
    await passTime(TUTORIAL_APPEAR_DELAY_MS - 1);
    expect(screen.queryByRole('dialog', { name: 'Sign In' })).toBeNull();
    expect(notice()).not.toBeInTheDocument();
    await passTime(1);
    const tip = screen.getByRole('dialog', { name: 'Sign In' });
    expect(notice()).not.toBeInTheDocument();

    await onFakeClock(async (user) => {
      await user.click(within(tip).getByRole('button'));
      expect(await screen.findByRole('region', { name: 'New Translation' })).toBeInTheDocument();
    });
  });

  it('stays hidden for English', async () => {
    await startIn('en');
    expect(notice()).not.toBeInTheDocument();
  });

  it.each([0.5, 0.8])('stays hidden at a reviewed share of %s', async (share) => {
    build.summaries.ru = { draft: true, reviewedShare: share };
    await startIn('ru');
    expect(notice()).not.toBeInTheDocument();
  });

  it('stays hidden after dismissal, on the next mount too', async () => {
    const user = userEvent.setup();
    const view = await startIn('ru');
    await user.click(await screen.findByRole('button', { name: 'Got It' }));
    expect(notice()).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(TRANSLATION_NOTICE_DISMISSED_KEY) ?? '[]')).toEqual(['ru']);

    view.unmount();
    // A new page load: only the stored record remains.
    resetTranslationNoticeForTests();
    await startIn('ru');
    expect(notice()).not.toBeInTheDocument();
  });

  it('keeps the card closed for the page when storage refuses the record', async () => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === TRANSLATION_NOTICE_DISMISSED_KEY) throw new DOMException('Quota exceeded', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
    const user = userEvent.setup();
    const view = await startIn('ru');
    await user.click(await screen.findByRole('button', { name: 'Got It' }));
    expect(notice()).not.toBeInTheDocument();
    expect(localStorage.getItem(TRANSLATION_NOTICE_DISMISSED_KEY)).toBeNull();

    view.unmount();
    await startIn('ru');
    expect(notice()).not.toBeInTheDocument();
  });

  it('shows again for a second new language', async () => {
    const user = userEvent.setup();
    await startIn('ru');
    await user.click(await screen.findByRole('button', { name: 'Got It' }));

    await act(() => i18n.changeLanguage('de'));

    expect(await screen.findByRole('region', { name: 'New Translation' })).toHaveTextContent('Deutsch Translation (WIP)');
  });

  it('sets AI Language to the language, then drops the offer', async () => {
    const user = userEvent.setup();
    await startIn('ru');
    await user.click(await screen.findByRole('button', { name: 'Use This Language for the Story' }));

    expect(screen.getByTestId('ai-language')).toHaveTextContent(/^Russian$/);
    expect(screen.queryByRole('button', { name: 'Use This Language for the Story' })).toBeNull();
    expect(notice()).toBeInTheDocument();
  });

  it.each(['russian', ' Русский '])('offers no AI Language change when AI Language is already %j', async (value) => {
    localStorage.setItem('language', value);
    await startIn('ru');
    expect(await screen.findByRole('region', { name: 'New Translation' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use This Language for the Story' })).toBeNull();
  });

  it('opens corrections, and steps aside while that window is open', async () => {
    const user = userEvent.setup();
    await startIn('ru');
    await user.click(await screen.findByRole('button', { name: 'Corrections' }));

    expect(await screen.findByRole('dialog', { name: "Correct Formamorph's Text" })).toBeInTheDocument();
    await waitFor(() => expect(notice()).not.toBeInTheDocument());
    expect(localStorage.getItem(TRANSLATION_NOTICE_DISMISSED_KEY)).toBeNull();
  });

  it('opens the App Language setting', async () => {
    const user = userEvent.setup();
    await startIn('ru');
    await user.click(await screen.findByRole('button', { name: 'App Language' }));

    expect(await screen.findByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
  });
});
