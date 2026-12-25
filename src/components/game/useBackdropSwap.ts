import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGameView } from '@/contexts/useGameViewSlice';
import { BACKDROP_FADE_MS } from './LocationBackdrop';

export interface BackdropMask {
  /** The Weather Mask's data. */
  mask: string | undefined;
  /** The image whose crop the mask follows. */
  art: string | undefined;
}

/**
 * What the Location Backdrop's crossfade needs from the game view.
 *
 * `instant`: the opening place's background, and the one a loaded save brings, appear at once. The opening place
 * ends first paint when a place exists, so a default background shown before it, or a place with no art, never
 * makes travel from it a first paint. A load that changes nothing ends on the next render, so it never swallows a
 * later travel's fade.
 *
 * `active` is whether a backdrop is mounted to report changes. `mask` and `hidden`: the masked weather keeps the old mask until the fade is halfway, hides for the first half
 * and shows the new mask for the second, so one mask is never drawn over the other image.
 */
export function useBackdropSwap(placed: boolean, target: BackdropMask, active = true) {
  const loads = useGameView('saveLoads');
  const [seen, setSeen] = useState({ opened: false, loads });
  const instant = !seen.opened || seen.loads !== loads;
  useEffect(() => {
    const opened = seen.opened || placed;
    if (opened !== seen.opened || seen.loads !== loads) setSeen({ opened, loads });
  }, [seen, placed, loads]);

  const [shown, setShown] = useState(target);
  const [hidden, setHidden] = useState(false);
  const latest = useRef(target);
  useLayoutEffect(() => { latest.current = target; });
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onChange = useCallback((mode: 'cut' | 'fade') => {
    window.clearTimeout(timer.current);
    if (mode === 'cut') {
      setShown(latest.current);
      setHidden(false);
      return;
    }
    setHidden(true);
    // The target as the fade starts: a later move still decoding must not put its mask over this image.
    const starting = latest.current;
    timer.current = window.setTimeout(() => {
      setShown(starting);
      setHidden(false);
    }, BACKDROP_FADE_MS / 2);
  }, []);

  // With no backdrop mounted nothing reports a change, so the weather follows its target.
  useEffect(() => {
    if (!active) setShown((s) => (s.mask === target.mask && s.art === target.art ? s : target));
  }, [active, target]);

  // With no mask on either side the weather does not depend on the art, so it follows at once.
  const masked = active && !!(shown.mask || target.mask);
  return { instant, onChange, mask: masked ? shown : target, hidden: masked && hidden };
}
