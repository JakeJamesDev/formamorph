import type { PlayState } from '@/lib/playReads';
import type { PlayContext, PlayInputs } from './playContext';
import type { TurnLandingFamily } from './turnLandingActions';
import type { TurnReads, TurnReadSettings } from './turnReads';
import type { TransportSettings } from './turnTransport';

/** The settings and switches a send reads as it starts. */
export interface TurnStartValues {
  reads: TurnReadSettings;
  transport: TransportSettings;
  /** The paced fade drives the reveal. */
  paced: boolean;
  /** The narration shows as a chat. */
  chatLayout: boolean;
}

/**
 * What a live turn read at its send: the store, the play inputs, the settings and the reveal mode, with the reads and
 * the landing bound to them. Only the turn's own call paths read it; anything else that runs mid-turn reads live.
 */
export interface TurnStart extends TurnStartValues {
  state: PlayState;
  inputs: PlayInputs;
  /** Read-aloud streams this turn's narration. */
  voiceLoaded: boolean;
  /** The turn reads over the start's settings and play inputs. */
  turnReads: TurnReads;
  /** The landing over the start's settings, play inputs and state. */
  landing: TurnLandingFamily;
}

/** A play context that always reads `inputs`, sharing `game`'s gate memo: its key holds the inputs it reads. */
export const frozenPlay = (inputs: PlayInputs, game: Pick<PlayContext, 'gates'>): PlayContext => ({ read: () => inputs, gates: game.gates });

/** `port` with `overrides` answering in place of its own members. */
export function withPort<P extends object>(port: P, overrides: Partial<P>): P {
  return new Proxy(port, { get: (target, key) => (key in overrides ? overrides[key as keyof P] : Reflect.get(target, key) as unknown) });
}
