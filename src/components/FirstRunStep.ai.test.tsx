// The AI steps of first-time setup, through the real settings, download store and engine manager. The desktop bridge is
// fake: no file downloads and no model loads.
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { toast } from 'react-toastify';
import { useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiSetupGate } from '@/components/AiSetupGate';
import { ModelReturnSwitch } from '@/components/aiSetup/ModelReturnSwitch';
import { LocalEngineManager } from '@/components/LocalEngineManager';
import { ThemeProvider } from '@/components/theme-provider';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { resetAiSetup } from '@/lib/aiSetup/aiSetupStore';
import { getModelReturn, reloadModelReturn } from '@/lib/aiSetup/modelReturn';
import type { SetupStart } from '@/lib/firstTimeFlow';
import { isSemanticModelTold } from '@/lib/firstTimeFlowStore';
import { DOWNLOAD_PAUSED } from '@/lib/imageGen/desktop';
import { groupModelsByFit, LOCAL_MODELS } from '@/lib/localModels';
import { BUILTIN_ENGINE_PRESET_ID, DEFAULT_TEXT_PRESET_ID } from '@/lib/textEndpointPresets';
import { pastClickGuard } from '@/test/clickGuard';
import { resetEmbeddingModel, stubEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { funnelPosts, stubFunnel } from '@/test/funnelPosts';
import { toastTexts } from '@/test/toastText';
import { FirstRunStep } from './FirstRunStep';

vi.mock('@/lib/reasoningEffort', async (orig) => ({
  ...(await orig<typeof import('@/lib/reasoningEffort')>()),
  detectReasoningCapability: vi.fn().mockResolvedValue(null),
  resolveReasoningCapability: vi.fn().mockResolvedValue(null),
}));
vi.mock('@/lib/contextLength', async (orig) => ({
  ...(await orig<typeof import('@/lib/contextLength')>()),
  fetchContextLength: vi.fn().mockResolvedValue(null),
}));
// Only the low-VRAM test sets a class; every other test reads the real hook.
const gpu = vi.hoisted(() => ({ low: false }));
vi.mock('@/lib/vramClass', async (orig) => {
  const actual = await orig<typeof import('@/lib/vramClass')>();
  const useVramClass: typeof actual.useVramClass = (options) => {
    const real = actual.useVramClass(options);
    return gpu.low ? 'low' : real;
  };
  return { ...actual, useVramClass };
});
// A short click guard: these tests cross many steps. SetupWindow.test.tsx holds the real length.
vi.mock('@/lib/useLingering', async (orig) => ({
  ...(await orig<typeof import('@/lib/useLingering')>()),
  DOUBLE_CLICK_GUARD_MS: 60,
}));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(() => 'toast-id'), { update: vi.fn(), dismiss: vi.fn(), error: vi.fn() }),
}));

type Status = 'stopped' | 'loading' | 'ready' | 'error';
interface Progress { fileName: string; received: number; total: number; done: boolean }

const FIRST = groupModelsByFit('tier8').recommended!;
const OTHER = LOCAL_MODELS.find((m) => m.id !== FIRST.id)!;
const GB = 1e9;

