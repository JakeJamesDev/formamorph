/**
 * Whether a game turn is generating, for code outside the game view. The gameplay provider writes it;
 * readers only watch it, so they stay out of the Turn Pipeline.
 */
import { useSyncExternalStore } from 'react';

let generating = false;
const listeners = new Set<() => void>();

export const turnActivity = {
  get: (): boolean => generating,
  set(next: boolean): void {
    if (next === generating) return;
    generating = next;
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

/** True while a game turn generates. */
export function useTurnGenerating(): boolean {
  return useSyncExternalStore(turnActivity.subscribe, turnActivity.get);
}

const workSources = new Set<() => boolean>();
const workListeners = new Set<() => void>();
const notifyWork = (): void => { for (const listener of [...workListeners]) listener(); };

/**
 * Whether the latest turn still has work after it ends: its background passes, a scene image, or a Mention
 * Reading that can make more passes due. The game view supplies the answers; with no game it is false.
 */
export const turnWork = {
  get: (): boolean => [...workSources].some((source) => source()),
  follow(source: () => boolean): () => void {
    workSources.add(source);
    notifyWork();
    return () => {
      workSources.delete(source);
      notifyWork();
    };
  },
  /** A source's answer may have changed. */
  notify: notifyWork,
  subscribe(listener: () => void): () => void {
    workListeners.add(listener);
    return () => { workListeners.delete(listener); };
  },
};
