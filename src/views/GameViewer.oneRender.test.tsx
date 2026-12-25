import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { memo } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import type { PlayerStat, World } from '@/types';

// One write, one render: a write that moves the look costs each panel one render. A memoized wrapper counts
// runs of the panel's own function, so a render its parent drove with equal props does not count.
const { renders } = vi.hoisted(() => ({ renders: { left: 0, middle: 0, right: 0 } }));

vi.mock('@/hooks/useLoopingAudio', () => ({ useLoopingAudio: () => {} }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
vi.mock('@/components/game/GamePanels', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/game/GamePanels')>();
  const { LeftPanelBody: Left, MiddlePanelBody: Middle, RightPanelBody: Right } = actual;
  const counted = <P extends object>(Panel: (props: P) => React.ReactNode, key: keyof typeof renders) =>
    memo(function Counted(props: P) { renders[key] += 1; return Panel(props); });
  return { ...actual, LeftPanel: counted(Left, 'left'), MiddlePanel: counted(Middle, 'middle'), RightPanel: counted(Right, 'right') };
});

const bloat: PlayerStat = {
  id: 'bloat', name: 'Bloat', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [],
  morphBindings: [{ name: 'Belly' }],
} as PlayerStat;

let live: TestGameplay | null = null;
const Probe = () => { live = useTestGameplay(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};

/** The renders each panel took for one write, once everything it schedules has settled. */
async function rendersOf(write: () => void): Promise<typeof renders> {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
  Object.assign(renders, { left: 0, middle: 0, right: 0 });
  await act(async () => { write(); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
  return { ...renders };
}

describe('one write, one render', () => {
  afterEach(() => { cleanup(); live = null; localStorage.clear(); });

  const mount = async () => {
    renderGameViewer({ ...harborWorld({ stats: [bloat] }) }, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().playerLookStats.stats).toHaveLength(1));
    // Startup reads the model's reasoning capability on a delay, and storing it renders every panel.
    await waitFor(() => expect(localStorage.getItem('FORMAMORPH_reasoningSupport')).toContain('reasons'));
  };

  it('renders each panel once for a global stat write that moves the look', async () => {
    await mount();
    const before = gameplay().playerLookStats;
    const count = await rendersOf(() => gameplay().setGlobalStats((stats) => stats.map((s) => ({ ...s, value: 80 }))));
    expect(gameplay().playerLookStats).not.toBe(before);
    expect(gameplay().playerLookStats.stats[0].value).toBe(80);
    expect(count).toEqual({ left: 1, middle: 1, right: 1 });
  });

  it('renders the panels that show the clock once for a game time write', async () => {
    await mount();
    expect(await rendersOf(() => gameplay().setGameTime(gameplay().gameTime + 60))).toEqual({ left: 1, middle: 0, right: 1 });
  });

  it('follows the location on screen with its ambient sound in the write that moves the player', async () => {
    const world = harborWorld({ stats: [bloat] });
    world.locations = [
      { id: 'harbor', name: 'Harbor', isStarting: true, ambientSound: { data: 'data:audio/ogg;base64,R1VMTFM=', type: 'audio/ogg', name: 'gulls.ogg' } },
      { id: 'cellar', name: 'Cellar', ambientSound: { data: 'data:audio/ogg;base64,RFJJUFM=', type: 'audio/ogg', name: 'drips.ogg' } },
    ] as World['locations'];
    renderGameViewer(world, { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(gameplay().ambientSound).toBeTruthy());
    const harborSound = gameplay().ambientSound;
    // The sound moves inside the act that moves the player, with no render or timer in between.
    act(() => { gameplay().changeLocation(world.locations![1]); });
    expect(gameplay().ambientSound).toBeTruthy();
    expect(gameplay().ambientSound).not.toEqual(harborSound);
  });
});
