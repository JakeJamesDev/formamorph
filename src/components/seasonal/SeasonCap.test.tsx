import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { EventBanner } from '@/components/events/EventBanner';
import { useEventBanners } from '@/components/events/useEventBanners';
import { LibraryTileGrid } from '@/components/library/LibraryTileGrid';
import { emptyTabOrganization, saveSeenTiles, saveTabOrganization } from '@/lib/libraryOrganization';
import { useLibraryTiles } from '@/lib/useLibraryTiles';
import { serverEvent } from '@/test/serverEvents';
import { SeasonCap, SeasonCapsProvider } from './SeasonCap';
import { SEASON_CAP_ATTR, SETTLE_MS, resetSettleClock } from './snowDepth';

const items = ['a', 'b', 'c'].map((id) => ({ id, name: `World ${id}` }));

function Menu({ capped }: { capped: boolean }) {
  const tiles = useLibraryTiles('worlds', items.map((item) => item.id), true);
  const banners = useEventBanners([serverEvent()]);
  return (
    <TooltipProvider>
      <EventBanner banners={banners} seasonCap={capped} />
      <LibraryTileGrid
        seasonCaps={capped}
        items={items} idOf={(item) => item.id} nameOf={(item) => item.name} tiles={tiles}
        layout="grid" aspect="landscape" minMediumWidth={200} detailedColumnsClass="grid-cols-1"
        thumbnailOf={(item) => `/art/${item.id}.webp`} renderCard={(item) => <button>{item.name}</button>}
      />
    </TooltipProvider>
  );
}

const marked = () => [...document.querySelectorAll(`[${SEASON_CAP_ATTR}]`)];
const capsIn = (surface: Element) => surface.querySelectorAll(':scope > [data-season-cap-snow]').length;
const allCaps = () => document.querySelectorAll('[data-season-cap-snow]').length;
/** The cap's height in px: its thickness plus a fixed base. */
const capHeight = () => parseFloat((document.querySelector('[data-season-cap-snow]') as SVGElement).style.height);

beforeEach(() => {
  localStorage.clear();
  saveTabOrganization('worlds', emptyTabOrganization());
  saveSeenTiles('worlds', items.map((item) => item.id));
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly report: ResizeObserverCallback) {}
    observe() { this.report([{ contentRect: { width: 300 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
    unobserve() {}
    disconnect() {}
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the snow caps', () => {
  it('give each marked surface exactly one cap, and the scroll list its room', () => {
    render(<SeasonCapsProvider depth={0.6} motion={false}><Menu capped /></SeasonCapsProvider>);
    // Three tiles and the banner.
    expect(marked()).toHaveLength(4);
    for (const surface of marked()) expect(capsIn(surface)).toBe(1);
    expect(allCaps()).toBe(4);
    expect(document.querySelector('[data-season-cap-room]')).not.toBeNull();
  });

  it('leave unmarked surfaces bare, and the scroll list as it is', () => {
    render(<SeasonCapsProvider depth={0.6} motion={false}><Menu capped={false} /></SeasonCapsProvider>);
    expect(document.querySelectorAll('[data-tile-id]')).toHaveLength(3);
    expect(marked()).toHaveLength(0);
    expect(allCaps()).toBe(0);
    expect(document.querySelector('[data-season-cap-room]')).toBeNull();
  });

  it('mark nothing outside a season', () => {
    render(<SeasonCapsProvider depth={null} motion={false}><Menu capped /></SeasonCapsProvider>);
    expect(marked()).toHaveLength(0);
    expect(allCaps()).toBe(0);
    expect(document.querySelector('[data-season-cap-room]')).toBeNull();
  });

  it('draw a snow shape whose bumps belong to the surface', () => {
    const shape = (seedKey: string) => {
      const { unmount } = render(<SeasonCapsProvider depth={1} motion={false}><SeasonCap seedKey={seedKey} /></SeasonCapsProvider>);
      const d = document.querySelector('[data-season-cap-snow] path')?.getAttribute('d');
      unmount();
      return d;
    };
    const first = shape('world-a');
    // A closed, curved shape, not a bar.
    expect(first).toMatch(/^M.*Q.*Z$/);
    expect(shape('world-a')).toBe(first);
    expect(shape('world-b')).not.toBe(first);
  });

  it('grow thicker with depth', () => {
    const { unmount } = render(<SeasonCapsProvider depth={0.2} motion={false}><SeasonCap seedKey="x" /></SeasonCapsProvider>);
    const shallow = capHeight();
    unmount();
    render(<SeasonCapsProvider depth={1} motion={false}><SeasonCap seedKey="x" /></SeasonCapsProvider>);
    expect(capHeight()).toBeGreaterThan(shallow);
  });

  it('settle from thinner to full with motion, and stop ticking once full', () => {
    resetSettleClock();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    render(<SeasonCapsProvider depth={1} motion><SeasonCap seedKey="x" /></SeasonCapsProvider>);
    const start = capHeight();
    expect(vi.getTimerCount()).toBe(1);
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 1000); });
    expect(capHeight()).toBeGreaterThan(start);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('show the full depth at once in the still scene, with no timer', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    render(<SeasonCapsProvider depth={1} motion={false}><SeasonCap seedKey="x" /></SeasonCapsProvider>);
    // 2 + 8 · 1 px thick, plus the 4 px base.
    expect(capHeight()).toBe(14);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('leave no settle timer behind when they unmount mid-settle', () => {
    resetSettleClock();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    const { unmount } = render(<SeasonCapsProvider depth={1} motion><SeasonCap seedKey="x" /></SeasonCapsProvider>);
    act(() => { vi.advanceTimersByTime(SETTLE_MS / 2); });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
