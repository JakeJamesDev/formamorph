import { namesAsStored } from '@/lib/turnParticipants';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ChatMessage } from '@/types';
import type { TurnTextEdits } from '@/lib/turnTextEdits';
import { diaryTurn } from '@/test/diaryTurns';
import { MemoryPanel } from '@/components/game/MemoryPanel';
import { MemoryManagerModal } from './MemoryManagerModal';

const turn = (turnId: string, summary: string, diaries: Record<string, string>, codeDiaries?: Record<string, string[]>) =>
  diaryTurn(turnId, { summary, diaries, ...(codeDiaries ? { codeDiaries } : {}) });

const DIARY_HISTORY = [
  ...turn('t1', 'Sable woke in the white room.', { Wick: 'Made it before the doors sealed.' }),
  ...turn('t2', 'Bram refused to explain the console.', { Bram: 'I gave her nothing.', Wick: 'nothing notable' }),
  ...turn('t3', 'Bram denied the basement.', { Bram: 'She knows about the basement.' }, { Bram: ['My oath grows heavier.'] }),
];

const state = vi.hoisted(() => ({
  history: [] as ChatMessage[],
  textEdits: {} as TurnTextEdits,
  characterDiaries: true,
  isMobile: false,
}));

const mocks = vi.hoisted(() => ({ resetStore: () => {} }));

vi.mock('@/contexts/GameplayContext', async () => {
  const { seededPlaythroughStore } = await import('@/test/seededPlaythroughStore');
  const playthrough = seededPlaythroughStore(() => ({ fullMessageHistory: state.history, turnTextEdits: state.textEdits }));
  mocks.resetStore = playthrough.reset;
  return {
    usePlaythroughStore: playthrough.usePlaythroughStore,
    useGameplay: () => ({ calendar: undefined }),
  };
});
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => ({ memoryDigests: true, narrationVerbatimTurns: 0, aiClock: false, characterDiaries: state.characterDiaries }),
}));
vi.mock('@/lib/useIsMobile', () => ({ useIsMobile: () => state.isMobile }));
vi.mock('@/components/HelpButton', () => ({ HelpButton: () => null }));

afterEach(() => {
  cleanup();
  mocks.resetStore();
  Object.assign(state, { history: [], textEdits: {}, characterDiaries: true, isMobile: false });
});

const open = (props: { initialDiary?: string } = {}) =>
  render(<MemoryManagerModal participants={namesAsStored} isOpen onOpenChange={() => {}} {...props} />);

const sections = () => screen.getByRole('tablist', { name: 'Memory Sections' });
const entryTexts = () => [...document.querySelectorAll('[data-diary-entry]')].map((el) => el.textContent ?? '');

