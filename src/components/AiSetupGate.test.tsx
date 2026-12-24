// The gate's local first-run walk: recommend → expand → download → dismiss → load → ready. Everything
// asserted here is what the player sees or clicks, never how the component tracks where it is.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AiSetupGate } from './AiSetupGate';
import { AiModelProgress } from './aiSetup/AiModelProgress';
import { closeAiSetup, resetAiSetup, startAiSetupDownload, useAiSetup } from '@/lib/aiSetup/aiSetupStore';
import { beginModelReturn, endModelReturn, getModelReturn } from '@/lib/aiSetup/modelReturn';
import { LOCAL_MODELS, groupModelsByFit, tierForVram, type LocalModelInfo } from '@/lib/localModels';
import { closeRoadScene, isRoadSceneOpen, roadSceneStart } from '@/components/road/roadSceneStore';
import { sendFunnelStep } from '@/lib/funnel';
import { cancelLocalDownload, downloadLocalModel, type LocalDownloadProgress } from '@/lib/imageGen/desktop';
import { toast } from 'react-toastify';
import { openLatestDetails, toastTexts } from '@/test/toastText';

const DISCRETE = 'NVIDIA GeForce RTX 4080';

// The desktop bits the gate reads, held where both the mock factories and the tests can reach them.
const rig = vi.hoisted(() => ({
  engineStatus: 'stopped' as 'stopped' | 'loading' | 'ready' | 'error',
  engineError: null as string | null,
  gpuTotalMB: 16376 as number | null,
  vramClass: 'ok' as 'low' | 'ok' | 'unknown',
  emitProgress: null as null | ((p: LocalDownloadProgress) => void),
  settleDownload: null as null | (() => void),
  failDownload: null as null | ((message: string) => void),
  hostedAvailable: true,
  presetState: 'unavailable' as string,
  embedded: false,
  playOnDemoAI: vi.fn(),
}));

vi.mock('@/lib/hostedAi/hostedUrls', async (orig) => ({
  ...(await orig<typeof import('@/lib/hostedAi/hostedUrls')>()),
  get HOSTED_AI_AVAILABLE() { return rig.hostedAvailable; },
}));

vi.mock('@/lib/localNetworkEmbed', async (orig) => ({
  ...(await orig<typeof import('@/lib/localNetworkEmbed')>()),
  isCrossOriginEmbed: () => rig.embedded,
}));

vi.mock('@/lib/useLocalLlmStatus', () => ({
  useLocalLlmStatus: () => ({ status: rig.engineStatus, modelId: 'loaded.gguf', error: rig.engineError }),
}));

vi.mock('@/lib/useVramStats', async (orig) => ({
  ...(await orig<typeof import('@/lib/useVramStats')>()),
  useVramStats: () => ({
    status: rig.gpuTotalMB == null ? 'no-gpu' : 'online',
    gpus: rig.gpuTotalMB == null
      ? []
      : [{ index: 0, name: DISCRETE, totalMB: rig.gpuTotalMB, usedMB: 0, freeMB: rig.gpuTotalMB }],
    processes: [], selfPid: null, lastUpdated: 0,
  }),
}));

// The shell's answer; its rules are the engine device policy's tests.
vi.mock('@/lib/vramClass', async (orig) => ({
  ...(await orig<typeof import('@/lib/vramClass')>()),
  useVramClass: () => rig.vramClass,
}));

// Only the download bridge is stubbed; the module's pure helpers stay real.
vi.mock('@/lib/imageGen/desktop', async (orig) => {
  const actual = await orig<typeof import('@/lib/imageGen/desktop')>();
  return {
    ...actual,
    downloadLocalModel: vi.fn(() => new Promise<{ path: string }>((resolve, reject) => {
      rig.settleDownload = () => resolve({ path: 'D:/models/m.gguf' });
      rig.failDownload = (message: string) => reject(new Error(message));
    })),
    cancelLocalDownload: vi.fn(() => Promise.resolve(true)),
    subscribeLocalDownload: (cb: (p: LocalDownloadProgress) => void) => {
      rig.emitProgress = cb;
      return () => { rig.emitProgress = null; };
    },
  };
});

