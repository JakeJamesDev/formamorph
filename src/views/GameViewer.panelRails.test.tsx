import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { createSurfaceRequester } from '@/test/surfaceRequest';
import { settleSides } from '@/test/sideMotion';
import { lastVrmViewerProps, resetVrmViewerStub, vrmViewerMounts } from '@/test/stubs/vrmViewer';
import { setUserDefaultAvatar } from '@/lib/defaultAvatar';
import ModelStorageService from '@/services/ModelStorageService';
import { makeVrm1 } from '@/test/glbFixture';
import { DEFAULT_WORLDS, seedWorldData } from '@/lib/defaultWorlds';
import sugarscape from '@/defaultworlds/sugarscape.json';
import type { PlayerStat } from '@/types';

/** The desktop side panels collapse to rails through their edge strips, per device. */

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

/** The device's layout. `cross` moves a mounted view over the breakpoint, as a resize does. */
const device = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    mobile: false,
    listeners,
    cross(mobile: boolean) {
      this.mobile = mobile;
      listeners.forEach((listener) => listener());
    },
  };
});
vi.mock('@/lib/useIsMobile', async (original) => ({
  ...(await original<typeof import('@/lib/useIsMobile')>()),
  useIsMobile: () => useSyncExternalStore(
    (listener) => { device.listeners.add(listener); return () => { device.listeners.delete(listener); }; },
    () => device.mobile,
  ),
}));

const vigor: PlayerStat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 5, regen: 0, descriptors: [] } as PlayerStat;

/** The left strip comes first in reading order, the right one last. */
const strip = async (side: 'left' | 'right', name: 'Collapse Panel' | 'Dock Panel') => {
  await screen.findByRole('button', { name: 'Hide UI' });
  const strips = screen.getAllByRole('button', { name: /^(Collapse|Dock) Panel$/ });
  expect(strips).toHaveLength(2);
  const found = side === 'left' ? strips[0] : strips[1];
  expect(found).toHaveAccessibleName(name);
  return found;
};
const rail = (name: 'Story' | 'Status') => screen.queryByRole('navigation', { name });
/** An open drawer is a region named by the tab it shows. */
const openDrawer = () => screen.queryByRole('region', { name: /^(Entities|Notes|Memory|Logs|Stats|Traits|Inventory|Location)$/ });
/** The tab a side shows: its docked tab strip's selection, else its open drawer. */
const selectedTab = (list: 'Story' | 'Status') => {
  const tabs = screen.queryByRole('tablist', { name: list });
  return tabs ? within(tabs).getByRole('tab', { selected: true }) : openDrawer()!;
};
const railButtons = (name: 'Story' | 'Status') =>
  within(rail(name)!).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim());

beforeEach(() => { device.mobile = false; });
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('the left side', () => {
  it('collapses to its rail and docks again through its strip', async () => {
    renderGameViewer(harborWorld());
    expect(await screen.findByRole('tablist', { name: 'Story' })).toBeInTheDocument();
    expect(rail('Story')).toBeNull();

    fireEvent.click(await strip('left', 'Collapse Panel')); await settleSides();
    expect(railButtons('Story')).toEqual(['Exit to Main Menu', 'Music Volume', 'Entities', 'Notes', 'Memory', 'Logs']);
    expect(screen.queryByRole('tablist', { name: 'Story' })).toBeNull();
    // The other side stays docked.
    expect(screen.getByRole('tablist', { name: 'Status' })).toBeInTheDocument();

    fireEvent.click(await strip('left', 'Dock Panel')); await settleSides();
    expect(rail('Story')).toBeNull();
    expect(screen.getByRole('tablist', { name: 'Story' })).toBeInTheDocument();
  });

  it('keeps Back asking before it leaves, and the music volume, on the rail', async () => {
    const onExitToMenu = vi.fn();
    renderGameViewer(harborWorld(), { onExitToMenu });
    fireEvent.click(await strip('left', 'Collapse Panel')); await settleSides();
    const story = rail('Story')!;

    fireEvent.click(within(story).getByRole('button', { name: 'Music Volume' }));
    expect(await screen.findByRole('slider', { name: 'Music Volume' })).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    fireEvent.click(within(story).getByRole('button', { name: 'Exit to Main Menu' }));
    const prompt = await screen.findByRole('alertdialog', { name: 'Exit to Main Menu' });
    expect(onExitToMenu).not.toHaveBeenCalled();
    fireEvent.click(within(prompt).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onExitToMenu).toHaveBeenCalledOnce());
  });

  it('works from the keyboard', async () => {
    const user = userEvent.setup();
    renderGameViewer(harborWorld());
    const collapse = await strip('left', 'Collapse Panel');

    collapse.focus();
    await user.keyboard('{Enter}');
    await settleSides();
    expect(rail('Story')).not.toBeNull();

    (await strip('left', 'Dock Panel')).focus();
    await user.keyboard(' ');
    await settleSides();
    expect(rail('Story')).toBeNull();
  });
});

