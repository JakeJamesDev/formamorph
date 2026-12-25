/**
 * Detects whether anything Settings' Simple mode hides is holding a non-default value, so the mode select
 * can say so. Its field list is the enumeration of what Simple hides; the gates themselves live at the
 * rows' call sites in `SettingsModal`.
 *
 * The caller passes only the fields Advanced would actually show it: several hidden rows render under a
 * condition of their own (the ComfyUI workflow only for ComfyUI, Native Reasoning only under Native
 * thinking), and a marker promising a row that Advanced then doesn't draw is worse than no marker. Fields
 * left out are not compared.
 *
 * Auto-detected values are excluded outright: Context Window is filled in on connect, so it says nothing
 * about what the player chose. Two fields arrive pre-compared because their defaults live in heavier
 * modules — the ComfyUI workflow graph and the active prompt preset.
 */
import {
  DEFAULT_DIARY_ENTRY_LIMIT,
  DEFAULT_DIARY_PRIORITY,
  DEFAULT_LIMIT_MEMORIES,
  DEFAULT_MAX_TOKENS,
  DEFAULT_MEMORY_LIMIT,
  DEFAULT_MEMORY_PRIORITY,
  DEFAULT_SEMANTIC_LORE,
  DEFAULT_AI_CLOCK,
  DEFAULT_TOOLS_ENABLED,
  DEFAULT_IMAGE_PORTRAIT_WIDTH, DEFAULT_IMAGE_PORTRAIT_HEIGHT,
  DEFAULT_IMAGE_LANDSCAPE_WIDTH, DEFAULT_IMAGE_LANDSCAPE_HEIGHT,
} from '@/contexts/settingsDefaults';
import type { ParagraphLimit, ReasoningEffort } from '@/contexts/SettingsContext';
import { reasoningRuledOut, toolsSupported, type ReasoningCapability } from '@/lib/reasoningEffort';
import { FLAT_HOURS_PER_TURN } from '@/lib/gameClock';

export interface SettingsAdvancedInput {
  // Display → Narration
  paragraphLimit: ParagraphLimit;
  markdownOutput: boolean;
  stripLinksAndImages: boolean;
  // Output → Reasoning
  reasoningEffort: ReasoningEffort;
  limitActiveCharacters: boolean;
  activeCharacterLimit: number;
  // Output → Tools
  toolsEnabled: boolean;
  // Output → Memory
  memoryDigests: boolean;
  limitMemories: boolean;
  memoryLimit: number;
  memoryPriority: number;
  sceneRecall: boolean;
  timeContext: boolean;
  aiClock: boolean;
  fixedTurnHours: number;
  semanticLore: boolean;
  // Output → Characters
  characterDiaries: boolean;
  limitDiaryEntries: boolean;
  diaryEntryLimit: number;
  diaryPriority: number;
  /** Its shipped default is seeded from `characterDiaries`, so it is compared against that, not a constant. */
  describeCharacters: boolean;
  // Output → Performance
  concurrentTurnRequests: boolean;
  // Display → Inspection
  showReasoning: boolean;
  showSilentRequests: boolean;
  // Endpoints → Text
  maxTokens: number;
  // Endpoints → Image
  imagePortraitWidth: number;
  imagePortraitHeight: number;
  imageLandscapeWidth: number;
  imageLandscapeHeight: number;
  /** The ComfyUI workflow differs from the shipped graph. */
  imageWorkflowCustom: boolean;
  imageInvokeBoard: string;
  imageInvokeEncoder: string;
  imageInvokeVae: string;
  /** A user-made prompt preset is active, so the hidden Prompts tab holds edits. */
  promptPresetCustom: boolean;
}

