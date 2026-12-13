// The Output rows over the real embedding client, with the worker and the browser's model cache under the test's hand.
import 'fake-indexeddb/auto';
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { ThemeProvider, useTheme } from '@/components/theme-provider';
import { disposeEmbeddingModel, isEmbeddingModelReady, loadEmbeddingModel, openCachedEmbeddingModel } from '@/lib/embeddingWorkerClient';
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
  const [open, setOpen] = useState(true);
  showSettings = setOpen;
  return open ? <Output /> : null;
}

/** Opens the section over these stored settings. */
function mount(stored: Record<string, string | boolean | number> = {}) {
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(`FORMAMORPH_${key}`, String(value));
  render(<ThemeProvider><SettingsProvider><Settings /></SettingsProvider></ThemeProvider>);
}

const box = (name: string) => screen.getByRole('checkbox', { name });
const row = (name: string) => within(box(name).closest<HTMLElement>('.grid')!);
const sliderRow = () => within(screen.getByRole('slider', { name: 'Relevant Entries' }).closest<HTMLElement>('.grid')!);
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
    expect(box('Semantic Memory')).not.toBeChecked();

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
    await toggle('Semantic Memory');
    await report(5 * MB, 20 * MB);
    for (const name of ['Semantic Lore', 'Semantic Memory']) expect(row(name).getByText('5 / 20 MB'), name).toBeInTheDocument();
    expect(device.loads()).toBe(1);
  });

  it('shows the new try in both rows after Retry in one of them', async () => {
    mount();
    await toggle('Semantic Lore');
    await loads(1);
    await toggle('Semantic Memory');
    await fail('network down');
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(2);
    await userEvent.click(row('Semantic Memory').getByRole('button', { name: 'Retry' }));
    await loads(2);
    for (const name of ['Semantic Lore', 'Semantic Memory']) expect(row(name).getByRole('progressbar'), name).toBeInTheDocument();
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
    await toggle('Semantic Memory');
    await toggle('Semantic Lore');
    expect(row('Semantic Lore').queryByRole('progressbar')).toBeNull();
    await fail('network down');
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
    await toggle('Semantic Lore');
    await loads(2);
    expect(row('Semantic Lore').getByRole('progressbar')).toBeInTheDocument();
  });

  it('can be Scene Recall, while Semantic Memory waits quietly', async () => {
    mount({ semanticMemory: true });
    void loadEmbeddingModel('game').catch(() => {});
    await loads(1);
    expect(screen.queryByRole('progressbar')).toBeNull();
    await toggle('Scene Recall');
    expect(row('Scene Recall').getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(device.loads()).toBe(1);
  });

  it('can be Relevant Entries, released above 0 and not at 0', async () => {
    mount({ semanticMemory: true, thinkingMode: 'staged', characterDiaries: true });
    const slider = screen.getByRole('slider', { name: 'Relevant Entries' });
    slider.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await idle();
    expect(device.loads()).toBe(0);
    await userEvent.keyboard('{ArrowRight}');
    await loads(1);
    expect(sliderRow().getByRole('progressbar')).toBeInTheDocument();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('can be Scene Recall with every other semantic setting off', async () => {
    mount();
    await toggle('Scene Recall');
    await loads(1);
    expect(row('Scene Recall').getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(box('Semantic Memory')).not.toBeChecked();
  });

  it.each([
    ['Memory Summaries', 'Semantic Memory', { semanticMemory: true, memoryDigests: false }],
    ['Memory Summaries', 'Scene Recall', { sceneRecall: true, memoryDigests: false }],
    ['Character Diaries', 'Semantic Memory', { semanticMemory: true, memoryDigests: false, thinkingMode: 'staged', characterDiaries: false }],
  ])('can be %s, above a stored %s', async (name, _, stored) => {
    mount(stored);
    expect(row(name).queryByText(SIZE)).toBeNull();
    await toggle(name);
    await loads(1);
    expect(row(name).getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
  });

  it.each([
    ['Memory Summaries', 'Semantic Memory', { semanticMemory: true, memoryDigests: false }],
    ['Memory Summaries', 'Scene Recall', { sceneRecall: true, memoryDigests: false }],
    ['Character Diaries', 'Semantic Memory', { semanticMemory: true, thinkingMode: 'staged', characterDiaries: false }],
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

  it('is not Memory Summaries while no setting below it is on', async () => {
    mount({ memoryDigests: false });
    await toggle('Memory Summaries');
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
    expect(row('Scene Recall').getByText('Needs Memory Summaries')).toBeInTheDocument();
    await toggle('Memory Summaries');
    expect(box('Scene Recall')).toBeEnabled();
    expect(box('Scene Recall')).toBeChecked();
    expect(row('Scene Recall').queryByText('Needs Memory Summaries', { ignore: '[aria-hidden] *' })).toBeNull();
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

describe('the download size', () => {
  it('shows in each row that can download while the model is missing, and goes when it arrives', async () => {
    mount({ semanticMemory: true, thinkingMode: 'staged', characterDiaries: true });
    await waitFor(() => expect(row('Semantic Lore').getByText(SIZE)).toBeInTheDocument());
    expect(row('Semantic Memory').getByText(SIZE)).toBeInTheDocument();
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
    await toggle('Semantic Memory');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
    await toggle('Semantic Lore');
    await idle();
    expect(isEmbeddingModelReady()).toBe(true);
    await toggle('Semantic Memory');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('waits for Scene Recall after Semantic Memory goes off', async () => {
    mount({ semanticMemory: true, sceneRecall: true });
    await loadEmbeddingModel('game');
    await toggle('Semantic Memory');
    await idle();
    expect(isEmbeddingModelReady()).toBe(true);
    await toggle('Scene Recall');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it.each(['semanticMemory', 'sceneRecall'])('follows Memory Summaries, which %s needs', async (key) => {
    mount({ [key]: true });
    await loadEmbeddingModel('game');
    await toggle('Memory Summaries');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(false));
  });

  it('does not wait for a Semantic Memory that has no effect', async () => {
    mount({ semanticMemory: true, memoryDigests: false });
    await toggle('Semantic Lore');
    await waitFor(() => expect(isEmbeddingModelReady()).toBe(true));
    await toggle('Semantic Lore');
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
