// The Semantic Model line over the real downloads module and client, with the worker and the browser's cache under the test's hand.
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'react-toastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeHelpSettings, currentHelpSettings } from '@/components/formaquestion/useHelpSettings';
import { ThemeProvider } from '@/components/theme-provider';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { SEMANTIC_SAMPLES } from '@/lib/downloads/downloadSamples';
import { downloads, useDownloadsSync, useSemanticModelRetry } from '@/lib/downloads/downloadsApp';
import { isSemanticModelTold, markSemanticModelTold } from '@/lib/firstTimeFlowStore';
import { pastClickGuard } from '@/test/clickGuard';
import { funnelPosts, stubFunnel } from '@/test/funnelPosts';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { FirstRunStep } from './FirstRunStep';

// A short click guard: these tests cross many steps. SetupWindow.test.tsx holds the real length.
vi.mock('@/lib/useLingering', async (orig) => ({
  ...(await orig<typeof import('@/lib/useLingering')>()),
  DOUBLE_CLICK_GUARD_MS: 60,
}));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
}));

const MB = 1048576;
const STAGED = { thinkingMode: 'staged', characterDiaries: true };

let device: FakeEmbeddingDevice;
let settings: ReturnType<typeof useSettings>;
const onPlay = vi.fn();
const onBrowse = vi.fn();
function App({ open }: { open: boolean }) {
  useDownloadsSync();
  useSemanticModelRetry();
  settings = useSettings();
  return <FirstRunStep open={open} start="world" mode="custom" canPlay onPlay={onPlay} onBrowse={onBrowse} />;
}

function mount({ open = true, stored = {} }: { open?: boolean; stored?: Record<string, string | boolean | number> } = {}) {
  for (const [key, value] of Object.entries({ memoryDefaultsMigrated: 1, ...stored })) localStorage.setItem(`FORMAMORPH_${key}`, String(value));
  const tree = (shown: boolean) => <ThemeProvider><SettingsProvider><App open={shown} /></SettingsProvider></ThemeProvider>;
  const view = render(tree(open));
  return { show: (shown: boolean) => view.rerender(tree(shown)) };
}

