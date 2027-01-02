import type { ThinkingMode } from '@/contexts/SettingsContext';

/** The toggles that decide which prompt sub-tabs exist in Settings → Prompts. */
export interface PromptTabFlags {
  thinkingMode: ThinkingMode;
  choicesEnabled: boolean;
  statUpdatesEnabled: boolean;
  locationChangeEnabled: boolean;
  entityMovement: boolean;
  memoryDigests: boolean;
  characterDiaries: boolean;
  aiClock: boolean;
  describeCharacters: boolean;
  /** Scene images are available at all — i.e. image generation isn't switched off wholesale. */
  sceneImages: boolean;
}

/**
 * Which prompt sub-tabs are available for the given settings. Each tab only
 * exists while its governing feature is active. Diaries are read only by the
 * staged character pass, so the Diary tab requires Staged mode even when the
 * persisted Character Diaries flag is on.
 */
export function computePromptTabAvailability(flags: PromptTabFlags): Record<string, boolean> {
  const { thinkingMode, choicesEnabled, statUpdatesEnabled, locationChangeEnabled, entityMovement, memoryDigests, characterDiaries, describeCharacters, aiClock, sceneImages } = flags;
  return {
    narration: true,
    thinking: thinkingMode === 'precall',
    choices: choicesEnabled,
    statpick: statUpdatesEnabled,
    statupdates: statUpdatesEnabled,
    location: locationChangeEnabled,
    movecheck: locationChangeEnabled,
    narratedmove: locationChangeEnabled,
    entitylocation: locationChangeEnabled && entityMovement,
    summary: memoryDigests,
    diary: thinkingMode === 'staged' && characterDiaries,
    director: thinkingMode === 'staged',
    character: thinkingMode === 'staged',
    discover: describeCharacters,
    storyboard: thinkingMode === 'staged',
    timepassed: aiClock,
    timeopening: aiClock,
    // The world's Weather switch governs the pass, so no setting hides it.
    weather: true,
    scenetags: sceneImages,
    // Due in any world with items, so no setting hides it.
    itempick: true,
    inventory: true,
    // Due whenever the story adds an item, so no setting hides it.
    itemdescription: true,
    // Due in any world with Skills, so no setting hides it.
    skilluses: true,
  };
}