/** Every hidden field's shipped default. Guarded against the live context defaults in this module's test. */
export const HIDDEN_SETTING_DEFAULTS = {
  // eslint-disable-next-line no-restricted-syntax -- a setting value id
  paragraphLimit: 'auto',
  markdownOutput: true,
  stripLinksAndImages: true,
  // eslint-disable-next-line no-restricted-syntax -- a setting value id
  reasoningEffort: 'auto',
  limitActiveCharacters: true,
  activeCharacterLimit: 5,
  toolsEnabled: DEFAULT_TOOLS_ENABLED,
  memoryDigests: true,
  limitMemories: DEFAULT_LIMIT_MEMORIES,
  memoryLimit: DEFAULT_MEMORY_LIMIT,
  memoryPriority: DEFAULT_MEMORY_PRIORITY,
  sceneRecall: false,
  timeContext: false,
  aiClock: DEFAULT_AI_CLOCK,
  fixedTurnHours: FLAT_HOURS_PER_TURN,
  semanticLore: DEFAULT_SEMANTIC_LORE,
  characterDiaries: false,
  limitDiaryEntries: true,
  diaryEntryLimit: DEFAULT_DIARY_ENTRY_LIMIT,
  diaryPriority: DEFAULT_DIARY_PRIORITY,
  describeCharacters: false,
  concurrentTurnRequests: true,
  showReasoning: true,
  showSilentRequests: false,
  maxTokens: DEFAULT_MAX_TOKENS,
  imagePortraitWidth: DEFAULT_IMAGE_PORTRAIT_WIDTH,
  imagePortraitHeight: DEFAULT_IMAGE_PORTRAIT_HEIGHT,
  imageLandscapeWidth: DEFAULT_IMAGE_LANDSCAPE_WIDTH,
  imageLandscapeHeight: DEFAULT_IMAGE_LANDSCAPE_HEIGHT,
  imageWorkflowCustom: false,
  imageInvokeBoard: '',
  imageInvokeEncoder: '',
  imageInvokeVae: '',
  promptPresetCustom: false,
} satisfies SettingsAdvancedInput;

export function settingsUseAdvancedValues(s: Partial<SettingsAdvancedInput>): boolean {
  return (Object.keys(s) as (keyof SettingsAdvancedInput)[]).some((k) => {
    // Turning on diaries seeds this one on, so that reading is the default rather than a choice — and
    // diaries raise the marker on their own account anyway.
    if (k === 'describeCharacters') return s.describeCharacters !== (s.characterDiaries ?? false);
    return s[k] !== HIDDEN_SETTING_DEFAULTS[k];
  });
}

type SectionField =
  | 'paragraphLimit' | 'markdownOutput' | 'stripLinksAndImages' | 'showReasoning' | 'showSilentRequests'
  | 'reasoningEffort' | 'limitActiveCharacters' | 'activeCharacterLimit' | 'toolsEnabled'
  | 'memoryDigests' | 'limitMemories' | 'memoryLimit' | 'memoryPriority' | 'sceneRecall' | 'timeContext' | 'aiClock' | 'fixedTurnHours'
  | 'semanticLore' | 'describeCharacters' | 'characterDiaries'
  | 'limitDiaryEntries' | 'diaryEntryLimit' | 'diaryPriority' | 'concurrentTurnRequests';

/**
 * The Display and Output fields the marker compares. Native Reasoning and Tools are left out where the
 * active endpoint rules their rows out, so a stored value there promises no row.
 */
export function sectionHiddenFields(
  s: Pick<SettingsAdvancedInput, SectionField> & { reasoningCapability: ReasoningCapability | null },
): Partial<SettingsAdvancedInput> {
  return {
    paragraphLimit: s.paragraphLimit, markdownOutput: s.markdownOutput, stripLinksAndImages: s.stripLinksAndImages,
    showReasoning: s.showReasoning, showSilentRequests: s.showSilentRequests,
    ...(reasoningRuledOut(s.reasoningCapability) ? {} : { reasoningEffort: s.reasoningEffort }),
    limitActiveCharacters: s.limitActiveCharacters, activeCharacterLimit: s.activeCharacterLimit,
    ...(toolsSupported(s.reasoningCapability) ? { toolsEnabled: s.toolsEnabled } : {}),
    memoryDigests: s.memoryDigests, limitMemories: s.limitMemories, memoryLimit: s.memoryLimit,
    memoryPriority: s.memoryPriority, sceneRecall: s.sceneRecall, timeContext: s.timeContext, aiClock: s.aiClock,
    // Time Per Turn has a row only while Measured Clock is off.
    ...(s.aiClock ? {} : { fixedTurnHours: s.fixedTurnHours }),
    semanticLore: s.semanticLore, describeCharacters: s.describeCharacters,
    characterDiaries: s.characterDiaries, limitDiaryEntries: s.limitDiaryEntries,
    diaryEntryLimit: s.diaryEntryLimit, diaryPriority: s.diaryPriority,
    concurrentTurnRequests: s.concurrentTurnRequests,
  };
}
