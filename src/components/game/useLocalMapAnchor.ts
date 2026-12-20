import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useGameView } from '@/contexts/useGameViewSlice';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';

/** How long the camera takes to move to a new place. */
export const CAMERA_MS = 350;

export interface LocalMapAnchor {
  /** The place the camera frames. */
  anchorId: string | null;
  /** The place the Connected Locations list reads; it trails the camera after travel from the list. */
  listAnchorId: string | null;
  /** Counts each event that re-anchors the camera, one that keeps the same place included: the map clears a pan on it. */
  reframes: number;
  /** Holds for the move to `placeId` the Local Map or its list is about to make: the map holds both anchors, the list holds only its own. */
  hold: (placeId: string, fromList?: boolean) => void;
  /** Drops a hold whose travel did not go through. */
  release: () => void;
  /** Moves the camera to the player's place. */
  recenter: () => void;
  /** Whether the camera is on its way to a new place. */
  cameraMoving: () => boolean;
}

/**
 * The Local Map's camera and its list: where each reads, apart from where the player stands. Travel from the map
 * holds both; travel from the list holds the list and moves the camera. A landed turn, Recenter, a save load,
 * a move of any other cause, and the viewed page changing move both to the player's place and count a reframe. It never learns about pans.
 */
export function useLocalMapAnchor(placeId: string | null, past: boolean, page?: number): LocalMapAnchor {
  const landed = useGameView('landedTurns');
  const loads = useGameView('saveLoads');
  const reducedMotion = usePrefersReducedMotion();
  const [anchorId, setAnchorId] = useState(placeId);
  const [listAnchorId, setListAnchorId] = useState(placeId);
  /** The place the Local Map or its list sent the player to, and whether it was the list; the move that reaches it holds. */
  const sentTo = useRef<{ to: string; fromList: boolean } | null>(null);
  const seen = useRef({ placeId, past, page, landed, loads });
  const movingUntil = useRef(0);
  const [reframes, setReframes] = useState(0);

  const moveCamera = useCallback((next: string | null) => {
    setReframes((n) => n + 1);
    setAnchorId((prev) => {
      if (prev !== next && prev !== null && !reducedMotion) movingUntil.current = performance.now() + CAMERA_MS;
      return next;
    });
  }, [reducedMotion]);

  const moveTo = useCallback((next: string | null) => {
    sentTo.current = null;
    moveCamera(next);
    setListAnchorId(next);
  }, [moveCamera]);

  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = { placeId, past, page, landed, loads };
    const sent = sentTo.current;
    const own = sent !== null && sent.to === placeId;
    const moved = placeId !== before.placeId && (past || !own);
    if (moved || past !== before.past || (past && page !== before.page) || landed !== before.landed || loads !== before.loads) moveTo(placeId);
    else if (placeId !== before.placeId && own && sent.fromList) moveCamera(placeId);
  }, [placeId, past, page, landed, loads, moveTo, moveCamera]);

  const hold = useCallback((to: string, fromList = false) => { sentTo.current = { to, fromList }; }, []);
  const release = useCallback(() => { sentTo.current = null; }, []);
  const recenter = useCallback(() => moveTo(seen.current.placeId), [moveTo]);
  const cameraMoving = useCallback(() => performance.now() < movingUntil.current, []);
  return { anchorId, listAnchorId, reframes, hold, release, recenter, cameraMoving };
}
