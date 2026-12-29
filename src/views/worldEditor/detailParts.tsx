import { memo } from 'react';
import { useEditorSelections, useEditorView } from '@/contexts/editorViewStore';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import { ChipInsertTargetProvider } from '@/components/prompt/ChipInsertTarget';
import { ScrollArea } from '@/components/ui/scroll-area';
import WorldDetailsManager from '../../managers/WorldDetailsManager';
import type { RevealTab } from '@/lib/historyReveal';
import { DetailFooter } from '@/components/ui/detail-footer';
import { cn } from '@/lib/utils';
import { DetailPalette } from './DetailPalette';
import { useEditorTabTables, useTabParts } from './editorParts';

/** The open item's detail and its frozen footer. */

/** Desktop's frozen footer under the detail. */
export function DetailFooterPartBody() {
  const { list } = useTabParts();
  return <DetailFooter actions={list?.footer} />;
}
export const DetailFooterPart = memo(DetailFooterPartBody);

function DetailBody() {
  const { list, detailFills, findField, fieldReveal, overviewPlace, setOverviewPlace } = useTabParts();
  const { overviewTabs } = useEditorTabTables();
  const activeTab = useEditorView('activeTab');
  return (
    <div className={cn('p-3 [--panel-gutter:theme(spacing.3)]', detailFills && 'flex flex-1 min-h-0 flex-col')}>
      {activeTab === 'overview' && (
        <WorldDetailsManager
          focusField={findField}
          fieldReveal={fieldReveal}
          place={overviewPlace}
          onPlaceChange={setOverviewPlace}
          tabs={overviewTabs}
        />
      )}
      {list?.detail}
    </div>
  );
}

/** `frozen` puts the palette above the body's scroller, as the panel's top edge. */
export function DetailPanelBody({ frozen = false, capped = false }: { frozen?: boolean; capped?: boolean }) {
  const { detailFills } = useTabParts();
  const activeTab = useEditorView('activeTab');
  const selections = useEditorSelections();
  return (
    // A different item opens a fresh panel, so the card clears with the selection.
    <PanelErrorBoundary resetKey={`${activeTab}:${selections[activeTab as RevealTab] ?? ''}`}>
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