vi.mock('@/lib/funnel', () => ({ sendFunnelStep: vi.fn() }));

vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(() => 'toast-id'), { update: vi.fn(), dismiss: vi.fn(), error: vi.fn() }),
}));

// The gate reads one field off settings; the provider itself is a different surface's concern.
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => ({
    activeEndpointUrl: 'http://localhost:8977/v1/chat/completions',
    hostedAi: { hosted: null, presetState: rig.presetState },
    playOnDemoAI: rig.playOnDemoAI,
  }),
}));

const onOpenChange = vi.fn();
const onOpenSettings = vi.fn();
const onReady = vi.fn();

/** Mount the gate on the desktop local branch — the first-run case, with nothing downloaded yet. */
function mountGate(props: Partial<Parameters<typeof AiSetupGate>[0]> = {}) {
  const all = {
    open: true, reason: 'request' as const, mode: 'local' as const, blocker: 'noModel' as const,
    reachable: false as boolean | null, recheck: () => {}, onOpenChange, onOpenSettings, onReady,
    ...props,
  };
  const view = render(<AiSetupGate {...all} />);
  return {
    ...view,
    /** Re-render with a changed prop, as the caller would when it closes the gate. */
    set: (next: Partial<typeof all>) => view.rerender(<AiSetupGate {...all} {...next} />),
  };
}

/** Push the engine to a new status and let the gate's effects run. */
async function setEngine(status: typeof rig.engineStatus, view: { set: (n: Record<string, unknown>) => void }) {
  rig.engineStatus = status;
  await act(async () => { view.set({}); });
}

const row = (model: LocalModelInfo) => screen.getByText(model.name).closest('div.rounded-md') as HTMLElement;

/** The dialog's own X — it carries the same accessible name as the footer button, via an sr-only label. */
const dialogX = () => screen.getAllByRole('button', { name: 'Close' }).find((b) => b.querySelector('.sr-only'));
const continueButton = () => screen.getByRole('button', { name: 'Continue' });
/** The player closes the window to wait for their own model. */
const chooseWait = async () => {
  await userEvent.click(screen.getByRole('radio', { name: 'Wait for My Model' }));
  await userEvent.click(continueButton());
};
const startDownload = () => userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));

// A 16 GB card: every section has content, so the fit grouping is visible on screen.
const GROUPS = groupModelsByFit('tier16');
const PICK = GROUPS.recommended as LocalModelInfo;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  endModelReturn();
  resetAiSetup();
  rig.engineStatus = 'stopped';
  rig.engineError = null;
  rig.gpuTotalMB = 16376;
  rig.vramClass = 'ok';
  rig.emitProgress = null;
  rig.settleDownload = null;
  rig.failDownload = null;
  rig.hostedAvailable = true;
  rig.presetState = 'unavailable';
  rig.embedded = false;
  closeRoadScene();
});

