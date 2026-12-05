import { tokensPerSecond, type AiRequestStats } from '@/lib/aiContext/requestStats';
import type { DebugEndpointInfo } from '@/lib/promptEndpoints';
import { formatNumber } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';

const ONE_DECIMAL: Intl.NumberFormatOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

/** One value on the request line: the short `value` it shows, and the `tip` that spells it out. */
export interface RequestLineText {
  value: string;
  tip: string;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The reasoning fields a request carried. Null when it carried none, which a model that always reasons also sends. */
export function reasoningText({ reasoningFields }: DebugEndpointInfo): RequestLineText | null {
  if (!reasoningFields.length) return null;
  const shown = ({ value }: DebugEndpointInfo['reasoningFields'][number]) => {
    if (typeof value === 'boolean') return value ? i18n.t(($) => $.game.aiContext.on) : i18n.t(($) => $.game.aiContext.off);
    return typeof value === 'number' ? formatNumber(value) : capitalize(value);
  };
  return {
    value: reasoningFields.map(shown).join(' · '),
    tip: reasoningFields.map((field) => `${field.name}: ${field.value}`).join(' · '),
  };
}

/** The samplers a request carried: the first on the line, and all of them in the tip. */
export function samplersText({ samplers }: DebugEndpointInfo): RequestLineText | null {
  if (!samplers.length) return null;
  return { value: String(samplers[0].value), tip: samplers.map(({ name, value }) => `${name}: ${value}`).join(' · ') };
}

/** Whole tokens per second, with one decimal where the speed is slow enough to need it. */
export function speedText(stats: AiRequestStats): RequestLineText | null {
  const speed = tokensPerSecond(stats);
  if (speed === null) return null;
  const rate = speed < 10 ? formatNumber(speed, ONE_DECIMAL) : formatNumber(Math.round(speed));
  return stats.tokensEstimated
    ? { value: i18n.t(($) => $.game.aiContext.speedEstimated, { rate }), tip: i18n.t(($) => $.game.aiContext.speedEstimatedTip, { rate }) }
    : { value: i18n.t(($) => $.game.aiContext.speedReported, { rate }), tip: i18n.t(($) => $.game.aiContext.speedReportedTip, { rate }) };
}

export const secondsText = (ms: number) => i18n.t(($) => $.game.aiContext.seconds, { seconds: formatNumber(ms / 1000, ONE_DECIMAL) });
