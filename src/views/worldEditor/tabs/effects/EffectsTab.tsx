import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldEffectsDetail, useWorldEffectsList } from '@/managers/useWorldEffectsAdapter';
import { useEditorTabTables } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';

function useEffectsList(selectedId: string | null) {
  const onSelect = useSelectTab('effects');
  const search = useEditorListSearch();
  const adapter = useWorldEffectsList({ selectedId, onSelect, collapse: useEditorTabCollapse('effects') });
  return { ...useListEditorList(adapter, { selectedId, onSelect, search }), onSelect };
}

export function EffectToolbarBody({ target }: { target?: TargetAttribute }) {
  // The toolbar draws no selection, so selecting an Effect leaves it alone.
  return <>{useEffectsList(null).toolbar('', { after: false, target })}</>;
}
export const EffectToolbar = memo(EffectToolbarBody);

export function EffectListBody() {
  const { list, onSelect } = useEffectsList(useEditorView('selection:effects'));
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
