import type { HostedAiAdminApi, HostedUsageReport } from '@/services/HostedAiAdminService';

import { FUNNEL_SOURCES, FUNNEL_SOURCE_STAGES, FUNNEL_STAGES, SETUP_SOURCES, setupSourceSteps, type FunnelStage, type SetupStepId } from '@/lib/funnel';

const DAY_MS = 86_400_000;
const FUNNEL_SAMPLE_PER_DAY: Record<FunnelStage, number> = { offer_shown: 30, see_levels: 12, patreon_click: 3, checklist_finished: 1 };
const SETUP_SAMPLE_PER_DAY: Record<SetupStepId, number> = {
  shown: 40, download: 22, later: 9, demo_now: 12, wait: 7, play: 24, browse: 10, turned_off: 2, kept: 30, failed: 1,
};
const WAVE = [12, 15, 9, 18, 21, 16, 11, 14, 23, 26, 19, 13, 17, 24, 28, 22, 15, 18, 29, 31, 24, 17, 20, 33, 36, 27, 19, 25, 38, 22];

/** A few common languages, then a long tail of rare ones, as a real list has. */
const DEVICE_LANGUAGES: Record<string, number> = {
  'en-US': 797, 'en-GB': 143, unknown: 74, 'ru-RU': 60, ru: 52, de: 33, 'pt-BR': 28, fr: 21, 'de-DE': 17, 'en-CA': 17, 'fr-FR': 16, 'es-ES': 15,
};
const RARE_LANGUAGES = ['zh-CN', 'zh-TW', 'ja', 'ja-JP', 'ko', 'ko-KR', 'it', 'it-IT', 'pl', 'pl-PL', 'nl', 'nl-NL', 'nl-BE', 'sv', 'sv-SE', 'da', 'da-DK', 'nb', 'fi', 'fi-FI', 'cs', 'cs-CZ', 'hu', 'hu-HU', 'tr', 'tr-TR', 'uk', 'uk-UA', 'vi', 'vi-VN', 'id', 'th', 'th-TH', 'el', 'ro', 'bg', 'es-MX', 'es-AR', 'es-CL', 'es-419', 'pt-PT', 'fr-CA', 'fr-BE', 'de-AT', 'de-CH', 'en-AU', 'en-NZ', 'en-IE', 'en-IN', 'en-ZA'];
const AI_LANGUAGES: Record<string, number> = { en: 1322, unknown: 74, ru: 43, other: 8.5, es: 7.8, fr: 5.3, pt: 4.3, zh: 4, de: 3, pl: 1.8, it: 1.3, vi: 1.2 };

const languageMeans = (means: Record<string, number>) => Object.entries(means).map(([language, averageDay]) => ({ language, averageDay }));

/** Each release's mean day on the web. A longer range reaches more of the old ones. */
const RELEASES: readonly (readonly [version: string, webMean: number])[] = [['3.6.2', 505], ['3.6.1', 320], ['3.6.0', 80], ['3.5.0', 28], ['3.4.0', 9], ['3.3.0', 4], ['3.2.0', 1.2], ['3.1.0', 0.4], ['3.0.0', 0.2]];
const PLATFORM_SHARES = { web: 1, windows: 0.4, android: 0.12, linux: 0.04, mac: 0.01 };

/**
 * DEV: an in-memory stand-in for the usage report route (`#dev?modal=adminPanel&tab=usage&fixture=usage`).
 *
 * Every figure is a placeholder to make the tab render; none is a real price, budget or count.
 */
