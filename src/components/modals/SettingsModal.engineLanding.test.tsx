// Storage is real (in-memory): SettingsProvider and the modal both read it on mount.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { ThemeProvider } from '@/components/theme-provider';
import { ENGINE_SETTINGS_ROUTE } from '@/components/modals/hostedNotices';
import { LANDING_PULSE_CLASS } from '@/lib/landingPulse';
import { resolveSurface } from '@/lib/surface/surfaceRoute';
import { routeText, TARGET_ATTRIBUTE } from '@/lib/surface/surfaceTargets';
import { settingsLanding } from '@/lib/surface/useSurfaceOpenRequest';
import { BUILTIN_ENGINE_PRESET_ID, DEFAULT_TEXT_PRESET_ID } from '@/lib/textEndpointPresets';
import { recordScrolls, ringOn, rowOf } from '@/test/landing';
import { SettingsModal } from './SettingsModal';

// Open Engine Settings: Text shows the built-in engine's panel while another preset is active.

vi.mock('@/lib/embeddingWorkerClient', () => ({
  loadEmbeddingModel: () => Promise.resolve(),
  disposeEmbeddingModel: () => {},
}));

const ROUTE = routeText(ENGINE_SETTINGS_ROUTE.id, ENGINE_SETTINGS_ROUTE.target!);
// The props the can't-fit button's request gives the modal, as the dialog host derives them.
const landing = settingsLanding(resolveSurface(ENGINE_SETTINGS_ROUTE.id, ENGINE_SETTINGS_ROUTE.target)!);

let settings: ReturnType<typeof useSettings>;
function Probe() {
  settings = useSettings();
  return null;
}

type Props = Partial<Parameters<typeof SettingsModal>[0]>;
const tree = (props: Props) => (
  <ThemeProvider>
    <SettingsProvider>
      <Probe />
      <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" onStartAuthoringTour={() => {}} onOpenBackup={() => {}} {...props} />
    </SettingsProvider>
  </ThemeProvider>
);
const landed = (props: Props = {}) => tree({
  initialTab: landing.tab, initialEndpointTab: landing.endpointTab, initialTarget: ROUTE, requestKey: 'a', ...props,
});

const presetSelect = () => document.querySelector<HTMLElement>(`[${TARGET_ATTRIBUTE}="${routeText('settingsEndpoints.text', 'text-preset')}"]`)!;
/** The engine panel's Context Size slider; the endpoint editor has none. */
const contextSize = () => document.getElementById('localContextSize');

const scrolled = recordScrolls();
const desktop = window as unknown as { formamorphDesktop?: unknown };
beforeEach(() => { desktop.formamorphDesktop = {}; });
afterEach(() => {
  delete desktop.formamorphDesktop;
  localStorage.clear();
});

/** Renders the landing with the Default preset active. */
async function landOnEngineFromDefault() {
  const view = render(tree({ isOpen: false }));
  act(() => settings.selectTextEndpointPreset(DEFAULT_TEXT_PRESET_ID));
  expect(settings.activeTextEndpointPresetId).toBe(DEFAULT_TEXT_PRESET_ID);
  view.rerender(landed());
  return view;
}

describe('Open Engine Settings landing', () => {
  it('resolves to Endpoints with the engine landing', () => {
    expect(landing).toMatchObject({ tab: 'endpoints', endpointTab: 'engine-landing' });
  });

  it('shows the engine panel with Context Size and Max Output Tokens, and keeps the active preset', async () => {
    await landOnEngineFromDefault();
    await waitFor(() => expect(scrolled).toContain(rowOf(ROUTE)));
    expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
    expect(presetSelect()).toHaveTextContent('Built-In Engine');
    expect(contextSize()).not.toBeNull();
    expect(screen.getByText('Context Size')).toBeTruthy();
    expect(screen.getByText('Max Output Tokens')).toBeTruthy();
    // The engine's panel stands in for the endpoint fields.
    expect(document.getElementById('endpointUrl')).toBeNull();
    expect(ringOn(rowOf(ROUTE), LANDING_PULSE_CLASS)).toBe(true);
    expect(settings.activeTextEndpointPresetId).toBe(DEFAULT_TEXT_PRESET_ID);
  });

  it('makes a picked preset active and follows it', async () => {
    const view = render(tree({ isOpen: false }));
    act(() => { settings.addTextEndpointPreset('Mine'); });
    act(() => settings.selectTextEndpointPreset(DEFAULT_TEXT_PRESET_ID));
    view.rerender(landed());
    await waitFor(() => expect(contextSize()).not.toBeNull());
    fireEvent.click(presetSelect());
    fireEvent.click(await screen.findByRole('option', { name: 'Mine' }));

    expect(settings.activeTextEndpointPresetId).not.toBe(BUILTIN_ENGINE_PRESET_ID);
    expect(settings.activeTextEndpointPresetName).toBe('Mine');
    await waitFor(() => expect(contextSize()).toBeNull());
    expect(presetSelect()).toHaveTextContent('Mine');
    expect(document.getElementById('endpointUrl')).not.toBeNull();
  });

  it('keeps the engine panel across a tab switch, and shows the active preset after Settings closes', async () => {
    const view = await landOnEngineFromDefault();
    await waitFor(() => expect(contextSize()).not.toBeNull());
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Image' }));
    await waitFor(() => expect(contextSize()).toBeNull());
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Text' }));
    await waitFor(() => expect(contextSize()).not.toBeNull());

    view.rerender(tree({ isOpen: false }));
    view.rerender(tree({ isOpen: true, initialTab: 'endpoints' }));
    await waitFor(() => expect(document.getElementById('endpointUrl')).not.toBeNull());
    expect(presetSelect()).not.toHaveTextContent('Built-In Engine');
    expect(contextSize()).toBeNull();
  });

  it('lands the same in Simple mode', async () => {
    const view = render(tree({ isOpen: false }));
    act(() => settings.selectTextEndpointPreset(DEFAULT_TEXT_PRESET_ID));
    view.rerender(landed({ forcedMode: 'simple' }));
    await waitFor(() => expect(scrolled).toContain(rowOf(ROUTE)));
    expect(screen.getByText('Max Output Tokens')).toBeTruthy();
    expect(settings.activeTextEndpointPresetId).toBe(DEFAULT_TEXT_PRESET_ID);
  });

  it('opens plain Text where there is no engine', async () => {
    delete desktop.formamorphDesktop;
    render(landed());
    await waitFor(() => expect(document.getElementById('endpointUrl')).not.toBeNull());
    expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
    expect(contextSize()).toBeNull();
  });
});
