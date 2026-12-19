/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import { onCallRunner } from './onCallRunner';
import { createOutsideActions } from '@/lib/gameActions/outsideActions';
import { statCodeTurnOf } from '@/test/statCodeTurnFixture';
import { yieldAfterRun } from '@/test/chainPace';
import { crashSandboxOnRun } from '@/test/sandboxCrash';
import type { StatCodeOwners } from '@/lib/statCodeTraits';
import type { PlayerStat, Tool } from '@/types';

vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }));

const tool: Tool = {
  id: 'look', name: 'look', description: '', params: [], handler: { kind: 'script', code: 'return "seen";' }, emptyResult: 'nothing', offeredTo: [],
};
const inForce = (): StatCodeOwners => ({ acquired: [], disabledTraitIds: [], appliedValues: {}, world: { traits: [], groups: [] } });

/** An On Call run whose chain yields once, before the call's script runs, where `atYield` runs. */
function runner(atYield: () => void, stop: () => boolean) {
  const outside = createOutsideActions();
  const landed: unknown[] = [];
  const turn = {
    ...statCodeTurnOf({
      timing: 'after', stats: [] as PlayerStat[], enabled: {}, previous: [], asks: [], regenApplied: {}, clock: {}, ownerTraits: inForce(),
      statNameOf: (s) => s.name, traitNameOf: (t) => t.name,
    }),
    pace: yieldAfterRun(0, atYield),
    stop,
  };
  const run = onCallRunner(() => ({ turn, land: (result) => { landed.push(result); }, holdActions: () => outside.hold() }));
  return { outside, landed, call: () => run(tool, tool.handler.kind === 'script' ? tool.handler.code : '', {}) };
}

describe('an On Call run and the player’s panel actions (Q6)', () => {
  it('holds them while it runs and lands, and releases them after', async () => {
    let heldAtYield = false;
    const t = runner(() => { heldAtYield = t.outside.held(); }, () => false);
    const outcome = await t.call();
    expect(heldAtYield).toBe(true);
    expect(outcome.reply.text).toBe('seen');
    expect(t.landed).toHaveLength(1);
    expect(t.outside.held()).toBe(false);
  });

  it('lands nothing and answers the empty result when play stops at a yield, and still releases them', async () => {
    let stopped = false;
    const t = runner(() => { stopped = true; }, () => stopped);
    const outcome = await t.call();
    expect(stopped).toBe(true);
    expect(outcome.reply.text).toBe('nothing');
    expect(t.landed).toHaveLength(0);
    expect(t.outside.held()).toBe(false);
  });
});

describe('an On Call run whose sandbox Worker crashes', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('lands nothing, answers the empty result, tells the player, and releases the panel actions', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const crash = crashSandboxOnRun(1);
    try {
      const t = runner(() => {}, () => false);
      const outcome = await t.call();
      expect(outcome.reply.text).toBe('nothing');
      expect(t.landed).toHaveLength(0);
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(t.outside.held()).toBe(false);
    } finally {
      crash.restore();
    }
  });
});
