import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import {
  benchEditorWorld, openEditorTab, renderOnHeldClock, renderWorldEditorBench, searchWorldField, shownEditorTab,
} from '@/test/worldEditorBench';
import { passTime } from '@/test/fakeClock';
import { frames } from '@/test/landing';
import { LANDING_PULSE_CLASS, landingTarget } from '@/lib/landingPulse';
import { HISTORY_FIELD_ATTRIBUTE } from '@/lib/historyField';
import { markTutorialSeen, TUTORIALS } from '@/lib/tutorials';
import type { World } from '@/types';

/** A field taking focus stays out of the editor root, and a write on blur still records the field it left. */

vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn(),
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

vi.mock('@/services/ModelStorageService', () => ({ default: { getModelMetadata: vi.fn().mockResolvedValue([]) } }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));

/** The editor root calls this hook once per run of its function, and nothing else calls it. */
const root = vi.hoisted(() => ({ runs: 0 }));
vi.mock('@/lib/authoringTour/useAuthoringTour', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/authoringTour/useAuthoringTour')>();
  return {
    ...real,
    useAuthoringTour: (...args: Parameters<typeof real.useAuthoringTour>) => {
      root.runs += 1;
      return real.useAuthoringTour(...args);
    },
  };
});

const WORLD: World = benchEditorWorld({
  worldOverview: {
    name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [],
    vrmStore: { heron: { name: 'Heron', file: { data: 'data:model/vrm;base64,Z2xURgIA', type: 'model/vrm', name: 'Heron.vrm' } } },
  },
});

/** One author action, then the event loop moves on as it does between two presses. */
const step = (action: () => void) => act(async () => {
  action();
  await new Promise((resolve) => setTimeout(resolve, 0));
});
/** A click as the field watcher sees it. `react-resizable-panels` cancels each `pointerdown` in jsdom, so `userEvent` cannot move focus. */
const press = (target: HTMLElement) => {
  target.focus();
  fireEvent.pointerUp(target);
};
/** Longer than any follow-up the editor schedules after a mount or a press. */
const QUIET_MS = 2000;

beforeEach(() => {
  localStorage.clear();
  TUTORIALS.forEach((tutorial) => markTutorialSeen(tutorial.id));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a field taking focus', () => {
  it('does not run the editor root again', async () => {
    renderOnHeldClock(WORLD, 'simple');
    const name = document.getElementById('worldName') as HTMLInputElement;
    await passTime(QUIET_MS);
    const before = root.runs;
    for (const target of [name, searchWorldField(), name]) {
      act(() => press(target));
      await passTime(QUIET_MS);
      expect(target).toHaveFocus();
    }
    expect(root.runs).toBe(before);
  });

  it('leaves a write on blur with the field it left, which undo returns to', async () => {
    const { ctx } = renderWorldEditorBench(WORLD, 'advanced');
    openEditorTab(/^Media$/);
    const avatars = screen.getByRole('region', { name: 'World › Avatars' });
    fireEvent.click(avatars.querySelector<HTMLElement>('[data-media-card="avatar"]')!);
    const name = () => screen.getByRole('textbox', { name: 'Avatar Name' }) as HTMLInputElement;
    await step(() => press(name()));
    await step(() => { fireEvent.change(name(), { target: { value: 'Grey Heron' } }); });
    await step(() => press(searchWorldField()));
    expect(ctx().worldOverview.vrmStore?.heron.name).toBe('Grey Heron');

    openEditorTab(/Overview/);
    await step(() => { fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true }); });
    await frames(2);
    expect(shownEditorTab()).toMatch(/Media/);
    expect(name()).toHaveValue('Heron');
    const ringed = document.querySelectorAll<HTMLElement>(`.${LANDING_PULSE_CLASS}`);
    expect(ringed).toHaveLength(1);
    const row = landingTarget(ringed[0])!;
    expect(within(row).getByRole('textbox')).toBe(name());
    expect(row.getAttribute(HISTORY_FIELD_ATTRIBUTE)).toBe('vrmStore/heron/name');
  });
});
