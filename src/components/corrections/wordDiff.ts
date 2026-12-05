/** A run of text: kept from the base text, added by the new text, or removed from the base text. */
export interface DiffPart {
  text: string;
  kind: 'same' | 'added' | 'removed';
}

/** Words and the spaces between them, in order. */
const tokens = (text: string): string[] => text.split(/(\s+)/).filter((part) => part !== '');

const isSpace = (token: string) => /^\s+$/.test(token);

/**
 * `next` with the words that `base` lacks marked as added, and the words of `base` that `next` lacks put in
 * as removed, found by the longest common run of words. The kept and added parts join to `next` exactly.
 */
export function wordDiff(base: string, next: string): DiffPart[] {
  const a = tokens(base).filter((token) => !isSpace(token));
  const b = tokens(next);
  const words = b.filter((token) => !isSpace(token));

  // lengths[i][j]: the longest common run of a[i..] and words[j..].
  const lengths: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(words.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = words.length - 1; j >= 0; j--) {
      lengths[i][j] = a[i] === words[j] ? lengths[i + 1][j + 1] + 1 : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }

  // For each word of `next`: whether it is kept, and the base words removed just before it.
  const kept: boolean[] = [];
  const removedBefore: string[][] = words.map(() => []);
  const removedAtEnd: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < words.length) {
    if (i < a.length && j < words.length && a[i] === words[j]) { kept[j] = true; i++; j++; }
    else if (j >= words.length || (i < a.length && lengths[i + 1][j] >= lengths[i][j + 1])) {
      (j < words.length ? removedBefore[j] : removedAtEnd).push(a[i]);
      i++;
    } else { kept[j] = false; j++; }
  }

  const parts: DiffPart[] = [];
  const push = (text: string, kind: DiffPart['kind']) => {
    const last = parts.at(-1);
    if (last && last.kind === kind) last.text += text;
    else parts.push({ text, kind });
  };
  let word = 0;
  b.forEach((token, index) => {
    if (isSpace(token)) {
      const between = parts.at(-1)?.kind === 'added' && index + 1 < b.length && !kept[word] && removedBefore[word].length === 0;
      push(token, between ? 'added' : 'same');
      return;
    }
    if (removedBefore[word].length > 0) push(`${removedBefore[word].join(' ')} `, 'removed');
    push(token, kept[word] ? 'same' : 'added');
    word++;
  });
  if (removedAtEnd.length > 0) push(`${parts.length > 0 ? ' ' : ''}${removedAtEnd.join(' ')}`, 'removed');
  return parts;
}
