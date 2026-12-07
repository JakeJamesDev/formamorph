import { describe, it, expect } from 'vitest';
import { resolveSurface, stepTab } from '@/lib/surface/surfaceRoute';
import { cantFitLanding, cantFitSurface } from './cantFitTurn';

const MILL = { id: 'loc-mill', name: 'Old Mill' };
const AUTHORED = [{ id: 'loc-gate' }, MILL];

/** Where the toast's World Editor button lands for a landing. */
const landsOn = (landing: ReturnType<typeof cantFitLanding>) => {
  const steps = resolveSurface(cantFitSurface(landing));
  return { dialog: steps?.dialog, bench: steps && stepTab(steps, 'worldEditorBench'), location: landing.locationId };
};

describe('cantFitLanding', () => {
  it('names the opening turn before any turn commits and lands on the Opening instrument', () => {
    const landing = cantFitLanding(0, MILL, AUTHORED);
    expect(landing.subject).toEqual({ kind: 'opening' });
    expect(landsOn(landing)).toEqual({ dialog: 'worldEditor', bench: 'opening', location: null });
  });

  it('names the player’s location on a later turn and lands on AI Context there', () => {
    const landing = cantFitLanding(3, MILL, AUTHORED);
    expect(landing.subject).toEqual({ kind: 'location', name: 'Old Mill' });
    expect(landsOn(landing)).toEqual({ dialog: 'worldEditor', bench: 'aiContext', location: 'loc-mill' });
  });

  it('reads as a prompt with no location, and lands on AI Context with no aim', () => {
    const landing = cantFitLanding(3, null, AUTHORED);
    expect(landing.subject).toEqual({ kind: 'prompt' });
    expect(landsOn(landing)).toEqual({ dialog: 'worldEditor', bench: 'aiContext', location: null });
  });

  it('reads as a prompt at a place the world does not author, since the Bench has no readout for it', () => {
    const landing = cantFitLanding(3, { id: 'loc-found-in-play', name: 'Hidden Cellar' }, AUTHORED);
    expect(landing.subject).toEqual({ kind: 'prompt' });
    expect(landsOn(landing)).toEqual({ dialog: 'worldEditor', bench: 'aiContext', location: null });
  });
});
