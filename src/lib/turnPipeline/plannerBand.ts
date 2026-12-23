import { buildBandedHistory, historyReserve, type BandTurn } from "../turnBanding";
import { estimateTokens } from "../memoryUtils";
import { budgetFit } from "../hostedAi/hostedFit";
import type { TurnMaterial } from "./turnPlan";
import { renderPromptTemplate } from "../promptTemplate";
import type { MemoryNote } from "../memoryOverrides";
import type { TokenValues } from "../promptValues";
import { TURN_PASS_CAPS } from "./turnPasses";

export interface PlannerBandInput {
  turns: BandTurn[];
  /** The planner prompt, chips unresolved, plus the context to render it against — its size sets the band budget. */
  template: string;
  ctx: TokenValues;
  /** The planner's own endpoint window: routing it to a smaller model must shrink its band, not narration's. */
  contextWindow: number;
  verbatimFloor: number;
  milestoneDrop: Set<string> | null;
  pinnedIds?: ReadonlySet<string> | null;
  recapPrompt: string;
  relevanceScores: Map<string, number> | null;
  minorIds?: ReadonlySet<string> | null;
  /** Narration's memory settings. The planner applies them to the same memories. */
  memoryLimit: number | null;
  memoryPriority: number;
  /** Narration's verbatim floor, which sets where its memories end. */
  memoryFloor: number;
  /** The incumbent band, read-only here — only the live narration call advances the sticky set. */
  stickyIds: Set<string> | null;
  notes: MemoryNote[];
  /** Narration's last story, used when the planner's own band has no assistant message. */
  fallbackLastStory: string;
  /** The Strip Links And Images setting, applied to the band's narration and digests. */
  stripMedia?: boolean;
  /** Formamorph AI: the window holds the prompt alone, so the band keeps no output reserve or margin. */
  hosted?: boolean;
  /** The most tokens the band may hold. */
  budgetCap?: number;
}

export interface PlannerBand {
  recap: string;
  lastStory: string;
  /** The band's budget the turns took. */
  tokens: number;
}

/**
 * The precall planner's own history band. Planning needs the least context: the immediate turn verbatim,
 * everything older summarized — so the band rebuilds with no rehydration at all, and the caller's floor. A scene
 * that narration recalls stays one of the memories here.
 * The drop set is window-exact regardless of this stage's narrower floor, so it is the same filtered memory
 * narration sees.
 */
export function buildPlannerBand(input: PlannerBandInput): PlannerBand {
  const planner = buildBandedHistory({
    turns: input.turns,
    contextWindow: input.contextWindow,
    promptTokens: estimateTokens(renderPromptTemplate(input.template, input.ctx).length),
    ...historyReserve(input.hosted === true, TURN_PASS_CAPS.thinking),
    budgetCap: input.budgetCap,
    verbatimFloor: input.verbatimFloor,
    keywords: [],
    actionEntities: [],
    rehydrateCap: 0,
    maxRehydrations: 0,
    milestoneDrop: input.milestoneDrop,
    pinnedIds: input.pinnedIds,
    recapPrompt: input.recapPrompt,
    relevanceScores: input.relevanceScores,
    minorIds: input.minorIds,
    memoryLimit: input.memoryLimit,
    memoryPriority: input.memoryPriority,
    memoryFloor: input.memoryFloor,
    stickyIds: input.stickyIds,
    notes: input.notes,
    stripMedia: input.stripMedia,
  });
  return {
    tokens: planner.tokens,
    recap: planner.recap,
    lastStory:
      [...planner.messages].reverse().find((m) => m.role === "assistant")?.content || input.fallbackLastStory,
  };
}

/** Rebuilds the planner band within a smaller budget when the planner is over its window. */
export function plannerBandFit(input: PlannerBandInput, band: PlannerBand): NonNullable<TurnMaterial['refitPlanner']> {
  const fit = budgetFit((budgetCap) => buildPlannerBand({ ...input, budgetCap }), (built) => built.tokens, band);
  return (over) => {
    const smaller = fit(over);
    return smaller && { plannerRecap: smaller.recap, lastStory: smaller.lastStory };
  };
}
