import { createRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { toastTexts, openLatestDetails } from '@/test/toastText';

vi.mock('@/lib/tts/kokoroModelPin.json', () => import('@/test/voicePin'));

const toast = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn(), error: vi.fn(), warn: vi.fn() }));
vi.mock('react-toastify', () => ({ toast, ToastContainer: () => null }));

const load = vi.hoisted(() => vi.fn());
vi.mock('@/lib/tts/kokoroClient', () => ({ KokoroClient: { load, loadOfficial: vi.fn() } }));

// The real voice model, over a fake host and cache, and a new one per test.
const app = vi.hoisted(() => ({ voice: null as unknown as import('@/lib/tts/voiceModel').VoiceModel }));
vi.mock('@/lib/tts/voiceModelApp', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    voiceModel: () => app.voice,
    useVoiceModelState: () => useSyncExternalStore(app.voice.subscribe, app.voice.getState),
  };
});

const playback = vi.hoisted(() => ({ reset: vi.fn(), append: vi.fn(), finalize: vi.fn() }));
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => ({
    vramHelperUrl: '', setVramHelperUrl: vi.fn(), ttsSpeed: 1, setTtsSpeed: vi.fn(),
    streamNarrationAudio: false, setStreamNarrationAudio: vi.fn(), ttsHighlight: false, setTtsHighlight: vi.fn(),
  }),
}));
vi.mock('@/contexts/GameplayContext', () => ({ useTtsEngine: () => playback }));
vi.mock('@/lib/useVramStats', () => ({
  useVramStats: () => ({ status: 'offline', gpus: [], processes: [], selfPid: null, lastUpdated: null }),
}));

import { createVoiceModel } from '@/lib/tts/voiceModel';
import { FakeCaches, FakeHub, WEIGHTS } from '@/test/voiceRig';
import TTSModal, { type TTSModalHandle } from './TTSModal';

let hub: FakeHub;
let gpu: boolean;
const model = { generate: vi.fn(), dispose: vi.fn(async () => {}) };

beforeEach(() => {
  Object.values(toast).forEach((f) => f.mockClear());
  Object.values(playback).forEach((f) => f.mockClear());
  load.mockReset().mockResolvedValue(model);
  model.generate.mockReset();
  model.dispose.mockClear();
  hub = new FakeHub();
  gpu = true;
  app.voice = createVoiceModel({ fetch: hub.fetch, caches: new FakeCaches(), hasWebGpu: async () => gpu });
});
afterEach(() => { vi.restoreAllMocks(); });

function open() {
  const handle = createRef<TTSModalHandle>();
  const onLoadedChange = vi.fn();
  const view = render(<TTSModal ref={handle} isOpen onOpenChange={() => {}} onLoadedChange={onLoadedChange} />);
  return { handle, onLoadedChange, ...view };
}
const loadButton = () => screen.findByRole('button', { name: 'Load Model' });

