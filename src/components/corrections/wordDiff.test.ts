import { describe, expect, it } from 'vitest';
import { wordDiff, type DiffPart } from '@/components/corrections/wordDiff';

const of = (kind: DiffPart['kind'], base: string, next: string) =>
  wordDiff(base, next).filter((part) => part.kind === kind).map((part) => part.text.trim());

describe('wordDiff', () => {
  it('marks the words the new text adds', () => {
    expect(of('added', 'Load a saved game', 'Load a saved game now')).toEqual(['now']);
    // Punctuation belongs to its word, so "game." and "game" differ.
    expect(of('added', 'Load a game.', 'Load a game now.')).toEqual(['game now.']);
    expect(of('added', 'No saves yet.', 'You have no saves yet.')).toEqual(['You have no']);
  });

  it('puts in the words the new text removes, where they stood', () => {
    const parts = wordDiff('Changes the size of the narration text', 'Changes the size of narration text');
    expect(parts.filter((part) => part.kind === 'removed').map((part) => part.text.trim())).toEqual(['the']);
    expect(parts.map((part) => part.text).join('')).toBe('Changes the size of the narration text');
    expect(of('removed', 'Quit the game now', 'Quit the game')).toEqual(['now']);
  });

  it('shows a replaced word as removed, then added', () => {
    expect(wordDiff('Changes the size', 'Sets the size').map((part) => [part.kind, part.text])).toEqual([
      ['removed', 'Changes '], ['added', 'Sets'], ['same', ' the size'],
    ]);
  });

  it('keeps every character of the new text, in order, outside the removed parts', () => {
    const next = '  Two  spaces\tand a tab ';
    const kept = wordDiff('Two spaces and more', next).filter((part) => part.kind !== 'removed').map((part) => part.text).join('');
    expect(kept).toBe(next);
  });

  it('marks nothing for an equal text and everything against an empty one', () => {
    expect(wordDiff('Same text', 'Same text')).toEqual([{ text: 'Same text', kind: 'same' }]);
    expect(of('added', '', 'New text')).toEqual(['New text']);
  });
});