export function createDevUsageApi(): Pick<HostedAiAdminApi, 'fetchUsageReport'> {
  return {
    fetchUsageReport: async (count) => {
      const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
      const days: HostedUsageReport['days'] = Array.from({ length: count }, (_, index) => {
        const wave = WAVE[WAVE.length - count + index] ?? 10;
        const last = index === count - 1;
        return {
          day: new Date(today - (count - 1 - index) * DAY_MS).toISOString().slice(0, 10),
          calls: wave * 20,
          turns: wave * 3,
          accounts: 3 + Math.round(wave / 4),
          costMicros: wave * 100_000,
          providerMicros: last ? null : wave * 103_000,
          installs: 400 + wave * 15,
        };
      });
      const sum = (pick: (day: HostedUsageReport['days'][number]) => number) => days.reduce((total, day) => total + pick(day), 0);
      const costMicros = sum((day) => day.costMicros);
      const calls = sum((day) => day.calls);
      const turns = sum((day) => day.turns);
      const row = (promptType: string | null, share: number, first: number | null) => ({
        promptType,
        calls: Math.round(calls * share),
        costMicros: Math.round(costMicros * share),
        avgPromptTokens: 4000,
        avgOutputTokens: first === null ? null : 120,
        cachedShare: 0.5,
        firstTokenP50Ms: first,
        tokensPerSecondP50: first === null ? null : 50,
        maxGapP90Ms: first === null ? null : first + 500,
        failed: promptType === 'narration' ? 3 : 0,
      });

      const builds = RELEASES.slice(0, count <= 7 ? 5 : count <= 14 ? 7 : 9).flatMap(([version, webMean]) => Object.entries(PLATFORM_SHARES)
        .map(([platform, share]) => ({ platform, version, today: Math.round(webMean * share * 0.7), averageDay: webMean * share })));
      const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS;

      return {
        since: `${days[0].day}T00:00:00.000Z`,
        week: { since: new Date(monday).toISOString(), resetAt: new Date(monday + 7 * DAY_MS).toISOString(), accounts: 9 },
        activeUsers: {
          installs: { today: 610, yesterday: 820, month: 1900, averageDay: 760 },
          accounts: { today: 6, yesterday: 9, month: 18, averageDay: 7.5 },
        },
        installs: {
          averageDay: builds.reduce((total, build) => total + build.averageDay, 0),
          builds,
          languages: {
            device: languageMeans({ ...DEVICE_LANGUAGES, ...Object.fromEntries(RARE_LANGUAGES.map((language, index) => [language, 12 / (index + 1)])) }),
            ai: languageMeans(AI_LANGUAGES),
          },
        },
        totals: { calls, turns, accounts: 16, costMicros, failed: 3, providerMicros: sum((day) => day.providerMicros ?? 0), cachedShare: 0.5 },
        days,
        promptTypes: [row('narration', 0.5, 2100), row('summary', 0.2, 1600), row('choices', 0.15, 1400), row('statUpdates', 0.1, 1300), row('help', 0.04, null), row(null, 0.01, null)],
        endings: [{ status: 'ok', calls: calls - 5 }, { status: 'aborted', calls: 2 }, { status: 'error', calls: 3 }],
        failures: [{ failure: 'thinking', calls: 2 }, { failure: 'status_503', calls: 1 }],
        tiers: [
          { tier: 'supporter', entitled: 6, active: 3, turns: Math.round(turns * 0.2), costMicros: Math.round(costMicros * 0.2), topBudgetShare: 0.3 },
          { tier: 'supporter_plus', entitled: 8, active: 6, turns: Math.round(turns * 0.6), costMicros: Math.round(costMicros * 0.6), topBudgetShare: 0.7 },
          { tier: 'supporter_top', entitled: 2, active: 0, turns: 0, costMicros: 0, topBudgetShare: null },
        ],
        slowest: [
          { startedAt: `${days[days.length - 1].day}T18:44:00.000Z`, promptType: 'narration', firstTokenMs: 38_000, maxGapMs: 31_000, tokensPerSecond: 9, status: 'ok', failure: null },
          { startedAt: `${days[days.length - 1].day}T18:51:00.000Z`, promptType: 'summary', firstTokenMs: 22_000, maxGapMs: 18_000, tokensPerSecond: 14, status: 'ok', failure: null },
          { startedAt: `${days[0].day}T02:16:00.000Z`, promptType: 'narration', firstTokenMs: 19_000, maxGapMs: 30_000, tokensPerSecond: null, status: 'error', failure: 'idle_limit' },
        ],
        heaviest: [
          { tier: 'supporter_plus', turns: Math.round(turns * 0.3), costMicros: Math.round(costMicros * 0.3), budgetShare: 0.7 },
          { tier: 'supporter_plus', turns: Math.round(turns * 0.2), costMicros: Math.round(costMicros * 0.2), budgetShare: 0.5 },
          { tier: 'supporter', turns: Math.round(turns * 0.1), costMicros: Math.round(costMicros * 0.1), budgetShare: null },
        ],
        offer: [
          ...FUNNEL_SOURCES.flatMap((source, sourceIndex) => FUNNEL_SOURCE_STAGES[source].map((stage) => ({
            step: `${source}_${stage}`,
            count: Math.round(count * FUNNEL_SAMPLE_PER_DAY[stage] * (1 - sourceIndex * 0.15)),
          }))),
          ...FUNNEL_STAGES.map((stage) => ({ step: stage, count: count * FUNNEL_SAMPLE_PER_DAY[stage] })),
        ],
        setupSteps: SETUP_SOURCES.flatMap((source) => setupSourceSteps[source].map((step) => ({ step: `${source}_${step}`, count: count * SETUP_SAMPLE_PER_DAY[step] }))),
        reservations: {
          overall: { calls: 400, reserveMicros: 4_000_000, costMicros: 1_400_000, ratio: 0.35 },
          promptTypes: [
            { promptType: 'narration', calls: 250, reserveMicros: 3_000_000, costMicros: 1_100_000, ratio: 1.1 / 3 },
            { promptType: 'summary', calls: 150, reserveMicros: 1_000_000, costMicros: 300_000, ratio: 0.3 },
          ],
        },
        clients: [
          { clientVersion: '3.6.2', calls: 900, turns: 160, costMicros: 240_000, turnsWithoutNarration: 2 },
          { clientVersion: '3.6.1', calls: 300, turns: 50, costMicros: 80_000, turnsWithoutNarration: 0 },
          { clientVersion: null, calls: 4, turns: 1, costMicros: 1_000, turnsWithoutNarration: 1 },
        ],
        refusals: {
          days: [],
          tiers: [
            { tier: 'supporter', code: 'budget_exhausted', count: 12, accounts: 2 },
            { tier: null, code: 'not_entitled', count: 30, accounts: 9 },
            { tier: 'supporter_plus', code: 'rate_limited', count: 4, accounts: 1 },
          ],
          budgetExhaustedAccounts: 2,
        },
      };
    },
  };
}
