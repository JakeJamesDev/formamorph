// The rows a prompt's Options show. The panel renders them and its Reset reads them, so the two cannot differ.
import type { AIRequestType } from '@/types';
import { includesAttachments } from './promptAttachments';
import { SHIPPED_VERBATIM_TURNS, type ShownOptions } from './promptPresets';
import { defaultPromptReasoningSetting, defaultReasoningBudgetPct, type PromptReasoningSetting } from './reasoningEffort';

/** What the Reset reads off each row; a row that does not show is null. */
export interface PromptOptionRows {
  endpoint: { value: string | null } | null;
  attachments: { checked: boolean } | null;
  maxOutput: { custom: boolean } | null;
  verbatim: { value: number } | null;
  reasoning: {
    setting: PromptReasoningSetting;
    /** Whether the level dropdown shows. */
    level: boolean;
    /** Null where the budget slider does not show. */
    budget: { value: number } | null;
    lockedOn?: boolean;
  } | null;
  samplers: { custom: boolean }[];
}

export const shownOptions = (rows: PromptOptionRows): ShownOptions => ({
  endpoint: !!rows.endpoint,
  attachments: !!rows.attachments,
  maxOutput: !!rows.maxOutput,
  verbatim: !!rows.verbatim,
  reasoning: rows.reasoning ? { level: rows.reasoning.level, budget: !!rows.reasoning.budget } : null,
  samplers: rows.samplers.length > 0,
});

function reasoningChanged(row: NonNullable<PromptOptionRows['reasoning']>, kind: AIRequestType): boolean {
  const shipped = defaultPromptReasoningSetting(kind);
  // A locked switch reads as on, and the player cannot move it.
  const on = row.lockedOn || row.setting.enabled;
  if (!row.lockedOn && on !== shipped.enabled) return true;
  if (!on) return false;
  if (row.level && row.setting.level !== shipped.level) return true;
  return !!row.budget && row.budget.value !== defaultReasoningBudgetPct(kind);
}

/** Whether any shown row differs from the prompt's shipped setting. */
export function optionsChanged(rows: PromptOptionRows, kind: AIRequestType): boolean {
  const verbatim: Partial<Record<AIRequestType, number>> = SHIPPED_VERBATIM_TURNS;
  return rows.endpoint?.value != null
    || (!!rows.attachments && rows.attachments.checked !== includesAttachments({}, kind))
    || !!rows.maxOutput?.custom
    || (!!rows.verbatim && rows.verbatim.value !== verbatim[kind])
    || (!!rows.reasoning && reasoningChanged(rows.reasoning, kind))
    || rows.samplers.some((s) => s.custom);
}
