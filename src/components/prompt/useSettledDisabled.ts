import { useEffect, useState, type RefObject } from 'react';
import { inFieldOverlay } from '@/lib/historyField';
import { CHIP_PALETTE_ATTR } from './ChipInsertTarget';

/**
 * Whether a field that `wanted` to be disabled is. It enables at once, and disables only once focus is out of
 * `root` and of any popup a field opens. `held` keeps it enabled, as its full screen window does.
 */
export function useSettledDisabled(wanted: boolean, held: boolean, root: RefObject<HTMLElement | null>): boolean {
  const [disabled, setDisabled] = useState(wanted);
  if (disabled && !wanted) setDisabled(false);
  const waiting = wanted && !disabled && !held;
  useEffect(() => {
    if (!waiting) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let palettePress = false;
    // Read once focus has landed: a blur inside the field reports going nowhere. The window losing focus
    // leaves the active element in place, so it is not a departure.
    const settleSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const active = document.activeElement;
        if (!palettePress && !root.current?.contains(active) && !inFieldOverlay(active)) setDisabled(true);
      }, 0);
    };
    // A palette press takes focus before its click or drop fills the field.
    const onPointerDown = (event: PointerEvent) => {
      palettePress = event.target instanceof Element && event.target.closest(`[${CHIP_PALETTE_ATTR}]`) !== null;
    };
    const onPressEnd = () => {
      palettePress = false;
      settleSoon();
    };
    settleSoon();
    document.addEventListener('focusin', settleSoon);
    document.addEventListener('focusout', settleSoon);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointerup', onPressEnd, true);
    document.addEventListener('dragend', onPressEnd, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', settleSoon);
      document.removeEventListener('focusout', settleSoon);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointerup', onPressEnd, true);
      document.removeEventListener('dragend', onPressEnd, true);
    };
  }, [waiting, root]);
  return wanted && disabled;
}
