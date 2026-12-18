import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { memo, useId, useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import type { GameViewStore } from '@/lib/gameViewState';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { settleSides } from '@/test/sideMotion';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import type { PlayerStat, Trait, World } from '@/types';

// The render guard. A wrapper counts each run of a panel's own function inside the memo boundary. A count
// outside it rises on every game view render, so it could never read zero. A descendant's own render is not
// counted. Counts are per mounted panel instance.
const { renders, viewRuns } = vi.hoisted(() => ({ renders: new Map<string, number>(), viewRuns: { n: 0 } }));

vi.mock('@/hooks/useLoopingAudio', () => ({ useLoopingAudio: () => {} }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));
vi.mock('@/components/game/GamePanels', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/game/GamePanels')>();
  const counted = <P extends object>(Body: (props: P) => React.ReactNode, panel: string) =>
    memo(function Counted(props: P) {
      const key = `${panel}:${useId()}`;
      renders.set(key, (renders.get(key) ?? 0) + 1);
      return Body(props);
    });
  return {
    ...actual,
    LeftPanel: counted(actual.LeftPanelBody, 'left'),
    MiddlePanel: counted(actual.MiddlePanelBody, 'middle'),
    RightPanel: counted(actual.RightPanelBody, 'right'),
  };
});

// The game view calls `useProvideGameActions` once in its own function, so each call is one game view render.
vi.mock('@/contexts/GameActionsContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/contexts/GameActionsContext')>();
  return {
    ...actual,
    useProvideGameActions: (...args: Parameters<typeof actual.useProvideGameActions>) => {
      viewRuns.n += 1;
      return actual.useProvideGameActions(...args);
    },
  };
});

/** The device's layout. */
const device = vi.hoisted(() => ({ mobile: false, listeners: new Set<() => void>() }));
vi.mock('@/lib/useIsMobile', async (original) => ({
  ...(await original<typeof import('@/lib/useIsMobile')>()),
  useIsMobile: () => useSyncExternalStore(
    (listener) => { device.listeners.add(listener); return () => { device.listeners.delete(listener); }; },
    () => device.mobile,
  ),
}));

const bloat: PlayerStat = {
  id: 'bloat', name: 'Bloat', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [],
} as PlayerStat;
const keen: Trait = { id: 'keen', name: 'Keen', modifiers: [], playerToggle: true };
const world = (): World => ({ ...harborWorld({ stats: [bloat] }), traits: [keen] });
/** Switches the held trait off, or back on. */
const toggleKeen = (ids: string[]) => (ids.includes(keen.id) ? ids.filter((id) => id !== keen.id) : [...ids, keen.id]);

let live: TestGameplay | null = null;
let view: GameViewStore | null = null;
const Probe = () => { live = useTestGameplay(); view = useGameViewStore(); return null; };
const gameplay = () => {
  if (!live) throw new Error('no gameplay yet');
  return live;
};
const viewStore = () => {
  if (!view) throw new Error('no game view store yet');
  return view;
};

/** The settings context resolves the endpoint's capabilities about a second after mount, which renders every reader once. */
const MOUNT_SETTLE_MS = 3000;
let mountedAt = 0;
/** The game view's own renders for the last write `rendersOf` ran. */
let viewRunsOfLastWrite = 0;
const MEMO = Symbol.for('react.memo');
type Panel = 'left' | 'middle' | 'right';
const wait = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });

/** Waits until no panel renders for a full window, so a mount's own follow-up work never lands in a count. */
async function settle() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    renders.clear();
    const before = viewRuns.n;
    await wait(60);
    if (renders.size === 0 && viewRuns.n === before) return;
  }
  throw new Error('the game view never went quiet');
}

/** The renders of each mounted panel instance for one write, once everything it schedules has settled. */
async function rendersOf(write: () => void): Promise<[Panel, number][]> {
  await settle();
  renders.clear();
  const before = viewRuns.n;
  await act(async () => { write(); });
  await wait(60);
  viewRunsOfLastWrite = viewRuns.n - before;
  return [...renders].map(([key, count]) => [key.split(':')[0] as Panel, count]);
}