/** The shell: one download at a time, and Cancel ends it as a pause a moment later, as the real one does. */
function fakeShell() {
  let state: { status: Status; modelId: string | null; error: string | null } = { status: 'stopped', modelId: null, error: null };
  const engine = new Set<(s: typeof state) => void>();
  const bytes = new Set<(p: Progress) => void>();
  const log: string[] = [];
  /** The load inside the download call. */
  let load: { resolve: () => void; reject: (e: Error) => void } | null = null;
  let current: { fileName: string; resolve: () => void; reject: (e: Error) => void } | null = null;
  const push = (status: Status, error: string | null = null) => {
    state = { status, modelId: status === 'ready' || status === 'loading' ? log.filter((l) => l.startsWith('download')).at(-1)?.slice(9) ?? null : null, error };
    engine.forEach((cb) => cb(state));
    if (status === 'ready') { load?.resolve(); load = null; }
    if (status === 'error') { load?.reject(new Error(error ?? 'Load failed.')); load = null; }
  };
  window.formamorphDesktop = {
    fetch: () => Promise.resolve({ ok: false, status: 0, body: '' }),
    llm: {
      status: async () => state,
      onStatus: (cb: (s: typeof state) => void) => { engine.add(cb); return () => { engine.delete(cb); }; },
      listModels: async () => [],
      listInstalled: async () => [],
      setOptions: async () => state,
      setContextOverflow: async () => 'truncate',
      stop: async () => {
        log.push('stop');
        // A stop before the launch finds nothing to stop, so the load goes on.
        if (state.status !== 'stopped') { push('stopped'); load?.reject(new Error('Stopped.')); load = null; }
        return state;
      },
      load: async () => state,
      download: ({ fileName }: { fileName: string }) => {
        if (current) return Promise.reject(new Error('Another model is downloading.'));
        log.push(`download ${fileName}`);
        return new Promise<{ path: string }>((resolve, reject) => {
          current = { fileName, resolve: () => resolve({ path: fileName }), reject };
        });
      },
      cancelDownload: async () => {
        log.push('cancel');
        setTimeout(() => { const ended = current; current = null; ended?.reject(new Error(DOWNLOAD_PAUSED)); }, 5);
        return true;
      },
      onDownloadProgress: (cb: (p: Progress) => void) => { bytes.add(cb); return () => { bytes.delete(cb); }; },
    },
    // Only the bridge members these components call.
  } as unknown as Window['formamorphDesktop'];
  const report = (received: number, done = false) => {
    const { fileName } = current!;
    bytes.forEach((cb) => cb({ fileName, received, total: 4 * GB, done }));
  };
  return {
    log,
    downloads: () => log.filter((l) => l.startsWith('download')).map((l) => l.slice(9)),
    progress: (received: number) => act(async () => report(received)),
    fail: (message: string) => act(async () => { const ended = current!; current = null; ended.reject(new Error(message)); }),
    /** The file is on disk and the engine starts to load it. */
    downloaded: ({ launched = true } = {}) => act(async () => {
      report(4 * GB, true);
      load = current;
      current = null;
      if (launched) push('loading');
    }),
    engine: (status: Status, error?: string) => act(async () => push(status, error)),
  };
}

let shell: ReturnType<typeof fakeShell>;
let settings!: ReturnType<typeof useSettings>;
const onPlay = vi.fn();
const onBrowse = vi.fn();
const noop = () => {};

function App({ start, canPlay }: { start: SetupStart; canPlay: boolean }) {
  settings = useSettings();
  refresh = useReducer((n: number) => n + 1, 0)[1];
  const mode = settings.localModelActive ? 'local' : 'custom';
  return (
    <>
      <LocalEngineManager />
      <ModelReturnSwitch />
      <FirstRunStep open={opened} start={start} mode={mode} canPlay={canPlay} onPlay={() => { opened = false; onPlay(); }} onBrowse={() => { opened = false; onBrowse(); }} />
      <AiSetupGate open={false} reason="request" mode={mode} blocker={null} reachable={null} recheck={noop} onOpenChange={noop} onOpenSettings={noop} onReady={noop} />
    </>
  );
}
/** The host closes setup in the same click that leaves it. */
let opened = true;
let refresh!: () => void;
const show = (open: boolean) => act(async () => { opened = open; refresh(); });

async function mount({ start = 'ai', canPlay = true }: { start?: SetupStart; canPlay?: boolean } = {}) {
  render(<ThemeProvider><SettingsProvider><App start={start} canPlay={canPlay} /></SettingsProvider></ThemeProvider>);
  await act(async () => { settings.selectTextEndpointPreset(BUILTIN_ENGINE_PRESET_ID); });
  await pastClickGuard();
}

