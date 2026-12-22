import { useLayoutEffect, useRef, type RefObject } from 'react';
import { latestPlacement } from '@/lib/chatJump';
import { offsetIn } from './useChatPin';

/**
 * Keeps the end of the latest turn in view when the tray under the Chat list grows over it. Only the tray's
 * own height counts; other shrinks of the list leave the view alone.
 */
export function useKeepEndInView({ scroller, tray, lastIndex, canScroll }: {
  scroller: RefObject<HTMLElement | null>;
  /** The tray's element, or null while the tray is not on screen. */
  tray: RefObject<HTMLElement | null>;
  lastIndex: number;
  /** False on a past viewed turn, while a turn runs or appears, and while another code scroll moves. */
  canScroll: () => boolean;
}) {
  const latest = useRef({ lastIndex, canScroll });
  latest.current = { lastIndex, canScroll };

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let listHeight = el.clientHeight;
    let trayHeight = tray.current?.offsetHeight ?? 0;
    // Where this hook last put the view. An opening tray grows over many frames, and the last ones can still fit.
    let followed: number | null = null;
    // A resize callback runs after layout and before paint, so the covered end never shows.
    const observer = new ResizeObserver(() => {
      const before = listHeight;
      const trayBefore = trayHeight;
      listHeight = el.clientHeight;
      trayHeight = tray.current?.offsetHeight ?? 0;
      if (trayHeight < trayBefore) followed = null;
      if (trayHeight <= trayBefore || listHeight >= before || !latest.current.canScroll()) return;
      const marker = el.querySelector(`[data-index="${latest.current.lastIndex}"] [data-content-end]`);
      if (!marker) return;
      const end = offsetIn(el, marker);
      const top = el.scrollTop;
      const wasInView = latestPlacement(end, { top, bottom: top + before }) === 'inside';
      const covered = latestPlacement(end, { top, bottom: top + listHeight }) === 'below';
      if (!wasInView || (!covered && top !== followed)) return;
      el.scrollTop = el.scrollHeight;
      followed = el.scrollTop;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [scroller, tray]);
}
