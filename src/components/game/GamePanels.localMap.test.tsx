import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { CANVAS_NODE_HEIGHT, CANVAS_NODE_WIDTH } from '@/lib/locationCanvas';
import { renderRightPanel, worldFixture, type PanelHarness } from '@/test/gamePanels';
import type { Connection, GameLocation } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

/**
 * Travel from the Local Map and its list, over the real providers. `onTravel` stands for the listed travel
 * action: it moves the player, as the Action List Runner does.
 */

const VIEW = { width: 400, height: 200 };
class MeasuringObserver {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const entry = { target, contentRect: { ...VIEW, x: 0, y: 0, top: 0, left: 0, right: VIEW.width, bottom: VIEW.height } };
    queueMicrotask(() => this.callback([entry as ResizeObserverEntry], this as never));
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', MeasuringObserver);
  vi.stubGlobal('DOMMatrixReadOnly', class {
    m22 = 1;
    constructor(public transform?: string) {}
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(VIEW.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW.height);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('react-flow__node') ? parseFloat(this.style.width) || CANVAS_NODE_WIDTH : VIEW.width;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('react-flow__node') ? parseFloat(this.style.height) || CANVAS_NODE_HEIGHT : VIEW.height;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const dock: GameLocation = { id: 'dock', name: 'Dock', isStarting: true, canvasPosition: { x: 0, y: 0 } };
const market: GameLocation = { id: 'market', name: 'Market', canvasPosition: { x: 220, y: 0 } };
const vault: GameLocation = {
  id: 'vault', name: 'Vault', canvasPosition: { x: 0, y: 100 }, lockedText: 'Needs the brass key',
  unlockedWhen: [{ all: [{ kind: 'option', id: 'gate' }] }],
};
const connections: Connection[] = [
  { id: 'c1', a: 'dock', b: 'market', aToB: {}, bToA: {} },
  { id: 'c2', a: 'dock', b: 'vault', aToB: {}, bToA: {} },
  { id: 'c3', a: 'market', b: 'dock', aToB: {}, bToA: {} },
];

interface Staged {
  view: PanelHarness<never>;
  travels: string[];
}

const stage = (options: { busy?: boolean; page?: number; refuse?: boolean } = {}): Staged => {
  const travels: string[] = [];
  let staged: Staged | null = null;
  const view = renderRightPanel(
    {
      actionsBusy: options.busy,
      onTravel: (to: GameLocation) => {
        travels.push(to.id);
        if (options.refuse) return 'refused' as const;
        act(() => staged!.view.gameplay().setCurrentLocation(to));
        return 'landed' as const;
      },
    },
    {
      world: worldFixture({ locations: [dock, market, vault], connections }),
      turns: options.page ? [{ narration: 'One.', locationId: 'dock' }, { narration: 'Two.', locationId: 'market' }] : undefined,
      page: options.page,
      seed: (gameplay) => {
        gameplay.setCurrentLocation(options.page ? market : dock);
        gameplay.setActiveTab('location');
      },
    },
  ) as unknown as PanelHarness<never>;
  staged = { view, travels };
  return staged;
};

const map = async () => within(await waitFor(() => {
  const el = document.querySelector<HTMLElement>('[data-local-map]');
  if (!el) throw new Error('no map yet');
  return el;
}));
const mapBox = async (name: string) => (await map()).findByRole('button', { name: new RegExp(`^${name}`) });
const listRow = (name: string) => screen.getAllByRole('listitem').find((li) => li.textContent?.includes(name))!.querySelector('button')!;

describe('travel from the Local Map and its list', () => {
  it('travels once from a map click and sends a second click at the same place nowhere', async () => {
    const t = stage();
    fireEvent.click(await mapBox('Market'));
    expect(t.travels).toEqual(['market']);
    // The camera holds, so the same box is still under the pointer; it is the player's place now.
    fireEvent.click(await mapBox('Market'));
    expect(t.travels).toEqual(['market']);
  });

  it('marks the new place as the player\'s on the map and on its row, and keeps the rows', async () => {
    const t = stage();
    const rowsBefore = screen.getAllByRole('listitem').map((li) => li.textContent);
    fireEvent.click(await mapBox('Market'));
    expect(t.travels).toEqual(['market']);
    expect(await mapBox('Market')).toHaveAttribute('aria-current', 'location');
    expect(listRow('Market')).toHaveAttribute('aria-current', 'location');
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(rowsBefore);
  });

  it('travels from a list row, and a second click on it does nothing', async () => {
    const t = stage();
    await mapBox('Market');
    fireEvent.click(listRow('Market'));
    fireEvent.click(listRow('Market'));
    expect(t.travels).toEqual(['market']);
  });

  it('keeps the rows after a list click, marks the new place on the map, and enables Recenter until it brings the list along', async () => {
    const t = stage();
    const recenter = screen.getByRole('button', { name: 'Recenter Map' });
    const rowsBefore = screen.getAllByRole('listitem').map((li) => li.textContent);
    await mapBox('Market');
    fireEvent.click(listRow('Market'));
    expect(t.travels).toEqual(['market']);
    expect(await mapBox('Market')).toHaveAttribute('aria-current', 'location');
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(rowsBefore);
    // The map shows the player's place already, but the list does not.
    expect(recenter).toBeEnabled();
    fireEvent.click(recenter);
    await waitFor(() => expect(recenter).toBeDisabled());
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).not.toEqual(rowsBefore);
  });

  it('does nothing on the player\'s own place', async () => {
    const t = stage();
    fireEvent.click(await mapBox('Dock'));
    expect(t.travels).toEqual([]);
  });

  it('does nothing on a locked location, and shows its lock and line on the row', async () => {
    const t = stage();
    fireEvent.click(await mapBox('Vault'));
    expect(t.travels).toEqual([]);
    expect(listRow('Vault')).toHaveTextContent('Needs the brass key');
    fireEvent.click(listRow('Vault'));
    expect(t.travels).toEqual([]);
  });

  it('does nothing while a turn runs', async () => {
    const t = stage({ busy: true });
    fireEvent.click(await mapBox('Market'));
    expect(t.travels).toEqual([]);
  });

  it('does nothing on a past turn, where the boxes are pictures and the rows are disabled', async () => {
    const t = stage({ page: 1 });
    expect(await (await map()).findByRole('img', { name: 'Market' })).toBeInTheDocument();
    expect((await map()).queryAllByRole('button')).toHaveLength(0);
    expect(listRow('Market')).toBeDisabled();
    expect(t.travels).toEqual([]);
  });
});

describe('a refused travel', () => {
  it('starts no hold: a later move to that place by another cause is followed', async () => {
    const t = stage({ refuse: true });
    const recenter = screen.getByRole('button', { name: 'Recenter Map' });
    fireEvent.click(await mapBox('Market'));
    expect(t.travels).toEqual(['market']);
    // The dialog or a script then moves the player there.
    act(() => t.view.gameplay().setCurrentLocation(market));
    await waitFor(() => expect(recenter).toBeDisabled());
  });
});

describe('a moving camera', () => {
  it('takes no click while it glides to the player\'s place, then takes one', async () => {
    const t = stage();
    fireEvent.click(await mapBox('Market'));
    fireEvent.click(screen.getByRole('button', { name: 'Recenter Map' }));
    // The rows now read the Market's Connections: the Dock is a row, a place the player may travel to.
    fireEvent.click(listRow('Dock'));
    expect(t.travels).toEqual(['market']);
    await new Promise((resolve) => setTimeout(resolve, 400));
    fireEvent.click(listRow('Dock'));
    expect(t.travels).toEqual(['market', 'dock']);
  });
});

describe('Recenter', () => {
  it('is disabled while the camera frames the player\'s place, and moves the camera back after a held travel', async () => {
    const t = stage();
    const recenter = screen.getByRole('button', { name: 'Recenter Map' });
    expect(recenter).toBeDisabled();
    fireEvent.click(await mapBox('Market'));
    expect(recenter).toBeEnabled();
    fireEvent.click(recenter);
    await waitFor(() => expect(recenter).toBeDisabled());
    expect(t.travels).toEqual(['market']);
  });
});