const button = (name: string) => screen.getByRole('button', { name });
/** Clicks once the step takes clicks, then waits until the next step does. */
const press = async (name: string) => {
  await act(async () => { fireEvent.click(button(name)); });
  await pastClickGuard();
};
const pick = (name: string) => act(async () => { fireEvent.click(screen.getByRole('radio', { name })); });
const escape = () => act(async () => { fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); });
const title = () => within(screen.getByRole('dialog')).getByRole('heading').textContent;
const footer = () => within(screen.getByRole('dialog')).getAllByRole('button').map((b) => b.textContent).filter((label) => label !== 'Show all models');
const active = () => settings.activeTextEndpointPresetId;
const DEMO = 'Play Now on the Demo AI';
const WAIT = 'Wait for My Model';

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_memoryDefaultsMigrated', '1');
  opened = true;
  gpu.low = false;
  stubEmbeddingDevice({ cached: true });
  shell = fakeShell();
  resetAiSetup();
  reloadModelReturn();
});
afterEach(async () => {
  cleanup();
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  delete (window as { formamorphDesktop?: unknown }).formamorphDesktop;
});

describe('the AI steps of setup', () => {
  it('downloads the recommended model, and goes to each next step only on a click', async () => {
    await mount();
    expect(title()).toBe('Choose Your AI');
    expect(screen.getByText(FIRST.name)).toBeInTheDocument();
    expect(footer()).toEqual(['Later', 'Download']);
    expect(isSemanticModelTold()).toBe(false);

    await press('Download');
    expect(title()).toBe('Play Now or Wait?');
    expect(shell.downloads()).toEqual([FIRST.fileName]);
    expect(button('Continue')).toBeDisabled();
    await shell.progress(GB);
    expect(screen.getByRole('progressbar', { name: `${FIRST.name} Download` })).toHaveAttribute('aria-valuenow', '25');

    await shell.downloaded();
    await shell.engine('ready');
    expect(title()).toBe('Your Model Is Ready');
    expect(screen.getByRole('status')).toHaveTextContent('Your model is ready');
    expect(screen.queryByRole('radio')).toBeNull();

    await press('Continue');
    expect(title()).toBe('Emberwatch');
    expect(isSemanticModelTold()).toBe(true);
    await press('Play Emberwatch');
    expect(onPlay).toHaveBeenCalledOnce();
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
  });

  it('ignores the second click of a double click on Download', async () => {
    await mount();
    act(() => { fireEvent.click(button('Download')); });
    act(() => { fireEvent.click(button('Back')); });
    expect(title()).toBe('Play Now or Wait?');
  });

  it('keeps Play off after "wait" until the model is ready, and Browse on', async () => {
    await mount();
    await press('Download');
    await pick(WAIT);
    await press('Continue');
    expect(button('Play Emberwatch')).toBeDisabled();
    expect(button('Browse Worlds')).toBeEnabled();
    await shell.downloaded();
    expect(button('Play Emberwatch')).toBeDisabled();
    await shell.engine('ready');
    expect(button('Play Emberwatch')).toBeEnabled();
  });

  it.each([
    ['Play Emberwatch', () => press('Play Emberwatch')],
    ['Browse Worlds', () => press('Browse Worlds')],
    ['Escape', escape],
  ])('leaves by %s to the Demo AI after "play now", and switches when the model is ready', async (_, leave) => {
    await mount();
    await press('Download');
    await pick(DEMO);
    await press('Continue');
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
    await leave();
    expect(active()).toBe(DEFAULT_TEXT_PRESET_ID);
    expect(getModelReturn()).toMatchObject({ model: { id: FIRST.id }, stage: 'fetch' });

    await shell.downloaded();
    await shell.engine('ready');
    await pastClickGuard();
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
  });

  it('starts on the own model when it is ready before a "play now" player leaves', async () => {
    await mount();
    await press('Download');
    await pick(DEMO);
    await press('Continue');
    await shell.downloaded();
    await shell.engine('ready');
    await press('Play Emberwatch');
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
    expect(getModelReturn()).toBeNull();
  });

  it.each(['Play Emberwatch', 'Browse Worlds'])('Later leaves by %s to the Demo AI for good, with no download', async (leave) => {
    await mount();
    await press('Later');
    expect(title()).toBe('Emberwatch');
    expect(screen.getByText(/small free model online/)).toBeInTheDocument();
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
    await press(leave);
    expect(active()).toBe(DEFAULT_TEXT_PRESET_ID);
    expect(getModelReturn()).toBeNull();
    expect(shell.downloads()).toEqual([]);
  });

  it('goes Back through every answer, and from Later to step 1', async () => {
    await mount();
    await press('Later');
    await press('Back');
    expect(title()).toBe('Choose Your AI');
    expect(footer()).toEqual(['Later', 'Download']);

    await press('Download');
    await pick(WAIT);
    await press('Continue');
    await press('Back');
    expect(screen.getByRole('radio', { name: WAIT })).toBeChecked();
    await press('Back');
    expect(footer()).toEqual(['Continue']);
    await press('Continue');
    expect(screen.getByRole('radio', { name: WAIT })).toBeChecked();
    expect(shell.downloads()).toEqual([FIRST.fileName]);
  });

  it('pauses the first download for another model, and follows the new one', async () => {
    await mount();
    await press('Download');
    await shell.progress(GB);
    await press('Back');
    await act(async () => { fireEvent.click(button('Show all models')); });
    await pick(OTHER.name);
    await press('Download');
    expect(shell.log.filter((l) => l !== 'stop')).toEqual([`download ${FIRST.fileName}`, 'cancel', `download ${OTHER.fileName}`]);
    expect(screen.getByRole('progressbar', { name: `${OTHER.name} Download` })).toHaveAttribute('aria-valuenow', '0');
    await shell.progress(2 * GB);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    await pick(DEMO);
    await press('Continue');
    await press('Play Emberwatch');
    expect(getModelReturn()?.model.id).toBe(OTHER.id);
  });

  it('stops the engine that loads the first model when the player takes another', async () => {
    await mount();
    await press('Download');
    await shell.downloaded();
    await press('Back');
    await act(async () => { fireEvent.click(button('Show all models')); });
    await pick(OTHER.name);
    shell.log.length = 0;
    await press('Download');
    expect(shell.log).toEqual(['stop', `download ${OTHER.fileName}`]);
    expect(title()).toBe('Play Now or Wait?');
  });

  it('never takes the first model for the new one when a stop comes before its load starts', async () => {
    await mount();
    await press('Download');
    await shell.downloaded({ launched: false });
    await press('Back');
    await act(async () => { fireEvent.click(button('Show all models')); });
    await pick(OTHER.name);
    await press('Download');
    await shell.engine('loading');
    expect(shell.downloads()).toEqual([FIRST.fileName]);
    await shell.engine('ready');
    await pastClickGuard();
    expect(title()).toBe('Play Now or Wait?');
    expect(shell.log.slice(-2)).toEqual(['stop', `download ${OTHER.fileName}`]);
  });

  it('keeps a stopped download when another window hides setup for a while', async () => {
    await mount();
    await press('Download');
    await shell.fail('The server closed the connection.');
    await show(false);
    await show(true);
    await pastClickGuard();
    expect(screen.getByText(/The server closed the connection/)).toBeInTheDocument();
    await press('Back');
    expect(footer()).toEqual(['Continue']);
  });

  it('offers Retry, Resume and both choices after a stop, also on the way back from step 1', async () => {
    await mount();
    await press('Download');
    await shell.fail('The server closed the connection.');
    expect(screen.getByText(/The server closed the connection/)).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    await press('Back');
    expect(footer()).toEqual(['Continue']);
    await press('Continue');
    await press('Retry');
    expect(shell.downloads()).toHaveLength(2);

    await press('Pause');
    expect(screen.getByRole('status')).toHaveTextContent('Download paused');
    await pick(DEMO);
    await press('Continue');
    await press('Play Emberwatch');
    expect(getModelReturn()?.stage).toBe('paused');
  });

  it.each([
    ['step 1', async () => { await press('Back'); }],
    ['step 2', async () => { await pick(DEMO); }],
  ])('leaves by Escape on %s with the AI unchanged, and the download goes on in the notifications', async (_, before) => {
    await mount();
    await press('Download');
    await before();
    await escape();
    expect(onBrowse).toHaveBeenCalledOnce();
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
    expect(getModelReturn()).toBeNull();
    expect(shell.log).not.toContain('cancel');
    await shell.progress(GB);
    expect(toastTexts(vi.mocked(toast)).join()).toContain(`Downloading ${FIRST.name}`);

    await shell.downloaded();
    await shell.engine('ready');
    expect(toastTexts(vi.mocked(toast)).at(-1)).toContain('Your model is ready');
  });

  it('moves to the world alone when another AI takes over, and leaves that AI selected', async () => {
    await mount();
    await press('Download');
    await pick(DEMO);
    await act(async () => { settings.addTextEndpointPreset('Mine'); });
    expect(title()).toBe('Emberwatch');
    expect(screen.queryByText(/^Step/)).toBeNull();
    expect(footer()).toEqual(['Browse Worlds', 'Play Emberwatch']);
    const taken = active();
    act(() => { fireEvent.click(button('Play Emberwatch')); });
    expect(onPlay).not.toHaveBeenCalled();
    await pastClickGuard();
    await press('Play Emberwatch');
    expect(onPlay).toHaveBeenCalledOnce();
    expect(active()).toBe(taken);
    expect(shell.log).not.toContain('cancel');
  });

  it('shows the world alone when setup starts there, and changes no AI', async () => {
    await mount({ start: 'world' });
    expect(title()).toBe('Emberwatch');
    expect(screen.queryByText(/^Step/)).toBeNull();
    expect(footer()).toEqual(['Browse Worlds', 'Play Emberwatch']);
    await press('Play Emberwatch');
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
  });

  it('offers only Browse Worlds on the last step when Emberwatch is gone', async () => {
    await mount({ canPlay: false });
    await press('Later');
    expect(title()).toBe('Welcome to Formamorph');
    expect(footer()).toEqual(['Back', 'Browse Worlds']);
  });
});

