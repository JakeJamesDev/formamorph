import { useEffect, useRef } from 'react';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import { viewedStateOf } from '@/contexts/usePlayView';
import { viewedSnapshotOf } from '@/lib/turnHistory';
import { viewedLookOf } from '@/lib/viewedLook';
import type { PlayReads, PlayState, PlayWorld } from '@/lib/playReads';
import type { SoundValue } from '@/lib/mediaSounds';
import type { GameLocation } from '@/types';

/** Runs `follow` on each Playthrough Store write and each page change, and again when `inputs` change, so a
 *  derived Game View Store field lands in the write that moved its source and costs no render of its own. */
function useFollow(follow: () => void, inputs: readonly unknown[]) {
  const playStore = usePlaythroughStore();
  const view = useGameViewStore();
  const latest = useRef(follow);
  latest.current = follow;
  useEffect(() => {
    let page = view.get('userPage');
    const stopPlay = playStore.subscribe(() => latest.current());
    const stopView = view.subscribe(() => {
      if (view.get('userPage') !== page) { page = view.get('userPage'); latest.current(); }
    });
    return () => { stopPlay(); stopView(); };
  }, [playStore, view]);
  // A change the stores do not hold (the authored world, the reads) has no write to follow.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `inputs` is the dependency list
  useEffect(() => { latest.current(); }, inputs);
}

/** The state and the page's snapshot on show, as the Playthrough Store and the page hold them now. */
function useViewedNow(locations: readonly GameLocation[]) {
  const playStore = usePlaythroughStore();
  const view = useGameViewStore();
  return () => {
    const state = playStore.snapshot();
    const snapshot = viewedSnapshotOf(state.fullMessageHistory.length, state.gameStates, view.get('userPage'));
    return { state, viewed: viewedStateOf(state, snapshot, locations) };
  };
}

/** The slices that never move the look, so a write to only these skips the derivation. */
// eslint-disable-next-line no-restricted-syntax -- slice names
const LOOK_BLIND: ReadonlySet<keyof PlayState> = new Set(['isWaitingForAI', 'logEntries', 'choices']);

const sameLookInputs = (a: PlayState, b: PlayState): boolean =>
  (Object.keys(a) as (keyof PlayState)[]).every((key) => LOOK_BLIND.has(key) || Object.is(a[key], b[key]));

/** Keeps the three look fields of the Game View Store equal to the look of the turn on screen. */
export function useViewedLookFollow(readsOf: (state: PlayState) => PlayReads, world: PlayWorld): void {
  const view = useGameViewStore();
  const viewedNow = useViewedNow(world.locations);
  const last = useRef<{ state: PlayState; page: number | null; readsOf: unknown; world: unknown } | null>(null);
  const keys = useRef({ player: '', enabled: '', traits: '' });
  useFollow(() => {
    const { state, viewed } = viewedNow();
    const page = view.get('userPage');
    // A write to a slice the look ignores, on the same page and under the same reads, changes nothing.
    const seen = last.current;
    if (seen && seen.page === page && seen.readsOf === readsOf && seen.world === world && sameLookInputs(seen.state, state)) return;
    last.current = { state, page, readsOf, world };
    const look = viewedLookOf(readsOf(state), readsOf(viewed), viewed, world);
    // A field whose content is the same keeps its identity, so only the readers of what moved render.
    const next = {
      player: JSON.stringify(look.player), enabled: JSON.stringify(look.entityStatEnabled), traits: JSON.stringify(look.entityLookTraits),
    };
    view.land((draft) => {
      if (next.player !== keys.current.player) draft.set('playerLookStats', look.player);
      if (next.enabled !== keys.current.enabled) draft.set('viewEntityStatEnabled', look.entityStatEnabled);
      if (next.traits !== keys.current.traits) draft.set('viewEntityLookTraits', look.entityLookTraits);
    });
    keys.current = next;
  }, [readsOf, world]);
}

/** Keeps the ambient sound of the Game View Store on the location on screen, as that turn had it. */
export function useAmbientSoundFollow(readsOf: (state: PlayState) => PlayReads, world: PlayWorld): void {
  const view = useGameViewStore();
  const viewedNow = useViewedNow(world.locations);
  useFollow(() => {
    const { viewed } = viewedNow();
    // The page's own In-Play World, so a place that is off now still sounds on its pages.
    const locations: readonly GameLocation[] = readsOf(viewed).inPlay().locations;
    const sound: SoundValue = locations.find((location) => location.id === viewed.currentLocation?.id)?.ambientSound ?? null;
    view.set('ambientSound', sound);
  }, [readsOf, world]);
}
