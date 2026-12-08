import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { dialogCenteredAnimation } from '@/components/ui/dialog';
import { inShieldedLayer } from '@/components/ui/shielded-layer';
import { belongsToMenu, focusedElement, recoverScreenFocus, returnScreenFocus } from '@/components/screenFocus';
import { firstControl, openDialogs } from '@/components/ui/dialog-focus';
import { SurfaceLayer, type SurfaceIdName } from '@/components/ui/surface';
import type { ScreenPhase } from '@/contexts/ScreensContext';

/** A dialog's center zoom and fade, over a dimmed menu. A closed screen holds its last frame until it unmounts. */
const CLOSED_HOLD = 'data-[state=closed]:fill-mode-forwards data-[state=closed]:pointer-events-none';
const OVERLAY = `fixed inset-0 z-50 bg-overlay/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 ${CLOSED_HOLD}`;
const BOX = `fixed left-0 top-0 z-50 flex h-dvh w-screen flex-col gap-0 border bg-background p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-lg outline-none ${dialogCenteredAnimation} ${CLOSED_HOLD}`;

/** How often a zoom whose end event got lost is checked for. */
const ZOOM_END_POLL_MS = 600;

/**
 * A full-window screen over the main menu. It reports itself as a screen and calls `onZoomEnd` when its
 * open or close zoom ends; the owner unmounts it after the close zoom.
 */
export function ScreenShell({ id, label, phase, onZoomEnd, onBack, openedFrom, children }: {
  id: SurfaceIdName;
  label: string;
  phase: ScreenPhase;
  onZoomEnd: () => void;
  /** The screen's back step, which Escape runs when no layer sits above the screen. */
  onBack: () => void;
  /** The control that asked for the screen, when a dialog took focus before the screen opened. */
  openedFrom?: HTMLElement | null;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const state: 'open' | 'closed' = phase === 'closing' ? 'closed' : 'open';

  // Bubble phase, after Radix's own Escape: a layer above the screen marks the press handled, closing or not.
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (phase !== 'open') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      // A press in the help window or a toast is not the screen's.
      if (inShieldedLayer(event.target)) return;
      event.preventDefault();
      back.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [phase]);

  // A zoom that never runs, as under reduced motion, ends at once.
  useLayoutEffect(() => {
    if (phase === 'open' || !box.current) return;
    const name = getComputedStyle(box.current).animationName;
    if (!name || name === 'none') { onZoomEnd(); return; }
    // A zoom that finished without its end event, as in a page the browser stopped painting, ends here.
    const element = box.current;
    // A held close frame keeps its finished animation listed.
    const timer = setInterval(() => {
      if (element.getAnimations().every((animation) => animation.playState === 'finished')) onZoomEnd();
    }, ZOOM_END_POLL_MS);
    return () => clearInterval(timer);
  }, [phase, onZoomEnd]);

  // Read as the screen first renders, before its controls can take focus.
  const [atOpen] = useState(() => ({ opener: openedFrom ?? focusedElement(), dialogs: openDialogs() }));
  const opener = useRef(atOpen.opener);

  // A closing menu or popup that led here hands focus back to the control that opened it.
  useEffect(() => {
    if (phase !== 'opening') return;
    const onFocusIn = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement && belongsToMenu(target, atOpen.dialogs)) opener.current = target;
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [phase, atOpen]);

  // Focus goes to the first control on open, and again once the menu's dialogs let go of it.
  useEffect(() => {
    const element = box.current;
    if (!element || phase === 'closing' || element.contains(document.activeElement)) return;
    // A closing screen opened again goes back to the control that opened it again.
    const held = focusedElement();
    if (phase === 'open' && held && belongsToMenu(held, atOpen.dialogs)) opener.current = held;
    firstControl(element).focus({ preventScroll: true });
  }, [phase, atOpen]);

  // The menu shows from the start of the close zoom, so focus returns to it then.
  useEffect(() => {
    if (phase === 'closing') returnScreenFocus(opener.current);
  }, [phase]);
  // A prompt over the screen can hand focus back to it during the zoom, and the removal then drops it.
  useEffect(() => () => recoverScreenFocus(opener.current), []);

  return createPortal(
    <SurfaceLayer id={id} screen>
      <div data-state={state} data-dim-layer="" className={OVERLAY} />
      <section
        ref={box}
        aria-label={label}
        tabIndex={-1}
        data-screen-box=""
        data-state={state}
        className={BOX}
        onAnimationEnd={(event) => { if (event.target === event.currentTarget) onZoomEnd(); }}
      >
        {children}
      </section>
    </SurfaceLayer>,
    document.body,
  );
}
