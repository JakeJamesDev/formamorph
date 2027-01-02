import type { ToolEditTab } from '@/components/modals/toolsView';
import type { Tool } from '@/types';
import type { KeptHandlers } from './toolDraft';

/** The World Editor's unsaved Tool: the copy under edit, and whether the world already holds its row. */
export interface WorldToolDraft {
  tool: Tool;
  editTab: ToolEditTab;
  kept: KeptHandlers;
  saved: boolean;
}
