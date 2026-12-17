import type { useGameData } from '@/contexts/GameDataContext';
import type { useLibraryPersona } from '@/contexts/GameplayContext';
import type { usePlaceholderSession } from '@/contexts/PlaceholderSessionContext';
import type { actionListOver } from '@/lib/actionListLanding';
import type { ActionListRunner } from '@/lib/actionListRunner';
import type { BackgroundPassQueue } from '@/lib/backgroundPassQueue/backgroundPassQueue';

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
}

/** The play context: the current `PlayInputs`, read when an action runs. One per mounted game. */
export interface PlayContext {
  read: () => PlayInputs;
}

/** The context and the setter that keeps it current. */
export const createPlayContext = (): { play: PlayContext; set: (inputs: PlayInputs) => void } => {
  let inputs: PlayInputs | null = null;
  return {
    play: {
      read: () => {
        if (!inputs) throw new Error('The play context is read before the game view mounted');
        return inputs;
      },
    },
    set: (next) => { inputs = next; },
  };
};
