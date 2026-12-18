import { DOT_TABS, statusSignatures, type StatusSignatures } from '@/components/game/changeDots';
import { playedEntityIds } from '@/lib/scope';
import type { GameViewStore } from '@/lib/gameViewState';
import type { PlaythroughStore } from '@/lib/playthroughState';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';
import { RUN_SLICES, slicesExcept, watchStores } from './storeWatch';

/** The stores and play reads the dots follow. */
export interface ChangeDotsDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  play: PlayContext;
  run: Pick<RunControl, 'runningTurn'>;
}

export interface ChangeDotsWatch {
  /** Drops every dot and takes the state once the current task's writes are done as the baseline, so a game's seeding or a load adopts it. */
  rebase: () => void;
  stop: () => void;
}

const NO_DOTS: ReadonlySet<string> = new Set();

/** `dots` less `tab`, or `dots` itself when it holds no such dot. */
const withoutDot = (dots: ReadonlySet<string>, tab: string | null | undefined): ReadonlySet<string> => {
  if (!tab || !dots.has(tab)) return dots;
  const next = new Set(dots);
  next.delete(tab);
  return next;
};

/** What the player's Stats, Traits and Inventory tabs show now. */
export const signaturesNow = ({ playStore, play, run }: Omit<ChangeDotsDeps, 'viewStore'>): StatusSignatures => {
  const state = playStore.getSnapshot();
  const reads = playReadsFrom(state, play, run);
  const played = state.personaRef ? playedEntityIds(state.personaRef, reads.cast().traitEntities) : [];
  return statusSignatures({
    stats: state.globalStats, statEnabled: reads.statEnabled(), traits: state.globalTraits, disabledTraitIds: state.disabledTraitIds,
    playedTraits: played.map((id) => state.ownedTraits[id]), instances: state.itemInstances,
  });
};

/**
 * Keeps the right rail's dots in the Game View Store. A tab gains a dot when its signature changes while the rail
 * watches and the tab is not on show; showing a tab clears its dot.
 */
export const watchChangeDots = (deps: ChangeDotsDeps): ChangeDotsWatch => {
  const { playStore, viewStore, play } = deps;
  let baseline = signaturesNow(deps);
  let rebasing = false;
  const step = () => {
    const now = signaturesNow(deps);
    const changed = rebasing ? [] : DOT_TABS.filter((tab) => now[tab] !== baseline[tab]);
    baseline = now;
    rebasing = false;
    const shownTab = viewStore.get('shownRightTab');
    const added = viewStore.get('dotsWatching') ? changed.filter((tab) => tab !== shownTab) : [];
    const cleared = DOT_TABS.find((tab) => tab === shownTab);
    viewStore.set('rightDots', (prev) => {
      const kept = withoutDot(prev, cleared);
      if (!added.some((tab) => !kept.has(tab))) return kept;
      return new Set([...kept, ...added]);
    });
  };
  const watch = watchStores(
    { playStore, viewStore, play },
    () => [...slicesExcept(playStore.getSnapshot(), RUN_SLICES), viewStore.get('dotsWatching'), viewStore.get('shownRightTab'), play.read()],
    step,
  );
  // Showing a tab clears its dot in the same task, before the watch's check.
  let shown = viewStore.get('shownRightTab');
  const stopShown = viewStore.subscribe(() => {
    const tab = viewStore.get('shownRightTab');
    if (tab === shown) return;
    shown = tab;
    viewStore.set('rightDots', (prev) => withoutDot(prev, tab));
  });
  return {
    rebase: () => {
      rebasing = true;
      viewStore.set('rightDots', NO_DOTS);
      queueMicrotask(() => watch.rerun());
    },
    stop: () => { stopShown(); watch.stop(); },
  };
};
