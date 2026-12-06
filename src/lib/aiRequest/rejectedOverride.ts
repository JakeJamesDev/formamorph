import { i18n } from '@/i18n/instance';
import type { EndpointSampler } from '@/lib/endpointSamplers';
import { extraParamsOf } from '@/lib/extraParams';
import { AiStreamError } from './aiStream';
import type { AiRequestSpec } from './aiRequestSpec';

/** The endpoint setting a failed request proved the server rejected. */
export type RejectedEndpointOverride = EndpointSampler | 'maxOutput';

/** The sentence that says a rejected override was turned off for `preset`. */
export function rejectedOverrideDisabledText(override: RejectedEndpointOverride, preset: string): string {
  switch (override) {
    case 'temperature': return i18n.t(($) => $.game.aiRequest.overrideDisabled.temperature, { preset });
    case 'repetitionPenalty': return i18n.t(($) => $.game.aiRequest.overrideDisabled.repetitionPenalty, { preset });
    case 'topP': return i18n.t(($) => $.game.aiRequest.overrideDisabled.topP, { preset });
    case 'topK': return i18n.t(($) => $.game.aiRequest.overrideDisabled.topK, { preset });
    case 'minP': return i18n.t(($) => $.game.aiRequest.overrideDisabled.minP, { preset });
    case 'maxOutput': return i18n.t(($) => $.game.aiRequest.overrideDisabled.maxOutput, { preset });
  }
}

const samplerByParameter: Readonly<Record<string, EndpointSampler>> = {
  temperature: 'temperature',
  repetition_penalty: 'repetitionPenalty',
  repeat_penalty: 'repetitionPenalty',
  top_p: 'topP',
  top_k: 'topK',
  min_p: 'minP',
};

/**
 * Attribute a structured client-error response to the endpoint override that actually supplied its value.
 * A free-text parameter mention is deliberately not enough evidence to change a saved setting.
 */
export function rejectedEndpointOverride(error: unknown, spec: AiRequestSpec): RejectedEndpointOverride | null {
  if (!(error instanceof AiStreamError) || error.kind !== 'http') return null;
  if (error.status !== 400 && error.status !== 422) return null;
  if (spec.target.localEngine) return null;
  const parameter = error.serverError?.parameter;
  if (!parameter) return null;

  if (parameter === 'max_tokens' || parameter === 'max_completion_tokens') {
    // The app never sends `max_completion_tokens`, so one from the Extra Parameters is theirs, not Max Output's.
    if (parameter === 'max_completion_tokens' && Object.hasOwn(extraParamsOf(spec.target.extraParams), parameter)) return null;
    return spec.maxTokensSource === 'endpoint' ? 'maxOutput' : null;
  }
  const sampler = samplerByParameter[parameter];
  return sampler && spec.samplerSources[sampler] === 'endpoint' ? sampler : null;
}
