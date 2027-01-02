import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import {
  benchEditorWorld, openEditorTab, renderWorldEditorBench, searchWorldField, shownEditorTab,
} from '@/test/worldEditorBench';
import { frames } from '@/test/landing';
import { LANDING_PULSE_CLASS, landingTarget } from '@/lib/landingPulse';
import { HISTORY_FIELD_ATTRIBUTE } from '@/lib/historyField';
import { markTutorialSeen, TUTORIALS } from '@/lib/tutorials';
import type { World } from '@/types';

/** A write on blur still records the field it left. */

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
beforeEach(() => {
  localStorage.clear();
  TUTORIALS.forEach((tutorial) => markTutorialSeen(tutorial.id));
});

describe('a field taking focus', () => {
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
