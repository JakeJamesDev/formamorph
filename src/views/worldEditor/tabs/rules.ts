import type { useGameData } from '@/contexts/GameDataContext';

/** The two questions a tab answers about a selection, for a tab that is open or hidden. */

/** What an unsplit tab's mounted adapter answers, from the commit that made it. */
export interface MountedTab {
  holds: (id: string) => boolean;
  replacement?: (id: string) => string | null;
}

export interface RuleContext {
  world: ReturnType<ReturnType<typeof useGameData>['getWorldData']>;
  /** Unset for a split tab, whose rules read the world alone. */
  mounted?: MountedTab;
}

export interface TabRules {
  /** Whether History and jumps may open `id` here. */
  opens: (id: string, context: RuleContext) => boolean;
  /** Whether `id` is still a selection here. */
  keeps: (id: string, context: RuleContext) => boolean;
  /** What replaces a selection the tab no longer keeps. */
  replacement: (id: string, context: RuleContext) => string | null;
}

/** A split tab's rules: the world alone answers, and nothing replaces what it dropped. */
export function worldRules(holds: (id: string, world: RuleContext['world']) => boolean): TabRules {
  const kept: TabRules['keeps'] = (id, { world }) => holds(id, world);
  return { opens: kept, keeps: kept, replacement: () => null };
}

/** An unsplit tab asks its adapter, which the interim host keeps mounted. */
export const interimRules: TabRules = {
  opens: (id, { mounted }) => !!mounted?.holds(id),
  keeps: (id, { mounted }) => !mounted || mounted.holds(id),
  replacement: (id, { mounted }) => mounted?.replacement?.(id) ?? null,
};
