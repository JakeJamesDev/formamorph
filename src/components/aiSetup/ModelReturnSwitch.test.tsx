// The return to the player's own model, through the real settings, store and engine manager. The desktop bridge is
// fake: no file downloads and no model loads.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { toast } from 'react-toastify';
import { LocalEngineManager } from '@/components/LocalEngineManager';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { resetAiSetup } from '@/lib/aiSetup/aiSetupStore';
import { getModelReturn, reloadModelReturn } from '@/lib/aiSetup/modelReturn';
import { LOCAL_MODELS } from '@/lib/localModels';
import { BUILTIN_ENGINE_PRESET_ID, DEFAULT_TEXT_PRESET_ID } from '@/lib/textEndpointPresets';
import { turnActivity, turnWork } from '@/lib/turnActivity';
import { toastTexts } from '@/test/toastText';
import { ModelReturnSwitch } from './ModelReturnSwitch';

vi.mock('@/lib/reasoningEffort', async (orig) => ({
  ...(await orig<typeof import('@/lib/reasoningEffort')>()),
  detectReasoningCapability: vi.fn().mockResolvedValue(null),
  resolveReasoningCapability: vi.fn().mockResolvedValue(null),
}));
vi.mock('@/lib/contextLength', async (orig) => ({
  ...(await orig<typeof import('@/lib/contextLength')>()),
  fetchContextLength: vi.fn().mockResolvedValue(null),
}));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(() => 'toast-id'), { update: vi.fn(), dismiss: vi.fn(), error: vi.fn() }),
}));

const MODEL = LOCAL_MODELS[0];
type Status = 'stopped' | 'loading' | 'ready' | 'error';

/** The engine and the downloads as the shell answers them, for one launch. `installed` are the models on disk. */
function fakeShell(installed: string[]) {
  let state: { status: Status; modelId: string | null } = { status: 'stopped', modelId: null };
  const listeners = new Set<(s: typeof state) => void>();
  const calls = { stop: 0, options: 0, wanted: [] as boolean[], loaded: [] as string[], downloads: [] as { fileName: string; autoLoad?: boolean }[] };
  const push = (status: Status) => {
    state = { status, modelId: status === 'stopped' ? null : MODEL.fileName };
    listeners.forEach((cb) => cb(state));
  };
  window.formamorphDesktop = {
    fetch: () => Promise.resolve({ ok: false, status: 0, body: '' }),
    llm: {
      status: async () => state,
      onStatus: (cb: (s: typeof state) => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
      listModels: async () => installed,
      listInstalled: async () => installed.map((id) => ({ id, source: 'root' })),
      setOptions: async () => { calls.options += 1; return state; },
      setContextOverflow: async () => 'truncate',
      setEngineWanted: async (wanted: boolean) => { calls.wanted.push(wanted); },
      stop: async () => { calls.stop += 1; push('stopped'); return state; },
      load: async (id: string) => { calls.loaded.push(id); push('ready'); return state; },
      download: (o: { fileName: string; autoLoad?: boolean }) => { calls.downloads.push(o); return new Promise(() => {}); },
      onDownloadProgress: () => () => {},
    },
    // Only the bridge members these components call.
  } as unknown as Window['formamorphDesktop'];
  return { calls, engine: (status: Status) => act(async () => { push(status); }) };
}

let settings!: ReturnType<typeof useSettings>;
function Probe() { settings = useSettings(); return null; }

/** Lets the engine calls and the switch's own timer run. */
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

let shell: ReturnType<typeof fakeShell>;

/** Starts the app with a fresh shell; what the device remembers stays. A new player has no model installed. */
async function launch(installed: string[] = []) {
  cleanup();
  shell = fakeShell(installed);
  resetAiSetup();
  reloadModelReturn();
  render(<SettingsProvider><LocalEngineManager /><ModelReturnSwitch /><Probe /></SettingsProvider>);
  await settle();
}

const playNow = async (stage: Parameters<typeof settings.playOnDemoAI>[1] = 'fetch') => {
  await act(async () => { settings.playOnDemoAI(MODEL, stage); });
  await settle();
};
const active = () => settings.activeTextEndpointPresetId;
const switched = () => toastTexts(vi.mocked(toast));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  turnActivity.set(false);
  delete (window as { formamorphDesktop?: unknown }).formamorphDesktop;
});

