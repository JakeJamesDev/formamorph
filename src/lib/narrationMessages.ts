// Which of the narration's messages a Thinking mode leaves out. The narration pass, the action box and Settings all ask here.
import type { ThinkingMode } from '@/contexts/SettingsContext';
import { templateChipKeys } from './promptTemplate';
import { SKILLS_CHIP, TURN_PLAN_CHIP } from './promptVariables';

/** The messages that a Thinking mode can leave out. Every other message goes out in each mode that has its data. */
export type SkippableMessage = 'user' | 'direction' | 'action-list' | 'effects';

/** True when `thinkingMode` leaves out `message`, whose text is `template`. A user message that holds the Skills or the
 *  Turn Plan chip goes out in every mode, since the author placed turn data in it. */
export function modeSkipsMessage(thinkingMode: ThinkingMode, message: SkippableMessage, template: string): boolean {
  if (thinkingMode === 'off') return false;
  if (message !== 'user') return true;
  const chips = templateChipKeys(template);
  return !chips.has(SKILLS_CHIP) && !chips.has(TURN_PLAN_CHIP);
}
