import type { KeyboardEvent } from 'react';
import { delegate, type FamilyShape } from './delegate';

/** Turn actions: send, abort, regenerate, rollback, regenerate choices and stats. */
export interface TurnActions {
  handleSendAction: () => void;
  handleKeyPress: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  handleRollback: (page?: number) => void;
  handleRegenerate: (page?: number) => void;
  handleRegenerateChoices: () => void;
  handleRegenerateStats: (page?: number) => void;
  abortGeneration: () => void;
}

export const TURN_SHAPE: FamilyShape<TurnActions> = {
  handleSendAction: true, handleKeyPress: true, handleRollback: true, handleRegenerate: true,
  handleRegenerateChoices: true, handleRegenerateStats: true, abortGeneration: true,
};

export const createTurnActions = (latest: () => TurnActions): TurnActions => delegate(TURN_SHAPE, latest);
