import { useCallback, type Dispatch, type SetStateAction } from 'react';

/**
 * The position of one owner's picked slot among its visible pictures, and the way to move it. A picked slot that
 * no longer shows falls back to the first picture; stepping wraps both ways.
 */
export function useSlotStepper(
  id: string | undefined,
  visible: readonly { slot: number }[],
  picks: Record<string, number>,
  setPicks: Dispatch<SetStateAction<Record<string, number>>>,
) {
  const positionOf = useCallback((slot: number | undefined) => Math.max(0, visible.findIndex((img) => img.slot === slot)), [visible]);

  const onStep = useCallback(
    (by: number) => {
      if (!id || visible.length < 2) return;
      const count = visible.length;
      setPicks((prev) => {
        // The modulo of a negative is negative in JS, so bias before taking it to wrap in both directions.
        const to = (((positionOf(prev[id]) + by) % count) + count) % count;
        return { ...prev, [id]: visible[to].slot };
      });
    },
    [id, visible, positionOf, setPicks],
  );

  return { position: id ? positionOf(picks[id]) : 0, onStep };
}
