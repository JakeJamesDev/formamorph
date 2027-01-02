// One-shot description bridging for the world editor's player/AI description buttons.

import type { AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { requestAiText } from '@/lib/aiRequest/aiText';
import { HELPER_CAPS, SUBJECT_VALUES, type DescribedKind } from './helperPrompts';
import { renderPromptTemplate } from './promptTemplate';

/** Which description is being written; the other one is the source. */
export type BridgedDescription = 'playerDescription' | 'aiDescription';

/**
 * Rewrite `text` into the other description through the request pipeline, with `prompt` as the system
 * message and its chips filled in for `kind`. Throws on a failed or empty result; the caller surfaces
 * failures (and ignores `AbortError`).
 */
export async function bridgeDescription(
  text: string,
  target: BridgedDescription,
  kind: DescribedKind,
  opts: { prompt: string; snapshot: AiSettingsSnapshot; signal?: AbortSignal },
): Promise<string> {
  return requestAiText(opts.snapshot, {
    systemPrompt: renderPromptTemplate(opts.prompt, SUBJECT_VALUES[kind]),
    messages: [{ role: 'user', content: text }],
    requestType: target,
    maxTokensOverride: HELPER_CAPS[target],
  }, { signal: opts.signal });
}
