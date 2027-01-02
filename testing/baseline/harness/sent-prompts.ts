// The app's prompt texts as its Default preset holds them: the canonical texts with their Locked Chips. A probe that
// builds an app request starts from these, since a text without its Reply Format chip sends no reply format.
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { placeLockedChips } from '@/lib/lockedChips';
import type { PromptTextKey } from '@/lib/promptPresets';

export const SENT_PROMPTS = placeLockedChips(PROMPT_TEXT_DEFAULTS);

/** A candidate wording of one prompt, with the Locked Chips it lacks. */
export const withSentChips = (field: PromptTextKey, text: string): string => placeLockedChips({ [field]: text })[field] ?? text;
