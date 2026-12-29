import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { asMobile, benchEditorWorld, renderOnHeldClock } from '@/test/worldEditorBench';
import { passTime } from '@/test/fakeClock';
import { commitsOf, countedParts, resetRedraws, runsOf, type Layout, type RedrawRow } from '@/test/redraws';
import { markTutorialSeen, TUTORIALS } from '@/lib/tutorials';

/** One change redraws only the parts that show it, on both layouts. Rows live in `src/test/redrawRows/`, one file per area. */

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
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

vi.mock('@/services/ModelStorageService', () => ({ default: { getModelMetadata: vi.fn().mockResolvedValue([]) } }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));

/** The editor root is the shell: it calls this hook once per run of its function, and nothing else calls it. */
vi.mock('@/lib/authoringTour/useAuthoringTour', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/authoringTour/useAuthoringTour')>();
  const { useRedrawCount } = await import('@/test/redraws');
  return {
    ...real,
    useAuthoringTour: function useCountedAuthoringTour(...args: Parameters<typeof real.useAuthoringTour>) {
      useRedrawCount('editor root');
      return real.useAuthoringTour(...args);
    },
  };
});

vi.mock('@/components/editor/FindBarPart', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/editor/FindBarPart')>();
  const { counted } = await import('@/test/redraws');
  return { ...real, FindBarPart: counted('find bar', real.FindBarPartBody) };
});

const rows = Object.values(import.meta.glob<{ rows: RedrawRow[] }>('../test/redrawRows/*.rows.ts', { eager: true }))
  .flatMap((file) => file.rows);

const WORLD = benchEditorWorld({});

beforeEach(() => {
  localStorage.clear();
  TUTORIALS.forEach((tutorial) => markTutorialSeen(tutorial.id));
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each<Layout>(['desktop', 'mobile'])('redraws on %s', (layout) => {
  let restoreViewport: (() => void) | undefined;
  beforeEach(() => { if (layout === 'mobile') restoreViewport = asMobile(); });
  afterEach(() => { restoreViewport?.(); restoreViewport = undefined; });

  it.each(rows.filter((row) => !row.layouts || row.layouts.includes(layout)))('$change', async (row) => {
    renderOnHeldClock(WORLD, 'simple');
    await passTime(2000);
    await row.prepare?.(layout);
    // A part that lost its counter would pass every row.
    expect(runsOf('editor root')).toBeGreaterThan(0);
    resetRedraws();
    await row.act(layout);
    for (const part of new Set([...countedParts(), ...row.redraws])) {
      const message = `${part}, ${layout}, ${row.change}`;
      if (row.redraws.includes(part)) expect(commitsOf(part), message).toBe(1);
      else expect(runsOf(part), message).toBe(0);
    }
  });
});
