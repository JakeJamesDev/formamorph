import { memo, useEffect } from 'react';
import { buildWorldData, useReadWorld, useWorldSelect } from '@/contexts/authoredWorldStore';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorSelections, useEditorView, useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorMode } from '@/lib/editorMode';
import { perTabKey } from '@/lib/editorViewState';
import type { TabRules } from './rules';
import { TAB_RULES } from './tabRules';
import { useRuleInputs } from './useRuleInputs';

/** Clears or replaces each selection its tab no longer keeps, after the commit. It draws nothing. */
export function SelectionRunBody() {
  const selections = useEditorSelections();
  const readWorld = useReadWorld();
  const { select } = useEditorActions();
  const store = useEditorViewStore();
  const { advanced } = useEditorMode();
  // So a change to one of the rules' inputs alone runs the check.
  useRuleInputs();
  useEditorView('listFilter');
  /** Each selection its tab no longer keeps, with what replaces it. */
  const repairs = (world: ReturnType<typeof readWorld>) => {
    const context = { world, view: store, advanced };
    return (Object.entries(TAB_RULES) as [keyof typeof TAB_RULES, TabRules][]).flatMap(([tab, rules]) => {
      const id = selections[tab];
      return !id || rules.keeps(id, context) ? [] : [{ tab, id, next: rules.replacement(id, context) }];
    });
  };
  // An edit redraws this only when it changes what needs a repair.
  useWorldSelect((world) => JSON.stringify(repairs(buildWorldData(world))));
  // No dependencies: each render above can change an answer.
  useEffect(() => {
    for (const { tab, id, next } of repairs(readWorld())) {
      // A selection written since this commit is newer than the answer, so it stays.
      if (store.get(perTabKey('selection', tab)) === id) select(tab, next);
    }
  });
  return null;
}
export const SelectionRun = memo(SelectionRunBody);
