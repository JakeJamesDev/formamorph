import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldSkillsDetail, useWorldSkillsList } from '@/managers/useWorldSkillsAdapter';
import { useEditorTabTables } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';

function useSkillsList(selectedId: string | null) {
  const onSelect = useSelectTab('skills');
  const search = useEditorListSearch();
  const adapter = useWorldSkillsList({ selectedId, onSelect, collapse: useEditorTabCollapse('skills') });
  return { ...useListEditorList(adapter, { selectedId, onSelect, search }), onSelect };
}

export function SkillToolbarBody({ target }: { target?: TargetAttribute }) {
  // The toolbar draws no selection, so selecting a Skill leaves it alone.
  return <>{useSkillsList(null).toolbar('', { after: false, target })}</>;
}
export const SkillToolbar = memo(SkillToolbarBody);

export function SkillListBody() {
  const { list, onSelect } = useSkillsList(useEditorView('selection:skills'));
  const back = useCallback(() => onSelect(null), [onSelect]);
  return <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>;
}
export const SkillList = memo(SkillListBody);

export function SkillDetailBody() {
  const selectedId = useEditorView('selection:skills');
  const onSelect = useSelectTab('skills');
  const { showTab } = useEditorActions();
  const { skillTabs } = useEditorTabTables();
  const skillTab = useEditorView('skillTab');
  const detail = useWorldSkillsDetail({
    onSelect,
    // Simple mode hides some of the panel's tabs. The choice is kept, so Advanced returns to it.
    tab: skillTabs.some((t) => t.value === skillTab) ? skillTab : 'profile',
    onTabChange: useEditorViewSetter('skillTab'),
    onOpenEffects: useCallback(() => showTab('effects'), [showTab]),
    focusField: useEditorView('findField'),
  });
  return <>{listEditorDetail(detail, selectedId).detail}</>;
}
export const SkillDetail = memo(SkillDetailBody);