describe('the right side', () => {
  it('collapses to the tabs its panel shows, with no clock or persona row', async () => {
    renderGameViewer(harborWorld({ stats: [vigor] }));
    expect(await screen.findByRole('tablist', { name: 'Status' })).toBeInTheDocument();

    fireEvent.click(await strip('right', 'Collapse Panel')); await settleSides();
    expect(railButtons('Status')).toEqual(['Stats', 'Traits', 'Location']);
    expect(screen.queryByRole('tablist', { name: 'Status' })).toBeNull();
    expect(screen.getByRole('tablist', { name: 'Story' })).toBeInTheDocument();

    fireEvent.click(await strip('right', 'Dock Panel')); await settleSides();
    expect(rail('Status')).toBeNull();
  });

  it('leaves Stats off the rail when the panel has no Stats tab', async () => {
    renderGameViewer(harborWorld());
    fireEvent.click(await strip('right', 'Collapse Panel')); await settleSides();
    expect(railButtons('Status')).toEqual(['Traits', 'Location']);
  });
});

describe('the collapsed state', () => {
  it('starts docked on a fresh device', async () => {
    renderGameViewer(harborWorld());
    await strip('left', 'Collapse Panel');
    await strip('right', 'Collapse Panel');
    expect(rail('Story')).toBeNull();
    expect(rail('Status')).toBeNull();
  });

  it('survives a remount on the same device', async () => {
    const first = renderGameViewer(harborWorld());
    fireEvent.click(await strip('right', 'Collapse Panel')); await settleSides();
    first.unmount();

    renderGameViewer(harborWorld());
    await strip('right', 'Dock Panel');
    expect(rail('Status')).not.toBeNull();
    expect(rail('Story')).toBeNull();
  });

  it('hides with Hide UI and comes back as it was with Show UI', async () => {
    renderGameViewer(harborWorld());
    fireEvent.click(await strip('left', 'Collapse Panel')); await settleSides();

    fireEvent.click(screen.getByRole('button', { name: 'Hide UI' }));
    expect(rail('Story')).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Collapse|Dock) Panel$/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show UI' }));
    await strip('left', 'Dock Panel');
    await strip('right', 'Collapse Panel');
    expect(rail('Story')).not.toBeNull();
  });

  it('shows no rail or strip on mobile, even when the device has sides collapsed', async () => {
    const desktop = renderGameViewer(harborWorld());
    fireEvent.click(await strip('left', 'Collapse Panel')); await settleSides();
    fireEvent.click(await strip('right', 'Collapse Panel')); await settleSides();
    desktop.unmount();

    device.mobile = true;
    renderGameViewer(harborWorld());
    const noRails = () => {
      expect(rail('Story')).toBeNull();
      expect(rail('Status')).toBeNull();
      expect(screen.queryByRole('button', { name: /^(Collapse|Dock) Panel$/ })).toBeNull();
    };
    // The panels sit in one strip, Story to Status, and it moves to the tab picked.
    const panelStrip = () => document.querySelector<HTMLElement>('[data-panel-track]')?.style.transform;
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Story' }));
    expect(await screen.findByRole('tablist', { name: 'Story' })).toBeInTheDocument();
    expect(panelStrip()).toBe('translateX(0%)');
    noRails();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Status' }));
    expect(await screen.findByRole('tablist', { name: 'Status' })).toBeInTheDocument();
    expect(panelStrip()).toBe('translateX(-200%)');
    noRails();
  });
});

