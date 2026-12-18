/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { runStatCodeTurn, type StatCodeTurn } from './statCodeTurn';
import { sliceRecorder } from './devScriptSlices';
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

  it('records a During AI Output run, which never reaches a landing', async () => {
    await runStatCodeTurn(turnAt('output', { worldScripts: [script('a', 'output'), script('b', 'output'), script('c', 'output')] }));
    const chains = sliceRecorder.chains();
    expect(chains.map((chain) => [chain.timing, chain.runs.length])).toEqual([['output', 3]]);
    expect(chains[0].slices.reduce((sum, slice) => sum + slice.runs, 0)).toBe(3);
    expect(chains[0].runs.every((run) => run.programBytes > 1000 && run.evalMs > 0)).toBe(true);
  });

  it('records an After the AI chain on its own timing, a slice per uninterrupted stretch', async () => {
    await runStatCodeTurn(turnAt('after', { worldScripts: [script('a', 'after'), script('b', 'after')] }));
    const [chain] = sliceRecorder.chains();
    expect(chain.timing).toBe('after');
    expect(chain.runs).toHaveLength(2);
    // Nothing leaves the task between two synchronous runs once QuickJS has loaded.
    expect(chain.slices.at(-1)?.runs).toBe(2);
  });

  it('keeps a prompting run\'s wait on the player apart from its evaluation time', async () => {
    const prompts: ScriptPromptHost = {
      prompt: () => new Promise((resolve) => { setTimeout(() => resolve(true as never), 600); }),
    };
    const asks = { id: 'ask', timing: 'after', code: 'player.confirm("Go on?");' } satisfies Script;
    await runStatCodeTurn(turnAt('after', { worldScripts: [asks], prompts }));
    const [run] = sliceRecorder.chains()[0].runs;
    expect(run.waitMs).toBeGreaterThanOrEqual(550);
    expect(run.evalMs).toBeLessThan(300);
  });
});
