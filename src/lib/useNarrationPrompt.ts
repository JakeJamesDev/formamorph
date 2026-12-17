import { useSettings } from '@/contexts/SettingsContext';
import { useGameData } from '@/contexts/GameDataContext';
import { resolveWorldPrompt, useWorldPromptOptOut } from '@/lib/worldPrompt';

/** The narration prompt this world actually sends: the world's own unless declined, else the preset's. */
export function useNarrationPrompt(): string {
  const { worldOverview, worldId } = useGameData();
  const { systemPrompt: presetSystemPrompt } = useSettings();
  const { applyWorldPrompt } = useWorldPromptOptOut();
  return resolveWorldPrompt(worldOverview, 'narration', presetSystemPrompt, !applyWorldPrompt(worldId));
}
