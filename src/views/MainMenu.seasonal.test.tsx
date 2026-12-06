import { screen, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMainMenu } from '@/test/mainMenu';
import { DEFAULT_WORLDS, tombstoneDefaultWorld } from '@/lib/defaultWorlds';
import { acceptAgeGate } from '@/lib/ageGate';
vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn() },
  ToastContainer: () => null,
}));
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});
vi.mock('@/services/ModelStorageService', () => ({
  default: {
    initialize: vi.fn(async () => {}),
    seedBundledAvatars: vi.fn(async () => {}),
    getModelMetadata: vi.fn(async () => []),
    ensureThumbnail: vi.fn(async () => null),
    getModelData: vi.fn(async () => null),
    bundledAvatarHashes: vi.fn(async () => []),
  },
}));

beforeEach(() => {
  localStorage.clear();
  DEFAULT_WORLDS.forEach(({ id }) => tombstoneDefaultWorld(id));
  acceptAgeGate();
  // jsdom has no canvas; the snow skips drawing without a context.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  })));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Render the menu on a local calendar day. Only `Date` is faked; timers run as usual. */
async function menuOn(month: number, day: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, month - 1, day, 12));
  renderMainMenu();
  return screen.findByRole('button', { name: 'Settings' });
}

const layers = () => document.querySelectorAll<HTMLElement>('[data-season-layer]');

/** Where the control sits in the menu's tree: each ancestor's index among its siblings. */
function treePlace(el: Element): number[] {
  const place: number[] = [];
  for (let node: Element | null = el; node?.parentElement; node = node.parentElement) {
    place.unshift([...node.parentElement.children].indexOf(node));
  }
  return place;
}

describe('the seasonal overlay on the main menu', () => {
  it('shows both layers on a December day, and neither takes a pointer or a place in the layout', async () => {
    await menuOn(12, 18);
    const [back, front] = layers();
    expect([back?.dataset.seasonLayer, front?.dataset.seasonLayer]).toEqual(['back', 'front']);
    for (const layer of [back, front]) {
      const style = getComputedStyle(layer);
      expect(style.pointerEvents).toBe('none');
      expect(style.position).toBe('fixed');
    }
    expect(back.querySelector('[data-season-treeline]')).not.toBeNull();
  });

  it('is absent on a day outside December', async () => {
    await menuOn(11, 30);
    expect(layers()).toHaveLength(0);
  });

  it('is absent on a December day when the setting is off', async () => {
    localStorage.setItem('FORMAMORPH_seasonalScenes', 'false');
    await menuOn(12, 18);
    expect(layers()).toHaveLength(0);
  });

  it('sits outside the menu, so a control keeps its place inside it', async () => {
    const inMenu = (el: Element) => treePlace(el).slice(treePlace(el.closest('[data-main-menu]') as Element).length);
    const withOverlay = inMenu(await menuOn(12, 18));
    for (const layer of layers()) expect(layer.closest('[data-main-menu]')).toBeNull();
    cleanup();
    const without = inMenu(await menuOn(1, 1));
    expect(withOverlay).toEqual(without);
  });
});
