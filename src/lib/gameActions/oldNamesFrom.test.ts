import { describe, expect, it } from 'vitest';
import { replacedFor, replacedNamesOf, replacedOver } from './oldNamesFrom';
import type { PlayState } from '@/lib/playReads';
import { serializeTurnContent } from '@/lib/turnDigest';
import type { ChatMessage } from '@/types';

const turn = (turnId: string, characterIds: Record<string, string> = {}): ChatMessage =>
  ({ role: 'assistant', content: serializeTurnContent({ narration: 'x', choices: [], stat_changes: [], turnId, characterIds }) });

describe('the names of a replaced turn', () => {
  it('leave out only a character that the turn introduced', () => {
    const state = {
      fullMessageHistory: [turn('t2', { Mira: 'early', Zorvak: 'here' })],
      discoveredEntities: [{ entity: { id: 'early' }, sourceTurnId: 't1' }, { entity: { id: 'here' }, sourceTurnId: 't2' }],
    } as unknown as PlayState; // only the two lists are read
    expect(replacedNamesOf(state, 't2')).toEqual([{ id: 'early', name: 'Mira' }]);
  });

  it('are kept only for the history they were kept over', () => {
    const names = [{ id: 'guard', name: 'Grumald' }];
    const held = replacedOver(names, [turn('t1')], new AbortController().signal);
    expect(replacedFor(held, [turn('t1')])).toEqual(names);
    expect(replacedFor(held, [turn('other')])).toEqual([]);
  });
});