describe('the steps that desktop setup counts', () => {
  beforeEach(stubFunnel);

  it('counts the answer the player leaves step 2 with, not each pick', async () => {
    await mount();
    await press('Download');
    await pick(DEMO);
    await pick(WAIT);
    expect(funnelPosts()).toEqual(['desktop_setup_shown', 'desktop_setup_download']);
    await press('Continue');
    await press('Browse Worlds');
    expect(funnelPosts()).toEqual(['desktop_setup_shown', 'desktop_setup_download', 'desktop_setup_wait', 'desktop_setup_browse']);
  });

  it('adds only new steps when the player goes back and chooses again', async () => {
    await mount();
    await press('Later');
    await press('Back');
    await press('Download');
    await pick(DEMO);
    await press('Continue');
    await press('Back');
    await press('Back');
    await press('Continue');
    await press('Continue');
    await press('Play Emberwatch');
    expect(funnelPosts()).toEqual([
      'desktop_setup_shown', 'desktop_setup_later', 'desktop_setup_download', 'desktop_setup_demo_now', 'desktop_setup_play',
    ]);
  });

  it('counts no answer when the model is ready on step 2', async () => {
    await mount();
    await press('Download');
    await pick(DEMO);
    await shell.downloaded();
    await shell.engine('ready');
    await press('Continue');
    expect(funnelPosts()).toEqual(['desktop_setup_shown', 'desktop_setup_download']);
  });

  it('still counts the Formamorph AI card on step 1 as an offer from setup', async () => {
    gpu.low = true;
    await mount();
    expect(screen.getByTestId('ai-setup-lead')).toBeInTheDocument();
    expect([...funnelPosts()].sort()).toEqual(['desktop_setup_shown', 'setup_offer_shown']);
  });

  it('counts Escape on step 1 as browse', async () => {
    await mount();
    await escape();
    expect(funnelPosts()).toEqual(['desktop_setup_shown', 'desktop_setup_browse']);
  });

  it('counts a flow that shows the world alone as desktop setup', async () => {
    await mount({ start: 'world' });
    await press('Play Emberwatch');
    expect(funnelPosts()).toEqual(['desktop_setup_shown', 'desktop_setup_play']);
  });
});
