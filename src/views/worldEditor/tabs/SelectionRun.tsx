import { useEffect } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorSelections, useEditorView, useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorMode } from '@/lib/editorMode';
import { perTabKey } from '@/lib/editorViewState';
import type { TabRules } from './rules';
import { TAB_RULES } from './tabRules';
import { useRuleInputs } from './useRuleInputs';

/** Clears or replaces each selection its tab no longer keeps, after the commit. It draws nothing. */
export function SelectionRun() {
  const selections = useEditorSelections();
  const { getWorldData } = useGameData();
  const { select } = useEditorActions();
  const store = useEditorViewStore();
  const { advanced } = useEditorMode();
  // So a change to one of the rules' inputs alone runs the check.
  useRuleInputs();
  useEditorView('listFilter');
  // No dependencies: each render above can change an answer.
  useEffect(() => {
    const world = getWorldData();
    for (const [tab, rules] of Object.entries(TAB_RULES) as [keyof typeof TAB_RULES, TabRules][]) {
      const id = selections[tab];
      if (!id) continue;
      const context = { world, view: store, advanced };
      // A selection written since this commit is newer than the answer, so it stays.
      if (rules.keeps(id, context) || store.get(perTabKey('selection', tab)) !== id) continue;
      select(tab, rules.replacement(id, context));
    }
  });
  return null;
}
