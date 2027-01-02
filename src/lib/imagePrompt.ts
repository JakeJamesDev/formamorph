// One-shot helper that turns a world subject's description into a booru-tag image prompt through the
// text request pipeline.

import type { AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { requestAiText } from '@/lib/aiRequest/aiText';
import { fixedEnglish } from './fixedEnglish';
import { renderPromptTemplate } from './promptTemplate';
import { SUBJECT_DESCRIPTION } from './promptVariables';

export type ImageSubjectKind = 'character' | 'location' | 'world';

// Token in the (user-editable) tag prompt that expands to the per-kind guidance below. Uses the app's
// `<ANGLE>` convention so it renders as a chip in PromptField (registered in promptVariables as SUBJECT).
export const SUBJECT_TOKEN = fixedEnglish('<SUBJECT>');

/** Per-kind guidance substituted for `{subject}` in the tag prompt. */
export const SUBJECT_GUIDANCE: Record<ImageSubjectKind, string> = {
  character: fixedEnglish('a single character; include a subject-count tag (1girl, 1boy, or solo)'),
  location: fixedEnglish('a scenery/background image; include the tag "no humans"'),
  world: fixedEnglish('key art representing the setting'),
};

/** The default, user-editable tag-prompt template. Persisted in settings and overridable in the UI. */
export const DEFAULT_TAG_PROMPT =
  fixedEnglish(`You write prompts for an anime/booru text-to-image model. Convert the description into ${SUBJECT_TOKEN}. `) +
  fixedEnglish('Output one line of comma-separated danbooru tags describing subject, appearance, clothing, setting, ') +
  fixedEnglish('lighting, and art style. Each tag is lowercase plain words separated by spaces (e.g. "silver hair", ') +
  fixedEnglish('"white picket fence"). Never join words together, never use CamelCase, never use underscores, never ') +
  fixedEnglish('write sentences. No preamble, no labels, no quotes, no negative terms.');

/** The default, user-editable user message of the tag request. */
export const DEFAULT_TAG_USER_PROMPT = fixedEnglish('Description:\n<SUBJECT DESCRIPTION>');

const composeUser = (template: string, description: string) =>
  renderPromptTemplate(template, { [SUBJECT_DESCRIPTION.token]: description }).trim();

const composeSystem = (template: string, kind: ImageSubjectKind) =>
  renderPromptTemplate(template, { [SUBJECT_TOKEN]: SUBJECT_GUIDANCE[kind] });

const cleanTag = (piece: string) => piece
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2') // fooBar → foo Bar
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2') // HTMLParser → HTML Parser
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ') // underscores/punctuation → space
  .trim();

/**
 * Repair an LLM's tag list into stripped danbooru form: lowercase, space-separated words per tag, comma
 * between tags. Splits CamelCase/joined tokens, turns underscores/punctuation into spaces, dedupes.
 * With `clean` off, each tag keeps its text (weights, NovelAI syntax) and is only trimmed and deduped.
 */
export function normalizeBooruTags(raw: string, clean = true): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const piece of raw.split(/[,\n]/)) {
    const tag = clean ? cleanTag(piece) : piece.trim();
    if (tag && !seen.has(tag)) { seen.add(tag); out.push(tag); }
  }
  return out.join(', ');
}

/**
 * Build an image prompt for `subject` through the request pipeline. A caller with an empty tag prompt sends
 * nothing, so it does not call this. Throws on a failed or empty result;
 * the caller surfaces failures (and ignores `AbortError`).
 */
export async function buildImagePrompt(
  subject: { description: string; kind: ImageSubjectKind },
  opts: { snapshot: AiSettingsSnapshot; tagPrompt?: string; userPrompt?: string; cleanTags?: boolean; signal?: AbortSignal },
): Promise<string> {
  // The subject's name is deliberately not sent: models answer with it as a tag, and no image model knows
  // a person's name. An author who wants one in the tags types it there.
  const content = await requestAiText(opts.snapshot, {
    systemPrompt: composeSystem(opts.tagPrompt ?? DEFAULT_TAG_PROMPT, subject.kind),
    messages: [{ role: 'user', content: composeUser(opts.userPrompt ?? DEFAULT_TAG_USER_PROMPT, subject.description) }],
    requestType: 'imageTags',
    maxTokensOverride: 200,
  }, { signal: opts.signal });
  return normalizeBooruTags(content, opts.cleanTags);
}
