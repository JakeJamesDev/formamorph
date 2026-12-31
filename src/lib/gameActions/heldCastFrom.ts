import type { AdoptingCast } from '@/lib/adoptedIds';
import { createPlayReads, type PlayState } from '@/lib/playReads';
import type { LookupCast } from '@/lib/turnNameLookup';
import { namesAsStored } from '@/lib/turnParticipants';
import { latestOf } from '@/lib/turnPipeline/runningTurn';
import type { Entity } from '@/types';
import type { PlayContext } from './playContext';
import type { RunControl } from './runControl';

/**
 * Every character the playthrough holds: the authored ones, those a gate turned off among them, the runtime ones and
 * each library persona it has played. The name of a persona that is not loaded is unknown. `cast` names its own rows.
 */
export const heldCastFrom = (
  state: PlayState, play: PlayContext, run: Pick<RunControl, 'runningTurn'>, cast: readonly Entity[] = [],
): LookupCast => {
  const { playWorld, playSession, libraryPersona: { libraryPersona }, narrationVerbatimTurns, characterMentions, sceneSwitches } = play.read();
  const names = createPlayReads(state, playWorld, {
    libraryPersona, session: playSession, verbatimTurns: narrationVerbatimTurns, characterMentions, switches: sceneSwitches, gates: play.gates,
    latest: () => latestOf(run.runningTurn.current), participants: () => namesAsStored,
  }).names();
  const named = new Map(cast.map(({ id, name }) => [id, { id, name }]));
  const others = [
    ...names.cast(playWorld.playEntities), ...state.discoveredEntities.map(({ entity }) => entity), ...(libraryPersona ? names.entities([libraryPersona]) : []),
  ];
  for (const { id, name } of others) if (!named.has(id)) named.set(id, { id, name });
  const unnamed = new Set(state.playedLibraryPersonaIds);
  if (state.personaRef?.source === 'library') unnamed.add(state.personaRef.entityId);
  return { named: [...named.values()], isHeld: (id) => named.has(id) || unnamed.has(id) };
};

/** What the names on stored turns take their ids from. */
export const adoptingCastFrom = (
  state: PlayState, play: PlayContext, run: Pick<RunControl, 'runningTurn'>, cast?: readonly Entity[],
): AdoptingCast => ({
  ...heldCastFrom(state, play, run, cast),
  sourceTurnOf: (id) => state.discoveredEntities.find(({ entity }) => entity.id === id)?.sourceTurnId,
  edits: state.turnTextEdits,
});