/** The mounted instances of each panel, by counting what one write to everything renders. */
async function mountedPanels(): Promise<Record<Panel, number>> {
  const ran = await rendersOf(() => gameplay().setFullMessageHistory((history) => [...history]));
  const mounted = { left: 0, middle: 0, right: 0 };
  for (const [panel] of ran) mounted[panel] += 1;
  return mounted;
}

const strip = (side: 'left' | 'right') => {
  const strips = screen.getAllByRole('button', { name: /^(Collapse|Dock) Panel$/ });
  return side === 'left' ? strips[0] : strips[1];
};

interface Layout {
  mobile: boolean;
  arrange: () => Promise<void>;
  /** The instances mounted: the collapsed right side mounts its rail and its drawer. */
  mounted: Record<Panel, number>;
}
const LAYOUTS: Record<string, Layout> = {
  'desktop docked': { mobile: false, arrange: async () => {}, mounted: { left: 1, middle: 1, right: 1 } },
  'desktop collapsed with the right drawer open': {
    mobile: false,
    arrange: async () => {
      fireEvent.click(strip('right')); await settleSides();
      fireEvent.click(await screen.findByRole('button', { name: 'Stats' })); await settleSides();
      await screen.findByRole('region', { name: 'Stats' });
    },
    mounted: { left: 1, middle: 1, right: 2 },
  },
  mobile: { mobile: true, arrange: async () => {}, mounted: { left: 1, middle: 1, right: 1 } },
};

/** One write and the renders each mounted instance of a panel owes it. A panel owes one render per slice or field it reads. */
interface Write {
  name: string;
  write: () => void;
  owed: Record<Panel, number>;
  /** The renders the game view's own function owes; it reads no playthrough slice in its render. */
  view?: number;
}
const NONE = { left: 0, middle: 0, right: 0 };
const WRITES: Write[] = [
  // A Playthrough Store slice no panel reads.
  { name: 'earlyGo', write: () => gameplay().setEarlyGo({ ...gameplay().earlyGo }), owed: NONE },
  { name: 'contextMemoryIds', write: () => gameplay().setContextMemoryIds((ids) => [...ids, 'm']), owed: NONE },
  // A Game View Store field no panel reads.
  { name: 'lastSaveName', write: () => gameplay().setLastSaveName(`save ${Math.random()}`), owed: NONE },
  { name: 'committedTurns', write: () => viewStore().setters.committedTurns((n) => n + 1), owed: NONE },
  // A request capture, and the AI Context dialog's own controls: only the dialog body reads them, and only while open.
  { name: 'request capture (debugTurns)', write: () => viewStore().setters.debugTurns((turns) => [...turns, { action: 'go', requests: [], turnId: `t${Math.random()}` }]), owed: NONE },
  { name: 'AI Context controls (aiContextView)', write: () => viewStore().setters.aiContextView((controls) => ({ ...controls, search: `q${Math.random()}` })), owed: NONE },
  // A read-aloud frame: playback writes its position on each animation frame.
  { name: 'read-aloud frame (ttsPosition)', write: () => viewStore().setters.ttsPosition((n) => n + 1), owed: NONE },
  // A frame that crosses a sentence also moves the active sentence, which only the Middle panel shows.
  { name: 'read-aloud sentence change (ttsActiveSentenceIndex)', write: () => viewStore().setters.ttsActiveSentenceIndex((n) => n + 1), owed: { left: 0, middle: 1, right: 0 } },
  // A keystroke in the input box: only the Middle panel shows it.
  { name: 'keystroke (playerInput)', write: () => gameplay().setPlayerInput(`typed ${Math.random()}`), owed: { left: 0, middle: 1, right: 0 } },
  // Writes a panel reads.
  { name: 'isFlashing', write: () => gameplay().setIsFlashing(!gameplay().isFlashing), owed: { left: 0, middle: 1, right: 0 } },
  { name: 'sceneImageProgress', write: () => gameplay().setSceneImageProgress(Math.random()), owed: { left: 0, middle: 1, right: 0 } },
  { name: 'itemRedos', write: () => gameplay().setItemRedos({ ...gameplay().itemRedos }), owed: { left: 0, middle: 0, right: 1 } },
  { name: 'gameTime', write: () => gameplay().setGameTime(gameplay().gameTime + 60), owed: { left: 1, middle: 0, right: 1 } },
  { name: 'globalStats', write: () => gameplay().setGlobalStats((stats) => stats.map((s) => ({ ...s, value: s.value + 1 }))), owed: { left: 1, middle: 1, right: 1 } },
  { name: 'fullMessageHistory', write: () => gameplay().setFullMessageHistory((history) => [...history]), owed: { left: 1, middle: 1, right: 1 } },
  // A trait change: the Body picks follow it in the Game View Store, not in a game view render. The Left and Right
  // panels resolve names under the traits in force (`useResolvedWorld`); the Middle panel reads no trait.
  { name: 'trait change (disabledTraitIds)', write: () => gameplay().setDisabledTraitIds(toggleKeen), owed: { left: 1, middle: 0, right: 1 } },
];