describe('the drawer', () => {
  const icon = (railName: 'Story' | 'Status', name: string) => within(rail(railName)!).getByRole('button', { name });
  const collapse = async (side: 'left' | 'right') => { fireEvent.click(await strip(side, 'Collapse Panel')); await settleSides(); };

  it('opens each left rail icon on its tab, pressed, and switches tabs without closing', async () => {
    renderGameViewer(harborWorld());
    await collapse('left');
    expect(screen.queryByRole('tablist', { name: 'Story' })).toBeNull();

    fireEvent.click(icon('Story', 'Notes'));
    expect(selectedTab('Story')).toHaveAccessibleName('Notes');
    expect(icon('Story', 'Notes')).toHaveAttribute('aria-pressed', 'true');
    // Back and Music stay on the rail; the drawer shows the panel without them.
    expect(screen.getAllByRole('button', { name: 'Exit to Main Menu' })).toHaveLength(1);

    for (const name of ['Entities', 'Memory', 'Logs']) {
      fireEvent.click(icon('Story', name));
      expect(selectedTab('Story')).toHaveAccessibleName(new RegExp(`^${name}`));
      expect(icon('Story', name)).toHaveAttribute('aria-pressed', 'true');
      expect(icon('Story', 'Notes')).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('opens each right rail icon on its tab', async () => {
    renderGameViewer(harborWorld({ stats: [vigor] }));
    await collapse('right');
    for (const name of ['Stats', 'Traits', 'Location']) {
      fireEvent.click(icon('Status', name));
      expect(selectedTab('Status')).toHaveAccessibleName(name);
      expect(icon('Status', name)).toHaveAttribute('aria-pressed', 'true');
    }
  });

  it('shows no tab strip of its own; the rail switches its tabs', async () => {
    renderGameViewer(harborWorld({ stats: [vigor] }));
    await collapse('left');
    await collapse('right');
    fireEvent.click(icon('Story', 'Notes'));
    expect(screen.queryByRole('tablist', { name: 'Story' })).toBeNull();
    fireEvent.click(icon('Status', 'Traits'));
    expect(screen.queryByRole('tablist', { name: 'Status' })).toBeNull();
    expect(openDrawer()).toHaveAccessibleName('Traits');
  });

  it('closes on a second click on its icon, on Escape, and on a click on the narration', async () => {
    const user = userEvent.setup();
    renderGameViewer(harborWorld());
    await collapse('left');
    const isOpen = () => openDrawer() !== null;

    await user.click(icon('Story', 'Notes'));
    await user.click(icon('Story', 'Notes'));
    expect(isOpen()).toBe(false);
    expect(icon('Story', 'Notes')).toHaveAttribute('aria-pressed', 'false');

    await user.click(icon('Story', 'Notes'));
    await user.keyboard('{Escape}');
    expect(isOpen()).toBe(false);

    await user.click(icon('Story', 'Notes'));
    // A click inside the drawer keeps it open.
    await user.click(openDrawer()!);
    expect(isOpen()).toBe(true);
    // The narration's action box, not the Notes box inside the drawer.
    await user.click(screen.getAllByRole('textbox').find((box) => !openDrawer()!.contains(box))!);
    expect(isOpen()).toBe(false);
  });

  it('stays open under a dialog opened from it; Escape closes the dialog first, then the drawer', async () => {
    const user = userEvent.setup();
    renderGameViewer(harborWorld());
    await collapse('right');
    await user.click(icon('Status', 'Location'));

    await user.click(screen.getByRole('button', { name: /Current Location: Harbor/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(dialog);
    // The modal hides the page behind it from assistive technology; the drawer is still there.
    expect(screen.getByRole('region', { name: 'Location', hidden: true })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(openDrawer()).toHaveAccessibleName('Location');

    await user.keyboard('{Escape}');
    expect(openDrawer()).toBeNull();
  });

  it('shows one drawer at a time', async () => {
    const user = userEvent.setup();
    renderGameViewer(harborWorld());
    await collapse('left');
    await collapse('right');

    await user.click(icon('Story', 'Notes'));
    await user.click(icon('Status', 'Traits'));
    expect(screen.getAllByRole('region', { name: /^(Notes|Traits)$/ })).toHaveLength(1);
    expect(selectedTab('Status')).toHaveAccessibleName('Traits');
    expect(icon('Story', 'Notes')).toHaveAttribute('aria-pressed', 'false');
  });

  it('stays closed after a trip to the mobile layout', async () => {
    const user = userEvent.setup();
    renderGameViewer(harborWorld());
    await collapse('left');
    fireEvent.click(icon('Story', 'Notes'));

    await user.click(icon('Story', 'Memory'));
    expect(openDrawer()).toHaveAccessibleName(/^Memory/);

    act(() => device.cross(true));
    expect(await screen.findByRole('tab', { name: 'Game' })).toBeInTheDocument();
    act(() => device.cross(false));

    expect(await strip('left', 'Dock Panel')).toBeInTheDocument();
    expect(openDrawer()).toBeNull();
    expect(icon('Story', 'Memory')).toHaveAttribute('aria-pressed', 'false');
  });

  it("docks from its strip onto the drawer's tab, on each side", async () => {
    const user = userEvent.setup();
    renderGameViewer(harborWorld({ stats: [vigor] }));
    await collapse('left');
    await collapse('right');

    await user.click(icon('Story', 'Memory'));
    await user.click(await strip('left', 'Dock Panel')); await settleSides();
    expect(rail('Story')).toBeNull();
    expect(selectedTab('Story')).toHaveAccessibleName('Memory');

    await user.click(icon('Status', 'Location'));
    await user.click(await strip('right', 'Dock Panel')); await settleSides();
    expect(rail('Status')).toBeNull();
    expect(selectedTab('Status')).toHaveAccessibleName('Location');
    expect(screen.getAllByRole('tablist', { name: 'Status' })).toHaveLength(1);
  });
});

describe('the collapse motion', () => {
  it('shows the rail on the click, and the panel on the dock, with no wait first', async () => {
    renderGameViewer(harborWorld());
    fireEvent.click(await strip('left', 'Collapse Panel'));
    expect(rail('Story')).not.toBeNull();
    fireEvent.click(await strip('left', 'Dock Panel'));
    expect(rail('Story')).toBeNull();
    expect(screen.getByRole('tablist', { name: 'Story' })).toBeInTheDocument();
  });
});

describe('Story Width', () => {
  const options = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'More narration options' }));
    return screen.findByRole('radiogroup', { name: 'Story Width' });
  };
  const checked = async () => within(await options()).getByRole('radio', { checked: true });

  it('starts at Reading Width, and Full Width stays picked on the device', async () => {
    const view = renderGameViewer(harborWorld());
    const group = await options();
    expect(within(group).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Reading Width', 'Full Height', 'Full Width']);
    expect(within(group).getByRole('radio', { checked: true })).toHaveAccessibleName('Reading Width');
    fireEvent.click(within(group).getByRole('radio', { name: 'Full Width' }));
    expect(within(group).getByRole('radio', { checked: true })).toHaveAccessibleName('Full Width');
    view.unmount();

    renderGameViewer(harborWorld());
    expect(await checked()).toHaveAccessibleName('Full Width');
  });

  it('is not offered on mobile', async () => {
    device.mobile = true;
    renderGameViewer(harborWorld());
    fireEvent.click(await screen.findByRole('button', { name: 'More narration options' }));
    await screen.findByRole('button', { name: 'Export Story' });
    expect(screen.queryByRole('radiogroup', { name: 'Story Width' })).toBeNull();
  });
});

describe('the Entity View model', () => {
  it('loads once through collapse, the drawer opening and closing, and docking', async () => {
    resetVrmViewerStub();
    // The player's own Avatar, set as the device default, is what the Entity View shows.
    const added = await ModelStorageService.addModel(new File([makeVrm1({ name: 'Mine' })], 'mine.vrm', { type: 'model/vrm' }));
    setUserDefaultAvatar(added.id);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:mine', revokeObjectURL: () => undefined }));
    const user = userEvent.setup();
    renderGameViewer(seedWorldData(sugarscape as unknown as Record<string, unknown>, DEFAULT_WORLDS.find(({ id }) => id === 'sugarscape')!));
    const readme = await screen.findByRole('dialog', { name: 'Readme' });
    fireEvent.click(within(readme).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Readme' })).toBeNull());
    // A loader holds until the Avatar resolves, so the viewer mounts once, on its file.
    await waitFor(() => expect(lastVrmViewerProps()?.modelUrl).toBe('blob:mine'));
    await waitFor(() => expect(vrmViewerMounts.count).toBe(1));
    const loaded = vrmViewerMounts.count;

    await user.click(await strip('left', 'Collapse Panel')); await settleSides();
    await user.click(within(rail('Story')!).getByRole('button', { name: 'Notes' }));
    expect(openDrawer()).toHaveAccessibleName('Notes');
    // A second click closes it. Escape would go first to the opening's Modifier callout while it shows.
    await user.click(within(rail('Story')!).getByRole('button', { name: 'Notes' }));
    expect(openDrawer()).toBeNull();
    await user.click(within(rail('Story')!).getByRole('button', { name: 'Memory' }));
    await user.click(await strip('left', 'Dock Panel')); await settleSides();

    expect(screen.getByTestId('vrm-viewer')).toBeVisible();
    expect(vrmViewerMounts.count).toBe(loaded);
  });
});

describe('a surface request into a side', () => {
  const enter = async () => {
    const requester = createSurfaceRequester();
    renderGameViewer(harborWorld({ stats: [vigor] }), { children: <requester.Requester /> });
    await screen.findByRole('button', { name: 'Hide UI' });
    return requester;
  };
  const collapse = async (side: 'left' | 'right') => { fireEvent.click(await strip(side, 'Collapse Panel')); await settleSides(); };

  it('opens the left drawer on the requested tab when the left side is collapsed', async () => {
    const requester = await enter();
    await collapse('left');
    requester.send('gameViewer.memory');
    expect(await screen.findByRole('region', { name: 'Memory' })).toBeInTheDocument();
    expect(selectedTab('Story')).toHaveAccessibleName(/^Memory/);
  });

  it('opens the right drawer on the requested tab when the right side is collapsed', async () => {
    const requester = await enter();
    await collapse('right');
    requester.send('gameViewer.traits');
    expect(await screen.findByRole('region', { name: 'Traits' })).toBeInTheDocument();
    expect(selectedTab('Status')).toHaveAccessibleName('Traits');
  });

  it('opens the drawer again for a repeat request after it was closed', async () => {
    const user = userEvent.setup();
    const requester = await enter();
    await collapse('left');
    requester.send('gameViewer.memory');
    await screen.findByRole('region', { name: 'Memory' });
    await user.keyboard('{Escape}');
    expect(openDrawer()).toBeNull();

    requester.send('gameViewer.memory');
    expect(await screen.findByRole('region', { name: 'Memory' })).toBeInTheDocument();
    expect(selectedTab('Story')).toHaveAccessibleName(/^Memory/);
  });

  it('selects the tab in a docked panel, left or right, and opens no drawer', async () => {
    const requester = await enter();
    await screen.findByRole('tablist', { name: 'Status' });
    requester.send('gameViewer.traits');
    await waitFor(() => expect(selectedTab('Status')).toHaveAccessibleName('Traits'));
    requester.send('gameViewer.memory');
    await waitFor(() => expect(selectedTab('Story')).toHaveAccessibleName(/^Memory/));
    expect(rail('Story')).toBeNull();
    expect(rail('Status')).toBeNull();
  });

  it('selects a docked left tab without opening the collapsed right side', async () => {
    const requester = await enter();
    await collapse('right');
    requester.send('gameViewer.notes');
    await waitFor(() => expect(selectedTab('Story')).toHaveAccessibleName('Notes'));
    expect(rail('Status')).not.toBeNull();
    expect(screen.queryByRole('tablist', { name: 'Status' })).toBeNull();
  });
});
