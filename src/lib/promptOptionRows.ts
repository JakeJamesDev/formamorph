// The rows a prompt's Options show. The panel renders them and its Reset reads them, so the two cannot differ.
import type { AIRequestType } from '@/types';
import type { OptionField } from './presetFields';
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
  promptEndpoints: !!rows.endpoint,
  attachments: !!rows.attachments,
  maxOutput: !!rows.maxOutput,
  verbatim: !!rows.verbatim,
  reasoning: !!rows.reasoning,
  reasoningLevel: !!rows.reasoning?.level,
  reasoningBudget: !!rows.reasoning?.budget,
  samplers: rows.samplers.length > 0,
});

type ReasoningRow = NonNullable<PromptOptionRows['reasoning']>;

// A locked switch reads as on, and the player cannot move it.
const reasoningOn = (row: ReasoningRow): boolean => row.lockedOn || row.setting.enabled;

function reasoningChanged(row: ReasoningRow, kind: AIRequestType): boolean {
  const shipped = defaultPromptReasoningSetting(kind);
  if (!row.lockedOn && row.setting.enabled !== shipped.enabled) return true;
  return reasoningOn(row) && row.level && row.setting.level !== shipped.level;
}

const budgetChanged = (row: ReasoningRow, kind: AIRequestType): boolean =>
  reasoningOn(row) && !!row.budget && row.budget.value !== defaultReasoningBudgetPct(kind);

/** Whether any shown row differs from the prompt's shipped setting. */
export function optionsChanged(rows: PromptOptionRows, kind: AIRequestType): boolean {
  const verbatim: Partial<Record<AIRequestType, number>> = SHIPPED_VERBATIM_TURNS;
  const changed: Record<OptionField, boolean> = {
    promptEndpoints: rows.endpoint?.value != null,
    attachments: !!rows.attachments && rows.attachments.checked !== includesAttachments({}, kind),
    maxOutput: !!rows.maxOutput?.custom,
    verbatim: !!rows.verbatim && rows.verbatim.value !== verbatim[kind],
    reasoning: !!rows.reasoning && reasoningChanged(rows.reasoning, kind),
    reasoningBudget: !!rows.reasoning && budgetChanged(rows.reasoning, kind),
    samplers: rows.samplers.some((s) => s.custom),
  };
  return Object.values(changed).some(Boolean);
}
