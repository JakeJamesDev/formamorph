import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseTurns } from '@/lib/turnBanding';
import { cardGapPassed } from '@/lib/firstTimeFlow';
import { cardGapTurnCount } from '@/lib/firstTimeFlowStore';
import { LIKE_PROMPT_TURNS, listingToAskAbout, type LikePromptWorld } from '@/lib/likePrompt';
import { markListingPrompted, promptedListings } from '@/lib/likePromptStore';
import { useMountedRef } from '@/lib/useMountedRef';
import AuthService from '@/services/AuthService';
import WorldStorageService from '@/services/WorldStorageService';
import type { ChatMessage } from '@/types';

/**
 * The listing the like prompt may ask about now, or null.
 *
 * The read starts when a turn starts, so the answer is in by the time that turn settles and the prompt never
 * arrives late above the choices. A load starts no turn, so a restored save is asked after its next one.
 *
 * @param worldId - The local world record being played
 * @param turnRunning - True from a turn's start until it settles
 * @param history - The flat chat history the turn count is derived from
 */
export function useLikePrompt(worldId: string | null, turnRunning: boolean, history: ChatMessage[]) {
  const [held, setHeld] = useState<string | null>(null);
  const linkRef = useRef<{ worldId: string; link: LikePromptWorld } | null>(null);
  const readRef = useRef(0);
  const mountedRef = useMountedRef();

  const historyRef = useRef(history);
  useEffect(() => { historyRef.current = history; });

  // The card records the mark, because only it knows which outcomes earn one.
  const closed = useCallback(() => setHeld(null), []);

  useEffect(() => setHeld(null), [worldId]);

  useEffect(() => {
    if (!turnRunning || !worldId) return;
    const sinceOffer = cardGapTurnCount();
    // The running turn counts toward the gap when it lands.
    if (!cardGapPassed(sinceOffer === null ? null : sinceOffer + 1)) return;
    const read = ++readRef.current;
    const stale = () => !mountedRef.current || read !== readRef.current;

    void (async () => {
      if (linkRef.current?.worldId !== worldId) {
        const link = await WorldStorageService.getWorldListingLink(worldId).catch(() => ({}));
        if (stale()) return;
        linkRef.current = { worldId, link: { id: worldId, ...link } };
      }

      const listingId = listingToAskAbout({
        world: linkRef.current.link,
        turns: parseTurns(historyRef.current).length + 1,
        online: navigator.onLine,
        prompted: promptedListings(),
      });
      if (!listingId) return setHeld(null);

      const state = await WorldStorageService.fetchListingLikeState(listingId);
      if (stale()) return;
      if (state.status === 'unreachable') return setHeld(null);
      // A listing the player already likes, one they published and a quiet one are answered with no prompt.
      if (state.status === 'gone' || state.liked || state.ownListing) {
        markListingPrompted(listingId);
        return setHeld(null);
      }
      // The heart's own rule (`mayPressHeart`) also covers emptying a heart. The prompt only adds a like, so a
      // guest needs a server that takes one; the operator can switch that on, so it is not an answer.
      if (!AuthService.isAuthenticated() && !state.anonymousLikes) return setHeld(null);
      setHeld(listingId);
    })();
  }, [turnRunning, worldId, mountedRef]);

  // A held answer can outlive its playthrough: a loaded save may be shorter than the threshold.
  const turns = useMemo(() => (held ? parseTurns(history).length : 0), [held, history]);

  const longEnough = useCallback(() => parseTurns(history).length >= LIKE_PROMPT_TURNS, [history]);

  return { listingId: turns >= LIKE_PROMPT_TURNS ? held : null, closed, worldId, longEnough };
}