async function selectLoad() {
  const button = await loadButton();
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

describe('loading the model', () => {
  it('shows the download, then the busy bar while the model starts', async () => {
    load.mockReturnValue(new Promise(() => {}));
    hub.hold.add(WEIGHTS);
    open();
    await selectLoad();
    expect(await screen.findByRole('progressbar', { name: 'Model Download' })).toBeInTheDocument();
    expect(await loadButton()).toBeDisabled();

    hub.hold.clear();
    expect(await screen.findByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(screen.queryByRole('progressbar', { name: 'Model Download' })).toBeNull();
  });

  it('toasts a model that does not start, with its details, and returns to the Load Model button', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    load.mockRejectedValue(new Error('WebGPU device lost'));
    open();
    await selectLoad();

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toastTexts(toast.error)).toEqual(["Couldn't load the Text to Speech model. Try again.View Details →"]);
    expect(openLatestDetails(toast.error)?.details).toContain('WebGPU device lost');
    await waitFor(async () => expect(await loadButton()).toBeEnabled());
  });

  it('shows a failed download in the window, without a toast, until the next try', async () => {
    hub.refuse.set(WEIGHTS, 503);
    open();
    await selectLoad();
    expect(await screen.findByText('Download failed: Could not download a model file (error 503)')).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();

    hub.refuse.clear();
    await selectLoad();
    expect(screen.queryByText(/Download failed/)).toBeNull();
    expect(await screen.findByRole('button', { name: 'Unload Model' })).toBeInTheDocument();
  });

  it('goes back to Load Model without a word when the download is canceled', async () => {
    hub.hold.add(WEIGHTS);
    open();
    await selectLoad();
    await screen.findByRole('progressbar', { name: 'Model Download' });
    act(() => app.voice.cancel());
    await waitFor(async () => expect(await loadButton()).toBeEnabled());
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('gives the reason without WebGPU', async () => {
    gpu = false;
    open();
    expect(await screen.findByText(/This browser doesn't support WebGPU/)).toBeInTheDocument();
    expect(await loadButton()).toBeDisabled();
  });
});

describe('a loaded model', () => {
  const audio = { audio: new Float32Array([0.5]), sampling_rate: 24000 };

  async function loaded() {
    const view = open();
    await selectLoad();
    await screen.findByRole('button', { name: 'Unload Model' });
    return view;
  }

  it('keeps the audio it made when a delete stops a reading, closes the session, and needs a new load', async () => {
    const { handle, onLoadedChange } = await loaded();
    let finish = () => {};
    model.generate.mockResolvedValueOnce(audio).mockReturnValueOnce(new Promise((resolve) => { finish = () => resolve(audio); }));
    let read: Promise<boolean> | undefined;
    act(() => { read = handle.current!.regenerate('First one. Second one. Third one.'); });
    await waitFor(() => expect(model.generate).toHaveBeenCalledTimes(2));

    await act(async () => {
      const removed = app.voice.deleteFiles();
      // True keeps the caller from opening the window.
      await expect(read).resolves.toBe(true);
      finish();
      await removed;
    });
    expect(playback.append).toHaveBeenCalledOnce();
    expect(playback.finalize).toHaveBeenCalledOnce();
    expect(model.generate).toHaveBeenCalledTimes(2);
    expect(toast.error).not.toHaveBeenCalled();
    expect(onLoadedChange).toHaveBeenLastCalledWith(false);
    await expect(handle.current!.regenerate('Again.')).resolves.toBe(false);
  });

  it('closes the session of a narration that streams when a delete stops it', async () => {
    const { handle } = await loaded();
    let finish = () => {};
    model.generate.mockReturnValue(new Promise((resolve) => { finish = () => resolve(audio); }));
    act(() => {
      handle.current!.streamStart();
      handle.current!.streamSentence('First one.');
    });
    await waitFor(() => expect(model.generate).toHaveBeenCalledOnce());
    await act(async () => {
      const removed = app.voice.deleteFiles();
      await waitFor(() => expect(playback.finalize).toHaveBeenCalled());
      finish();
      await removed;
    });
    act(() => handle.current!.streamSentence('Second one.'));
    expect(model.generate).toHaveBeenCalledOnce();
    expect(playback.append).not.toHaveBeenCalled();
  });

  describe('stopped by a loaded save', () => {
    /** The next audio stays in progress until the returned call. */
    const slowAudio = () => {
      let finish = () => {};
      model.generate.mockReturnValueOnce(new Promise((resolve) => { finish = () => resolve(audio); }));
      return () => act(async () => finish());
    };

    it('drops the audio still being made, and the next reading uses the chosen voice', async () => {
      const { handle } = await loaded();
      fireEvent.click(screen.getByRole('combobox'));
      fireEvent.click(await screen.findByRole('option', { name: /emma/i }));
      const finish = slowAudio();
      const progress = vi.fn();
      let read: Promise<boolean> | undefined;
      act(() => { read = handle.current!.regenerate('First one. Second one.', progress); });
      await waitFor(() => expect(model.generate).toHaveBeenCalledOnce());
      playback.reset.mockClear();

      await act(async () => {
        handle.current!.stop();
        // Ends at once, and true keeps the caller from opening the window.
        await expect(read).resolves.toBe(true);
      });
      expect(playback.reset).toHaveBeenCalledOnce();
      await finish();
      expect(playback.append).not.toHaveBeenCalled();
      expect(playback.finalize).not.toHaveBeenCalled();
      expect(progress.mock.calls).toEqual([[{ done: 0, total: 2 }]]);
      expect(model.generate).toHaveBeenCalledOnce();
      expect(model.dispose).not.toHaveBeenCalled();

      model.generate.mockResolvedValue(audio);
      await act(async () => { await expect(handle.current!.regenerate('The save.')).resolves.toBe(true); });
      expect(playback.append).toHaveBeenCalledOnce();
      const voices = model.generate.mock.calls.map(([, options]) => (options as { voice: string }).voice);
      expect(voices).toEqual(['bf_emma', 'bf_emma']);
    });

    it('drops a narration that streams, its queued sentences included', async () => {
      const { handle } = await loaded();
      const finish = slowAudio();
      act(() => {
        handle.current!.streamStart();
        handle.current!.streamSentence('First one.');
        handle.current!.streamSentence('Second one.');
      });
      await waitFor(() => expect(model.generate).toHaveBeenCalledOnce());
      playback.reset.mockClear();
      act(() => handle.current!.stop());
      expect(playback.reset).toHaveBeenCalledOnce();
      await finish();
      expect(playback.append).not.toHaveBeenCalled();
      expect(model.generate).toHaveBeenCalledOnce();
    });
  });

  it('frees the model when the player leaves the game', async () => {
    const { unmount } = await loaded();
    unmount();
    await waitFor(() => expect(model.dispose).toHaveBeenCalledOnce());
  });
});
