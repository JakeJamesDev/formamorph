// One-shot summarizer for the world editor's "generate AI-Facing Summary" button.

import type { AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { requestAiText } from '@/lib/aiRequest/aiText';
import { HELPER_CAPS } from './helperPrompts';

/**
 * Summarize `text` through the request pipeline, with `prompt` as the system message. Throws on a failed or
 * empty result; the caller surfaces failures (and ignores `AbortError`).
 */
export async function summarizeDescription(
  text: string,
  opts: { prompt: string; snapshot: AiSettingsSnapshot; signal?: AbortSignal },
): Promise<string> {
  return requestAiText(opts.snapshot, {
    systemPrompt: opts.prompt,
    messages: [{ role: 'user', content: text }],
    requestType: 'descriptionSummary',
    maxTokensOverride: HELPER_CAPS.descriptionSummary,
  }, { signal: opts.signal });
}
