import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useGameView } from '@/contexts/useGameViewSlice';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';

/** How long the camera takes to move to a new place. */
export const CAMERA_MS = 350;

export interface LocalMapAnchor {
  /** The place the camera frames and the list reads. */
  anchorId: string | null;
  /** Counts each event that re-anchors the camera, one that keeps the same place included: the map clears a pan on it. */
  reframes: number;
  /** Keeps the camera where it is for the move to `placeId` the Local Map is about to make. */
  hold: (placeId: string) => void;
  /** Drops a hold whose travel did not go through. */
  release: () => void;
  /** Moves the camera to the player's place. */
  recenter: () => void;
  /** Whether the camera is on its way to a new place. */
  cameraMoving: () => boolean;
}

/**
 * The Local Map's camera: where it frames, apart from where the player stands. Travel from the map or its list
 * holds it. A landed turn, Recenter, a save load, a move of any other cause, and the viewed page changing move
 * it to the player's place and count a reframe. It never learns about pans.
 */
export function useLocalMapAnchor(placeId: string | null, past: boolean, page?: number): LocalMapAnchor {
  const landed = useGameView('landedTurns');
  const loads = useGameView('saveLoads');
  const reducedMotion = usePrefersReducedMotion();
  const [anchorId, setAnchorId] = useState(placeId);
  /** The place the Local Map itself sent the player to; the move that reaches it holds the camera. */
  const sentTo = useRef<string | null>(null);
  const seen = useRef({ placeId, past, page, landed, loads });
  const movingUntil = useRef(0);
  const [reframes, setReframes] = useState(0);

  const moveTo = useCallback((next: string | null) => {
    sentTo.current = null;
    setReframes((n) => n + 1);
    setAnchorId((prev) => {
      if (prev !== next && prev !== null && !reducedMotion) movingUntil.current = performance.now() + CAMERA_MS;
      return next;
    });
  }, [reducedMotion]);

  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = { placeId, past, page, landed, loads };
    const moved = placeId !== before.placeId && (past || sentTo.current !== placeId);
    if (moved || past !== before.past || (past && page !== before.page) || landed !== before.landed || loads !== before.loads) moveTo(placeId);
  }, [placeId, past, page, landed, loads, moveTo]);

  const hold = useCallback((to: string) => { sentTo.current = to; }, []);
  const release = useCallback(() => { sentTo.current = null; }, []);
  const recenter = useCallback(() => moveTo(seen.current.placeId), [moveTo]);
  const cameraMoving = useCallback(() => performance.now() < movingUntil.current, []);
  return { anchorId, reframes, hold, release, recenter, cameraMoving };
}
