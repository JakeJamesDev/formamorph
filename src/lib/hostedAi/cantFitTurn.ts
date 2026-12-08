import type { CantFitSubject } from './hostedCopy';
import type { CantFit } from './hostedPromptCount';

/** The game turn can't-fit toast's id, so the game can take its World Editor button down when it leaves. */
// eslint-disable-next-line i18next/no-literal-string -- toast id, never shown
export const CANT_FIT_TURN_TOAST_ID = 'hosted-cant-fit-turn';

/** A game turn's can't-fit: what it was for, and the World Editor landing that shows its number. */
export interface CantFitTurn {
  subject: CantFitSubject;
  openEditor: () => void;
}

/** Where a game turn's can't-fit sends the author: the Test Bench instrument and the lens location. */
export interface CantFitLanding {
  subject: CantFitSubject;
  benchTab: 'opening' | 'aiContext';
  locationId: string | null;
}

/**
 * The can't-fit form for a game pass. With no committed message it is the opening turn, read on the Opening
 * instrument; later it is a turn at the player's location, read on AI Context with the lens there. A place the
 * world does not author has no Bench readout, so it reads as a prompt.
 */
export function cantFitLanding(
  committedMessages: number,
  location: { id: string; name: string } | null | undefined,
  authoredLocations: readonly { id: string }[],
): CantFitLanding {
  if (committedMessages === 0) return { subject: { kind: 'opening' }, benchTab: 'opening', locationId: null };
  if (!location || !authoredLocations.some((l) => l.id === location.id)) {
    return { subject: { kind: 'prompt' }, benchTab: 'aiContext', locationId: null };
  }
  return { subject: { kind: 'location', name: location.name }, benchTab: 'aiContext', locationId: location.id };
}

/* eslint-disable no-restricted-syntax -- surface ids and dev route names */
const BENCH_SURFACE = { opening: 'worldEditorBench.opening', aiContext: 'worldEditorBench.aiContext' } as const;

/** The surface id the World Editor button opens for a landing. */
export const cantFitSurface = (landing: CantFitLanding): string => BENCH_SURFACE[landing.benchTab];

/** The dev routes' sample counts. */
export const DEV_CANT_FIT = { source: 'hosted', estimate: 18400, window: 16384, ratio: 4 } as const;

/** The engine and endpoint dev routes' refusals (devRoutes.ts). */
export const DEV_CANT_FIT_EXACT: Partial<Record<string, CantFit>> = {
  cantFitEngine: { source: 'engine', estimate: 6787, window: 5632 },
  cantFitEndpoint: { source: 'endpoint', estimate: 9120, window: 8192 },
};

/** The in-game dev routes' turn forms (devRoutes.ts). */
export const DEV_CANT_FIT_ROUTES: Partial<Record<string, { opening: boolean; largerTier: boolean }>> = {
  cantFitOpening: { opening: true, largerTier: true },
  cantFitOpeningNoLink: { opening: true, largerTier: false },
  cantFitLocation: { opening: false, largerTier: true },
  cantFitLocationNoLink: { opening: false, largerTier: false },
};
/* eslint-enable no-restricted-syntax */