describe('AiSetupGate — the low-VRAM lead', () => {
  const lead = () => screen.queryByTestId('ai-setup-lead');

  it('leads with Formamorph AI on a low VRAM class, above the local download', async () => {
    rig.gpuTotalMB = 8500;
    rig.vramClass = 'low';
    mountGate();
    const card = await screen.findByTestId('ai-setup-lead');
    expect(within(card).getByRole('button', { name: 'See Levels' })).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Not Now' })).toBeNull();
    const recommended = groupModelsByFit(tierForVram(8500)).recommended as LocalModelInfo;
    const download = screen.getByText(recommended.name);
    expect(card.compareDocumentPosition(download) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows no lead on an ok class, whatever nvidia-smi reports', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'ok';
    mountGate();
    expect(await screen.findByText(/6\.0 GB VRAM/)).toBeInTheDocument();
    expect(lead()).toBeNull();
  });

  it('shows no lead when the class is unknown', async () => {
    rig.gpuTotalMB = null;
    rig.vramClass = 'unknown';
    mountGate();
    expect(await screen.findByText('Set up your AI')).toBeInTheDocument();
    expect(lead()).toBeNull();
  });

  it('shows no lead in a build without hosted AI', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'low';
    rig.hostedAvailable = false;
    mountGate();
    expect(await screen.findByText(/6\.0 GB VRAM/)).toBeInTheDocument();
    expect(lead()).toBeNull();
  });

  it('hides the lead for a pledged player', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'low';
    rig.presetState = 'ready';
    mountGate();
    expect(await screen.findByText(/6\.0 GB VRAM/)).toBeInTheDocument();
    expect(lead()).toBeNull();
  });

  it('opens the scene from See Levels and keeps the recommendation unchanged', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'low';
    const withLead = mountGate();
    const card = await screen.findByTestId('ai-setup-lead');
    const recommended = groupModelsByFit(tierForVram(6144)).recommended as LocalModelInfo;
    await userEvent.click(within(card).getByRole('button', { name: 'See Levels' }));
    expect(isRoadSceneOpen()).toBe(true);
    expect(roadSceneStart()).toBe('levels');
    expect(vi.mocked(sendFunnelStep).mock.calls.map(([step]) => step)).toEqual(['setup_offer_shown', 'setup_see_levels']);
    await userEvent.click(within(row(recommended)).getByRole('button', { name: 'Download' }));
    expect(downloadLocalModel).toHaveBeenCalledWith(expect.objectContaining({ fileName: recommended.fileName }));
    withLead.unmount();
  });

  it('sends its shown step on its first show, and never again after a reload', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'low';
    const first = mountGate();
    await screen.findByTestId('ai-setup-lead');
    first.set({ open: false });
    first.set({ open: true });
    await screen.findByTestId('ai-setup-lead');
    first.unmount();
    mountGate({ reason: 'play' });
    await screen.findByTestId('ai-setup-lead');
    expect(vi.mocked(sendFunnelStep).mock.calls.map(([step]) => step)).toEqual(['setup_offer_shown']);
  });

  it('sends no shown step while it is hidden', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'low';
    rig.presetState = 'ready';
    mountGate();
    expect(await screen.findByText(/6\.0 GB VRAM/)).toBeInTheDocument();
    expect(sendFunnelStep).not.toHaveBeenCalled();
  });

  it('leads in a world too, and in the full model list', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'low';
    mountGate({ reason: 'play' });
    expect(await screen.findByTestId('ai-setup-lead')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show all models' }));
    expect(screen.getByTestId('ai-setup-lead')).toBeInTheDocument();
    expect(screen.getByText('Best for Your GPU')).toBeInTheDocument();
  });

  it('shows no lead when the model is installed but the engine did not load', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'low';
    mountGate({ blocker: 'engineDown' });
    expect(await screen.findByText('Your model didn’t load')).toBeInTheDocument();
    expect(lead()).toBeNull();
  });

  it('shows no lead on a custom endpoint', async () => {
    rig.gpuTotalMB = 6144;
    rig.vramClass = 'low';
    mountGate({ mode: 'custom', blocker: 'unreachable' });
    expect(await screen.findByText('Can’t reach your endpoint')).toBeInTheDocument();
    expect(lead()).toBeNull();
  });
});

