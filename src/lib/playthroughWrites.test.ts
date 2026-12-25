import { describe, expect, it } from 'vitest';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import { parseTurnContent, serializeTurnContent } from '@/lib/turnDigest';
import { writeViewNotes } from '@/lib/playthroughWrites';
import type { ChatMessage } from '@/types';

const turn = (id: string): ChatMessage[] => [
  { role: 'user', content: `Action for ${id}` },
  { role: 'assistant', content: serializeTurnContent({ narration: `Narration of ${id}.`, choices: [], stat_changes: [], turnId: id }) },
];
const storeWith = (history: ChatMessage[]) => createPlaythroughStore({ ...emptyPlaythrough(), fullMessageHistory: history, playerNotes: 'live notes' });
const notesOf = (message: ChatMessage) => parseTurnContent(message.content)?.notes;

describe('a notes edit on a page', () => {
  it('writes a past page into that page\'s own turn and leaves the live notes', () => {
    const store = storeWith([...turn('a'), ...turn('b')]);
    writeViewNotes(store, 'past notes', 1, 2);
    const history = store.get('fullMessageHistory');
    expect(notesOf(history[1])).toBe('past notes');
    expect(notesOf(history[3])).toBeUndefined();
    expect(store.get('playerNotes')).toBe('live notes');
  });

  it('writes the latest page into the live notes and leaves the history', () => {
    const history = [...turn('a'), ...turn('b')];
    const store = storeWith(history);
    writeViewNotes(store, 'new notes', 2, 2);
    expect(store.get('playerNotes')).toBe('new notes');
    expect(store.get('fullMessageHistory')).toBe(history);
  });

  it('leaves a past turn that does not parse as it is', () => {
    const history: ChatMessage[] = [{ role: 'user', content: 'Look' }, { role: 'assistant', content: 'not a turn' }, ...turn('b')];
    const store = storeWith(history);
    writeViewNotes(store, 'past notes', 1, 2);
    expect(store.get('fullMessageHistory')).toBe(history);
  });
});
