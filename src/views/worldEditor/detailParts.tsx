import { memo, useContext, useMemo } from 'react';
import { useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import { ChipInsertTargetProvider } from '@/components/prompt/ChipInsertTarget';
import { ScrollArea } from '@/components/ui/scroll-area';
import WorldDetailsManager from '../../managers/WorldDetailsManager';
import { perTabKey } from '@/lib/editorViewState';
import type { RevealTab } from '@/lib/historyReveal';
import { DetailFooter } from '@/components/ui/detail-footer';
import { cn } from '@/lib/utils';
import { DetailPalette } from './DetailPalette';
import { DetailFillsContext, FieldRevealContext, shownSubTab, useEditorTabTables } from './editorParts';
import { splitTab } from './tabs/splitTabs';

/** The open item's detail and its frozen footer. */

/** Desktop's frozen footer under the detail. */
export function DetailFooterPartBody() {
  const activeTab = useEditorView('activeTab');
  const split = splitTab(activeTab);
  return <DetailFooter actions={split?.Footer ? <split.Footer /> : undefined} />;
}
export const DetailFooterPart = memo(DetailFooterPartBody);

function DetailBody() {
  const detailFills = useContext(DetailFillsContext);
  const split = splitTab(useEditorView('activeTab'));
  return (
    <div className={cn('p-3 [--panel-gutter:theme(spacing.3)]', detailFills && 'flex flex-1 min-h-0 flex-col')}>
      {split ? <split.Detail /> : <OverviewDetail />}
    </div>
  );
}

/** The Overview's right column. */
function OverviewDetail() {
  const { overviewTabs } = useEditorTabTables();
  const kept = useEditorView('overviewPlace');
  // Simple mode shows Details; the kept place returns with Advanced.
  const place = useMemo(() => {
    const tab = shownSubTab(overviewTabs, kept.tab, 'details');
    return tab === kept.tab ? kept : { ...kept, tab };
  }, [overviewTabs, kept]);
  return (
    <WorldDetailsManager
      focusField={useEditorView('findField')}
      fieldReveal={useContext(FieldRevealContext)}
      place={place}
      onPlaceChange={useEditorViewSetter('overviewPlace')}
      tabs={overviewTabs}
    />
  );
}

/** `frozen` puts the palette above the body's scroller, as the panel's top edge. */
export function DetailPanelBody({ frozen = false, capped = false }: { frozen?: boolean; capped?: boolean }) {
  const detailFills = useContext(DetailFillsContext);
  const activeTab = useEditorView('activeTab');
  const selectedId = useEditorView(perTabKey('selection', activeTab as RevealTab));
  return (
    // A different item opens a fresh panel, so the card clears with the selection.
    <PanelErrorBoundary resetKey={`${activeTab}:${selectedId ?? ''}`}>
      <ChipInsertTargetProvider>
        {frozen ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <DetailPalette capped={capped} />
            {detailFills ? <DetailBody /> : <ScrollArea landingRoom className="min-h-0 flex-1"><DetailBody /></ScrollArea>}
          </div>
        ) : <><DetailPalette capped={capped} /><DetailBody /></>}
      </ChipInsertTargetProvider>
    </PanelErrorBoundary>
  );
}
export const DetailPanel = memo(DetailPanelBody);
