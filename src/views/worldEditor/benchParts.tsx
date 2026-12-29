import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Panel, PanelResizeHandle } from 'react-resizable-panels';
import { TestBench } from '@/components/editor/TestBench';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import { Card } from '@/components/ui/card';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '@/lib/useIsMobile';
import { useBench } from './editorParts';

/** The Test Bench in each place it can sit. */

export function BenchPanelBody() {
  const bench = useBench();
  return (
    <PanelErrorBoundary>
      <TestBench {...bench.panelProps} />
    </PanelErrorBoundary>
  );
}
export const BenchPanel = memo(BenchPanelBody);

/** Desktop's third pane, while the Bench is docked there. */
export function BenchDockBody() {
  const { docked } = useBench();
  if (!docked) return null;
  return (
    <>
      <PanelResizeHandle className="w-1 bg-secondary cursor-col-resize" />
      <Panel id="editor-bench" order={3} defaultSize={28} minSize={20}>
        <div className="h-full p-3">
          <Card className="h-full overflow-hidden"><BenchPanel /></Card>
        </div>
      </Panel>
    </>
  );
}
export const BenchDock = memo(BenchDockBody);

/** Mobile has no room for a third pane, so the Bench arrives as a full-height sheet over the editor. */
export function BenchDrawerBody() {
  const { t } = useTranslation('editor');
  const bench = useBench();
  const isMobile = useIsMobile();
  if (!isMobile) return null;
  return (
    <Drawer open={bench.open} onOpenChange={(open) => { if (!open) bench.closeBench(); }}>
      <DrawerContent className="h-[92dvh]">
        <DrawerTitle className="sr-only">{t(($) => $.editor.worldEditor.testBench)}</DrawerTitle>
        <div className="min-h-0 flex-grow"><BenchPanel /></div>
      </DrawerContent>
    </Drawer>
  );
}
export const BenchDrawer = memo(BenchDrawerBody);
