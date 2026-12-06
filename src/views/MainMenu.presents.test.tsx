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

async function menuOnDecember(day: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, day, 12));
  renderMainMenu();
  await screen.findByRole('button', { name: 'Settings' });
}

const presents = () => document.querySelectorAll('[data-season-present]');

describe('the presents of the Christmas scene', () => {
  it('stand at the foot of the tree on December 25', async () => {
    await menuOnDecember(25);
    expect(presents()).toHaveLength(3);
  });

  it.each([24, 26])('are absent on December %i', async (day) => {
    await menuOnDecember(day);
    expect(document.querySelector('[data-season-layer="back"]')).not.toBeNull();
    expect(presents()).toHaveLength(0);
  });

  it('paint in the back layer after the feature tree and before the drifts', async () => {
    await menuOnDecember(25);
    const back = document.querySelector('[data-season-layer="back"]');
    const order = [...(back?.children ?? [])].map((el) => Object.keys((el as HTMLElement).dataset).find((k) => k !== 'season'));
    const at = (part: string) => order.indexOf(part);
    expect(at('seasonPresents')).toBeGreaterThan(at('seasonFeatureTree'));
    expect(at('seasonDrifts')).toBeGreaterThan(at('seasonPresents'));
    expect(at('seasonFeatureTree')).toBeGreaterThanOrEqual(0);
  });
});
