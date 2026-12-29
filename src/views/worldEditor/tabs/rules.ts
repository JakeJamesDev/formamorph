import type { useGameData } from '@/contexts/GameDataContext';
import type { EditorViewStore } from '@/lib/editorViewState';

/** The two questions a tab answers about a selection, for a tab that is open or hidden. */

export interface RuleContext {
  world: ReturnType<ReturnType<typeof useGameData>['getWorldData']>;
  /** The tab state a rule reads beside the world. */
  view: Pick<EditorViewStore, 'get'>;
  /** The editor mode, which decides which rows a tree draws. */
  advanced: boolean;
}

export interface TabRules {
  /** Whether History and jumps may open `id` here. */
  opens: (id: string, context: RuleContext) => boolean;
  /** Whether `id` is still a selection here. */
  keeps: (id: string, context: RuleContext) => boolean;
  /** What replaces a selection the tab no longer keeps. */
  replacement: (id: string, context: RuleContext) => string | null;
}

/** The rules of a tab where one question answers both, and nothing replaces what it dropped. */
export function worldRules(
  holds: (id: string, world: RuleContext['world'], view: RuleContext['view'], advanced: boolean) => boolean,
): TabRules {
  const kept: TabRules['keeps'] = (id, { world, view, advanced }) => holds(id, world, view, advanced);
  return { opens: kept, keeps: kept, replacement: () => null };
}
