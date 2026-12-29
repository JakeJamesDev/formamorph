import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { blankTool } from '@/lib/tools/toolDraft';
import { blankOption } from '@/lib/worldOptions';
import { mediaFixtureWorld } from '@/test/mediaFixture';
import { asMobile, benchEditorWorld, openEditorTab, renderWorldEditorBench } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** Mobile's pushed detail covers the list, so every detail in these tabs draws the arrow back to it. */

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
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), warn: vi.fn() },
  ToastContainer: () => null,
}));
// The real viewers need a WebGL context jsdom has none of.
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/views/ModelViewer', () => ({ default: () => <div data-testid="model-viewer" /> }));

let restore: () => void;
beforeEach(() => { localStorage.clear(); restore = asMobile(); });
afterEach(() => restore());

const WORLD: World = benchEditorWorld({
  options: [blankOption('choice', 'o', 'Weather', () => 'v')],
  tools: [{ ...blankTool('t'), name: 'roll_fate', handler: { kind: 'script', code: 'return 1;', timing: 'after' } }],
  scripts: [{ id: 's', name: 'Temper', timing: 'start', code: '' }],
} as unknown as Partial<World>);

const open = (tab: RegExp, world = WORLD) => {
  renderWorldEditorBench(world, 'advanced');
  openEditorTab(tab);
};
const press = (name: string) => fireEvent.click(screen.getAllByText(name)[0]);
const arrow = (tab: string) => screen.queryByRole('button', { name: `Back to ${tab}` });
/** Presses the pushed detail's arrow, which must be there, and confirms the list is what shows. */
const goBack = (tab: string) => {
  fireEvent.click(screen.getByRole('button', { name: `Back to ${tab}` }));
  expect(arrow(tab)).toBeNull();
};

describe('the pushed detail leads back to its list', () => {
  it('in Options', () => {
    open(/^Options/);
    press('Weather');
    goBack('Options');
  });

  it('in Tools, from a Tool and from its draft', () => {
    open(/^Tools/);
    press('roll_fate');
    goBack('Tools');
    press('roll_fate');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    goBack('Tools');
    press('roll_fate');
    expect(screen.getByRole('button', { name: 'Save Tool' })).toBeInTheDocument();
  });

  it('draws no arrow on a new Tool draft, which Back would lose', () => {
    open(/^Tools/);
    fireEvent.click(screen.getByRole('button', { name: 'Add Tool' }));
    expect(screen.getByRole('button', { name: 'Save Tool' })).toBeInTheDocument();
    expect(arrow('Tools')).toBeNull();
  });

  it('in Scripts, from a world script, a Tool script and a timing', () => {
    open(/^Scripts/);
    press('Temper');
    goBack('Scripts');
    press('roll_fate');
    goBack('Scripts');
    press('At Game Start');
    goBack('Scripts');
  });

  it('in Media, from an image panel, a sound, an Avatar and a section', () => {
    open(/^Media/, mediaFixtureWorld());
    const card = (section: string, kind: string) => fireEvent.click(
      screen.getByRole('region', { name: section }).querySelector(`[data-media-card="${kind}"]`)!,
    );
    for (const [section, kind] of [['Entities', 'stack'], ['Entities', 'sound'], ['World › Avatars', 'avatar']]) {
      card(section, kind);
      goBack('Media');
    }
    fireEvent.click(within(screen.getByRole('region', { name: 'Entities' })).getByRole('button', { name: /^Entities/ }));
    goBack('Media');
  });

  it('in Media, from a Media List entry', () => {
    open(/^Media/, mediaFixtureWorld());
    fireEvent.click(screen.getByRole('button', { name: 'Group by Type' }));
    fireEvent.click(document.querySelector('[data-media-card="image"]')!);
    goBack('Media');
  });
});
