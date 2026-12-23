// The Output rows over the real embedding client, with the worker and the browser's model cache under the test's hand.
import 'fake-indexeddb/auto';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { ThemeProvider, useTheme } from '@/components/theme-provider';
import { disposeEmbeddingModel, isEmbeddingModelReady, loadEmbeddingModel, openCachedEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { downloads, useDownloadsSync } from '@/lib/downloads/downloadsApp';
import { grabSlider } from '@/test/dragSlider';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { OutputSettingsSection } from './OutputSettingsSection';
import { useEmbeddingDownload } from './useEmbeddingDownload';

const MB = 1048576;
const SIZE = /\(23 MB download\)/;

let device: FakeEmbeddingDevice;
let showSettings: (open: boolean) => void;

function Output() {
  const source = { ...useSettings(), ...useTheme(), embeddingModel: useEmbeddingDownload() };
  return <OutputSettingsSection source={source} mode="advanced" nativeReasoningRuledOut={false} />;
}
function Settings() {
  useDownloadsSync();
  const [open, setOpen] = useState(true);
  showSettings = setOpen;
  return open ? <Output /> : null;
}

/** Opens the section over these stored settings. Memory Priority starts at Newest, so that no setting uses the model. */
function mount(stored: Record<string, string | boolean | number> = {}) {
  for (const [key, value] of Object.entries({ memoryDefaultsMigrated: 1, semanticLore: false, memoryPriority: 0, memoryLimit: 20, ...stored })) localStorage.setItem(`FORMAMORPH_${key}`, String(value));
  render(<ThemeProvider><SettingsProvider><Settings /></SettingsProvider></ThemeProvider>);
}

const box = (name: string) => screen.getByRole('checkbox', { name });
const row = (name: string) => within(box(name).closest<HTMLElement>('.grid')!);
const slider = (name = 'Diary Priority') => screen.getByRole('slider', { name });
const sliderRow = (name?: string) => within(slider(name).closest<HTMLElement>('.gap-x-4')!);
const limitRow = (name = 'Limit Diary Entries') => within(box(name).closest<HTMLElement>('.gap-x-4')!);
const limitField = (name = 'Limit Diary Entries') => screen.getByRole('spinbutton', { name });
const pressKey = async (key: string, name?: string) => { slider(name).focus(); await userEvent.keyboard(`{${key}}`); };
/** Staged Thinking with diaries on, the only place Diary Priority has an effect. */
const DIARIES = { thinkingMode: 'staged', characterDiaries: true };
const toggle = (name: string) => act(async () => { fireEvent.click(box(name)); });
const loads = (count: number) => waitFor(() => expect(device.loads()).toBe(count));
const report = (loaded: number, total: number) => act(async () => device.report(loaded, total));
const finish = () => act(async () => device.finish());
const fail = (message: string) => act(async () => device.fail(message));
/** Gives a download or a release that must not happen the time to happen. */
const idle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));

