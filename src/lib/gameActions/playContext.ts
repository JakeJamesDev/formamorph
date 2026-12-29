import type { useGameData } from '@/contexts/GameDataContext';
import type { useLibraryPersona } from '@/contexts/GameplayContext';
import type { usePlaceholderSession } from '@/contexts/PlaceholderSessionContext';
import type { actionListOver } from '@/lib/actionListLanding';
import type { ActionListRunner } from '@/lib/actionListRunner';
import type { BackgroundPassQueue } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import type { PlayContext as ReadsContext, PlayWorld } from '@/lib/playReads';
import { createGateMemo, type GateMemo } from '@/lib/gateMemo';
import { createPastNames, type PastNames } from './pastNames';

/** The inputs an action reads that are in no store. */
export interface PlayInputs {
  /** The authored world. */
  gameData: ReturnType<typeof useGameData>;
  libraryPersona: ReturnType<typeof useLibraryPersona>;
  placeholderSession: ReturnType<typeof usePlaceholderSession>;
  /** Null until the game's landing is built. */
  listRunner: ActionListRunner | null;
  /** The Action List's landing, whose inventory the panel's unlisted ops run against. */
  listLanding: ReturnType<typeof actionListOver>;
  /** Null until the game's queue is built. */
  passQueue: BackgroundPassQueue | null;
  /** The authored world the pure play reads take. */
  playWorld: PlayWorld;
  /** The placeholder session's set and rolls. */
  playSession: ReadsContext['session'];
  /** The narration verbatim-turns setting. */
  narrationVerbatimTurns: number;
  /** The Character Mentions setting. */
  characterMentions: boolean;
  sceneSwitches: ReadsContext['switches'];
}

/** The play context: the current `PlayInputs`, read when an action runs. One per mounted game. */
export interface PlayContext {
  read: () => PlayInputs;
  /** Calls `listener` after a set that changed an input; returns the stop. */
  subscribe?: (listener: () => void) => () => void;
  /** The game's gate memo, which every play read and In-Play World hook shares. */
  gates?: GateMemo;
  /** The names the cast had at each stored turn. */
  past?: PastNames;
  /** Whether the game view has supplied its inputs; its first render runs before that. */
  ready?: () => boolean;
}

const sameInputs = (a: PlayInputs, b: PlayInputs): boolean =>
  (Object.keys(a) as (keyof PlayInputs)[]).every((key) => Object.is(a[key], b[key]));

/** The context and the setter that keeps it current. */
export const createPlayContext = (): { play: PlayContext; set: (inputs: PlayInputs) => void } => {
  let inputs: PlayInputs | null = null;
  const listeners = new Set<() => void>();
  return {
    play: {
      read: () => {
        if (!inputs) throw new Error('The play context is read before the game view mounted');
        return inputs;
      },
      subscribe: (listener) => {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      },
      gates: createGateMemo(),
      past: createPastNames(),
      ready: () => inputs !== null,
    },
    set: (next) => {
      // Equal inputs keep the held object, so a watch keyed on `read()` sees no change.
      if (inputs && sameInputs(inputs, next)) return;
      inputs = next;
      for (const listener of [...listeners]) listener();
    },
  };
};