describe('the switch to the player\'s own model', () => {
  it('lands at once with no turn, with one notification', async () => {
    await launch();
    await playNow();
    expect(active()).toBe(DEFAULT_TEXT_PRESET_ID);
    const stops = shell.calls.stop;

    await shell.engine('ready');
    await settle();
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
    expect(getModelReturn()).toBeNull();
    expect(switched()).toEqual([`Your model is readyThe game now uses ${MODEL.name} instead of the Demo AI, starting with your next turn.`]);
    expect(shell.calls.stop).toBe(stops);
  });

  it('waits for the running turn, then for the work that turn left behind', async () => {
    await launch();
    await playNow();
    const stops = shell.calls.stop;
    let work = false;
    const unfollow = turnWork.follow(() => work);
    act(() => turnActivity.set(true));
    await shell.engine('ready');
    await settle();
    expect(active()).toBe(DEFAULT_TEXT_PRESET_ID);

    // The turn ends first and its passes start a moment later.
    await act(async () => { turnActivity.set(false); work = true; });
    await settle();
    expect(active()).toBe(DEFAULT_TEXT_PRESET_ID);
    expect(switched()).toEqual([]);

    await act(async () => { work = false; turnWork.notify(); });
    await settle();
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
    expect(shell.calls.stop).toBe(stops);
    unfollow();
  });

  it('leaves an unsaved engine setting for Save & Reload', async () => {
    await launch();
    await playNow();
    await shell.engine('loading');
    act(() => turnActivity.set(true));
    await shell.engine('ready');
    await act(async () => { settings.setLocalContextSize(4096); });
    const sent = shell.calls.options;
    await act(async () => { turnActivity.set(false); });
    await settle();
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
    // The shell stops and reloads a running engine when the options differ.
    expect(shell.calls.options).toBe(sent);
  });

  it('happens in a later launch', async () => {
    await launch();
    await playNow();
    await launch();
    expect(shell.calls.downloads.map((d) => d.fileName)).toEqual([MODEL.fileName]);
    expect(shell.calls.stop).toBe(0);
    await shell.engine('ready');
    await settle();
    expect(active()).toBe(BUILTIN_ENGINE_PRESET_ID);
  });

  it('does not follow a failed load', async () => {
    await launch();
    await playNow();
    await shell.engine('error');
    await settle();
    expect(active()).toBe(DEFAULT_TEXT_PRESET_ID);
    expect(getModelReturn()).not.toBeNull();
  });
});

describe('the next launch', () => {
  it.each([
    ['continues a cut download', 'fetch', 'fetch', 1],
    ['leaves a paused download to the player', 'paused', 'paused', 0],
    ['does not repeat a load the app closed on', 'loading', 'loadFailed', 0],
    ['does not repeat a failed load', 'loadFailed', 'loadFailed', 0],
  ] as const)('%s', async (_name, stage, after, downloads) => {
    await launch();
    await playNow(stage);
    // An older installed model never loads in the awaited one's place.
    await launch(['older.gguf']);
    expect(settings.engineWanted).toBe(true);
    expect(shell.calls.downloads).toHaveLength(downloads);
    expect(shell.calls.loaded).toEqual([]);
    expect(getModelReturn()?.stage).toBe(after);
  });

  it('loads the model again after a normal exit during its load', async () => {
    await launch();
    await playNow('loading');
    window.dispatchEvent(new Event('pagehide'));
    await launch(['older.gguf']);
    expect(shell.calls.downloads.map((d) => d.fileName)).toEqual([MODEL.fileName]);
    expect(shell.calls.loaded).toEqual([]);
  });

  it.each(['paused', 'loadFailed'] as const)('still leaves a %s model to the player after a normal exit', async (stage) => {
    await launch();
    await playNow(stage);
    window.dispatchEvent(new Event('pagehide'));
    await launch();
    expect(shell.calls.downloads).toEqual([]);
    expect(getModelReturn()?.stage).toBe(stage);
  });

  it('loads the continued download with Auto-Load off', async () => {
    await launch();
    await act(async () => { settings.setLocalAutoLoad(false); });
    await playNow();
    await launch();
    expect(shell.calls.downloads).toHaveLength(1);
    expect(shell.calls.downloads[0].autoLoad).not.toBe(false);
  });
});

describe('a choice by hand ends the wait', () => {
  it.each([
    ['the Demo AI again', () => settings.selectTextEndpointPreset(DEFAULT_TEXT_PRESET_ID)],
    ['a new preset', () => { settings.addTextEndpointPreset('Mine'); }],
  ])('%s', async (_name, choose) => {
    await launch();
    await playNow();
    await act(async () => { choose(); });
    expect(getModelReturn()).toBeNull();
    const chosen = active();
    await shell.engine('ready');
    await settle();
    expect(active()).toBe(chosen);
    expect(switched()).toEqual([]);
  });

  it('the Built-In Engine, which then loads as usual', async () => {
    await launch();
    await playNow();
    await launch(['older.gguf']);
    await act(async () => { settings.selectTextEndpointPreset(BUILTIN_ENGINE_PRESET_ID); });
    await settle();
    expect(getModelReturn()).toBeNull();
    expect(shell.calls.loaded).toEqual(['older.gguf']);
    expect(switched()).toEqual([]);
  });
});

describe('what the shell knows at the end of a download', () => {
  it('follows each choice of AI, so a download that nobody waits for stays unloaded', async () => {
    await launch();
    await playNow();
    expect(shell.calls.wanted.at(-1)).toBe(true);
    await act(async () => { settings.selectTextEndpointPreset(DEFAULT_TEXT_PRESET_ID); });
    await settle();
    expect(shell.calls.wanted.at(-1)).toBe(false);
    await act(async () => { settings.selectTextEndpointPreset(BUILTIN_ENGINE_PRESET_ID); });
    await settle();
    expect(shell.calls.wanted.at(-1)).toBe(true);
  });

  it('hears it again from a reloaded window', async () => {
    await launch();
    await launch();
    expect(shell.calls.wanted).toHaveLength(1);
  });
});
