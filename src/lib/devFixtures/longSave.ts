import { appendLogEntry } from '@/lib/playLog';
import { serializeTurnContent } from '@/lib/turnDigest';
import type { ChatMessage, GameState, SaveObject } from '@/types';

/**
 * A long save built from a short one: `turns` turns of real narration, cycled, each with its own turn id,
 * snapshot, and digest, and a scene image on every `imageEvery`-th turn. The base save gives the world's
 * state; its history is replaced. `logLines` adds that many log lines each turn, and `change` gives a turn's state
 * from the one before it.
 */
export function buildLongSave(base: SaveObject, { turns, narrations, images, imageEvery, logLines = 0, change }: {
  turns: number;
  narrations: string[];
  images: string[];
  imageEvery: number;
  logLines?: number;
  change?: (state: GameState, turn: number) => GameState;
}): SaveObject {
  const history: ChatMessage[] = [];
  const sceneImages: Record<string, string[]> = {};
  let snapshot: GameState = { ...base.currentState, fullMessageHistory: [] };
  const stateHistory: GameState[] = [];
  for (let i = 0; i < turns; i++) {
    const narration = narrations[i % narrations.length];
    const turnId = `long-turn-${i + 1}`;
    history.push({ role: 'user', content: i === 0 ? 'START GAME' : `I press on, step ${i + 1}.` });
    history.push({
      role: 'assistant',
      content: serializeTurnContent({
        narration, choices: [], stat_changes: [], turnId, entities: [], summary: narration.split('. ')[0],
      }),
    });
    if (i % imageEvery === 0) sceneImages[turnId] = [images[(i / imageEvery) % images.length]];
    let { logEntries } = snapshot;
    for (let line = 0; line < logLines; line++) logEntries = appendLogEntry(logEntries, `Turn ${i + 1}, event ${line + 1}.`, i * 15, 'world');
    snapshot = { ...snapshot, logEntries };
    if (change) snapshot = change(snapshot, i);
    stateHistory.push({ ...snapshot, gameplayText: narration, previousStateIndex: i === 0 ? null : i - 1 });
  }
  return {
    ...base,
    currentState: { ...snapshot, gameplayText: narrations[(turns - 1) % narrations.length], previousStateIndex: turns - 2 },
    stateHistory,
    messageHistory: history,
    sceneImages,
  };
}
