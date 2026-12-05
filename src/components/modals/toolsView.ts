import { Braces, CirclePlay, Cog, FileText } from 'lucide-react';
import type { Tool, ToolHandler } from '@/types';
import type { PanelTab } from '@/components/ui/panel-tabs';
import { RECALL_LIMIT } from '@/lib/tools/toolRecall';
import type { KeptHandlers } from '@/lib/tools/toolDraft';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { i18n } from '@/i18n/instance';

/**
 * Edit mode's tabs, in order. Try It is a tab only while the editor is too narrow for its column.
 * The labels are the help prompt's fixed English; screens read `toolEditTabLabel`.
 */
/* eslint-disable no-restricted-syntax -- `value` holds tab ids, not text */
export const TOOL_EDIT_TABS = [
  { value: 'definition', label: fixedEnglish('Definition'), icon: FileText },
  { value: 'parameters', label: fixedEnglish('Parameters'), icon: Braces },
  { value: 'handler', label: fixedEnglish('Handler'), icon: Cog },
  { value: 'tryIt', label: fixedEnglish('Try It'), icon: CirclePlay },
] as const satisfies readonly PanelTab[];
/* eslint-enable no-restricted-syntax */

export type ToolEditTab = (typeof TOOL_EDIT_TABS)[number]['value'];

/** The tabs that hold the Tool's fields. */
export type ToolFormTab = Exclude<ToolEditTab, 'tryIt'>;

/** An edit tab's label as the player reads it. */
export function toolEditTabLabel(tab: ToolEditTab): string {
  switch (tab) {
    case 'definition': return i18n.t(($) => $.game.toolsView.tabs.definition);
    case 'parameters': return i18n.t(($) => $.game.toolsView.tabs.parameters);
    case 'handler': return i18n.t(($) => $.game.toolsView.tabs.handler);
    case 'tryIt': return i18n.t(($) => $.game.toolsView.tabs.tryIt);
  }
}

/** Where the Tools tab is: the selected Tool, the draft open in edit mode and its tab. Held by the caller so
 *  a full-screen toggle, which remounts the tab, keeps it. */
export interface ToolsView {
  selectedId: string | null;
  draft: Tool | null;
  editTab: ToolEditTab;
  /** The draft's handlers for the kinds it isn't on now. */
  keptHandlers: KeptHandlers;
}

// eslint-disable-next-line no-restricted-syntax -- `editTab` holds a tab id
export const EMPTY_TOOLS_VIEW: ToolsView = { selectedId: null, draft: null, editTab: 'definition', keptHandlers: {} };

type LookupHandler = Extract<ToolHandler, { kind: 'lookup' }>;

/** The lookup line for a Tool with a parameter. */
function lookupByParam(h: LookupHandler, by: string): string {
  const full = h.returns === 'full';
  switch (h.source) {
    case 'memories': return i18n.t(($) => $.game.toolsView.summary.memories, { by, limit: RECALL_LIMIT });
    case 'entities': return full
      ? i18n.t(($) => $.game.toolsView.summary.entitiesFull, { by })
      : i18n.t(($) => $.game.toolsView.summary.entitiesSummary, { by });
    case 'locations': return full
      ? i18n.t(($) => $.game.toolsView.summary.locationsFull, { by })
      : i18n.t(($) => $.game.toolsView.summary.locationsSummary, { by });
    case 'dictionary': return full
      ? i18n.t(($) => $.game.toolsView.summary.dictionaryFull, { by })
      : i18n.t(($) => $.game.toolsView.summary.dictionarySummary, { by });
  }
}

/** The lookup line for a Tool that names no parameter. */
function lookupNoParam(h: LookupHandler): string {
  const full = h.returns === 'full';
  switch (h.source) {
    case 'memories': return i18n.t(($) => $.game.toolsView.summary.memoriesNoParam, { limit: RECALL_LIMIT });
    case 'entities': return full
      ? i18n.t(($) => $.game.toolsView.summary.entitiesFullNoParam)
      : i18n.t(($) => $.game.toolsView.summary.entitiesSummaryNoParam);
    case 'locations': return full
      ? i18n.t(($) => $.game.toolsView.summary.locationsFullNoParam)
      : i18n.t(($) => $.game.toolsView.summary.locationsSummaryNoParam);
    case 'dictionary': return full
      ? i18n.t(($) => $.game.toolsView.summary.dictionaryFullNoParam)
      : i18n.t(($) => $.game.toolsView.summary.dictionarySummaryNoParam);
  }
}

/** What the Tool does, in one line. */
export function toolSummary(tool: Tool): string {
  const h = tool.handler;
  if (h.kind === 'lookup') return h.param ? lookupByParam(h, h.param) : lookupNoParam(h);
  return h.kind === 'template'
    ? i18n.t(($) => $.game.toolsView.summary.template)
    : i18n.t(($) => $.game.toolsView.summary.script);
}
