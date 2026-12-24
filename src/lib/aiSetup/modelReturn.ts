import { useSyncExternalStore } from 'react';
import { LOCAL_MODELS, type LocalModelInfo } from '@/lib/localModels';

/**
 * The remembered switch back to the player's own model, set when they choose the Demo AI while that model
 * downloads or loads. It is one record on this device, outside the world and save exports.
 */

const MODEL_RETURN_KEY = 'FORMAMORPH_modelReturn';

/**
 * What the next launch may do with the model. `fetch` downloads what is missing, then loads it. `loading`
 * found at a launch means that the load took the app down. After `paused`, `loading` or `loadFailed`, only
 * the player continues.
 */
export type ModelReturnStage = 'fetch' | 'paused' | 'loading' | 'loadFailed';

const stages: readonly ModelReturnStage[] = ['fetch', 'paused', 'loading', 'loadFailed'];

export interface ModelReturn {
  model: LocalModelInfo;
  stage: ModelReturnStage;
}

function read(): ModelReturn | null {
  try {
    const stored = JSON.parse(localStorage.getItem(MODEL_RETURN_KEY) ?? 'null') as { fileName?: unknown; stage?: unknown } | null;
    const model = LOCAL_MODELS.find((m) => m.fileName === stored?.fileName);
    const stage = stages.find((s) => s === stored?.stage);
    return model && stage ? { model, stage } : null;
  } catch {
    return null;
  }
}

let current = read();
const listeners = new Set<() => void>();

function write(next: ModelReturn | null): void {
  current = next;
  try {
    if (next) localStorage.setItem(MODEL_RETURN_KEY, JSON.stringify({ fileName: next.model.fileName, stage: next.stage }));
    else localStorage.removeItem(MODEL_RETURN_KEY);
  } catch { /* private mode: the switch is remembered until the app closes */ }
  for (const listener of [...listeners]) listener();
}

export const getModelReturn = (): ModelReturn | null => current;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The remembered switch, or null when the player waits for no model. */
export const useModelReturn = (): ModelReturn | null => useSyncExternalStore(subscribe, getModelReturn);

export function beginModelReturn(model: LocalModelInfo, stage: ModelReturnStage): void {
  write({ model, stage });
}

/** Ends the wait, so nothing switches later. With `fileName`, only a wait for that model. */
export function endModelReturn(fileName?: string): void {
  if (current && (fileName === undefined || current.model.fileName === fileName)) write(null);
}

/** Records how far `fileName` came. Another model than the awaited one changes nothing. */
export function noteModelReturnStage(fileName: string, stage: ModelReturnStage): void {
  if (current && current.model.fileName === fileName && current.stage !== stage) write({ ...current, stage });
}

/** Reads the stored record again. A launch reads it when this module loads, so only tests call this. */
export function reloadModelReturn(): void {
  current = read();
  for (const listener of [...listeners]) listener();
}
