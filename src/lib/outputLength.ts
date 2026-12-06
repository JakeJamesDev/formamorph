import { fixedEnglish } from './fixedEnglish';
// Output-length mode: 'none' = unbounded, 'single' = one paragraph, 'auto' = scale to maxTokens.
export type ParagraphLimit = 'none' | 'single' | 'auto';

// Tokens budgeted per narration paragraph, with headroom so the model tends to finish before the
// hard max_tokens cap. p75 of real narration paragraphs (~65, Mistral tokenizer, 380 paras across two
// sessions; mean ~51). Budgeting at p75 rather than the mean absorbs dense charged-scene paragraphs
// AND the model overshooting the stated count - truncated turns wrote 11-14 paras against "at most 9".
const AVG_TOKENS_PER_PARAGRAPH = 65;
const HEADROOM = 0.8;

/** How many paragraphs comfortably fit in `maxTokens` of output (at least 1). */
export function paragraphsForTokens(maxTokens: number): number {
  const n = Math.floor(((maxTokens || 0) * HEADROOM) / AVG_TOKENS_PER_PARAGRAPH);
  return Math.max(1, n);
}

/** The context-window portion reserved for a capped response. */
export function outputReserve(maxTokens: number | undefined): number {
  return maxTokens ?? 0;
}

/** The length directive injected into the game-text prompt for the chosen mode. */
export function lengthGuidance(mode: ParagraphLimit, maxTokens: number | undefined): string {
  if (maxTokens === undefined) return '';
  if (mode === 'single') return fixedEnglish('Write a single paragraph.');
  if (mode === 'auto') {
    const n = paragraphsForTokens(maxTokens);
    return n <= 1 ? fixedEnglish('Write a single paragraph.') : fixedEnglish(`Write at most ${n} short paragraphs.`);
  }
  return ''; // 'none' — no length constraint
}

// Exclusive end index just past the last sentence terminator (. ! ?) plus any trailing closing
// quotes/brackets, where that terminator is followed by whitespace or end-of-string. -1 if none.
// (Decimals like "3.5" don't match — the '.' is followed by a digit, not whitespace/end.)
function lastSentenceEndIndex(text: string): number {
  const re = /[.!?]+["'”’)\]]*(?=\s|$)/g;
  let end = -1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    end = m.index + m[0].length;
  }
  return end;
}

/** Final value on truncation: trimmed text up to the last complete sentence (whole text if none). */
export function trimToLastSentence(text: string): string {
  const s = text || '';
  const end = lastSentenceEndIndex(s);
  return (end === -1 ? s : s.slice(0, end)).trim();
}
