import type { Intent } from '@/types';
import { i18n } from '@/i18n/instance';

// eslint-disable-next-line no-restricted-syntax -- intent ids the model writes (Q7)
export const INTENTS: readonly Intent[] = ['Chat', 'Help', 'Code', 'World', 'Create'];

/** The Intents a Formaquestion Tool with no list goes to. */
// eslint-disable-next-line no-restricted-syntax -- intent ids the model writes (Q7)
export const DEFAULT_TOOL_INTENTS: readonly Intent[] = ['Help', 'Code', 'World'];

/** An Intent in the words of the Sort Questions docs. */
export function intentLabel(intent: Intent): string {
  switch (intent) {
    case 'Chat': return i18n.t(($) => $.game.toolsTab.intentChat);
    case 'Help': return i18n.t(($) => $.game.toolsTab.intentHelp);
    case 'Code': return i18n.t(($) => $.game.toolsTab.intentCode);
    case 'World': return i18n.t(($) => $.game.toolsTab.intentWorld);
    case 'Create': return i18n.t(($) => $.game.toolsTab.intentCreate);
  }
}

/** The Intents that send `tool`: its list, or the default when it has none. */
export const toolIntents = (tool: { intents?: readonly Intent[] }): readonly Intent[] => tool.intents ?? DEFAULT_TOOL_INTENTS;
