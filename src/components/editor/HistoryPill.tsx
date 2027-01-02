import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorldHistory } from '@/contexts/worldRecorder';
import { stepLabelParts } from '@/lib/editorHistoryLabels';
import { useDevRoute } from '@/lib/devRouter';
import { DEV_HISTORY_OPEN } from '@/lib/devRoutes';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { HistoryControls, type HistoryView } from './HistoryControls';

/** The app bar's history control over the open world: the split pill on desktop, one icon on mobile. */
export function HistoryPillBody({ layout = 'pill', disabled = false }: { layout?: 'pill' | 'icon'; disabled?: boolean }) {
  const { canUndo, canRedo, steps, cursor, saved, undo, redo, jump } = useWorldHistory();
  const { i18n } = useTranslation('editor');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger for the row labels, not an input
  const rows = useMemo(() => steps.map(stepLabelParts), [steps, i18n.language]);
  const history = useMemo<HistoryView>(
    () => ({ canUndo, canRedo, rows, cursor, saved, undo, redo, jump }),
    [canUndo, canRedo, rows, cursor, saved, undo, redo, jump],
  );
  // The dev route is null outside DEV builds.
  const openRequest = useDevRoute()?.history === DEV_HISTORY_OPEN;
  return (
    <HistoryControls
      history={history} layout={layout} disabled={disabled} openRequest={openRequest}
      fieldAttributes={targetAttribute('worldEditor', 'history')}
    />
  );
}
export const HistoryPill = memo(HistoryPillBody);
