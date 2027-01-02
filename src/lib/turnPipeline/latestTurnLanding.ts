/** A run's world writes outside a turn, landed on the latest turn in one land step (Q6). */
import { calendarOf } from '@/lib/playReads';
import { latestTurnId } from '@/lib/scriptTells';
import { addScriptPins } from '@/lib/scriptPins';
import { remadeNames, remadePins, withLaterMemory, type PlayerChanges } from '@/lib/scriptMemory';
import { addNamedWrites } from '@/lib/namedMemories';
import { notesAfter, pinsAfter, textEditsAfter } from '@/lib/memoryWrites';
import { withRowChanges, writeMemory } from '@/lib/memoryUndo';
import { deletedMemoryIds } from '@/lib/turnTextEdits';
import { parseTurnContent } from '@/lib/turnDigest';
import { placeSnapshot } from '@/lib/turnHistory';
import { afterNightfall, isDaylight, landedWeatherChange, savedWeather, type WeatherChange } from '@/lib/weather';
import type { MemoryWrite, WorldWrites } from '@/lib/statCodeExecutor';
import type { AITurnResult, ChatMessage, WeatherKind } from '@/types';
import { withCodeLines } from './computeTurnCommit';
import type { LandStep, LandTarget } from './landTarget';

/** What landing on the latest turn reads and starts outside the playthrough. */
export interface LatestTurnLanding {
  target: LandTarget;
  context: {
    /** The names a script's diary lines land under, by entity id. */
    diaryNames: Readonly<Record<string, string>>;
  };
  port: {
    /** Reports a Weather Change when what the player experiences differs. */
    weatherChange: (change: WeatherChange | null) => void;
  };
}

/** `history` with its latest assistant turn replaced by `land(turn)`; the same history when that changes nothing. */
function withLatestTurn(history: ChatMessage[], land: (turn: AITurnResult) => AITurnResult | null): ChatMessage[] {
  const at = history.findLastIndex((message) => message.role === 'assistant');
  const turn = at < 0 ? null : parseTurnContent(history[at].content);
  const landed = turn && land(turn);
  if (!turn || !landed || landed === turn) return history;
  const next = [...history];
  next[at] = { role: 'assistant', content: JSON.stringify(landed) };
  return next;
}

/** A script's verdicts, edits and removals on the fields the Memory Manager writes; the latest turn records the rows
 *  they change, for its stat re-roll (Q18, Q35). */
export function landMemoryVerbs(step: LandStep, verbs: readonly MemoryWrite[] | undefined): void {
  if (!verbs?.length) return;
  const { state } = step;
  const { changes } = writeMemory({ pins: state.memoryPins, textEdits: state.turnTextEdits, notes: state.memoryNotes }, verbs);
  step.set('memoryPins', (prev) => pinsAfter(prev, verbs));
  step.set('turnTextEdits', (prev) => textEditsAfter(prev, verbs));
  step.set('memoryNotes', (prev) => notesAfter(prev, verbs));
  if (!changes.length) return;
  step.set('fullMessageHistory', (prev) => withLatestTurn(prev, (turn) => (turn.scriptMemory
    ? { ...turn, scriptMemory: { ...turn.scriptMemory, edits: withRowChanges(turn.scriptMemory.edits, changes) } }
    : null)));
}

/** A run outside a turn lands the weather it set at once, as the nightfall rule leaves it at the story clock. The latest
 *  turn's snapshot keeps it. Before the first turn nothing lands. */
export function landLatestWeather(at: Pick<LatestTurnLanding, 'target'> & { port: Pick<LatestTurnLanding['port'], 'weatherChange'> }, step: LandStep, weather: WeatherKind | undefined): void {
  const { state } = step;
  if (weather === undefined || !latestTurnId(state.fullMessageHistory)) return;
  const landedWeather = afterNightfall(weather, isDaylight(state.gameTime, calendarOf(state.startHour)));
  const change = landedWeatherChange({
    before: state.weather, after: landedWeather, from: state.currentLocation, to: state.currentLocation, isOpeningTurn: false,
    nightfall: landedWeather !== weather,
  });
  at.target.afterLand(() => at.port.weatherChange(change));
  step.set('weather', landedWeather);
  step.set('gameStates', (prev) => {
    const last = prev.length - 1;
    return last < 0 ? prev : placeSnapshot(prev, last, { ...prev[last], weather: savedWeather(landedWeather) });
  });
}

/** A run outside a turn lands its memory and diary lines on the latest turn, and its pins anchored after it. After a
 *  re-roll, what the player `changed` of the turn's script memory is left alone. */
export function landOnLatestTurn(at: LatestTurnLanding, step: LandStep, writes: WorldWrites | undefined, changed?: PlayerChanges): void {
  // A verdict needs no turn: a Custom line can stand before the first one.
  landMemoryVerbs(step, writes?.memoryWrites);
  const { state } = step;
  const history = state.fullMessageHistory;
  const turnId = latestTurnId(history);
  if (!writes || !turnId) return;
  landLatestWeather(at, step, writes.weather);
  const notes = step.state.memoryNotes;
  const remade = changed && remadePins(writes.pins ?? [], changed, true);
  const pins = remade?.map(({ text }) => text) ?? writes.pins ?? [];
  step.set('fullMessageHistory', (prev) => withLatestTurn(prev, (turn) => (
    turn.turnId === turnId ? withCodeLines(withLaterMemory(turn, writes, notes, turnId, remade), writes, at.context.diaryNames) : null
  )));
  if (pins.length) step.set('memoryNotes', (prev) => addScriptPins(prev, turnId, pins, history.length));
  const namedWrites = changed ? remadeNames(writes.namedWrites ?? [], changed) : writes.namedWrites;
  if (namedWrites?.length) {
    const deletedIds = deletedMemoryIds(step.state.turnTextEdits);
    step.set('memoryNotes', (prev) => addNamedWrites(prev, deletedIds, turnId, namedWrites, history.length));
  }
}
