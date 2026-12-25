// The leftover-tag check every probe runs on its own requests.
import { parsePlaceholderText } from '@/lib/placeholders';
import type { ChatMessage } from '@/types';

// The opening alone: a tag's affixes hold any character, so its end is not worth finding.
const TAG_OPENING = /<[A-Z][A-Z ]*[A-Z](?=[|>])/g;

/** Every chip tag left in a text, by its opening: prompt chips and tags shaped like one, then placeholder chips. */
export function leftoverTags(text: string): string[] {
  const placeholders = parsePlaceholderText(text).flatMap((s) => (s.type === 'variable' ? [s.token] : []));
  return [...new Set([...[...text.matchAll(TAG_OPENING)].map((m) => m[0]), ...placeholders])];
}

/** The messages unchanged. Throws when one still holds a chip tag, since the model would read the tag as text. */
export function assertRendered(messages: ChatMessage[]): ChatMessage[] {
  const left = messages.flatMap((m, i) => leftoverTags(String(m.content)).map((tag) => `${tag} in message ${i} (${m.role})`));
  if (left.length) throw new Error(`unrendered chip tags: ${left.join(', ')}`);
  return messages;
}
