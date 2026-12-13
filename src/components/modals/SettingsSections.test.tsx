// Storage is real (in-memory): the live settings seed the source, and the tests read what persists.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { ThemeProvider, useTheme } from '@/components/theme-provider';
import { DisplaySettingsSection } from './DisplaySettingsSection';
import { OutputSettingsSection } from './OutputSettingsSection';
import type { SettingsSource } from './settingsSource';
import type { EmbeddingDownload } from './useEmbeddingDownload';
import { IDLE_EMBEDDING_MODEL } from '@/lib/embeddingModelState';
import type { SettingsMode } from '@/lib/settingsMode';
import { loadEmbeddingModel, disposeEmbeddingModel } from '@/lib/embeddingWorkerClient';

/**
 * The seam is the source: each test builds it from the live settings, overrides the members under test
 * with spies, and checks the section reached the spy and nothing behind it.
 */

vi.mock('@/lib/embeddingWorkerClient', () => ({
  loadEmbeddingModel: vi.fn(() => Promise.resolve()),
  disposeEmbeddingModel: vi.fn(),
}));

const idleDownload = (): EmbeddingDownload => ({
  ...IDLE_EMBEDDING_MODEL, missing: false, start: vi.fn(), leave: vi.fn(), dispose: vi.fn(),
});

type Overrides = Partial<SettingsSource>;

function Harness({ section, mode, overrides, ruledOut = false }: {
  section: 'display' | 'output'; mode: SettingsMode; overrides: Overrides; ruledOut?: boolean;
}) {
  const source: SettingsSource = { ...useSettings(), ...useTheme(), embeddingModel: idleDownload(), ...overrides };
  return section === 'display'
    ? <DisplaySettingsSection source={source} mode={mode} />
    : <OutputSettingsSection source={source} mode={mode} nativeReasoningRuledOut={ruledOut} />;
}

const mount = (section: 'display' | 'output', overrides: Overrides = {}, mode: SettingsMode = 'advanced', ruledOut = false) => render(
  <ThemeProvider>
    <SettingsProvider>
      <Harness section={section} mode={mode} overrides={overrides} ruledOut={ruledOut} />
    </SettingsProvider>
  </ThemeProvider>,
);

beforeEach(() => {
  localStorage.clear();
  vi.mocked(loadEmbeddingModel).mockClear();
  vi.mocked(disposeEmbeddingModel).mockClear();
});
afterEach(() => document.documentElement.classList.remove('light', 'dark'));

