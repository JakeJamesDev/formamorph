import { memo, useCallback } from 'react';
import { useEditorListSearch, useEditorView } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldOptionsDetail, useWorldOptionsList, useWorldOptionsToolbar } from '@/managers/useWorldOptionsAdapter';
import { useSelectTab } from '../useSelectTab';

export function OptionToolbarBody({ target }: { target?: TargetAttribute }) {
  const search = useEditorListSearch();
  const adapter = useWorldOptionsToolbar({ onSelect: useSelectTab('options') });
  return <>{listEditorToolbar(adapter, { search })('', { after: false, target })}</>;
}
export const OptionToolbar = memo(OptionToolbarBody);

export function OptionListBody() {
  const selectedId = useEditorView('selection:options');
  const onSelect = useSelectTab('options');
  const search = useEditorListSearch();
  const { list } = useListEditorList(useWorldOptionsList({ selectedId, onSelect }), { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>;
}
export const OptionList = memo(OptionListBody);

export function OptionDetailBody() {
  const selectedId = useEditorView('selection:options');
  return <>{listEditorDetail(useWorldOptionsDetail(), selectedId).detail}</>;
}
export const OptionDetail = memo(OptionDetailBody);