beforeEach(() => {
  localStorage.clear();
  device = stubEmbeddingDevice();
});
afterEach(async () => {
  cleanup();
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

describe('a row that starts the model download', () => {
  it('shows the progress of one download, in no other row', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    await report(5 * MB, 20 * MB);
    expect(row('Semantic Lore').getByText('5 / 20 MB')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(box('Scene Recall')).not.toBeChecked();

    await finish();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(row('Semantic Lore').getByText('Activates dictionary entries by meaning as well as by keyword')).toBeInTheDocument();
    expect(device.loads()).toBe(1);
  });

  it('shows the error and Retry, stays on, and Retry starts a new download', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    await fail('network down');
    expect(row('Semantic Lore').getByText('Model download failed: network down')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
    expect(box('Semantic Lore')).toBeChecked();
    expect(localStorage.getItem('FORMAMORPH_semanticLore')).toBe('true');

    await userEvent.click(row('Semantic Lore').getByRole('button', { name: 'Retry' }));
    await loads(2);
    expect(screen.queryByText(/download failed/)).toBeNull();
    expect(row('Semantic Lore').getByRole('progressbar')).toBeInTheDocument();
    await finish();
    expect(isEmbeddingModelReady()).toBe(true);
  });

  it('shares the download with a second row that is used during it', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    await toggle('Scene Recall');
    await report(5 * MB, 20 * MB);
    for (const name of ['Semantic Lore', 'Scene Recall']) expect(row(name).getByText('5 / 20 MB'), name).toBeInTheDocument();
    expect(device.loads()).toBe(1);
  });

  it('shows the new try in both rows after Retry in one of them', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    await toggle('Scene Recall');
    await fail('network down');
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(2);
    await userEvent.click(row('Scene Recall').getByRole('button', { name: 'Retry' }));
    await loads(2);
    for (const name of ['Semantic Lore', 'Scene Recall']) expect(row(name).getByRole('progressbar'), name).toBeInTheDocument();
  });

  it('keeps the progress, and later the error, when Settings closes and opens again', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    act(() => showSettings(false));
    await report(5 * MB, 20 * MB);
    act(() => showSettings(true));
    expect(row('Semantic Lore').getByText('5 / 20 MB')).toBeInTheDocument();

    act(() => showSettings(false));
    await fail('network down');
    act(() => showSettings(true));
    expect(row('Semantic Lore').getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('shows the download no more once its setting is off, and another row still does', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    await toggle('Scene Recall');
    await toggle('Semantic Lore');
    expect(row('Semantic Lore').queryByRole('progressbar')).toBeNull();
    await fail('network down');
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
    await toggle('Semantic Lore');
    await loads(2);
    expect(row('Semantic Lore').getByRole('progressbar')).toBeInTheDocument();
  });

  it('can be Scene Recall, while Memory Priority waits quietly', async () => {
    mount({ memoryPriority: 0.5 });
    void loadEmbeddingModel('game').catch(() => {});
    await loads(1);
    expect(screen.queryByRole('progressbar')).toBeNull();
    await toggle('Scene Recall');
    expect(row('Scene Recall').getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(device.loads()).toBe(1);
  });

  it.each([
    ['Diary Priority', {}],
    ['Memory Priority', {}],
    ['Memory Priority', { limitMemories: false, memoryDefaultsMigrated: true }],
  ])('can be %s, away from Newest and not at it, with %o', async (name, stored) => {
    mount({ ...DIARIES, ...stored });
    await pressKey('ArrowRight', name);
    await idle();
    expect(device.loads()).toBe(0);
    await pressKey('ArrowLeft', name);
    await loads(1);
    expect(sliderRow(name).getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    await pressKey('ArrowRight', name);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('is Diary Priority when a drag ends away from Newest, and not during the drag or after one that comes back', async () => {
    mount(DIARIES);
    const back = grabSlider(slider());
    back.press(1);
    back.move(0.4);
    await idle();
    expect(localStorage.getItem('FORMAMORPH_diaryPriority')).toBe('0');
    back.move(1);
    back.release(1);
    await idle();
    expect(device.loads()).toBe(0);

    const away = grabSlider(slider());
    away.press(1);
    away.move(0.6);
    await idle();
    expect(device.loads()).toBe(0);
    await act(async () => { away.release(0.6); });
    await loads(1);
    expect(localStorage.getItem('FORMAMORPH_diaryPriority')).toBe('0.5');
    expect(sliderRow().getByRole('progressbar')).toBeInTheDocument();
  });

  it('is Diary Priority again at its next release after a failure', async () => {
    mount({ ...DIARIES, diaryPriority: 0.5 });
    await pressKey('ArrowLeft');
    await loads(1);
    await fail('network down');
    expect(sliderRow().getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    await pressKey('ArrowLeft');
    await loads(2);
  });

  it('can be Limit Diary Entries, turned on above a stored share', async () => {
    mount({ ...DIARIES, limitDiaryEntries: false, diaryPriority: 0.5 });
    await toggle('Limit Diary Entries');
    await loads(1);
    expect(limitRow().getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
  });

  it('can be the number of Limit Diary Entries, once it leaves room for a stored share', async () => {
    mount({ ...DIARIES, diaryEntryLimit: 1, diaryPriority: 0.5 });
    await userEvent.type(limitField(), '2'); // 12
    await loads(1);
    expect(limitRow().getByRole('progressbar')).toBeInTheDocument();
  });

  it('can be Limit Memories, when its number or no limit leaves room for a stored share', async () => {
    const TIGHT = { limitMemories: true, memoryLimit: 3, memoryPriority: 0.5 };
    mount(TIGHT);
    await idle();
    expect(device.loads()).toBe(0);
    await userEvent.type(limitField('Limit Memories'), '2'); // 32
    await loads(1);
    expect(limitRow('Limit Memories').getByRole('progressbar')).toBeInTheDocument();
    cleanup();
    await resetEmbeddingModel();
    localStorage.clear();
    device = stubEmbeddingDevice();

    mount(TIGHT);
    await toggle('Limit Memories');
    await loads(1);
    expect(limitRow('Limit Memories').getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
  });

  it('is in Diary Priority when Staged Thinking goes on above a stored share', async () => {
    mount({ thinkingMode: 'off', characterDiaries: true, diaryPriority: 0.5 });
    await idle();
    expect(device.loads()).toBe(0);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'Staged' })); });
    await loads(1);
    expect(sliderRow().getByRole('progressbar')).toBeInTheDocument();
  });

  it('can be Scene Recall with every other semantic setting off', async () => {
    mount();
    await toggle('Scene Recall');
    await loads(1);
    expect(row('Scene Recall').getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
  });

  it.each([
    ['Memory Summaries', 'Memory Priority', { memoryPriority: 0.5, memoryDigests: false }],
    ['Memory Summaries', 'Scene Recall', { sceneRecall: true, memoryDigests: false }],
    ['Character Diaries', 'Diary Priority', { ...DIARIES, characterDiaries: false, diaryPriority: 0.5 }],
  ])('can be %s, above a stored %s', async (name, _, stored) => {
    mount(stored);
    expect(row(name).queryByText(SIZE)).toBeNull();
    await toggle(name);
    await loads(1);
    expect(row(name).getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
  });

  it.each([
    // A share of 0.1 rounds to no relevant memory at a limit of 4, so turning the limit on ends the use.
    ['Memory Summaries', 'Limit Memories', { limitMemories: false, memoryDefaultsMigrated: true, memoryLimit: 4, memoryPriority: 0.1, memoryDigests: false }],
    ['Memory Summaries', 'Scene Recall', { sceneRecall: true, memoryDigests: false }],
    ['Character Diaries', 'Limit Diary Entries', { ...DIARIES, characterDiaries: false, diaryPriority: 0.5 }],
  ])('clears %s once %s, which gave it the use, goes off', async (name, user, stored) => {
    mount(stored);
    await toggle(name);
    await loads(1);
    await toggle('Semantic Lore');
    await fail('network down');
    expect(row(name).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    await toggle(user);
    expect(row(name).queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(row('Semantic Lore').getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('leaves the download in Memory Summaries for Scene Recall when Semantic Lore goes off', async () => {
    mount({ sceneRecall: true, memoryDigests: false, semanticLore: true });
    await toggle('Memory Summaries');
    await loads(1);
    await toggle('Semantic Lore');
    expect(row('Memory Summaries').getByRole('progressbar')).toBeInTheDocument();
  });

  it.each([
    ['Memory Summaries', 'no setting below it is on', { memoryDigests: false }],
    ['Character Diaries', 'Diary Priority is at Newest, also with Memory Priority away from it', { ...DIARIES, characterDiaries: false, memoryPriority: 0.5, memoryDigests: false }],
  ])('is not %s while %s', async (name, _, stored) => {
    mount(stored);
    await toggle(name);
    await idle();
    expect(device.loads()).toBe(0);
  });
});

describe('the Scene Recall row', () => {
  it('gives the reason it is disabled while Memory Summaries is off, and keeps its choice', async () => {
    mount({ sceneRecall: true });
    expect(box('Scene Recall')).toBeEnabled();
    await toggle('Memory Summaries');
    expect(box('Scene Recall')).toBeDisabled();
    expect(box('Scene Recall')).toBeChecked();
    expect(row('Scene Recall').getByText('Needs “Memory Summaries”')).toBeInTheDocument();
    await toggle('Memory Summaries');
    expect(box('Scene Recall')).toBeEnabled();
    expect(box('Scene Recall')).toBeChecked();
    expect(row('Scene Recall').queryByText('Needs “Memory Summaries”', { ignore: '[aria-hidden] *' })).toBeNull();
  });
});

describe('a download that no row started', () => {
  it('shows no progress and no error, and takes the place of an error in a row', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    await fail('network down');
    const quiet = loadEmbeddingModel('game').catch(() => {});
    await loads(2);
    await report(5 * MB, 20 * MB);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    await fail('network down again');
    await quiet;
    expect(screen.queryByText(/download failed/)).toBeNull();
  });
});

describe('the Downloads list', () => {
  it('shows its Retry in the row that failed, as one download', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    await fail('network down');
    expect(row('Semantic Lore').getByText(/download failed/)).toBeInTheDocument();
    act(() => downloads().download('semanticModel'));
    await loads(2);
    await report(5 * MB, 20 * MB);
    expect(row('Semantic Lore').getByText('5 / 20 MB')).toBeInTheDocument();
    await finish();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('deletes the model: the settings that use it go off, and the rows show its size again', async () => {
    device = stubEmbeddingDevice({ cached: true });
    mount({ ...DIARIES, memoryPriority: 0.5, diaryPriority: 0.5, sceneRecall: true });
    await toggle('Semantic Lore');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
    await idle();
    expect(screen.queryByText(SIZE)).toBeNull();
    expect(downloads().getItems()[0].usedBy).toEqual(['Memory Priority', 'Scene Recall', 'Semantic Lore', 'Diary Priority']);
    await act(() => downloads().remove('semanticModel'));
    expect(box('Semantic Lore')).not.toBeChecked();
    expect(box('Scene Recall')).not.toBeChecked();
    expect(localStorage.getItem('FORMAMORPH_memoryPriority')).toBe('0');
    expect(localStorage.getItem('FORMAMORPH_diaryPriority')).toBe('0');
    await waitFor(() => expect(screen.getAllByText(SIZE)).toHaveLength(4));
    expect(device.cached).toEqual([]);
    expect(device.loads()).toBe(1);
  });
});

describe('the download size', () => {
  it('shows in each row that can download while the model is missing, and goes when it arrives', async () => {
    mount(DIARIES);
    await waitFor(() => expect(row('Semantic Lore').getByText(SIZE)).toBeInTheDocument());
    expect(sliderRow('Memory Priority').getByText(SIZE)).toBeInTheDocument();
    expect(row('Scene Recall').getByText(SIZE)).toBeInTheDocument();
    expect(sliderRow().getByText(SIZE)).toBeInTheDocument();
    expect(screen.getAllByText(SIZE)).toHaveLength(4);

    const help = loadEmbeddingModel('help');
    await loads(1);
    expect(screen.getAllByText(SIZE)).toHaveLength(4);
    await finish();
    await help;
    expect(screen.queryByText(SIZE)).toBeNull();
  });

  it('does not come back when the setting of a downloaded model goes off', async () => {
    mount();
    await waitFor(() => expect(row('Semantic Lore').getByText(SIZE)).toBeInTheDocument());
    await toggle('Semantic Lore');
    await loads(1);
    await finish();
    const shown: boolean[] = [];
    const watch = new MutationObserver(() => shown.push(screen.queryAllByText(SIZE).length > 0));
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    await toggle('Semantic Lore');
    await idle();
    watch.disconnect();
    expect(isEmbeddingModelReady()).toBe(false);
    expect(shown).not.toContain(true);
    expect(screen.queryByText(SIZE)).toBeNull();
  });

  it('does not show for a model in the browser cache', async () => {
    device = stubEmbeddingDevice({ cached: true });
    mount();
    await waitFor(() => expect(device.openCache).toHaveBeenCalled());
    await idle();
    expect(screen.queryByText(SIZE)).toBeNull();
  });

  it('does not show for a loaded model where the browser has no model cache', async () => {
    vi.stubGlobal('caches', undefined);
    mount();
    await waitFor(() => expect(screen.getAllByText(SIZE).length).toBeGreaterThan(0));
    await toggle('Semantic Lore');
    await loads(1);
    await finish();
    await idle();
    expect(screen.queryByText(SIZE)).toBeNull();
  });
});

describe('the release of the model', () => {
  beforeEach(() => { device = stubEmbeddingDevice({ cached: true }); });

  it('waits for the last setting that uses it', async () => {
    mount();
    await toggle('Semantic Lore');
    await pressKey('ArrowLeft', 'Memory Priority');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
    await toggle('Semantic Lore');
    await idle();
    expect(isEmbeddingModelReady()).toBe(true);
    await pressKey('End', 'Memory Priority');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('waits for Scene Recall after Memory Priority goes back to Newest', async () => {
    mount({ memoryPriority: 0.5, sceneRecall: true });
    await loadEmbeddingModel('game');
    await pressKey('End', 'Memory Priority');
    await idle();
    expect(isEmbeddingModelReady()).toBe(true);
    await toggle('Scene Recall');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it.each<Record<string, boolean | number>>([{ memoryPriority: 0.5 }, { sceneRecall: true }])('follows Memory Summaries, which %o needs', async (stored) => {
    mount(stored);
    await loadEmbeddingModel('game');
    await toggle('Memory Summaries');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it.each<Record<string, boolean | number>>([{ memoryDigests: false }, { limitMemories: true, memoryLimit: 3 }])('does not wait for a Memory Priority that has no effect, with %o', async (stored) => {
    mount({ memoryPriority: 0.5, ...stored });
    await toggle('Semantic Lore');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
    await toggle('Semantic Lore');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it.each([
    ['the limit goes off', () => toggle('Limit Diary Entries')],
    ['Character Diaries goes off', () => toggle('Character Diaries')],
    ['Diary Priority goes back to Newest', () => pressKey('End')],
    ['Staged Thinking goes off', () => act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'Native' })); })],
  ])('follows Diary Priority when %s', async (_, change) => {
    mount({ ...DIARIES, diaryPriority: 0.5 });
    await loadEmbeddingModel('game');
    await change();
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('waits until the player leaves a limit that is too low, not for a number on the way to another', async () => {
    mount({ ...DIARIES, diaryPriority: 0.5 });
    await loadEmbeddingModel('game');
    await userEvent.clear(limitField());
    await userEvent.type(limitField(), '1');
    await idle();
    expect(isEmbeddingModelReady()).toBe(true);
    await userEvent.type(limitField(), '2'); // 12
    await userEvent.tab();
    await idle();
    expect(isEmbeddingModelReady()).toBe(true);
    expect(device.loads()).toBe(1);

    await userEvent.clear(limitField());
    await userEvent.type(limitField(), '1');
    await userEvent.tab();
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('happens for a limit that is too low when Settings closes in the middle of typing it', async () => {
    mount({ ...DIARIES, diaryPriority: 0.5 });
    await loadEmbeddingModel('game');
    await userEvent.clear(limitField());
    await userEvent.type(limitField(), '1');
    act(() => showSettings(false));
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('happens for a limit that had room for the share only while the player typed', async () => {
    mount({ ...DIARIES, diaryEntryLimit: 1, diaryPriority: 0.5 });
    await userEvent.type(limitField(), '2'); // 12
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
    await userEvent.keyboard('{Backspace}');
    await userEvent.tab();
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('leaves the model to the help window that opened it', async () => {
    mount();
    await openCachedEmbeddingModel('help');
    await toggle('Semantic Lore');
    await toggle('Semantic Lore');
    await idle();
    expect(isEmbeddingModelReady()).toBe(true);
    await disposeEmbeddingModel('help');
    expect(isEmbeddingModelReady()).toBe(false);
  });
});
