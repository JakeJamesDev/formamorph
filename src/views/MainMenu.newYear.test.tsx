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

/** The operating system's reduced-motion preference, as `matchMedia` reports it. */
function reduceMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: on && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** Render the menu at noon of a local calendar day. Only `Date` is faked. */
async function menuOn(year: number, month: number, day: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(year, month - 1, day, 12));
  renderMainMenu();
  await screen.findByRole('button', { name: 'Settings' });
}

const layer = (name: 'back' | 'front') => document.querySelector<HTMLElement>(`[data-season-layer="${name}"]`);
const sign = () => layer('back')?.querySelector('[data-season-year-sign]');
const signBulbs = () => [...(sign()?.querySelectorAll<HTMLElement>('[data-season-bulb]') ?? [])];
const christmasParts = () => document.querySelectorAll('[data-season-feature-tree], [data-season-garland], [data-season-present]');

describe('the New Year scene on the main menu', () => {
  it('shows the old year on December 31, on the winter base, with no Christmas lights or presents', async () => {
    await menuOn(2026, 12, 31);
    expect(layer('back')?.dataset.season).toBe('newYear');
    expect(sign()?.getAttribute('data-season-year-sign')).toBe('2026');
    expect(layer('back')?.querySelector('[data-season-treeline]')).not.toBeNull();
    expect(layer('back')?.querySelector('[data-season-drifts]')).not.toBeNull();
    expect(christmasParts()).toHaveLength(0);
  });

  it('shows the new year on January 1', async () => {
    await menuOn(2027, 1, 1);
    expect(sign()?.getAttribute('data-season-year-sign')).toBe('2027');
    expect(christmasParts()).toHaveLength(0);
  });

  it('keeps both layers out of the pointer', async () => {
    await menuOn(2026, 12, 31);
    for (const name of ['back', 'front'] as const) expect(getComputedStyle(layer(name) as HTMLElement).pointerEvents).toBe('none');
  });

  it('renders nothing when the setting is off', async () => {
    localStorage.setItem('FORMAMORPH_seasonalScenes', 'false');
    await menuOn(2026, 12, 31);
    expect(document.querySelectorAll('[data-season-layer]')).toHaveLength(0);
  });

  it('twinkles the sign bulbs with motion', async () => {
    reduceMotion(false);
    await menuOn(2026, 12, 31);
    expect(signBulbs().length).toBeGreaterThan(40);
    for (const bulb of signBulbs()) expect(getComputedStyle(bulb).animationName).toBe('season-twinkle');
  });

  it('holds the sign bulbs still with reduced motion', async () => {
    reduceMotion(true);
    await menuOn(2026, 12, 31);
    expect(signBulbs().length).toBeGreaterThan(40);
    for (const bulb of signBulbs()) expect(getComputedStyle(bulb).animationName).toBe('none');
  });
});
