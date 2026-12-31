/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runStatCodeTurn, type StatCodeTurn } from './statCodeTurn';
import { sliceRecorder } from './devScriptSlices';
import { browserPace, CHAIN_BUDGET_MS } from './scriptChainPace';
import type { ScriptPromptHost } from './scriptPrompts';
import type { StatCodeOwners } from './statCodeTraits';
import type { PlayerStat, Script } from '@/types';
import { statCodeTurnOf, type FlatStatCodeTurn } from '@/test/statCodeTurnFixture';

const script = (id: string, timing: Script['timing']): Script => ({ id, timing, code: 'return 1;' });
const inForce = (): StatCodeOwners => ({ acquired: [], disabledTraitIds: [], appliedValues: {}, world: { traits: [], groups: [] } });

const turnAt = (timing: 'output' | 'after', over: Partial<FlatStatCodeTurn> = {}): StatCodeTurn => statCodeTurnOf({
  timing, stats: [] as PlayerStat[], enabled: {}, previous: [], asks: [], regenApplied: {}, clock: {}, ownerTraits: inForce(),
  statNameOf: (s) => s.name, traitNameOf: (t) => t.name,
  ...(timing === 'output' ? { narration: { sentence: 'The door creaks.', full: 'The door creaks.', index: 0, sent: [], buffered: [] } } : {}),
  ...over,
});

describe('the Script Chain loop records its slices', () => {
  beforeEach(() => sliceRecorder.reset());
  afterEach(() => vi.restoreAllMocks());

  it('records a During AI Output run, which never reaches a landing', async () => {
    await runStatCodeTurn(turnAt('output', { worldScripts: [script('a', 'output'), script('b', 'output'), script('c', 'output')] }));
    const chains = sliceRecorder.chains();
    expect(chains.map((chain) => [chain.timing, chain.runs.length])).toEqual([['output', 3]]);
    expect(chains[0].slices.reduce((sum, slice) => sum + slice.runs, 0)).toBe(3);
    expect(chains[0].runs.every((run) => run.programBytes > 1000 && run.evalMs > 0)).toBe(true);
  });

  const afterChain = async (now: () => number) => {
    const worldScripts = [script('a', 'after'), script('b', 'after')];
    await runStatCodeTurn({ ...turnAt('after', { worldScripts }), pace: browserPace(now) });
    return sliceRecorder.chains()[0];
  };

  it('records two runs within the budget in one slice, on the After the AI timing', async () => {
    const chain = await afterChain(() => 0);
    expect(chain.timing).toBe('after');
    expect(chain.runs).toHaveLength(2);
    expect(chain.slices.at(-1)?.runs).toBe(2);
  });

  it('gives each run its own slice once the budget has passed', async () => {
    let clock = 0;
    // Each look at the clock is a whole budget later than the one before.
    const chain = await afterChain(() => (clock += CHAIN_BUDGET_MS));
    expect(chain.runs).toHaveLength(2);
    expect(chain.slices.at(-1)?.runs).toBe(1);
  });

  it('keeps a prompting run\'s wait on the player apart from its evaluation time', async () => {
    let clock = 0;
    // Only the answer moves the clock, so the machine's speed adds nothing to either time.
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const prompts: ScriptPromptHost = {
      prompt: () => {
        clock += 600;
        return Promise.resolve(true as never);
      },
    };
    const asks = { id: 'ask', timing: 'after', code: 'player.confirm("Go on?");' } satisfies Script;
    await runStatCodeTurn(turnAt('after', { worldScripts: [asks], prompts }));
    const [run] = sliceRecorder.chains()[0].runs;
    expect(run.waitMs).toBe(600);
    expect(run.evalMs).toBe(0);
  });
});
