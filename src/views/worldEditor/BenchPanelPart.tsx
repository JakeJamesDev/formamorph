import { memo } from 'react';
import { TestBench } from '@/components/editor/TestBench';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import { useEditorView } from '@/contexts/editorViewStore';

/** The Test Bench's full panel, in whichever place holds it. */
export function BenchPanelBody() {
  const panel = useEditorView('benchPanel');
  const issues = useEditorView('benchIssues');
  if (!panel || !issues) return null;
  return (
    <PanelErrorBoundary>
      <TestBench {...panel} issues={issues} />
    </PanelErrorBoundary>
  );
}
export const BenchPanel = memo(BenchPanelBody);
