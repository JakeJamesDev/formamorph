import { useEffect, useState, type MutableRefObject } from 'react';
import { watchFieldInUse } from '@/lib/historyField';
import type { StepOrigin } from '@/lib/editorHistory';

/**
 * Publishes the author's place, the Origin of the next Step. It holds the field in use, so focus redraws it
 * alone. It draws nothing.
 */
export function HistoryPlaceRecorder({ historyPlace, publishPlace, canvasPicked, tab, placeId, subTab, view }: {
  historyPlace: MutableRefObject<StepOrigin | null>;
  /** Set here, so a canvas selection can publish again without a render. */
  publishPlace: MutableRefObject<() => void>;
  canvasPicked: MutableRefObject<string[]>;
  tab: string;
  placeId: string | undefined;
  subTab: string | undefined;
  view: StepOrigin['view'];
}) {
  // State, so a write committed on blur renders with the focus change and records the field it left.
  const [fieldInUse, setFieldInUse] = useState<string | undefined>(undefined);
  useEffect(() => watchFieldInUse(document, setFieldInUse), []);
  // Passive, so a write's layout effect still reads the place from before a tab or focus switch in its commit.
  useEffect(() => {
    // Only the Locations tab has a view.
    const onCanvas = view === 'canvas';
    if (!onCanvas) canvasPicked.current = [];
    publishPlace.current = () => {
      const others = onCanvas ? canvasPicked.current.filter((id) => id !== placeId) : [];
      const ids = [...(placeId ? [placeId] : []), ...others];
      historyPlace.current = {
        tab,
        ...(ids.length ? { ids } : {}),
        ...(subTab ? { subTab } : {}),
        ...(view ? { view } : {}),
        ...(fieldInUse ? { field: fieldInUse } : {}),
      };
    };
    publishPlace.current();
  }, [historyPlace, publishPlace, canvasPicked, tab, placeId, subTab, view, fieldInUse]);
  useEffect(() => () => { historyPlace.current = null; }, [historyPlace]);
  return null;
}
