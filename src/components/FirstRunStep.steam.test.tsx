// Setup and the AI gate in a Steam build, which has no Demo AI: no choice for the wait and no Demo AI fallback.
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiSetupGate } from '@/components/AiSetupGate';
import { LocalEngineManager } from '@/components/LocalEngineManager';
import { PresetOptionName } from '@/components/modals/PresetOptionName';
import { ThemeProvider } from '@/components/theme-provider';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { resetAiSetup } from '@/lib/aiSetup/aiSetupStore';
import { BUILTIN_ENGINE_PRESET_ID, FORMAMORPH_AI_PRESET_ID, textPresetName } from '@/lib/textEndpointPresets';
import { pastClickGuard } from '@/test/clickGuard';
import { useMovingClock } from '@/test/fakeClock';
import { fakeShell } from '@/test/fakeDesktopShell';
import { resetEmbeddingModel, stubEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { FirstRunStep } from './FirstRunStep';

vi.hoisted(() => { vi.stubEnv('VITE_STEAM_BUILD', 'true'); });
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

let shell: ReturnType<typeof fakeShell>;
let settings!: ReturnType<typeof useSettings>;
let gateOpen = false;
let refresh!: () => void;
const noop = () => {};
const onPlay = vi.fn();

function App() {
  settings = useSettings();
  refresh = useReducer((n: number) => n + 1, 0)[1];
  const mode = settings.localModelActive ? 'local' : 'custom';
  return (
    <>
      <LocalEngineManager />
      <FirstRunStep open={!gateOpen} start="ai" mode={mode} canPlay onPlay={onPlay} onBrowse={noop} />
      <AiSetupGate open={gateOpen} reason="play" mode={mode} blocker="noModel" reachable={false} recheck={noop} onOpenChange={noop} onOpenSettings={noop} onReady={noop} />
    </>
  );
}

async function mount() {
  render(<ThemeProvider><SettingsProvider><App /></SettingsProvider></ThemeProvider>);
  await pastClickGuard();
}
const button = (name: string) => screen.getByRole('button', { name });
const press = async (name: string) => {
  await act(async () => { fireEvent.click(button(name)); });
  await pastClickGuard();
};
const dialogText = () => screen.getByRole('dialog').textContent;

beforeEach(() => {
  useMovingClock();
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_memoryDefaultsMigrated', '1');
  gateOpen = false;
  onPlay.mockClear();
  stubEmbeddingDevice({ cached: true });
  shell = fakeShell();
  resetAiSetup();
});
afterEach(async () => {
  cleanup();
  await resetEmbeddingModel();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (window as { formamorphDesktop?: unknown }).formamorphDesktop;
});

describe('setup in a Steam build', () => {
  it('starts on the built-in engine, with no Default preset to select', async () => {
    await mount();
    expect(settings.activeTextEndpointPresetId).toBe(BUILTIN_ENGINE_PRESET_ID);
    expect(settings.builtinTextEndpointPresets.map((preset) => preset.name)).toEqual(['Built-In Engine', 'Formamorph AI']);
    expect(textPresetName({ activeId: 'gone', presets: [] }, 'gone')).toBe('Built-In Engine');
  });

  it('switches back from Formamorph AI to the built-in engine', async () => {
    await mount();
    await act(async () => { settings.selectTextEndpointPreset(FORMAMORPH_AI_PRESET_ID); });
    expect(settings.activeTextEndpointPresetId).toBe(FORMAMORPH_AI_PRESET_ID);
    await act(async () => { settings.switchBackFromHostedAi(); });
    expect(settings.activeTextEndpointPresetId).toBe(BUILTIN_ENGINE_PRESET_ID);
  });

  it('names Formamorph AI with no Patreon Mark', () => {
    const { container } = render(<PresetOptionName id={FORMAMORPH_AI_PRESET_ID}>Formamorph AI</PresetOptionName>);
    expect(container.innerHTML).toBe('Formamorph AI');
  });

  it('goes from the model to the world, and holds Play until the model is ready', async () => {
    await mount();
    expect(dialogText()).toContain('Step 1 of 2');
    await press('Download');
    expect(dialogText()).toContain('Step 2 of 2');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(dialogText()).not.toContain('Demo AI');
    expect(button('Play Emberwatch')).toBeDisabled();
    await shell.downloaded();
    await shell.engine('ready');
    await pastClickGuard();
    await press('Play Emberwatch');
    expect(onPlay).toHaveBeenCalled();
    expect(settings.activeTextEndpointPresetId).toBe(BUILTIN_ENGINE_PRESET_ID);
  });

  it('keeps the built-in engine for a player who chooses no model, and offers no Demo AI', async () => {
    await mount();
    await press('Later');
    expect(dialogText()).not.toContain('Demo AI');
    await press('Play Emberwatch');
    expect(settings.activeTextEndpointPresetId).toBe(BUILTIN_ENGINE_PRESET_ID);
  });

  it('lets the gate close during a download with no choice to make', async () => {
    await mount();
    await press('Download');
    await act(async () => { gateOpen = true; refresh(); });
    await pastClickGuard();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(dialogText()).not.toContain('Demo AI');
    expect(button('Continue')).toBeEnabled();
  });
});
