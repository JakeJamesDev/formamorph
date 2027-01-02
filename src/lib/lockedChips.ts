// Placement of the Locked Chips: the steps that bring a preset's prompts up to date with the chips.
import type { PromptTextKey, PromptValues } from './promptPresets';
import { templateChipKeys } from './promptTemplate';
import { REPLY_FORMAT_CHIP } from './promptVariables';

/** One Locked Chip at the end of one prompt text, with the blank space that separates it from the text. */
interface ChipPlacement {
  field: PromptTextKey;
  gap: string;
  chip: string;
}

const replyFormat = (field: PromptTextKey, gap = '\n\n'): ChipPlacement => ({ field, gap, chip: REPLY_FORMAT_CHIP });

/** The placement steps in order. A released step never changes: a stored preset list counts the steps it has had. */
const STEPS: readonly (readonly ChipPlacement[])[] = [
  [
    // The Stat Pick's format continues the prompt's last list.
    replyFormat('statPickPrompt', '\n'),
    replyFormat('itemPickPrompt'),
    replyFormat('inventoryUserPrompt'),
    replyFormat('skillUsesUserPrompt'),
    replyFormat('timePassedUserPrompt'),
    replyFormat('weatherUserPrompt'),
    replyFormat('entityLocationUserPrompt'),
  ],
];

/** The number of placement steps, which every save writes as the stored preset list's mark. */
export const LOCKED_CHIP_MARK = STEPS.length;

/**
 * `values` with the chips of every step above `mark`, each at the end of its text.
 * Runs after section styling, so no section closes around a chip. A field the preset lacks, and a prompt that
 * already holds the chip, stay as they are.
 */
export function placeLockedChips<T extends Partial<PromptValues>>(values: T, mark = 0): T {
  const placed: Partial<PromptValues> = { ...values };
  for (const { field, gap, chip } of STEPS.slice(mark).flat()) {
    const text = placed[field];
    if (typeof text === 'string' && !templateChipKeys(text).has(chip)) placed[field] = `${text}${gap}${chip}`;
  }
  return placed as T;
}
