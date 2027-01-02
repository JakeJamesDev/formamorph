// The effects chips that a world's own stat prompt lacks, while the world has items or Skills that need them.
import type { Effect, Entity, Item, Skill, Stat, WorldOverview } from '@/types';
import { itemMovesStats } from './inventory';
import { lacksShippedChip } from './missingChip';
import { ITEM_EFFECTS_CHIP, SKILL_EFFECTS_CHIP } from './promptVariables';
import { skillStatIds } from './skillPass';
import { SHIPPED_PROMPT_DEFAULTS, worldPrompt } from './worldPrompt';

export type EffectsChip = typeof ITEM_EFFECTS_CHIP | typeof SKILL_EFFECTS_CHIP;

/** What decides which effects chips a world needs. */
interface EffectsWorld {
  items?: readonly Item[];
  skills?: readonly Skill[];
  effects?: readonly Effect[];
  stats?: readonly Stat[];
  entities?: readonly Pick<Entity, 'stats'>[];
}

/** The missing chips in the order of the shipped prompt. Empty while the world's stat prompt is off or blank. */
export function missingEffectsChips(
  overview: WorldOverview, { items = [], skills = [], effects = [], stats = [], entities = [] }: EffectsWorld,
): EffectsChip[] {
  const text = worldPrompt(overview, 'statUpdates');
  if (text === null) return [];
  const lacks = (chip: EffectsChip) => lacksShippedChip(text, SHIPPED_PROMPT_DEFAULTS.statUpdates, chip);
  // The Skill Effects chip names only stats in the request, so an unpicked or deleted stat does not count.
  const known = new Set([...stats, ...entities.flatMap((entity) => entity.stats ?? [])].map(({ id }) => id));
  const movesStats = (skill: Skill) => {
    const { own, reached } = skillStatIds(skill, effects);
    return [...own, ...reached].some((id) => known.has(id));
  };
  return [
    ...(items.some(itemMovesStats) && lacks(ITEM_EFFECTS_CHIP) ? [ITEM_EFFECTS_CHIP] as const : []),
    ...(skills.some(movesStats) && lacks(SKILL_EFFECTS_CHIP) ? [SKILL_EFFECTS_CHIP] as const : []),
  ];
}