const box = () => screen.getByRole('checkbox', { name: 'Semantic Model' });
const toggle = () => act(async () => { fireEvent.click(box()); });
const loads = (count: number) => waitFor(() => expect(device.loads()).toBe(count));
/** Gives a download that must not start the time to start. */
const idle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));
const finish = () => act(async () => device.finish());
const fail = () => act(async () => device.fail('network down'));
const online = () => act(async () => { window.dispatchEvent(new Event('online')); });
const values = () => {
  const { memoryPriority, sceneRecall, semanticLore, diaryPriority } = settings;
  return { memoryPriority, sceneRecall, semanticLore, diaryPriority };
};
const listed = () => downloads().getItems()[0];
const OFF = { memoryPriority: 0, sceneRecall: false, semanticLore: false, diaryPriority: 0 };

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  device = stubEmbeddingDevice();
});
afterEach(async () => {
  cleanup();
  window.location.hash = '';
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the Semantic Model line', () => {
  it('starts the download and records that the player was told when it shows, not before', async () => {
    const { show } = mount({ open: false });
    await idle();
    expect(device.loads()).toBe(0);
    expect(isSemanticModelTold()).toBe(false);

    show(true);
    await loads(1);
    expect(isSemanticModelTold()).toBe(true);
    expect(box()).toBeChecked();
    await act(async () => device.report(10 * MB, 20 * MB));
    expect(screen.getByRole('progressbar', { name: 'Semantic Model Download' })).toBeInTheDocument();
    expect(screen.getByText('10 / 23 MB')).toBeInTheDocument();
    expect(downloads().getActivity()).toMatchObject({ shown: true, downloading: true });

    await finish();
    expect(await screen.findByText(/on this device$/)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(listed().phase).toBe('ready');
    expect(device.loads()).toBe(1);
  });

  it('shows a model that is on the device, and downloads nothing', async () => {
    device = stubEmbeddingDevice({ cached: true });
    mount();
    expect(await screen.findByText(/on this device$/)).toBeInTheDocument();
    await idle();
    expect(device.loads()).toBe(0);
  });

  it('turns off every active use and deletes the files, then gives all of it back and downloads again', async () => {
    mount({ stored: { ...STAGED, memoryPriority: 0.25, sceneRecall: true, semanticLore: true, diaryPriority: 0.75 } });
    act(() => changeHelpSettings({ sources: { semantic: true } }));
    const before = { ...values(), help: currentHelpSettings() };
    await loads(1);
    await finish();
    await pastClickGuard();

    await toggle();
    await waitFor(() => expect(listed().phase).toBe('absent'));
    expect(box()).not.toBeChecked();
    expect(screen.getByText('Off, with no files on this device')).toBeInTheDocument();
    expect(values()).toEqual(OFF);
    expect(currentHelpSettings()).toMatchObject({ semanticOffer: 'decided', sources: { semantic: false } });
    expect(device.cached).toEqual([]);
    await idle();
    expect(device.loads()).toBe(1);

    await toggle();
    await loads(2);
    expect({ ...values(), help: currentHelpSettings() }).toEqual(before);
    expect(box()).toBeChecked();
  });

  it('stops a running download, and an On right after Off runs a new one to its end', async () => {
    mount();
    await loads(1);
    await pastClickGuard();
    act(() => { fireEvent.click(box()); });
    act(() => { fireEvent.click(box()); });
    await loads(2);
    await finish();
    await waitFor(() => expect(listed().phase).toBe('ready'));
    expect(box()).toBeChecked();
  });

  it('downloads again when On comes while the files still go', async () => {
    device = stubEmbeddingDevice({ cached: true });
    mount();
    await screen.findByText(/on this device$/);
    await pastClickGuard();
    const open = device.openCache as (name: string) => Promise<Cache>;
    vi.stubGlobal('caches', {
      open: async (name: string) => {
        const cache = await open(name);
        return { ...cache, delete: async (url: string) => { await new Promise((resolve) => { setTimeout(resolve, 20); }); return cache.delete(url); } };
      },
    });
    await toggle();
    await toggle();
    await loads(1);
    expect(box()).toBeChecked();
  });

  it('still downloads when the step closes right after it opens, or right after On', async () => {
    const { show } = mount();
    show(false);
    await loads(1);

    show(true);
    await pastClickGuard();
    act(() => { fireEvent.click(box()); });
    act(() => { fireEvent.click(box()); });
    show(false);
    await loads(2);
  });

  it('opens as off when no setting uses the model, and On turns on the default uses', async () => {
    mount({ stored: { memoryPriority: 0, semanticLore: false } });
    await idle();
    expect(box()).not.toBeChecked();
    expect(device.loads()).toBe(0);
    await pastClickGuard();
    await toggle();
    await loads(1);
    expect(values()).toEqual({ ...OFF, memoryPriority: 0.5, semanticLore: true });
  });

  it('keeps the settings on after a failure, leaves both buttons working, and Retry starts one new download', async () => {
    mount();
    const before = values();
    await loads(1);
    expect(screen.queryByRole('button', { name: 'Retry Semantic Model Download' })).toBeNull();
    await fail();
    expect(await screen.findByText('The download failed. It tries again when you reconnect or play.')).toBeInTheDocument();
    expect(values()).toEqual(before);
    await pastClickGuard();
    fireEvent.click(screen.getByRole('button', { name: 'Play Emberwatch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Browse Worlds' }));
    expect(onPlay).toHaveBeenCalledOnce();
    expect(onBrowse).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Retry Semantic Model Download' }));
    await loads(2);
    await idle();
    expect(device.loads()).toBe(2);
  });

  it('says so when the files could not go', async () => {
    device = stubEmbeddingDevice({ cached: true });
    mount();
    await screen.findByText(/on this device$/);
    await pastClickGuard();
    const open = device.openCache as (name: string) => Promise<Cache>;
    vi.stubGlobal('caches', { open: async (name: string) => ({ ...await open(name), delete: async () => { throw new Error('The cache is busy'); } }) });
    await toggle();
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(box()).not.toBeChecked();
    expect(screen.queryByText('Off, with no files on this device')).toBeNull();
  });

  it.each(SEMANTIC_SAMPLES)('shows the dev sample %s without a download or a record', async (sample) => {
    window.location.hash = `#dev?modal=firstRun&downloads=${sample}`;
    await idle();
    mount();
    await idle();
    expect(box().getAttribute('aria-checked')).toBe(String(sample !== 'semanticOff'));
    expect(screen.queryAllByRole('progressbar')).toHaveLength(sample === 'semanticPreparing' || sample === 'semanticProgress' ? 1 : 0);
    expect(screen.queryAllByRole('button', { name: 'Retry Semantic Model Download' })).toHaveLength(sample === 'semanticFailed' ? 1 : 0);
    expect(screen.queryAllByText('23 MB on this device')).toHaveLength(sample === 'semanticReady' ? 1 : 0);
    expect(device.loads()).toBe(0);
    expect(isSemanticModelTold()).toBe(false);
  });
});

describe('the steps that one-step setup counts', () => {
  const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
  beforeEach(stubFunnel);

  it('counts nothing before it shows, then its own source', async () => {
    const { show } = mount({ open: false });
    await idle();
    expect(funnelPosts()).toEqual([]);
    show(true);
    await pastClickGuard();
    await press('Play Emberwatch');
    expect(funnelPosts()).toEqual(['web_setup_shown', 'web_setup_play']);
  });

  it.each([
    ['the checkbox', toggle],
    ['Cancel in Downloads', () => act(async () => downloads().cancel('semanticModel'))],
  ])('counts a model turned off by %s when setup closes, not before', async (_, turnOff) => {
    mount();
    await loads(1);
    await waitFor(() => expect(listed().phase).toBe('downloading'));
    await pastClickGuard();
    await turnOff();
    expect(box()).not.toBeChecked();
    expect(funnelPosts()).toEqual(['web_setup_shown']);
    await press('Browse Worlds');
    expect(funnelPosts()).toEqual(['web_setup_shown', 'web_setup_browse', 'semantic_setup_turned_off']);
  });

  it('counts nothing for a model that the player turned off and on again', async () => {
    mount();
    await loads(1);
    await pastClickGuard();
    await toggle();
    await toggle();
    await press('Browse Worlds');
    expect(funnelPosts()).toEqual(['web_setup_shown', 'web_setup_browse']);
  });

  it('counts nothing for a line that started off', async () => {
    // As in the app, the settings reach the downloads module before setup opens.
    const { show } = mount({ open: false, stored: { memoryPriority: 0, semanticLore: false } });
    show(true);
    expect(box()).not.toBeChecked();
    await pastClickGuard();
    await press('Browse Worlds');
    expect(funnelPosts()).toEqual(['web_setup_shown', 'web_setup_browse']);
  });

  it('counts a hidden failure only once setup shows it', async () => {
    const { show } = mount();
    await loads(1);
    show(false);
    await fail();
    await waitFor(() => expect(listed().phase).toBe('failed'));
    expect(funnelPosts()).toEqual(['web_setup_shown']);
    show(true);
    await screen.findByRole('button', { name: 'Retry Semantic Model Download' });
    expect(funnelPosts()).toEqual(['web_setup_shown', 'semantic_setup_failed']);
  });
});

describe('the connection that returns', () => {
  it('starts one try each time, for a player who was told', async () => {
    markSemanticModelTold();
    mount({ open: false });
    await online();
    await loads(1);
    await fail();
    await waitFor(() => expect(listed().phase).toBe('failed'));
    await idle();
    expect(device.loads()).toBe(1);
    await online();
    await loads(2);
    await online();
    await idle();
    expect(device.loads()).toBe(2);
  });

  it.each([
    ['the player was never told', false, {}, false],
    ['no story setting uses the model, though Semantic Search does', true, { memoryPriority: 0, semanticLore: false }, false],
    ['the model is on the device', true, {}, true],
  ])('starts nothing when %s', async (_, told, stored, cached) => {
    if (told) markSemanticModelTold();
    device = stubEmbeddingDevice({ cached });
    mount({ open: false, stored });
    act(() => changeHelpSettings({ sources: { semantic: true } }));
    await online();
    await idle();
    expect(device.loads()).toBe(0);
  });

  it('gets a model again whose files the browser cleared after the list saw them', async () => {
    markSemanticModelTold();
    device = stubEmbeddingDevice({ cached: true });
    mount({ open: false });
    await act(async () => { await downloads().look('semanticModel'); });
    expect(listed().phase).toBe('ready');
    device.cached = [];
    await online();
    await loads(1);
  });

  it('starts nothing after Cancel', async () => {
    markSemanticModelTold();
    mount({ open: false });
    await online();
    await waitFor(() => expect(listed().phase).toBe('downloading'));
    await act(async () => downloads().cancel('semanticModel'));
    await online();
    await idle();
    expect(device.loads()).toBe(1);
    expect(values()).toEqual(OFF);
    expect(currentHelpSettings().semanticOffer).toBe('decided');
  });
});
