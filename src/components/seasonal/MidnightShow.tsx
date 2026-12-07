import { useEffect, useLayoutEffect, useRef } from 'react';
import { SHOW_SECONDS, SHOW_TOKENS, drawConfetti, drawFireworks, type ShowColors } from './showFrames';
import { fitCanvas } from './fitCanvas';

const CANVAS_CLASS = 'absolute inset-0 h-full w-full';
const PRIMARY = { color: 'hsl(var(--primary))' };

/** The show's colors as the scene's tokens resolve now, so a theme or mode switch recolors the next frame. */
function readColors(canvas: HTMLCanvasElement): ShowColors {
  const style = getComputedStyle(canvas);
  return SHOW_TOKENS.map((token) => (token ? style.getPropertyValue(token).trim() : style.color));
}

/** The midnight show while it plays. */
export interface ShowRun {
  /** `performance.now()` when the show started. */
  start: number;
  /** Called once when the show ends: at its length, or when the document is hidden. */
  onEnd: () => void;
  /** Dev only: paint the show at this second and run no frame loop. */
  freezeAt?: number | null;
}

/**
 * Fireworks and confetti over the menu, one canvas each, in the front layer. A frame loop paints them from the
 * seconds since `start` until the show's length, then clears both. It also stops and clears when the document
 * is hidden and at unmount.
 */
export function MidnightShow({ show: { start, onEnd, freezeAt = null } }: { show: ShowRun }) {
  const fireworksRef = useRef<HTMLCanvasElement>(null);
  const confettiRef = useRef<HTMLCanvasElement>(null);
  const endRef = useRef(onEnd);
  useLayoutEffect(() => {
    endRef.current = onEnd;
  });

  useEffect(() => {
    const fireworks = fireworksRef.current;
    const confetti = confettiRef.current;
    const fireworksCtx = fireworks?.getContext('2d');
    const confettiCtx = confetti?.getContext('2d');
    if (!fireworks || !confetti || !fireworksCtx || !confettiCtx) {
      // A show that cannot paint ends at once.
      endRef.current();
      return;
    }

    const paint = (t: number) => {
      const view = fitCanvas(fireworks, fireworksCtx);
      fitCanvas(confetti, confettiCtx);
      const colors = readColors(fireworks);
      drawFireworks(fireworksCtx, view, t, colors);
      drawConfetti(confettiCtx, view, t, colors);
    };
    if (freezeAt !== null) {
      paint(freezeAt);
      return;
    }

    let raf = 0;
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      fitCanvas(fireworks, fireworksCtx);
      fitCanvas(confetti, confettiCtx);
    };
    const end = () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      endRef.current();
    };
    const frame = () => {
      const t = (performance.now() - start) / 1000;
      if (t >= SHOW_SECONDS) {
        end();
        return;
      }
      paint(t);
      raf = requestAnimationFrame(frame);
    };
    function onVisibility() {
      if (document.visibilityState !== 'visible') end();
    }
    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [start, freezeAt]);

  return (
    <>
      <canvas ref={fireworksRef} data-season-show="fireworks" className={CANVAS_CLASS} style={PRIMARY} />
      <canvas ref={confettiRef} data-season-show="confetti" className={CANVAS_CLASS} style={PRIMARY} />
    </>
  );
}
