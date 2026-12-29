import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CANVAS_NODE_HEIGHT, CANVAS_NODE_WIDTH } from '@/lib/locationCanvas';
import { frameLocalMap, localMapMinZoom } from '@/lib/localMapFrame';
import { LocalMap, type LocalMapProps } from './LocalMap';
import type { Connection, GameLocation } from '@/types';
import { cssValue } from '@/test/cssValue';

/**
 * The Local Map as a player or a screen reader meets it. jsdom measures nothing, so the page gets a size and
 * a ResizeObserver that reports every element it is asked to watch.
 */

const VIEW = { width: 400, height: 200 };

/** Tells every live observer that the page has a new size. */
let resizeAll: (() => void)[] = [];

class MeasuringObserver {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const entry = { target, contentRect: { ...VIEW, x: 0, y: 0, top: 0, left: 0, right: VIEW.width, bottom: VIEW.height } };
    const tell = () => this.callback([entry as ResizeObserverEntry], this as never);
    resizeAll.push(tell);
    queueMicrotask(tell);
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  resizeAll = [];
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
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const dock: GameLocation = { id: 'dock', name: 'Dock', canvasPosition: { x: 0, y: 0 } };
const market: GameLocation = { id: 'market', name: 'Market', canvasPosition: { x: 220, y: 0 } };
const vault: GameLocation = { id: 'vault', name: 'Vault', canvasPosition: { x: 0, y: 100 } };
const locations = [dock, market, vault];
const connections: Connection[] = [
  { id: 'c1', a: 'dock', b: 'market', aToB: {}, bToA: {} },
  { id: 'c2', a: 'dock', b: 'vault', aToB: {}, bToA: {} },
];

const show = (props: Partial<LocalMapProps> = {}) => render(
  <TooltipProvider>
    <LocalMap
      locations={locations}
      connections={connections}
      currentLocationId="dock"
      anchorId="dock"
      {...props}
    />
  </TooltipProvider>,
);

describe('LocalMap', () => {
  it('names every location, with the player\'s place announced as current', async () => {
    show();
    const here = await screen.findByRole('img', { name: 'Dock' });
    expect(here).toHaveAttribute('aria-current', 'location');
    expect(screen.getByRole('img', { name: 'Market' })).not.toHaveAttribute('aria-current');
    expect(screen.queryAllByRole('img', { name: /^Edge from/ })).toHaveLength(0); // the arrows stay out of a screen reader's list
    expect(document.querySelectorAll('.react-flow__edge').length).toBeGreaterThan(0);
  });

  it('gives a locked location its lock line in its name, and no control to click', async () => {
    show({ lockLineOf: (id) => (id === 'vault' ? { line: 'Needs the brass key' } : null) });
    expect(await screen.findByRole('img', { name: 'Vault, Needs the brass key' })).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('turns each box into a button that reports its place, and marks a locked one unavailable', async () => {
    const onSelect = vi.fn();
    show({ onSelect, lockLineOf: (id) => (id === 'vault' ? { line: 'Needs the brass key' } : null) });
    fireEvent.click(await screen.findByRole('button', { name: 'Market' }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('market');
    expect(screen.getByRole('button', { name: 'Dock' })).toHaveAttribute('aria-current', 'location');
    expect(screen.getByRole('button', { name: 'Vault, Needs the brass key' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('img', { name: 'Dock' })).toBeNull();
  });

  describe('every mouse button', () => {
    const transform = () => document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform ?? '';
    const send = (target: Element | Window, type: string, at: { button?: number; buttons: number; x: number; y: number }) => {
      fireEvent(target, new PointerEvent(type, {
        bubbles: true, pointerId: 1, pointerType: 'mouse', button: at.button ?? 0, buttons: at.buttons, clientX: at.x, clientY: at.y,
      }));
    };

    it.each([['middle', 1, 4], ['right', 2, 2]])('pans with the %s button and a press on a box never travels', async (_name, button, buttons) => {
      const onSelect = vi.fn();
      show({ onSelect });
      const box = await screen.findByRole('button', { name: 'Market' });
      await waitFor(() => expect(transform()).not.toBe(''));
      const before = transform();
      send(box, 'pointerdown', { button, buttons, x: 100, y: 100 });
      send(window, 'pointermove', { buttons, x: 130, y: 110 });
      expect(transform()).not.toBe(before);
      send(window, 'pointerup', { button, buttons: 0, x: 130, y: 110 });
      // A click event that reports a button other than the left one, as a script or an odd device may send.
      fireEvent.click(box, { button, detail: 1, clientX: 130, clientY: 110 });
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('measures a pan from the view the new size frames after a resize', async () => {
      const onPannedChange = vi.fn();
      show({ onSelect: vi.fn(), onPannedChange });
      const box = await screen.findByRole('button', { name: 'Market' });
      const home = (view: { width: number; height: number }) =>
        frameLocalMap({ placeId: 'dock', locations, connections, view, minZoom: localMapMinZoom(false) })!;
      await waitFor(() => expect(transform()).toContain(`translate(${home(VIEW).x}px`));
      send(box, 'pointerdown', { buttons: 1, x: 100, y: 100 });
      send(window, 'pointermove', { buttons: 1, x: 130, y: 100 });
      send(window, 'pointerup', { buttons: 0, x: 130, y: 100 });
      expect(onPannedChange).toHaveBeenLastCalledWith(true);

      const wide = { width: VIEW.width + 200, height: VIEW.height };
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(wide.width);
      act(() => resizeAll.forEach((tell) => tell()));
      expect(onPannedChange).toHaveBeenLastCalledWith(true);

      // Dragged onto the wide view's own frame, the map is home again.
      const back = home(wide).x - (home(VIEW).x + 30);
      send(box, 'pointerdown', { buttons: 1, x: 100, y: 100 });
      send(window, 'pointermove', { buttons: 1, x: 100 + back, y: 100 });
      expect(onPannedChange).toHaveBeenLastCalledWith(false);
    });

    it('opens no context menu, and cancels the press of a button that is not the left one', async () => {
      show({ onSelect: vi.fn() });
      const box = await screen.findByRole('button', { name: 'Market' });
      expect(fireEvent.contextMenu(box)).toBe(false);
      // d3-zoom reads the event's window, which jsdom's constructor will not take as an init member.
      const press = (button: number) => {
        const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button });
        Object.defineProperty(event, 'view', { value: document.defaultView });
        return fireEvent(box, event);
      };
      expect(press(1)).toBe(false);
      expect(press(2)).toBe(false);
    });

    it('keeps a drag with two buttons going until both are up', async () => {
      show({ onSelect: vi.fn() });
      const box = await screen.findByRole('button', { name: 'Market' });
      await waitFor(() => expect(transform()).not.toBe(''));
      // A browser reports a second button as a move with a changed `buttons`, and one release at the end.
      send(box, 'pointerdown', { button: 2, buttons: 2, x: 100, y: 100 });
      send(window, 'pointermove', { buttons: 2, x: 120, y: 100 });
      send(window, 'pointermove', { buttons: 3, x: 130, y: 100 });
      send(window, 'pointermove', { buttons: 1, x: 140, y: 100 });
      const mid = transform();
      send(window, 'pointermove', { buttons: 1, x: 150, y: 100 });
      expect(transform()).not.toBe(mid);
      send(window, 'pointerup', { button: 0, buttons: 0, x: 150, y: 100 });
      const end = transform();
      send(window, 'pointermove', { buttons: 0, x: 190, y: 100 });
      expect(transform()).toBe(end);
    });

    it('sends a left click that closes a two-button press nowhere, even with no movement', async () => {
      const onSelect = vi.fn();
      show({ onSelect });
      const box = await screen.findByRole('button', { name: 'Market' });
      send(box, 'pointerdown', { button: 2, buttons: 2, x: 100, y: 100 });
      send(window, 'pointermove', { buttons: 3, x: 100, y: 100 });
      send(window, 'pointerup', { button: 0, buttons: 0, x: 100, y: 100 });
      fireEvent.click(box, { button: 0, detail: 1, clientX: 100, clientY: 100 });
      expect(onSelect).not.toHaveBeenCalled();
      // A plain left press and click on the same box still travels.
      send(box, 'pointerdown', { button: 0, buttons: 1, x: 100, y: 100 });
      send(window, 'pointerup', { button: 0, buttons: 0, x: 100, y: 100 });
      fireEvent.click(box, { button: 0, detail: 1, clientX: 100, clientY: 100 });
      expect(onSelect).toHaveBeenCalledExactlyOnceWith('market');
    });

    it('travels on a left click only: a stationary click that reports another button goes nowhere', async () => {
      const onSelect = vi.fn();
      show({ onSelect });
      const box = await screen.findByRole('button', { name: 'Market' });
      for (const button of [1, 2]) {
        send(box, 'pointerdown', { button, buttons: 1 << button, x: 100, y: 100 });
        send(window, 'pointerup', { button, buttons: 0, x: 100, y: 100 });
        fireEvent.click(box, { button, detail: 1, clientX: 100, clientY: 100 });
      }
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('blocks the one context menu that follows a right drag, wherever it opens, and no later one', async () => {
      show({ onSelect: vi.fn() });
      const box = await screen.findByRole('button', { name: 'Market' });
      await waitFor(() => expect(transform()).not.toBe(''));
      send(box, 'pointerdown', { button: 2, buttons: 2, x: 100, y: 100 });
      send(window, 'pointermove', { buttons: 2, x: 180, y: 100 });
      send(window, 'pointerup', { button: 2, buttons: 0, x: 180, y: 100 });
      expect(fireEvent.contextMenu(document.body)).toBe(false);
      expect(fireEvent.contextMenu(document.body)).toBe(true);
    });

    it('lets a right click outside the map open its menu after a right press that never became a drag', async () => {
      show({ onSelect: vi.fn() });
      const box = await screen.findByRole('button', { name: 'Market' });
      send(box, 'pointerdown', { button: 2, buttons: 2, x: 100, y: 100 });
      send(window, 'pointerup', { button: 2, buttons: 0, x: 100, y: 100 });
      expect(fireEvent.contextMenu(document.body)).toBe(true);
    });

    it('clears the block at the next press, so a menu after a drag released off the page opens', async () => {
      show({ onSelect: vi.fn() });
      const box = await screen.findByRole('button', { name: 'Market' });
      await waitFor(() => expect(transform()).not.toBe(''));
      send(box, 'pointerdown', { button: 2, buttons: 2, x: 100, y: 100 });
      send(window, 'pointermove', { buttons: 2, x: 180, y: 100 });
      send(window, 'pointerup', { button: 2, buttons: 0, x: 180, y: 100 });
      send(document.body, 'pointerdown', { button: 2, buttons: 2, x: 400, y: 400 });
      expect(fireEvent.contextMenu(document.body)).toBe(true);
    });

    it.each([
      ['back', 3, 8, 'mouse'],
      ['forward', 4, 16, 'mouse'],
      ['pen barrel', 2, 2, 'pen'],
      ['pen eraser', 5, 32, 'pen'],
    ])('starts no pan from the %s button', async (_name, button, buttons, pointerType) => {
      show({ onSelect: vi.fn() });
      const box = await screen.findByRole('button', { name: 'Market' });
      await waitFor(() => expect(transform()).not.toBe(''));
      const before = transform();
      fireEvent(box, new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 1, pointerType, button, buttons, clientX: 100, clientY: 100,
      }));
      send(window, 'pointermove', { buttons, x: 160, y: 100 });
      expect(transform()).toBe(before);
    });

    it('ends a drag whose release happened outside the page, on the next move with no button down', async () => {
      show({ onSelect: vi.fn() });
      const box = await screen.findByRole('button', { name: 'Market' });
      await waitFor(() => expect(transform()).not.toBe(''));
      send(box, 'pointerdown', { button: 2, buttons: 2, x: 100, y: 100 });
      send(window, 'pointermove', { buttons: 2, x: 120, y: 100 });
      const held = transform();
      send(window, 'pointermove', { buttons: 0, x: 190, y: 100 });
      expect(transform()).toBe(held);
    });
  });

  it('shows the full Map\'s entity badge where entities stand', async () => {
    show({ entitiesAt: { market: { named: ['Mira'], unknown: 0 } } });
    await screen.findByRole('img', { name: 'Market' });
    expect(document.querySelector('[data-part="named"]')).toHaveTextContent('1');
  });

  it('draws nothing for a world of one location', () => {
    show({ locations: [dock], connections: [] });
    expect(document.querySelector('[data-local-map]')).toBeNull();
  });

  it('dims the map on a past turn', async () => {
    show({ dimmed: true });
    await screen.findByRole('img', { name: 'Dock' });
    expect(document.querySelector('[data-local-map]')).toHaveClass('opacity-60');
  });

  it('frames the anchor, and moves the camera at once for a new place under reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'), media: query, addEventListener: () => {}, removeEventListener: () => {},
    }));
    const view = show();
    const transform = () => document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform ?? '';
    const expected = (id: string) => {
      const v = frameLocalMap({ placeId: id, locations, connections, view: VIEW, minZoom: localMapMinZoom(false) })!;
      return cssValue('transform', `translate(${v.x}px,${v.y}px) scale(${v.zoom})`);
    };
    await waitFor(() => expect(transform()).toBe(expected('dock')));
    view.rerender(
      <TooltipProvider>
        <LocalMap locations={locations} connections={connections} currentLocationId="market" anchorId="market" />
      </TooltipProvider>,
    );
    await waitFor(() => expect(transform()).toBe(expected('market')));
  });
});
