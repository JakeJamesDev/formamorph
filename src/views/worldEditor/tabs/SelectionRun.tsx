import { useEffect } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorViewStore } from '@/contexts/editorViewStore';
import { useEditorMode } from '@/lib/editorMode';
import { perTabKey } from '@/lib/editorViewState';
import type { RevealTab } from '@/lib/historyReveal';
import type { MountedTab, TabRules } from './rules';
import { TAB_RULES } from './tabRules';

/**
 * Clears or replaces each selection its tab no longer keeps, after the commit. The selections, the world and the
 * adapters' answers all come from that commit. It draws nothing.
 */
export function SelectionRun({ selections, mounted }: {
  selections: Record<RevealTab, string | null>;
  mounted: Partial<Record<RevealTab, MountedTab>>;
}) {
  const { getWorldData } = useGameData();
  const { select } = useEditorActions();
  const store = useEditorViewStore();
  const { advanced } = useEditorMode();
  // No dependencies: an adapter's own state, such as a Tool draft, changes its answer and nothing else here.
  useEffect(() => {
    const world = getWorldData();
    for (const [tab, rules] of Object.entries(TAB_RULES) as [keyof typeof TAB_RULES, TabRules][]) {
      const id = selections[tab];
      if (!id) continue;
      const context = { world, view: store, mounted: mounted[tab], advanced };
      // A selection written since this commit is newer than the answer, so it stays.
      if (rules.keeps(id, context) || store.get(perTabKey('selection', tab)) !== id) continue;
      select(tab, rules.replacement(id, context));
    }
  });
  return null;
}
