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
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  })));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The operating system's reduced-motion preference, as `matchMedia` reports it. */
function reduceMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: on && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

async function menuOnDecember18() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 18, 12));
  renderMainMenu();
  await screen.findByRole('button', { name: 'Settings' });
}

const layer = (name: 'back' | 'front') => document.querySelector(`[data-season-layer="${name}"]`);
const bulbs = () => [...document.querySelectorAll<HTMLElement>('[data-season-bulb]')];

describe('the lights of the Christmas scene', () => {
  it('shows the feature tree and its star behind the menu, and the garland in front', async () => {
    await menuOnDecember18();
    expect(layer('back')?.querySelector('[data-season-feature-tree] [data-season-star]')).not.toBeNull();
    expect(layer('front')?.querySelector('[data-season-garland] [data-season-bulb]')).not.toBeNull();
  });

  it('twinkles every bulb and the star with motion', async () => {
    reduceMotion(false);
    await menuOnDecember18();
    expect(bulbs().length).toBeGreaterThan(10);
    for (const bulb of bulbs()) expect(getComputedStyle(bulb).animationName).toBe('season-twinkle');
  });

  it('holds every bulb and the star still with reduced motion', async () => {
    reduceMotion(true);
    await menuOnDecember18();
    expect(bulbs().length).toBeGreaterThan(10);
    for (const bulb of bulbs()) expect(getComputedStyle(bulb).animationName).toBe('none');
  });
});
