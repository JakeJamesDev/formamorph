import type { AIRequestType } from '@/types';
import type { AnatomySource, ContextLabel } from './requestAnatomy';
import { PROMPT_TAB_REQUESTS, type PromptSurface, type PromptTab } from './promptGroups';

/**
 * Where a highlighted run in a Request Anatomy goes when it is clicked: the prompt it belongs to, the
 * editor that owns its text, and — for the narration's stacked message fields — which of them.
 *
 * Pure and shared, so the Settings hub and the in-game AI-context viewer resolve a click the same way. A
 * run names its *editor* (System Prompt, User Message, …), which every pass has one of; which prompt that
 * editor belongs to comes from the request's own type.
 */

/** Which prompt in the Settings rail owns each kind of request. A request with no tab is absent, so a run
 *  on one has nowhere to go. */
export const PROMPT_TAB_FOR_REQUEST: Partial<Record<AIRequestType, PromptTab>> = Object.fromEntries(
  (Object.entries(PROMPT_TAB_REQUESTS) as [PromptTab, AIRequestType][]).map(([tab, type]) => [type, tab]),
);

/** The narration messages the Messages view stacks, each its own field there. */
export type MessageField = 'recap' | 'now' | 'recall' | 'direction' | 'action-list' | 'effects' | 'skills' | 'inline-plan' | 'turn-plan';

// eslint-disable-next-line no-restricted-syntax -- message field ids, not text
const MESSAGE_FIELDS: readonly AnatomySource[] = ['recap', 'now', 'recall', 'direction', 'action-list', 'effects', 'skills', 'inline-plan', 'turn-plan'];

/**
 * Where a click lands: which prompt, which editor, which stacked field to scroll to and focus, and which
 * chip to reveal once there. No `surface` means the prompt's Anatomy hub — the state with no editor open.
 */
export interface PromptJumpTarget {
  tab: PromptTab;
  surface?: PromptSurface;
  field?: MessageField;
  /** The affix-free token of the chip to scroll to and ring on arrival. */
  chip?: string;
}

/**
 * Resolve one authored run to the editor that owns its text, or null when nothing owns it. Assembled runs
 * are never passed here — see {@link resolveContextJump} for the few whose content another prompt wrote.
 */
export function resolvePromptJump(source: AnatomySource, type: AIRequestType): PromptJumpTarget | null {
  // These ride the narration exchange and are edited on the Narration prompt, whatever pass a
  // capture carrying them belongs to.
  if (MESSAGE_FIELDS.includes(source)) {
    return { tab: 'narration', surface: 'messages', field: source as MessageField };
  }
  const tab = PROMPT_TAB_FOR_REQUEST[type];
  if (!tab) return null;
  return { tab, surface: source === 'user-template' ? 'user' : 'system' };
}

/** The same jump, plus the chip to reveal — where the run is one chip's value rather than the prose
 *  around it. Null wherever the template's own editor has nowhere to open. */
export function resolveChipJump(
  source: AnatomySource,
  type: AIRequestType,
  chip: string,
): PromptJumpTarget | null {
  const target = resolvePromptJump(source, type);
  return target ? { ...target, chip } : null;
}

/**
 * Which prompt wrote the content behind each assembled run. Following one goes to that prompt's Anatomy
 * hub, so the hub reads as a map of the turn: a block here, the request that produced it one click away.
 *
 * Absent labels are absent for one of two reasons. Most name content nobody authored — the player's own
 * action, the turns already played, their notes, the directive a Thinking mode adds — so a chip for one of
 * those stays inert. `narration`, `scene-cast` and `turn-plan` do have an author, but every run carrying them
 * comes from a template chip (`<NARRATION>`, `<IN FRAME>`, `<TURN PLAN>`). Its click already goes to the more
 * specific place: its own placement in the editor that holds it. An owner row for one could never fire.
 */
/* eslint-disable no-restricted-syntax -- context label and prompt tab ids, not text */
export const CONTEXT_OWNER: Partial<Record<ContextLabel, PromptTab>> = {
  'character-brief': 'character',
  intents: 'character',
  'diary-brief': 'diary',
  condensed: 'summary',
};
/* eslint-enable no-restricted-syntax */

/** The prompt whose anatomy an assembled run leads to, or null where nothing wrote it. */
export function resolveContextJump(label: ContextLabel): PromptJumpTarget | null {
  const tab = CONTEXT_OWNER[label];
  return tab ? { tab } : null;
}