describe('AiSetupGate — the local setup walk', () => {
  it('recommends the model built for the detected card, and names the card', async () => {
    mountGate();
    expect(await screen.findByText(PICK.name)).toBeInTheDocument();
    expect(within(row(PICK)).getByText('Recommended')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(DISCRETE))).toBeInTheDocument();
    expect(screen.getByText(/16\.0 GB VRAM/)).toBeInTheDocument();
  });

  it('never promises the game starts on its own', () => {
    // The old copy said a download would launch the player into the game. Nothing in the app does that.
    mountGate();
    expect(document.body.textContent).not.toMatch(/starts on its own/);
    expect(screen.getByText(/Settings → Endpoints/)).toBeInTheDocument();
  });

  it('expands into three fit-grouped sections inside a scroller, and collapses back', async () => {
    mountGate();
    await userEvent.click(screen.getByRole('button', { name: 'Show all models' }));

    expect(screen.getByText('Best for Your GPU')).toBeInTheDocument();
    expect(screen.getByText('Also Fits')).toBeInTheDocument();
    expect(screen.getByText('Too Big for Your GPU')).toBeInTheDocument();
    // Without a scroll container the list runs off the bottom of the viewport, buttons included.
    expect(screen.getByTestId('model-list-scroll')).toBeInTheDocument();
    // Every catalog entry is reachable, and the pick is badged in place rather than duplicated above.
    for (const m of LOCAL_MODELS) expect(screen.getByText(m.name), m.id).toBeInTheDocument();
    expect(screen.getAllByText('Recommended')).toHaveLength(1);
    expect(within(row(PICK)).getByText('Recommended')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Show fewer models' }));
    expect(screen.queryByText('Also Fits')).not.toBeInTheDocument();
    expect(screen.getByText(PICK.name)).toBeInTheDocument();
  });

  it('badges reasoning models and keeps too-big ones downloadable', async () => {
    mountGate();
    await userEvent.click(screen.getByRole('button', { name: 'Show all models' }));

    const reasoner = LOCAL_MODELS.find((m) => m.reasoning) as LocalModelInfo;
    expect(within(row(reasoner)).getByText('Reasoning')).toBeInTheDocument();

    const oversized = GROUPS.tooBig[0];
    await userEvent.click(within(row(oversized)).getByRole('button', { name: 'Download' }));
    expect(downloadLocalModel).toHaveBeenCalledWith({ url: oversized.url, fileName: oversized.fileName });
  });

  it('keeps the height of the download walk when the model gets ready', async () => {
    // jsdom has no layout: the observer reports one box, and its height is the only fake measure.
    vi.stubGlobal('ResizeObserver', class {
      constructor(private report: () => void) {}
      observe() { this.report(); }
      disconnect() {}
    });
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(468);
    try {
      const view = mountGate();
      expect(screen.getByRole('dialog').style.minHeight).toBe('');
      await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
      expect(screen.getByRole('dialog').style.minHeight).toBe('');
      await act(async () => { rig.emitProgress?.({ fileName: PICK.fileName, received: 1, total: 1, done: true }); });
      height.mockReturnValue(200);
      await setEngine('ready', view);
      expect(await screen.findByRole('button', { name: 'Start Playing' })).toBeInTheDocument();
      expect(screen.getByRole('dialog').style.minHeight).toContain('468px');
    } finally {
      height.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('shows live byte progress once a download starts', async () => {
    mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    expect(downloadLocalModel).toHaveBeenCalledWith({ url: PICK.url, fileName: PICK.fileName });

    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 7_165_000_000, total: 14_330_000_000, done: false });
    });
    expect(screen.getByText('7.2 GB / 14.3 GB (50%)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    // A download used to hide the X and swallow escape, so the player was held here until it finished.
    expect(dialogX()).toBeInTheDocument();
  });

  it('hands a download to a progress toast when the player closes the gate', async () => {
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 7_165_000_000, total: 14_330_000_000, done: false });
    });

    await chooseWait();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(toast).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toastId: 'ai-setup-progress', autoClose: false }),
    );
    // The toast carries the name and the byte line the dialog was showing.
    const body = render(vi.mocked(toast).mock.calls[0][0] as React.ReactElement);
    expect(body.container.textContent).toContain(`Downloading ${PICK.name}`);
    expect(body.container.textContent).toContain('7.2 GB / 14.3 GB (50%)');

    // It keeps updating in place rather than stacking a toast per event.
    await act(async () => {
      view.set({ open: false });
      rig.emitProgress?.({ fileName: PICK.fileName, received: 10_000_000_000, total: 14_330_000_000, done: false });
    });
    expect(toast.update).toHaveBeenCalledWith('ai-setup-progress', expect.objectContaining({ progress: 0.7 }));
  });

  it('holds the gate on a loading step while the engine reads the weights', async () => {
    mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 14_330_000_000, total: 14_330_000_000, done: true });
    });

    // The silent window between file-landed and engine-ready gets its own state, not the model list back.
    expect(screen.getByText('Loading your model')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show all models' })).not.toBeInTheDocument();
    expect(onReady).not.toHaveBeenCalled();
  });

  it('ends on a success step, and only fires the ready callback from its action', async () => {
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => { rig.settleDownload?.(); });
    await setEngine('ready', view);

    expect(screen.getByText('You’re ready')).toBeInTheDocument();
    // Auto-closing on ready is what made setup end in a vanishing dialog with nothing to click.
    expect(onReady).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Start Playing' }));
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  // The desktop shell loads the model inside the download call, so ready arrives first.
  it('reaches the success step when the engine is ready before the download returns', async () => {
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await setEngine('ready', view);
    await act(async () => { rig.settleDownload?.(); });
    expect(screen.getByText('You’re ready')).toBeInTheDocument();
  });

  it('names the success action for a player already in a world', async () => {
    const view = mountGate({ reason: 'play' });
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => { rig.settleDownload?.(); });
    await setEngine('ready', view);
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });

  it('swaps the progress toast for a completion toast when the gate was dismissed', async () => {
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 1, total: 14_330_000_000, done: false });
    });
    await chooseWait();
    await act(async () => { view.set({ open: false }); });

    await act(async () => { rig.settleDownload?.(); });
    rig.engineStatus = 'ready';
    await act(async () => { view.set({ open: false }); });

    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-progress');
    const done = vi.mocked(toast).mock.calls.find(([, o]) => (o as { toastId?: string })?.toastId === 'ai-setup-ready');
    expect(done, 'no completion toast').toBeTruthy();
    const body = render(done?.[0] as React.ReactElement);
    expect(body.container.textContent).toContain('Your model is ready');

    await userEvent.click(within(body.container).getByRole('button', { name: 'Open Settings' }));
    expect(onOpenSettings).toHaveBeenCalled();
  });

  // Both toasts belong to this gate: only it updates the bar, and "Open Settings" opens its view's Settings.
  it('takes its handoff toasts down when its view unmounts', async () => {
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 1, total: 14_330_000_000, done: false });
    });
    await chooseWait();
    await act(async () => { view.set({ open: false }); });
    vi.mocked(toast.dismiss).mockClear();

    view.unmount();

    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-progress');
    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-ready');
  });

  it('keeps a paused download on screen and resumes it', async () => {
    mountGate();
    await startDownload();
    await act(async () => { rig.failDownload?.('DOWNLOAD_PAUSED'); });

    expect(screen.getByText('Download paused')).toBeInTheDocument();
    expect(screen.queryByText(/DOWNLOAD_PAUSED/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(downloadLocalModel).toHaveBeenCalledTimes(2);
    expect(vi.mocked(downloadLocalModel).mock.calls[1][0].fileName).toBe(PICK.fileName);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });

  it('reports a failed download and retries it', async () => {
    mountGate();
    await startDownload();
    await act(async () => { rig.failDownload?.('disk full'); });
    expect(screen.getByText('disk full')).toBeInTheDocument();
    expect(screen.getByText('Download stopped')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(downloadLocalModel).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('disk full')).not.toBeInTheDocument();
  });

  it('goes back to the model list from a stopped download', async () => {
    mountGate();
    await startDownload();
    await act(async () => { rig.failDownload?.('disk full'); });
    await userEvent.click(screen.getByRole('button', { name: 'Choose Another Model' }));
    expect(screen.getByRole('button', { name: 'Show all models' })).toBeInTheDocument();
    expect(screen.queryByText('disk full')).not.toBeInTheDocument();
  });

  it('lets the player leave without downloading, and says where setup lives', async () => {
    mountGate();
    await userEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    // Nothing was in flight, so nothing is handed to a toast.
    expect(toast).not.toHaveBeenCalled();
  });

  it('keeps the handoff toast full while the engine reads the weights', async () => {
    // The bar emptying on the final event reads as the download restarting at the one moment it succeeded.
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 14_000_000_000, total: 14_330_000_000, done: false });
    });
    await chooseWait();
    await act(async () => { view.set({ open: false }); });

    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 14_330_000_000, total: 14_330_000_000, done: true });
    });
    const last = vi.mocked(toast.update).mock.calls.at(-1);
    expect((last?.[1] as { progress?: number })?.progress).toBeGreaterThan(0.9);
  });

  it('takes the handoff toast down and reports a download that failed after the gate closed', async () => {
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 1, total: 14_330_000_000, done: false });
    });
    await chooseWait();
    await act(async () => { view.set({ open: false }); });

    await act(async () => { rig.failDownload?.('disk full'); });

    // A toast that outlives its download claims work that stopped, and hides the reason it stopped.
    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-progress');
    expect(toastTexts(vi.mocked(toast.error))).toEqual(['Setup stopped: disk fullView Details →']);
    expect(openLatestDetails(vi.mocked(toast.error))?.details).toBe('disk full');
  });

  it('takes the handoff toast down when the engine fails to load the model', async () => {
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await act(async () => {
      rig.emitProgress?.({ fileName: PICK.fileName, received: 14_330_000_000, total: 14_330_000_000, done: true });
    });
    await chooseWait();
    await act(async () => { view.set({ open: false }); });

    rig.engineStatus = 'error';
    rig.engineError = 'not enough VRAM';
    await act(async () => { view.set({ open: false }); });

    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-progress');
    expect(toastTexts(vi.mocked(toast.error))).toEqual(['Setup stopped: not enough VRAMView Details →']);
    expect(openLatestDetails(vi.mocked(toast.error))?.details).toBe('not enough VRAM');
  });

  it('sizes the recommendation to a smaller card', () => {
    rig.gpuTotalMB = 8192;
    mountGate();
    expect(screen.getByText(groupModelsByFit('tier8').recommended?.name as string)).toBeInTheDocument();
  });
});

