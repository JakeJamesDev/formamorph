import { isNumberedName, type Named } from '@/lib/characterIds';
import { oldNamesOf, type OldNames } from '@/lib/oldNames';
import type { PlayState } from '@/lib/playReads';
import { parseTurnContent } from '@/lib/turnDigest';
import { savedIdsOf } from '@/lib/turnNameLookup';
import type { ChatMessage, Entity } from '@/types';
import { heldCastFrom } from './heldCastFrom';
import type { PlayContext } from './playContext';
import type { ReplacedNames, RunControl } from './runControl';

const latestTurnIdOf = (history: readonly ChatMessage[]) =>
  parseTurnContent(history.findLast((message) => message.role === 'assistant')?.content ?? '')?.turnId;

/** The old and deleted names for reading a reply over `characters`. `replaced` are those of a re-rolled turn. */
export const oldNamesFrom = (
  state: PlayState, play: PlayContext, run: Pick<RunControl, 'runningTurn'>, characters: readonly Entity[],
  history: readonly ChatMessage[] = state.fullMessageHistory, replaced: readonly Named[] = [],
): OldNames => oldNamesOf(
  [...replaced, ...savedIdsOf(history).given], heldCastFrom(state, play, run, characters), characters, state.suppressedCharacterNames,
);

/**
 * The names the turn `turnId` of `state` gave its characters, for its re-roll. A character it introduced is left out:
 * it goes with the turn, so it is not a deleted one.
 */
export function replacedNamesOf(state: PlayState, turnId: string | undefined): Named[] {
  const ids = turnId === undefined ? undefined : savedIdsOf(state.fullMessageHistory).of(turnId);
  const introduced = new Set(state.discoveredEntities.filter((found) => found.sourceTurnId === turnId).map(({ entity }) => entity.id));
  return Object.entries(ids ?? {}).flatMap(([name, id]) =>
    (id === null || introduced.has(id) || isNumberedName(ids!, name) ? [] : [{ id, name }]));
}

/** Keeps `names` for the send that follows the history as it stands without the re-rolled turn. */
export const replacedOver = (names: readonly Named[], history: readonly ChatMessage[], signal: AbortSignal): ReplacedNames =>
  ({ names, length: history.length, lastTurnId: latestTurnIdOf(history), signal });

/** The names `held` keeps for a send over `history`; none when it was kept for another one. */
export const replacedFor = (held: ReplacedNames | null, history: readonly ChatMessage[]): readonly Named[] =>
  (held && !held.signal.aborted && held.length === history.length && held.lastTurnId === latestTurnIdOf(history) ? held.names : []);
