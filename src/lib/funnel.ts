import { API_BASE_URL } from '@/lib/apiBase';
import { isFunnelStepSent, markFunnelStepSent } from '@/lib/firstTimeFlowStore';
import { reportsUsage } from '@/lib/usageReports';

/** Every entry point that opens The Road, in report order. */
// eslint-disable-next-line no-restricted-syntax -- funnel source ids
export const FUNNEL_SOURCES = ['setup', 'demo', 'engine', 'notice', 'locked'] as const;
export type FunnelSource = (typeof FUNNEL_SOURCES)[number];

/** The funnel's steps in order. Each alone is also a source-less name the server accepts from older builds. */
export const FUNNEL_STAGES = ['offer_shown', 'see_levels', 'patreon_click', 'checklist_finished'] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];

/** The steps each source reports. The notice and the locked-preset panel show on every visit, so they report no shown step. */
export const FUNNEL_SOURCE_STAGES = {
  setup: ['offer_shown', 'see_levels', 'patreon_click', 'checklist_finished'],
  demo: ['offer_shown', 'see_levels', 'patreon_click', 'checklist_finished'],
  engine: ['offer_shown', 'see_levels', 'patreon_click', 'checklist_finished'],
  notice: ['see_levels', 'patreon_click', 'checklist_finished'],
  locked: ['see_levels', 'patreon_click', 'checklist_finished'],
} as const satisfies Record<FunnelSource, readonly FunnelStage[]>;

export type FunnelStep = { [S in FunnelSource]: `${S}_${(typeof FUNNEL_SOURCE_STAGES)[S][number]}` }[FunnelSource];

/** Every offer step a new build sends, by source in report order. */
export const FUNNEL_STEPS: readonly FunnelStep[] = FUNNEL_SOURCES.flatMap((source) =>
  // Each pair comes from its own source's stages, which is what the type requires.
  FUNNEL_SOURCE_STAGES[source].map((stage) => `${source}_${stage}` as FunnelStep));

/** Every source of a first-time setup step, in report order. `web_setup` is the one-step setup on the web and Android. */
export const SETUP_SOURCES = ['desktop_setup', 'web_setup', 'semantic_setup', 'semantic_notice'] as const;
export type SetupSource = (typeof SETUP_SOURCES)[number];

export type SetupStepId = 'shown' | 'download' | 'later' | 'demo_now' | 'wait' | 'play' | 'browse' | 'turned_off' | 'kept' | 'failed';

/** The steps each setup source reports. The server refuses any other name. */
export const setupSourceSteps = {
  desktop_setup: ['shown', 'download', 'later', 'demo_now', 'wait', 'play', 'browse'],
  web_setup: ['shown', 'play', 'browse'],
  semantic_setup: ['turned_off', 'failed'],
  semantic_notice: ['shown', 'turned_off', 'kept', 'failed'],
} as const satisfies Record<SetupSource, readonly SetupStepId[]>;

export type SetupFunnelStep = { [S in SetupSource]: `${S}_${(typeof setupSourceSteps)[S][number]}` }[SetupSource];

/**
 * Reports one funnel step to the totals route, once per device. The call carries no header, body or credential.
 * A failed send is dropped and never retried.
 */
export function sendFunnelStep(step: FunnelStep | SetupFunnelStep): void {
  if (!reportsUsage() || isFunnelStepSent(step)) return;
  markFunnelStepSent(step);
  try {
    fetch(`${API_BASE_URL}/funnel/${step}`, { method: 'POST', credentials: 'omit', keepalive: true })
      .catch(() => { /* Dropped on purpose. */ });
  } catch { /* A synchronous refusal is dropped too. */ }
}