describe('the panel render guard', () => {
  // The counting wrappers above stand in for the memo, so the shipped exports are checked directly.
  it('wraps each panel in React.memo around its exported function', async () => {
    const real = await vi.importActual<typeof import('@/components/game/GamePanels')>('@/components/game/GamePanels');
    const memoized = (panel: { $$typeof?: symbol; type?: unknown }) => [panel.$$typeof, panel.type];
    expect(memoized(real.LeftPanel)).toEqual([MEMO, real.LeftPanelBody]);
    expect(memoized(real.MiddlePanel)).toEqual([MEMO, real.MiddlePanelBody]);
    expect(memoized(real.RightPanel)).toEqual([MEMO, real.RightPanelBody]);
  });

  beforeEach(() => { device.mobile = false; });
  afterEach(() => { cleanup(); live = null; view = null; localStorage.clear(); });

  for (const [layout, { mobile, arrange, mounted }] of Object.entries(LAYOUTS)) {
    it(`counts each panel's own renders per write, ${layout}`, async () => {
      device.mobile = mobile;
      mountedAt = Date.now();
      renderGameViewer(world(), { inGameplay: <Probe />, initialTraits: [keen.id] });
      await screen.findByPlaceholderText(/Type your action/);
      await waitFor(() => expect(live).not.toBeNull());
      await arrange();
      await wait(Math.max(0, MOUNT_SETTLE_MS - (Date.now() - mountedAt)));
      // Only the desktop layouts draw the edge strips, so the mobile run cannot pass as a desktop one.
      expect(screen.queryAllByRole('button', { name: /^(Collapse|Dock) Panel$/ }).length > 0, `the desktop strips in ${layout}`).toBe(!mobile);
      expect(await mountedPanels(), `the panels mounted in ${layout}`).toEqual(mounted);

      for (const { name, write, owed, view = 0 } of WRITES) {
        const ran = await rendersOf(write);
        expect(viewRunsOfLastWrite, `game view renders in ${layout} after a write to ${name}`).toBe(view);
        for (const panel of ['left', 'middle', 'right'] as const) {
          const counts = ran.filter(([ranPanel]) => ranPanel === panel).map(([, count]) => count);
          // An instance that did not render has no entry: a panel owed nothing has none, one that is owed a render has all of them.
          const expected = owed[panel] === 0 ? [] : Array<number>(mounted[panel]).fill(owed[panel]);
          expect(counts, `${panel} panel renders in ${layout} after a write to ${name}`).toEqual(expected);
        }
      }
    });
  }
});
