// The cast a Mention Reading reads against, taken from the stores when a read starts.
import type { PlayReads, PlayState } from '@/lib/playReads';
import { learnSpeakerNames } from './learnedSpeakerNames';

/** The reading cast, the played persona and the speaker names the playthrough's corrections taught. */
export function mentionCastOf(reads: PlayReads, state: Pick<PlayState, 'fullMessageHistory' | 'mentionReadings' | 'mentionCorrections'>) {
  const { persona, playerNames } = reads.cast();
  const cast = reads.allEntities();
  const player = persona ? { id: persona.entity.id, names: playerNames } : undefined;
  const learnedNames = learnSpeakerNames(
    state.fullMessageHistory, state.mentionReadings, state.mentionCorrections, cast, player ? { player } : {},
  );
  return { cast, player, learnedNames };
}
