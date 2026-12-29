import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorRows } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldEffectsDetail, useWorldEffectsList, useWorldEffectsToolbar } from '@/managers/useWorldEffectsAdapter';
import { useEditorTabTables } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';

export function EffectToolbarBody({ target }: { target?: TargetAttribute }) {
  const search = useEditorListSearch();
  const adapter = useWorldEffectsToolbar({ onSelect: useSelectTab('effects'), collapse: useEditorTabCollapse('effects') });
  return <>{listEditorToolbar(adapter, { search })('', { after: false, target })}</>;
}
export const EffectToolbar = memo(EffectToolbarBody);

export function EffectListBody() {
  const selectedId = useEditorView('selection:effects');
  const onSelect = useSelectTab('effects');
  const search = useEditorListSearch();
  const adapter = useWorldEffectsList({ selectedId, onSelect, collapse: useEditorTabCollapse('effects') });
  const { list } = useListEditorRows(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>;
}
export const EffectList = memo(EffectListBody);

export function EffectDetailBody() {
  const selectedId = useEditorView('selection:effects');
  const onSelect = useSelectTab('effects');
  const { showTab } = useEditorActions();
  const { effectTabs } = useEditorTabTables();
  const effectTab = useEditorView('effectTab');
  const detail = useWorldEffectsDetail({
    onSelect,
    // Simple mode hides some of the panel's tabs. The choice is kept, so Advanced returns to it.
    tab: effectTabs.some((t) => t.value === effectTab) ? effectTab : 'profile',
    onTabChange: useEditorViewSetter('effectTab'),
    onOpenSkills: useCallback(() => showTab('skills'), [showTab]),
    focusField: useEditorView('findField'),
  });
  return <>{listEditorDetail(detail, selectedId).detail}</>;
}
export const EffectDetail = memo(EffectDetailBody);