describe('AiSetupGate — the choice while a model downloads', () => {
  const demo = () => screen.getByRole('radio', { name: 'Play Now on the Demo AI' });

  it('offers no choice before a download starts', () => {
    mountGate({ reason: 'play' });
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('starts with nothing chosen, and says for each choice where the story text goes', async () => {
    mountGate({ reason: 'play' });
    await startDownload();
    expect(continueButton()).toBeDisabled();
    expect(demo()).not.toBeChecked();
    expect(demo()).toHaveAccessibleDescription(/Your story text goes to its server/);
    expect(screen.getByRole('radio', { name: 'Wait for My Model' })).toHaveAccessibleDescription(/Your story text stays on your computer/);
  });

  it('selects the Demo AI, leaves the window and keeps the download', async () => {
    mountGate({ reason: 'play' });
    await startDownload();
    await userEvent.click(demo());
    expect(rig.playOnDemoAI).not.toHaveBeenCalled();
    await userEvent.click(continueButton());

    expect(rig.playOnDemoAI).toHaveBeenCalledExactlyOnceWith(PICK, 'fetch');
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(cancelLocalDownload).not.toHaveBeenCalled();
    expect(renderHook(() => useAiSetup()).result.current).toMatchObject({ phase: 'downloading', handedOff: true });
  });

  it('waiting leaves the AI alone', async () => {
    mountGate({ reason: 'play' });
    await startDownload();
    await chooseWait();
    expect(rig.playOnDemoAI).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([
    ['loading', async () => { rig.emitProgress?.({ fileName: PICK.fileName, received: 1, total: 1, done: true }); }, 'loading'],
    ['paused', async () => { rig.failDownload?.('DOWNLOAD_PAUSED'); }, 'paused'],
    ['failed to download', async () => { rig.failDownload?.('disk full'); }, 'fetch'],
  ] as const)('still offers the Demo AI when the model is %s', async (_name, change, stage) => {
    mountGate({ reason: 'play' });
    await startDownload();
    await act(change);
    await userEvent.click(demo());
    await userEvent.click(continueButton());
    expect(rig.playOnDemoAI).toHaveBeenCalledExactlyOnceWith(PICK, stage);
  });

  it('still offers the Demo AI after a load failed, and names the failure', async () => {
    const view = mountGate({ reason: 'play' });
    await startDownload();
    await act(async () => { rig.emitProgress?.({ fileName: PICK.fileName, received: 1, total: 1, done: true }); });
    rig.engineError = 'not enough VRAM';
    await setEngine('error', view);
    // The caller names the engine as the blocker once its load failed.
    await act(async () => { view.set({ blocker: 'engineDown' as never }); });
    expect(screen.getByText('not enough VRAM')).toBeInTheDocument();
    await userEvent.click(demo());
    await userEvent.click(continueButton());
    expect(rig.playOnDemoAI).toHaveBeenCalledExactlyOnceWith(PICK, 'loadFailed');
  });

  it('forgets the pick when the window opens again', async () => {
    const view = mountGate({ reason: 'play' });
    await startDownload();
    await userEvent.click(demo());
    await act(async () => { view.set({ open: false }); });
    await act(async () => { view.set({ open: true }); });
    expect(continueButton()).toBeDisabled();
  });
});

describe('AiSetupGate — the notifications of a player on the Demo AI', () => {
  const engineError = async (view: ReturnType<typeof mountGate>, message: string) => {
    rig.engineError = message;
    rig.engineStatus = 'error';
    await act(async () => { view.set({ open: false }); });
  };
  /** The app after Play Now: the window is closed and another AI answers. */
  const playing = async () => {
    const view = mountGate({ open: false, mode: 'custom', blocker: null as never, reachable: true });
    beginModelReturn(PICK, 'fetch');
    await act(async () => { void startAiSetupDownload(PICK, { handOff: true }); });
    return view;
  };

  it('leaves the ready notification to the switch', async () => {
    const view = await playing();
    await act(async () => { rig.settleDownload?.(); });
    rig.engineStatus = 'ready';
    await act(async () => { view.set({ open: false }); });
    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-progress');
    expect(vi.mocked(toast).mock.calls.map(([, o]) => o?.toastId)).toEqual(['ai-setup-progress']);
  });

  it('says that the download failed, and Retry starts it again', async () => {
    await playing();
    await act(async () => { rig.failDownload?.('disk full'); });
    expect(toastTexts(vi.mocked(toast.error))).toEqual(['Your model’s download stopped: disk fullThe game stays on the Demo AIRetry']);
    expect(getModelReturn()?.model).toBe(PICK);

    const body = render(vi.mocked(toast.error).mock.calls[0][0] as React.ReactElement);
    await userEvent.click(within(body.container).getByRole('button', { name: 'Retry' }));
    expect(downloadLocalModel).toHaveBeenCalledTimes(2);
  });

  it('says that the load failed, even when the engine reports it before the download call returns', async () => {
    const view = await playing();
    await act(async () => { rig.emitProgress?.({ fileName: PICK.fileName, received: 1, total: 1, done: true }); });
    await engineError(view, 'not enough VRAM');
    await act(async () => { rig.settleDownload?.(); });
    expect(toastTexts(vi.mocked(toast.error))).toEqual(['Your model didn’t load: not enough VRAMThe game stays on the Demo AIRetry']);
    expect(getModelReturn()?.stage).toBe('loadFailed');
    expect(renderHook(() => useAiSetup()).result.current.phase).toBe('choose');
  });

  it('takes the loading line down when the player leaves for another AI', async () => {
    await playing();
    await act(async () => { rig.settleDownload?.(); });
    vi.mocked(toast.dismiss).mockClear();
    await act(async () => { endModelReturn(); });
    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-progress');
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('AiSetupGate — the branches without a download', () => {
  it.each([
    ['an unknown model', { blocker: 'unknownModel' as const }, false, 'No model loaded on your server'],
    ['a blocked embed', { mode: 'custom' as const, blocker: 'unreachable' as const }, true, 'Open in a New Tab'],
    ['an endpoint that does not answer', { mode: 'custom' as const, blocker: 'unreachable' as const }, false, 'Try again'],
    ['an engine that is down', { blocker: 'engineDown' as const }, false, 'Your model didn’t load'],
  ])('offers no model for %s', (_name, props, embedded, shown) => {
    rig.embedded = embedded;
    mountGate(props);
    expect(document.body.textContent).toContain(shown);
    expect(screen.queryByText(PICK.name)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  });
});

describe('AiSetupGate — the download state outlives the window', () => {
  const progress = (received: number) => act(async () => {
    rig.emitProgress?.({ fileName: PICK.fileName, received, total: 14_330_000_000, done: false });
  });
  const toastIds = () => vi.mocked(toast).mock.calls.map(([, o]) => (o as { toastId?: string })?.toastId);

  it('shows a second reader the same progress, then the same failure', async () => {
    mountGate();
    render(<AiModelProgress inFlow />);
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await progress(7_165_000_000);
    expect(screen.getAllByText('7.2 GB / 14.3 GB (50%)')).toHaveLength(2);

    await act(async () => { rig.failDownload?.('disk full'); });
    expect(screen.getAllByText('disk full')).toHaveLength(2);
  });

  it('keeps a failure for a part that mounts later, and clears it when a window opens', async () => {
    const view = mountGate({ open: false });
    await act(async () => { void startAiSetupDownload(PICK); });
    await act(async () => { rig.failDownload?.('disk full'); });

    const first = render(<AiModelProgress inFlow />);
    first.unmount();
    render(<AiModelProgress inFlow />);
    expect(screen.getByText('disk full')).toBeInTheDocument();

    await act(async () => { view.set({ open: true }); });
    expect(screen.queryByText('disk full')).not.toBeInTheDocument();
  });

  it('reports a download that another window started and closed on', async () => {
    mountGate({ open: false });
    await act(async () => { void startAiSetupDownload(PICK); });
    expect(toastIds()).toEqual([]);

    await act(async () => { closeAiSetup(); });
    expect(toastIds()).toEqual(['ai-setup-progress']);
  });

  it('takes the progress notification back when the window opens again', async () => {
    const view = mountGate();
    await userEvent.click(within(row(PICK)).getByRole('button', { name: 'Download' }));
    await progress(7_165_000_000);
    await chooseWait();
    await act(async () => { view.set({ open: false }); });
    vi.mocked(toast.dismiss).mockClear();
    vi.mocked(toast.update).mockClear();
    vi.mocked(toast).mockClear();

    await act(async () => { view.set({ open: true }); });
    await progress(10_000_000_000);

    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-progress');
    expect(toast.dismiss).toHaveBeenCalledWith('ai-setup-ready');
    expect(toast.update).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(screen.getByText('10.0 GB / 14.3 GB (70%)')).toBeInTheDocument();
  });
});
