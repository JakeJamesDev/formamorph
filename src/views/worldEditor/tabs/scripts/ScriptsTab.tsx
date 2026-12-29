import { memo, useCallback } from 'react';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldScriptsDetail, useWorldScriptsList, useWorldScriptsToolbar } from '@/managers/useWorldScriptsAdapter';
import { useSelectTab } from '../useSelectTab';

export function ScriptToolbarBody({ target }: { target?: TargetAttribute }) {
  const search = useEditorListSearch();
  const adapter = useWorldScriptsToolbar({
    onSelect: useSelectTab('scripts'),
    setFocusKey: useEditorViewSetter('scriptFocus'),
    view: useEditorView('scriptsView'),
    collapse: useEditorTabCollapse('scripts'),
  });
  return <>{listEditorToolbar(adapter, { search })('', { after: false, target })}</>;
}
export const ScriptToolbar = memo(ScriptToolbarBody);

export function ScriptListBody() {
  const selectedId = useEditorView('selection:scripts');
  const onSelect = useSelectTab('scripts');
  const search = useEditorListSearch();
  const adapter = useWorldScriptsList({
    selectedId,
    onSelect,
    setFocusKey: useEditorViewSetter('scriptFocus'),
    collapse: useEditorTabCollapse('scripts'),
    view: useEditorView('scriptsView'),
    setView: useEditorViewSetter('scriptsView'),
    refused: useEditorView('scriptRefused'),
    setRefused: useEditorViewSetter('scriptRefused'),
  });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>;
}
export const ScriptList = memo(ScriptListBody);

export function ScriptDetailBody() {
  const selectedId = useEditorView('selection:scripts');
  const adapter = useWorldScriptsDetail({ focusKey: useEditorView('scriptFocus') });
  return <>{listEditorDetail(adapter, selectedId).detail}</>;
}
export const ScriptDetail = memo(ScriptDetailBody);

/** The way to the script's owner, under the detail. */
export function ScriptFooterBody() {
  const selectedId = useEditorView('selection:scripts');
  const adapter = useWorldScriptsDetail({ focusKey: null });
  return <>{listEditorDetail(adapter, selectedId).footer}</>;
}
export const ScriptFooter = memo(ScriptFooterBody);
