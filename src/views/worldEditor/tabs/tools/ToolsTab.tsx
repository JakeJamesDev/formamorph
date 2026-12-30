import { memo, useCallback } from 'react';
import { useEditorListSearch, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { useReadWorld } from '@/contexts/authoredWorldStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import { editorToolSnapshot } from '@/lib/tools/editorToolSnapshot';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldToolsDetail, useWorldToolsFooter, useWorldToolsList, useWorldToolsToolbar } from '@/managers/useWorldToolsAdapter';
import { useSelectTab } from '../useSelectTab';

/** The unsaved draft, kept in the store so it outlives the tab. */
const useToolDraft = () => ({ draft: useEditorView('toolDraft'), setDraft: useEditorViewSetter('toolDraft') });

export function ToolToolbarBody({ target }: { target?: TargetAttribute }) {
  const search = useEditorListSearch();
  const adapter = useWorldToolsToolbar({ onSelect: useSelectTab('tools'), setDraft: useEditorViewSetter('toolDraft') });
  return <>{listEditorToolbar(adapter, { search })('', { after: false, target })}</>;
}
export const ToolToolbar = memo(ToolToolbarBody);

export function ToolListBody() {
  const selectedId = useEditorView('selection:tools');
  const onSelect = useSelectTab('tools');
  const search = useEditorListSearch();
  const adapter = useWorldToolsList({ selectedId, onSelect, ...useToolDraft() });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>;
}
export const ToolList = memo(ToolListBody);

export function ToolDetailBody() {
  const selectedId = useEditorView('selection:tools');
  const onSelect = useSelectTab('tools');
  const getWorldData = useReadWorld();
  // Try It reads the world as the editor holds it, unsaved edits included.
  const snapshot = useCallback(() => editorToolSnapshot(getWorldData()), [getWorldData]);
  const detail = useWorldToolsDetail({ selectedId, onSelect, snapshot, ...useToolDraft() });
  return <>{listEditorDetail(detail, selectedId).detail}</>;
}
export const ToolDetail = memo(ToolDetailBody);

/** The Edit button under the detail. */
export function ToolFooter() {
  return <>{useWorldToolsFooter({ selectedId: useEditorView('selection:tools'), ...useToolDraft() })}</>;
}