describe('Display section', () => {
  it('sets the theme through the source and stores nothing', async () => {
    const user = userEvent.setup();
    const setTheme = vi.fn();
    mount('display', { setTheme });
    await user.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(setTheme).toHaveBeenCalledWith('dark');
    expect(localStorage.getItem('vite-ui-theme')).toBeNull();
  });

  it('saves a font tuning through the source', async () => {
    const user = userEvent.setup();
    const setFontTuning = vi.fn();
    mount('display', { setFontTuning });
    await user.click(screen.getAllByRole('button', { name: /customize/i })[0]);
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(setFontTuning).toHaveBeenCalledTimes(1);
  });

  it('edits the reveal animation through the source', async () => {
    const user = userEvent.setup();
    const setRevealFade = vi.fn();
    mount('display', { setRevealFade, revealFade: true });
    await user.click(screen.getByRole('button', { name: /choose reveal animation/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(dialog.querySelector('label button[role="checkbox"]') as HTMLElement);
    expect(setRevealFade).toHaveBeenCalledWith(false);
  });

  it('seeds the theme preview from the source theme', async () => {
    const user = userEvent.setup();
    mount('display', { resolvedTheme: 'dark' });
    await user.click(screen.getByRole('button', { name: /preview theme/i }));
    expect(await screen.findByText(/Starts from your current dark theme/)).toBeTruthy();
  });

  it('labels the quote color for the source mode', () => {
    mount('display', { quoteColor: true, quoteColorMode: 'dark' });
    expect(screen.getByRole('button', { name: /Dark Mode Color/ })).toBeTruthy();
  });

  it('marks the fonts with no Cyrillic in the font picker and no others', async () => {
    const user = userEvent.setup();
    mount('display');
    await user.click(document.getElementById('fontFamily') as HTMLElement);
    const options = await screen.findAllByRole('option');
    const marked = options.filter((o) => o.textContent?.includes('No Cyrillic')).map((o) => o.textContent?.replace('No Cyrillic', ''));
    expect(marked).toEqual(['Lato', 'Poppins', 'OpenDyslexic', 'Atkinson Hyperlegible', 'Lexend']);
    expect(options.length).toBeGreaterThan(marked.length);
  });

  it('shows the Advanced rows only in Advanced', () => {
    const { unmount } = mount('display', {}, 'simple');
    expect(screen.queryByRole('checkbox', { name: 'Markdown Formatting' })).toBeNull();
    unmount();
    mount('display', {}, 'advanced');
    expect(screen.getByRole('checkbox', { name: 'Markdown Formatting' })).toBeTruthy();
  });
});

describe('Recheck on the capability rows', () => {
  /** A record that rules out reasoning and Tools, so both rows are muted. */
  const MUTED = {
    reasons: false, levels: [], budget: null, dialect: 'unknown', offAllowed: null, tools: false, structuredOutput: null,
    sources: { reasons: 'probe', levels: 'probe', tools: 'probe' },
  } as const;

  it('puts Recheck on both muted rows, rechecking through the source', async () => {
    const user = userEvent.setup();
    const recheckCapability = vi.fn(() => Promise.resolve());
    mount('output', { reasoningCapability: MUTED, recheckCapability, capabilityModelName: null }, 'advanced', true);
    const buttons = screen.getAllByRole('button', { name: 'Recheck' });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[0]);
    expect(recheckCapability).toHaveBeenCalledTimes(1);
  });

  it('puts Recheck and the model line on both rows where they hold a control', async () => {
    const user = userEvent.setup();
    const recheckCapability = vi.fn(() => Promise.resolve());
    const supported = { ...MUTED, reasons: true, levels: null, tools: true };
    mount('output', { reasoningCapability: supported, recheckCapability, capabilityModelName: 'g4-26b' });
    expect(screen.getByRole('checkbox', { name: 'Tools' })).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: 'Recheck' });
    expect(buttons).toHaveLength(2);
    expect(screen.getAllByText('Checked for g4-26b')).toHaveLength(2);
    await user.click(buttons[1]);
    expect(recheckCapability).toHaveBeenCalledTimes(1);
  });

  it('puts Recheck on a row locked on because the model always reasons', () => {
    const alwaysOn = { ...MUTED, reasons: true, levels: null, offAllowed: false, tools: false };
    mount('output', { reasoningCapability: alwaysOn, recheckCapability: vi.fn(), capabilityModelName: null });
    expect(screen.getByText(/always reasons/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Recheck' })).toHaveLength(2);
  });

  it('shows the busy state while a recheck runs, and returns when it ends', async () => {
    const user = userEvent.setup();
    let finish = () => {};
    const recheckCapability = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    mount('output', { reasoningCapability: MUTED, recheckCapability, capabilityModelName: null }, 'advanced', true);
    await user.click(screen.getAllByRole('button', { name: 'Recheck' })[1]);
    const busy = screen.getByRole('button', { name: 'Checking…' });
    expect(busy.hasAttribute('disabled')).toBe(true);
    finish();
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Recheck' })).toHaveLength(2));
  });

  it('names the model the answer is for, only where the server named one', () => {
    const named = mount('output', { reasoningCapability: MUTED, recheckCapability: vi.fn(), capabilityModelName: 'g4-meromero-26b-a4b' }, 'advanced', true);
    expect(screen.getAllByText('Checked for g4-meromero-26b-a4b')).toHaveLength(2);
    named.unmount();
    mount('output', { reasoningCapability: MUTED, recheckCapability: vi.fn(), capabilityModelName: null }, 'advanced', true);
    expect(screen.queryByText(/Checked for/)).toBeNull();
  });
});

describe('Output section', () => {
  it('loads and disposes the embedding model through the source only', async () => {
    const user = userEvent.setup();
    const embeddingModel = idleDownload();
    mount('output', { embeddingModel, memoryDigests: true, semanticMemory: false, semanticLore: false });
    await user.click(screen.getByRole('checkbox', { name: 'Semantic Lore' }));
    expect(embeddingModel.start).toHaveBeenCalledTimes(1);
    expect(loadEmbeddingModel).not.toHaveBeenCalled();
  });

  it('disposes through the source when the last semantic feature turns off', async () => {
    const user = userEvent.setup();
    const embeddingModel = idleDownload();
    mount('output', { embeddingModel, memoryDigests: true, semanticMemory: false, semanticLore: true });
    await user.click(screen.getByRole('checkbox', { name: 'Semantic Lore' }));
    expect(embeddingModel.dispose).toHaveBeenCalledTimes(1);
    expect(disposeEmbeddingModel).not.toHaveBeenCalled();
  });

  it('shows the download of the source in its rows, and retries through it', async () => {
    const user = userEvent.setup();
    const embeddingModel: EmbeddingDownload = { ...idleDownload(), error: 'offline', rows: ['semanticLore'] };
    mount('output', { embeddingModel, semanticLore: true });
    expect(screen.getByText('Model download failed: offline')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(embeddingModel.start).toHaveBeenCalledExactlyOnceWith('semanticLore');
  });

  it('sets Time Per Turn in hours, and holds a blank amount back', async () => {
    const user = userEvent.setup();
    const setFixedTurnHours = vi.fn();
    mount('output', { aiClock: false, fixedTurnHours: 1, setFixedTurnHours });
    const amount = screen.getByRole('spinbutton', { name: 'Time Per Turn' });
    await user.clear(amount);
    expect(amount.getAttribute('aria-invalid')).toBe('true');
    expect(setFixedTurnHours).not.toHaveBeenCalled();
    await user.type(amount, '3');
    expect(setFixedTurnHours).toHaveBeenLastCalledWith(3);
  });

  it('shows a Time Per Turn that changes elsewhere', () => {
    const tree = (fixedTurnHours: number) => (
      <ThemeProvider>
        <SettingsProvider>
          <Harness section="output" mode="advanced" overrides={{ aiClock: false, fixedTurnHours }} />
        </SettingsProvider>
      </ThemeProvider>
    );
    const { rerender } = render(tree(1));
    rerender(tree(48));
    expect((screen.getByRole('spinbutton', { name: 'Time Per Turn' }) as HTMLInputElement).value).toBe('2');
    expect(screen.getByRole('combobox', { name: 'Time Unit' }).textContent).toBe('Days');
  });

  describe('the diary entry counts', () => {
    const DIARIES = { thinkingMode: 'staged', memoryDigests: true, characterDiaries: true } as const;
    const limit = () => screen.queryByRole('checkbox', { name: 'Limit Newest Entries' });
    const newest = () => screen.getByRole('spinbutton', { name: 'Limit Newest Entries' }) as HTMLInputElement;
    const slider = () => screen.getByRole('slider', { name: 'Relevant Entries' });
    const stored = (key: string) => localStorage.getItem(`FORMAMORPH_${key}`);

    it('show only with Character Diaries on, at five newest and no relevant entries', async () => {
      const user = userEvent.setup();
      mount('output', { thinkingMode: 'staged', semanticMemory: true });
      expect(limit()).toBeNull();
      await user.click(screen.getByRole('checkbox', { name: 'Character Diaries' }));
      expect(limit()).toBeChecked();
      expect(newest().value).toBe('5');
      expect(slider()).toHaveAttribute('aria-valuenow', '0');
    });

    it('turn the limit off and back on without losing its number', async () => {
      const user = userEvent.setup();
      mount('output', { ...DIARIES, semanticMemory: true });
      await user.clear(newest());
      await user.type(newest(), '12');
      await user.click(limit()!);
      expect(newest()).toBeDisabled();
      expect(stored('limitNewestDiaryEntries')).toBe('false');
      await user.click(limit()!);
      expect(newest()).toBeEnabled();
      expect(newest().value).toBe('12');
    });

    it('run Relevant Entries from 0 to 5', async () => {
      const user = userEvent.setup();
      mount('output', { ...DIARIES, semanticMemory: true });
      slider().focus();
      await user.keyboard('{ArrowRight}');
      expect(stored('relevantDiaryEntries')).toBe('1');
      await user.keyboard('{ArrowRight}'.repeat(9));
      expect(stored('relevantDiaryEntries')).toBe('5');
      await user.keyboard('{ArrowLeft}'.repeat(9));
      expect(stored('relevantDiaryEntries')).toBe('0');
    });

    it.each([
      ['Semantic Memory is off', { semanticMemory: false }, 'Needs Semantic Memory, in the Memory section'],
      ['the newest entries have no limit', { semanticMemory: true, limitNewestDiaryEntries: false }, 'Adds nothing while Limit Newest Entries is off'],
    ])('shut Relevant Entries with the reason while %s, and keep its number', (_, overrides, reason) => {
      localStorage.setItem('FORMAMORPH_relevantDiaryEntries', '3');
      mount('output', { ...DIARIES, ...overrides });
      expect(slider()).toHaveAttribute('data-disabled');
      expect(slider()).toHaveAttribute('aria-valuenow', '3');
      expect(screen.getByText(reason)).toBeInTheDocument();
      expect(screen.queryByText('Adds older diary entries that fit your action')).toBeNull();
    });

    it('clamp stored numbers to the range', () => {
      localStorage.setItem('FORMAMORPH_newestDiaryEntries', '0');
      localStorage.setItem('FORMAMORPH_relevantDiaryEntries', '40');
      mount('output', { ...DIARIES, semanticMemory: true });
      expect(newest().value).toBe('1');
      expect(slider()).toHaveAttribute('aria-valuenow', '5');
    });

    it.each([
      [{ semanticDiaries: 'true', semanticMemory: 'true' }, '3', '2'],
      // Diary Recall sent the newest five without Semantic Memory.
      [{ semanticDiaries: 'true', semanticMemory: 'false' }, '5', '0'],
      [{ semanticDiaries: 'false', semanticMemory: 'true' }, '5', '0'],
    ])('start an install with %o at %s newest and %s relevant entries', (old, newestCount, relevantCount) => {
      Object.entries(old).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
      mount('output');
      expect([stored('newestDiaryEntries'), stored('relevantDiaryEntries')]).toEqual([newestCount, relevantCount]);
    });
  });

  it('keeps Memory Cap at 12 when it is turned back on', async () => {
    const user = userEvent.setup();
    mount('output', { memoryDigests: true, semanticMemory: true });
    const cap = screen.getByRole('checkbox', { name: 'Memory Cap' });
    await user.click(cap);
    expect(localStorage.getItem('FORMAMORPH_semanticBandCap')).toBe('0');
    expect(screen.getByRole('spinbutton', { name: 'Memory Cap' })).toBeDisabled();
    await user.click(cap);
    expect(localStorage.getItem('FORMAMORPH_semanticBandCap')).toBe('12');
  });

  it.each([
    [{ semanticRehydration: 'true', semanticMemory: 'true', memoryDigests: 'true' }, 'true'],
    [{ semanticRehydration: 'true', semanticMemory: 'false', memoryDigests: 'true' }, 'false'],
    [{ semanticRehydration: 'true', semanticMemory: 'true', memoryDigests: 'false' }, 'false'],
    [{ semanticRehydration: 'false', semanticMemory: 'true', memoryDigests: 'true' }, 'false'],
    [{}, 'false'],
    // The player's own choice in the new key comes before the older keys.
    [{ semanticRehydration: 'true', semanticMemory: 'true', memoryDigests: 'true', sceneRecall: 'false' }, 'false'],
    [{ semanticRehydration: 'false', semanticMemory: 'false', memoryDigests: 'true', sceneRecall: 'true' }, 'true'],
  ])('starts an install with %o at Scene Recall %s', (old, sceneRecall) => {
    Object.entries(old).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
    mount('output');
    expect(screen.getByRole('checkbox', { name: 'Scene Recall' })).toHaveAttribute('aria-checked', sceneRecall);
    expect(localStorage.getItem('FORMAMORPH_sceneRecall')).toBe(sceneRecall);
  });

  it('shows the Advanced sections only in Advanced', () => {
    const { unmount } = mount('output', {}, 'simple');
    expect(screen.queryByText('Memory')).toBeNull();
    unmount();
    mount('output', {}, 'advanced');
    expect(screen.getByText('Memory')).toBeTruthy();
  });
});