describe('Diaries in the Memories window', () => {
  it('lists Story, then one diary per name in order of first appearance', () => {
    state.history = DIARY_HISTORY;
    open();
    expect(within(sections()).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Story', "Wick's Diary", "Bram's Diary"]);
  });

  it("lists a diary's entries oldest first, each with its turn and that turn's memory", async () => {
    state.history = DIARY_HISTORY;
    open();
    await userEvent.click(screen.getByRole('tab', { name: "Bram's Diary" }));
    const entries = entryTexts();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toContain('Bram refused to explain the console.');
    expect(entries[0]).toContain('I gave her nothing.');
    expect(entries[0]).toContain('Turn 2');
    expect(entries[1]).toContain('Turn 3');
    expect(screen.getByText('2 entries')).toBeTruthy();
  });

  it('shows script lines with a Script badge, and no controls on an entry that holds only script lines', () => {
    state.history = [...DIARY_HISTORY, ...turn('t4', 'The river rose.', {}, { Ferryman: ['The water climbs.'] })];
    open({ initialDiary: 'bram' });
    const scripted = [...document.querySelectorAll('[data-diary-entry]')][1] as HTMLElement;
    expect(within(scripted).getByText('Script')).toBeTruthy();
    expect(within(scripted).getByText('My oath grows heavier.')).toBeTruthy();
    expect(within(scripted).getByRole('button', { name: 'Edit This Entry' })).toBeTruthy();
    cleanup();
    open({ initialDiary: 'Ferryman' });
    const scriptOnly = document.querySelector('[data-diary-entry]') as HTMLElement;
    expect(within(scriptOnly).getByText('The water climbs.')).toBeTruthy();
    expect(within(scriptOnly).queryAllByRole('button')).toHaveLength(0);
  });

  it('keeps a diary open while its character is renamed', () => {
    state.history = DIARY_HISTORY;
    const named = (bram: string) => ({
      ...namesAsStored, idOf: (name: string) => name.toLowerCase(), nameNow: (name: string) => (name === 'Bram' ? bram : name),
    });
    const { rerender } = render(<MemoryManagerModal participants={named('Bram')} isOpen onOpenChange={() => {}} initialDiary={{ id: 'bram', name: 'Bram' }} />);
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent("Bram's Diary");
    rerender(<MemoryManagerModal participants={named('Vexora')} isOpen onOpenChange={() => {}} initialDiary={{ id: 'bram', name: 'Bram' }} />);
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent("Vexora's Diary");
  });

  it('hides quiet entries until Show Hidden Entries is on, in place of the filter row', async () => {
    state.history = DIARY_HISTORY;
    open({ initialDiary: 'Wick' });
    expect(screen.queryByRole('button', { name: 'Verbatim' })).toBeNull();
    expect(entryTexts()).toHaveLength(1);
    expect(screen.getByText('1 entry · 1 hidden')).toBeTruthy();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show Hidden Entries' }));
    expect(entryTexts()).toHaveLength(2);
    expect(entryTexts()[1]).toContain('Nothing notable.');
  });

  it("searches only the open diary's entries", async () => {
    state.history = DIARY_HISTORY;
    open({ initialDiary: 'Wick' });
    await userEvent.type(screen.getByPlaceholderText("Search Wick's diary"), 'nothing');
    expect(screen.getByText('No entries match that.')).toBeTruthy();
    await userEvent.clear(screen.getByPlaceholderText("Search Wick's diary"));
    await userEvent.type(screen.getByPlaceholderText("Search Wick's diary"), 'doors');
    expect(entryTexts()).toHaveLength(1);
  });

  it('keeps Add Memory and Reset on Story only', () => {
    state.history = DIARY_HISTORY;
    open({ initialDiary: 'Bram' });
    expect(screen.queryByRole('button', { name: /Add Memory/ })).toBeNull();
    expect((screen.getByRole('button', { name: 'Reset All My Changes' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('reads the entries through the text edit layer', () => {
    state.history = DIARY_HISTORY;
    state.textEdits = {
      t2: { diaries: { Bram: { text: 'I told her everything.', source: 'player' } } },
      t3: { diaries: { Bram: { source: 'player', deleted: true } } },
    };
    open({ initialDiary: 'Bram' });
    expect(entryTexts()).toHaveLength(2);
    expect(entryTexts()[0]).toContain('I told her everything.');
    expect(entryTexts()[0]).toContain('Originally: I gave her nothing.');
    // The deleted entry stays for its script lines, without its own text.
    expect(entryTexts()[1]).toContain('My oath grows heavier.');
    expect(entryTexts()[1]).not.toContain('She knows about the basement.');
  });

  it('with Character Diaries off, shows the diaries and a note on a diary only', async () => {
    state.history = DIARY_HISTORY;
    state.characterDiaries = false;
    open();
    expect(screen.queryByText(/write no new diary entries/)).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: "Wick's Diary" }));
    expect(screen.getByText(/write no new diary entries/)).toBeTruthy();
  });

  it('shows Story alone for a save without diary entries', () => {
    state.history = turn('t1', 'Sable woke.', {});
    state.characterDiaries = false;
    open();
    expect(screen.queryByRole('tablist', { name: 'Memory Sections' })).toBeNull();
    expect(screen.getByText('Sable woke.')).toBeTruthy();
  });

  it('points at Show Hidden Entries when every entry is hidden, deleted ones included', async () => {
    state.history = DIARY_HISTORY;
    state.textEdits = { t1: { diaries: { Wick: { source: 'player', deleted: true } } } };
    open({ initialDiary: 'Wick' });
    expect(screen.getByText(/Every entry here is hidden/)).toBeTruthy();
    expect(screen.getByText('0 entries · 2 hidden')).toBeTruthy();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show Hidden Entries' }));
    expect(entryTexts()).toHaveLength(2);
    cleanup();
    open({ initialDiary: 'Wick' });
    await userEvent.type(screen.getByPlaceholderText("Search Wick's diary"), 'nobody');
    expect(screen.getByText('No entries match that.')).toBeTruthy();
  });

  it('opens on Story when the asked-for diary does not exist', () => {
    state.history = DIARY_HISTORY;
    open({ initialDiary: 'Odette' });
    expect(screen.getByRole('tab', { name: 'Story' }).getAttribute('aria-selected')).toBe('true');
  });

  it('opens from a Memories request on its diary, once per request', async () => {
    state.history = DIARY_HISTORY;
    const opened = vi.fn();
    const { rerender } = render(<MemoryPanel participants={namesAsStored} memoriesRequest={{ key: 'a', diary: 'Bram' }} onMemoriesOpened={opened} />);
    expect(screen.getByRole('tab', { name: "Bram's Diary" }).getAttribute('aria-selected')).toBe('true');
    expect(opened).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<MemoryPanel participants={namesAsStored} memoriesRequest={null} onMemoriesOpened={opened} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<MemoryPanel participants={namesAsStored} memoriesRequest={{ key: 'b', diary: 'Wick' }} onMemoriesOpened={opened} />);
    expect(screen.getByRole('tab', { name: "Wick's Diary" }).getAttribute('aria-selected')).toBe('true');
    expect(opened).toHaveBeenCalledTimes(2);
  });

  it('on mobile, lists the same sections in the Sections bar', async () => {
    state.history = DIARY_HISTORY;
    state.isMobile = true;
    open();
    await userEvent.click(screen.getByRole('button', { name: /Sections/ }));
    expect(within(sections()).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Story', "Wick's Diary", "Bram's Diary"]);
    await userEvent.click(screen.getByRole('tab', { name: "Bram's Diary" }));
    expect(entryTexts()).toHaveLength(2);
  });
});
