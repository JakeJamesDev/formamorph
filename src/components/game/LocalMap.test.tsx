import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CANVAS_NODE_HEIGHT, CANVAS_NODE_WIDTH } from '@/lib/locationCanvas';
import { frameLocalMap, localMapMinZoom } from '@/lib/localMapFrame';
import { LocalMap, type LocalMapProps } from './LocalMap';
import type { Connection, GameLocation } from '@/types';

/**
 * The Local Map as a player or a screen reader meets it. jsdom measures nothing, so the page gets a size and
 * a ResizeObserver that reports every element it is asked to watch.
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
      return `translate(${v.x}px,${v.y}px) scale(${v.zoom})`;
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
