/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { landTurn, type TurnLandingPort } from './turnLanding';
import { fakeTurnLandingPort, landingCommit, landingInput } from './turnLandingFakePort';
import { assembleScriptRun, type TurnCodeState } from './scriptLanding';
import { turnScripts } from './scriptLandingTurn';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import { authoredData, livePlaythrough, scripts, strength, worn } from '@/test/scriptLandingFixture';
import type { GateStats } from '@/lib/traitGates';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('landTurn with the real Script Landing', () => {
  it('lands an After the AI script’s stat write over the stat response', async () => {
    const turn = fakeTurnLandingPort();
    const script = fakeScriptLanding({ stats: [strength(6)] });
    const world = authoredData(scripts('stats.Strength.value = stats.Strength.value + 1;'));
    // The turn has no Inventory pass and no stat re-roll, so the fake port hands no code state back.
    const port = turn.port as unknown as TurnLandingPort<TurnCodeState>;
    const commit = landingCommit({
      statResponse: { requestId: 'req-1', updates: [{ ownerId: null, id: 'strength', name: 'Strength', value: 2, max: 0 }], diagnostics: [] },
    });
    const landed = await landTurn(landingInput(commit), port, turnScripts({
      landing: script.landing,
      assemblerOver: () => (input) => assembleScriptRun(world, livePlaythrough(input.before, [worn]), input),
      mode: 'live',
      // The reply opened no output run.
      live: { takeOutputRun: () => null, readOnCallState: () => null, assembleOutput: () => null, holdBeforeBoxUndo: () => {} },
      resolvePH: (text) => text,
    }));
    expect(landed).not.toBeNull();
    // The response took Strength 6 to 8, and the script added 1.
    expect(script.state().globalStats).toMatchObject([{ id: 'strength', value: 9 }]);
    const [gateStats] = turn.argsOf('settle') as [GateStats];
    expect(gateStats.global).toMatchObject({ strength: { value: 9 } });
  });
});
