/** The focus a panel reports while it shows a page with no item of its own. */
import { storedWorldPrompt, type WorldPromptKind } from '@/lib/worldPrompt';
import type { WorldOverview } from '@/types';
import { focusOn, type HelpFocus } from './helpFocus';
import { DETAILS_SOURCE_ID, EQUIPMENT_SOURCE_ID } from './sharedPages';
import { EQUIPMENT_NAME } from './worldKinds/equipmentKind';
import { OVERRIDE_PROMPTS } from './worldKinds/promptFields';
import { WORLD_DETAILS_NAME } from './worldKinds/worldDetailsKind';

// eslint-disable-next-line no-restricted-syntax -- kind id, not text
export const DETAILS_FOCUS: HelpFocus = focusOn('details', { id: DETAILS_SOURCE_ID, name: WORLD_DETAILS_NAME });

// eslint-disable-next-line no-restricted-syntax -- kind id, not text
export const EQUIPMENT_FOCUS: HelpFocus = focusOn('equipment', { id: EQUIPMENT_SOURCE_ID, name: EQUIPMENT_NAME });

/** The Overview's right column: the shown custom prompt, else the World details. A prompt with no text has no page. */
export function overviewFocus(tab: 'details' | 'prompts', kind: WorldPromptKind, overview: WorldOverview): HelpFocus {
  if (tab !== 'prompts' || !storedWorldPrompt(overview, kind)?.trim()) return DETAILS_FOCUS;
  return focusOn('prompt', OVERRIDE_PROMPTS[kind]);
}
