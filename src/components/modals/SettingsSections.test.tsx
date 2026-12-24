// Storage is real (in-memory): the live settings seed the source, and the tests read what persists.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
    mount('output', { embeddingModel, memoryDigests: true, semanticLore: false });
    await user.click(screen.getByRole('checkbox', { name: 'Semantic Lore' }));
    expect(embeddingModel.start).toHaveBeenCalledTimes(1);
    expect(loadEmbeddingModel).not.toHaveBeenCalled();
  });

  it('disposes through the source when the last semantic feature turns off', async () => {
    const user = userEvent.setup();
    const embeddingModel = idleDownload();
    mount('output', { embeddingModel, memoryDigests: true, memoryPriority: 0, semanticLore: true });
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

  describe('the diary limit and priority', () => {
    const DIARIES = { thinkingMode: 'staged', characterDiaries: true } as const;
    const limit = () => screen.queryByRole('checkbox', { name: 'Limit Diary Entries' });
    const count = () => screen.getByRole('spinbutton', { name: 'Limit Diary Entries' }) as HTMLInputElement;
    const slider = () => screen.getByRole('slider', { name: 'Diary Priority' });
    const split = () => slider().getAttribute('aria-valuetext');
    const stored = (key: string) => localStorage.getItem(`FORMAMORPH_${key}`);
    const enterLimit = async (user: ReturnType<typeof userEvent.setup>, value: string) => {
      await user.clear(count());
      await user.type(count(), value);
      await user.tab();
    };

    it('show in Staged Thinking only, at five entries and all newest', async () => {
      const user = userEvent.setup();
      mount('output', { thinkingMode: 'off' });
      expect(limit()).toBeNull();
      expect(screen.queryByRole('slider', { name: 'Diary Priority' })).toBeNull();
      cleanup();
      mount('output', { thinkingMode: 'staged' });
      await user.click(screen.getByRole('checkbox', { name: 'Character Diaries' }));
      expect(limit()).toBeChecked();
      expect(count().value).toBe('5');
      expect(split()).toBe('Newest 5, Most Relevant 0');
    });

    it('turn the limit off and back on without losing its number', async () => {
      const user = userEvent.setup();
      mount('output', DIARIES);
      await enterLimit(user, '12');
      await user.click(limit()!);
      expect(count()).toBeDisabled();
      expect(stored('limitDiaryEntries')).toBe('false');
      await user.click(limit()!);
      expect(count()).toBeEnabled();
      expect(count().value).toBe('12');
    });

    it('keep the balance of the split when the limit changes, and the stored share with it', async () => {
      localStorage.setItem('FORMAMORPH_diaryPriority', '0.5');
      const user = userEvent.setup();
      mount('output', DIARIES);
      expect(split()).toBe('Newest 3, Most Relevant 2');
      await enterLimit(user, '10');
      expect(split()).toBe('Newest 6, Most Relevant 4');
      await enterLimit(user, '5');
      expect(split()).toBe('Newest 3, Most Relevant 2');
      expect(stored('diaryPriority')).toBe('0.5');
    });

    it.each([
      ['Character Diaries is off', { characterDiaries: false }, 'Needs “Character Diaries”', 'Newest 3, Most Relevant 2'],
      ['there is no limit', { limitDiaryEntries: false }, 'Every entry goes in while “Limit Diary Entries” is off', 'Newest, Most Relevant'],
      ['the limit is 1', { diaryEntryLimit: 1 }, 'A limit of 1 sends only the newest entry', 'Newest 1, Most Relevant 0'],
    ])('disable Diary Priority with the reason while %s, and keep its share', (_, overrides, reason, counts) => {
      localStorage.setItem('FORMAMORPH_diaryPriority', '0.5');
      const view = mount('output', { ...DIARIES, ...overrides });
      expect(slider()).toHaveAttribute('data-disabled');
      expect(split()).toBe(counts);
      expect(within(slider().closest<HTMLElement>('.gap-x-4')!).getByText(reason)).toBeInTheDocument();
      view.unmount();
      mount('output', DIARIES);
      expect(slider()).not.toHaveAttribute('data-disabled');
      expect(split()).toBe('Newest 3, Most Relevant 2');
    });

    it('disable the limit with the reason while Character Diaries is off, and keep its number', () => {
      localStorage.setItem('FORMAMORPH_diaryEntryLimit', '8');
      mount('output', { thinkingMode: 'staged', characterDiaries: false });
      expect(limit()).toBeDisabled();
      expect(limit()).toBeChecked();
      expect(count()).toBeDisabled();
      expect(count().value).toBe('8');
    });

    it('clamp stored numbers to the range', () => {
      localStorage.setItem('FORMAMORPH_diaryEntryLimit', '0');
      const view = mount('output', DIARIES);
      expect(count().value).toBe('1');
      view.unmount();
      localStorage.setItem('FORMAMORPH_diaryEntryLimit', '5');
      localStorage.setItem('FORMAMORPH_diaryPriority', '40');
      mount('output', DIARIES);
      expect(split()).toBe('Newest 1, Most Relevant 4');
    });

    const RECALL = { semanticDiaries: 'true', semanticMemory: 'true', characterDiaries: 'true' };
    it.each([
      [RECALL, '0.5'],
      [{ ...RECALL, semanticMemory: 'false' }, '0'],
      [{ ...RECALL, characterDiaries: 'false' }, '0'],
      [{ ...RECALL, semanticDiaries: 'false' }, '0'],
      [{}, '0'],
    ])('start an install with %o at a limit of 5 and a share of %s', (old, share) => {
      Object.entries(old).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
      mount('output');
      expect([stored('limitDiaryEntries'), stored('diaryEntryLimit'), stored('diaryPriority')]).toEqual(['true', '5', share]);
    });
  });

  describe('the memory limit and priority', () => {
    const limit = () => screen.getByRole('checkbox', { name: 'Limit Memories' });
    const count = () => screen.getByRole('spinbutton', { name: 'Limit Memories' }) as HTMLInputElement;
    const slider = () => screen.getByRole('slider', { name: 'Memory Priority' });
    const split = () => slider().getAttribute('aria-valuetext');
    const reasonShown = (control: HTMLElement) => within(control.closest<HTMLElement>('.gap-x-4')!);
    const stored = (key: string) => localStorage.getItem(`FORMAMORPH_${key}`);
    const install = (keys: Record<string, string>) =>
      Object.entries(keys).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));

    it('start at a limit of 100 and half newest, and the limit can go off', async () => {
      const user = userEvent.setup();
      mount('output');
      expect(limit()).toBeChecked();
      expect(count()).toBeEnabled();
      expect(count().value).toBe('100');
      expect(split()).toBe('Newest 51, Most Relevant 48');
      await user.click(limit());
      expect(count()).toBeDisabled();
      expect(split()).toBe('Newest 50%, Most Relevant 50%');
    });

    it('keep the number and the share through no limit', async () => {
      install({ limitMemories: 'true', memoryLimit: '20', memoryPriority: '0.5' });
      const user = userEvent.setup();
      mount('output');
      expect(split()).toBe('Newest 11, Most Relevant 8');
      await user.click(limit());
      expect(split()).toBe('Newest 50%, Most Relevant 50%');
      await user.click(limit());
      expect(count().value).toBe('20');
      expect(split()).toBe('Newest 11, Most Relevant 8');
    });

    it('move in steps of 10% without a limit', async () => {
      install({ limitMemories: 'false', memoryDefaultsMigrated: '1', memoryPriority: '0' });
      const user = userEvent.setup();
      mount('output');
      slider().focus();
      await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}');
      expect(split()).toBe('Newest 70%, Most Relevant 30%');
      expect(stored('memoryPriority')).toBe('0.3');
    });

    it.each([
      ['Memory Summaries is off', { memoryDigests: false }, 'Needs “Memory Summaries”'],
      ['the limit is 3', { limitMemories: true, memoryLimit: 3 }, 'A limit of 3 sends only the opening and the newest two'],
    ])('disable Memory Priority with the reason while %s, and keep its share', (_, overrides, reason) => {
      install({ limitMemories: 'false', memoryDefaultsMigrated: '1', memoryPriority: '0.5' });
      const view = mount('output', overrides);
      expect(slider()).toHaveAttribute('data-disabled');
      expect(reasonShown(slider()).getByText(reason)).toBeInTheDocument();
      view.unmount();
      mount('output');
      expect(slider()).not.toHaveAttribute('data-disabled');
      expect(split()).toBe('Newest 50%, Most Relevant 50%');
    });

    it('disable the limit with the reason while Memory Summaries is off, and keep its number', () => {
      install({ limitMemories: 'true', memoryLimit: '8' });
      mount('output', { memoryDigests: false });
      expect(limit()).toBeDisabled();
      expect(limit()).toBeChecked();
      expect(count()).toBeDisabled();
      expect(count().value).toBe('8');
      expect(reasonShown(limit()).getByText('Needs “Memory Summaries”')).toBeInTheDocument();
    });

    it('clamp stored numbers to the range', () => {
      install({ limitMemories: 'true', memoryLimit: '1', memoryPriority: '40' });
      const view = mount('output');
      expect(count().value).toBe('3');
      view.unmount();
      install({ memoryLimit: '12' });
      mount('output');
      expect(split()).toBe('Newest 2, Most Relevant 9');
    });

    // The keys v3.11.1 wrote. It stored a cap of 12 on every install.
    const RANKED = { semanticMemory: 'true', memoryDigests: 'true', semanticBandCap: '12' };
    it.each([
      ['ranking and its cap', RANKED, 'true', '12', '1'],
      ['another cap', { ...RANKED, semanticBandCap: '20' }, 'true', '20', '1'],
      ['a cap under the lowest limit', { ...RANKED, semanticBandCap: '1' }, 'true', '3', '1'],
      ['a cap that cannot be read', { ...RANKED, semanticBandCap: 'x' }, 'true', '12', '1'],
      ['ranking and no cap', { ...RANKED, semanticBandCap: '0' }, 'false', '100', '1'],
      ['Semantic Memory off', { ...RANKED, semanticMemory: 'false', semanticBandCap: '20' }, 'true', '100', '0.5'],
      ['Memory Summaries off', { ...RANKED, memoryDigests: 'false', semanticBandCap: '20' }, 'true', '100', '0.5'],
      ['only the stored cap', { semanticBandCap: '20' }, 'true', '100', '0.5'],
      ['nothing stored', {}, 'true', '100', '0.5'],
      ["3.12.0's default of no limit", { memoryDigests: 'true', limitMemories: 'false', memoryLimit: '12', memoryPriority: '0' }, 'true', '100', '0.5'],
      ["3.12.0's number and another share", { limitMemories: 'true', memoryLimit: '12', memoryPriority: '0.2' }, 'true', '100', '0.2'],
      ['another number at all newest', { limitMemories: 'true', memoryLimit: '30', memoryPriority: '0' }, 'true', '30', '0'],
      ["3.12.0's no limit and another number", { limitMemories: 'false', memoryLimit: '30', memoryPriority: '0.2' }, 'true', '30', '0.2'],
      ['no limit from an older cap of 0', { ...RANKED, semanticBandCap: '0', limitMemories: 'false', memoryLimit: '12', memoryPriority: '1' }, 'false', '12', '1'],
      // The player's own choices in the new keys come before the older keys.
      ['new keys beside the older ones', { ...RANKED, limitMemories: 'false', memoryLimit: '30', memoryPriority: '0.2' }, 'false', '30', '0.2'],
    ])('start an install with %s: %o at limit %s, %s, share %s', (_, old, limited, number, share) => {
      install(old);
      mount('output');
      expect([stored('limitMemories'), stored('memoryLimit'), stored('memoryPriority')]).toEqual([limited, number, share]);
    });

    it('keep no limit that the player chose after the one-time change', async () => {
      install({ memoryDigests: 'true', limitMemories: 'false', memoryLimit: '12', memoryPriority: '0' });
      const user = userEvent.setup();
      const view = mount('output');
      expect(limit()).toBeChecked();
      await user.click(limit());
      view.unmount();
      mount('output');
      expect(limit()).not.toBeChecked();
    });

    it('keep 12 and all newest that the player chose after the one-time change', () => {
      mount('output').unmount();
      install({ memoryLimit: '12', memoryPriority: '0' });
      mount('output');
      expect(count().value).toBe('12');
      expect(split()).toBe('Newest 11, Most Relevant 0');
    });

    it('keep no limit that the player of a new install chose', async () => {
      const user = userEvent.setup();
      const view = mount('output');
      await user.click(limit());
      view.unmount();
      mount('output');
      expect(limit()).not.toBeChecked();
    });

    it('show 100 when an install with a cap that did nothing starts', () => {
      install({ ...RANKED, semanticMemory: 'false', semanticBandCap: '20' });
      mount('output');
      expect(limit()).toBeChecked();
      expect(count().value).toBe('100');
    });
  });

  it.each([
    ['a new install', {}, 'true'],
    ["3.12.0's stored off", { semanticLore: 'false' }, 'true'],
    ['Semantic Memory on and lore off', { semanticMemory: 'true', memoryDigests: 'true', semanticLore: 'false' }, 'true'],
    ['an off chosen after the one-time change', { memoryDefaultsMigrated: '1', semanticLore: 'false' }, 'false'],
  ])('starts %s: %o at Semantic Lore %s', (_, old, lore) => {
    Object.entries(old).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
    mount('output');
    expect(screen.getByRole('checkbox', { name: 'Semantic Lore' })).toHaveAttribute('aria-checked', lore);
    expect(localStorage.getItem('FORMAMORPH_semanticLore')).toBe(lore);
  });

  it.each([
    ['a new install', {}, 'true'],
    ["3.12.0's stored off", { aiClock: 'false', fixedTurnHours: '1' }, 'true'],
    ['an off from before Time Per Turn', { aiClock: 'false' }, 'true'],
    ['an off with the clock held still', { aiClock: 'false', fixedTurnHours: '0' }, 'false'],
    ['an off with another Time Per Turn', { aiClock: 'false', fixedTurnHours: '0.25' }, 'false'],
    ['an on with another Time Per Turn', { aiClock: 'true', fixedTurnHours: '0.25' }, 'true'],
    ['an off chosen after the one-time change', { memoryDefaultsMigrated: '1', aiClock: 'false', fixedTurnHours: '1' }, 'false'],
  ])('starts %s: %o at Measured Clock %s', (_, old, clock) => {
    Object.entries(old).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
    mount('output');
    expect(screen.getByRole('checkbox', { name: 'Measured Clock' })).toHaveAttribute('aria-checked', clock);
    expect(localStorage.getItem('FORMAMORPH_aiClock')).toBe(clock);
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
