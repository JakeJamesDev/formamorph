import type { useGameData } from '@/contexts/GameDataContext';
import type { EditorViewStore } from '@/lib/editorViewState';

/** The two questions a tab answers about a selection, for a tab that is open or hidden. */

/** What an unsplit tab's mounted adapter answers, from the commit that made it. */
export interface MountedTab {
  holds: (id: string) => boolean;
  replacement?: (id: string) => string | null;
}

export interface RuleContext {
  world: ReturnType<ReturnType<typeof useGameData>['getWorldData']>;
  /** The tab state a rule reads beside the world. */
  view: Pick<EditorViewStore, 'get'>;
  /** Unset for a split tab, whose rules need no mounted tab. */
  mounted?: MountedTab;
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

/** A split tab's rules: the world, tab state and editor mode answer, and nothing replaces what it dropped. */
export function worldRules(
  holds: (id: string, world: RuleContext['world'], view: RuleContext['view'], advanced: boolean) => boolean,
): TabRules {
  const kept: TabRules['keeps'] = (id, { world, view, advanced }) => holds(id, world, view, advanced);
  return { opens: kept, keeps: kept, replacement: () => null };
}

/** An unsplit tab asks its adapter, which the interim host keeps mounted. */
export const interimRules: TabRules = {
  opens: (id, { mounted }) => !!mounted?.holds(id),
  keeps: (id, { mounted }) => !mounted || mounted.holds(id),
  replacement: (id, { mounted }) => mounted?.replacement?.(id) ?? null,
};
