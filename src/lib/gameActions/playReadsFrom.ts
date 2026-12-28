import { createPlayReads, type PlayContext as ReadsContext, type PlayReads, type PlayState } from '@/lib/playReads';
import type { PlayContext } from './playContext';
import type { RunControl } from './runControl';

/** The derived reads over `state`, with the play inputs read now and the turn running now. */
export const playReadsFrom = (
  state: PlayState, play: PlayContext, run: Pick<RunControl, 'runningTurn'>,
  /** The persona and placeholder set to read in place of the rendered ones. */
  over: Partial<Pick<ReadsContext, 'libraryPersona' | 'session'>> = {},
): PlayReads => {
  const inputs = play.read();
  return createPlayReads(state, inputs.playWorld, {
    libraryPersona: inputs.libraryPersona.libraryPersona,
    session: inputs.playSession,
    verbatimTurns: inputs.narrationVerbatimTurns,
    characterMentions: inputs.characterMentions,
    switches: inputs.sceneSwitches,
    gates: play.gates,
    // Read at each use, so reads kept from a call see the turn running now.
    get latestOptions() { return run.runningTurn.current?.reads.options ?? undefined; },
    get latestWeather() { return run.runningTurn.current?.reads.weather ?? undefined; },
    ...over,
  });
};
