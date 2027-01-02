import { holdsTool } from '@/managers/useWorldToolsAdapter';
import { worldRules } from '../rules';

/** A world Tool, or the unsaved draft of a new one. */
export const toolsRules = worldRules((id, { tools }, view) => holdsTool(id, tools ?? [], view.get('toolDraft')));
