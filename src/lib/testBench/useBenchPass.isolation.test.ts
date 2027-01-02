// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { WorldOverview } from '@/types';
import { withoutStackFrames } from '@/test/stackFrames';
import { waitSoon } from '@/test/waitSoon';
import { createBenchReplier } from './benchPass';
import { BENCH_CHECK_FAILED, type Finding, type RuleWorld } from './rules';
import { useBenchPass } from './useBenchPass';

const world: RuleWorld = {
  worldOverview: {
    name: '__benchThrow:entity-no-code-name', description: '', systemPrompt: 'Narrate the fen.', readme: 'A fen primer.',
  } as WorldOverview,
  stats: [],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }],
  entities: [],
  traits: [], statUpdates: [], dictionaries: [], placeholders: [],
};

/** A failure finding minus its stack frames, which name the caller that ran the pass. */
const failureShape = (findings: Finding[]) => findings
  .filter((f) => f.ruleId === BENCH_CHECK_FAILED.id)
  .map(({ details, ...rest }) => ({ ...rest, details: details && withoutStackFrames(details) }));

describe('the in-thread pass', () => {
  it('gives the same failure findings as the worker pass', async () => {
    // jsdom has no Worker, so the hook runs the pass in-thread.
    const { result } = renderHook(() => useBenchPass(world));
    await waitSoon(() => expect(result.current.findings).not.toBeNull());

    const inThread = failureShape(result.current.findings!);
    const inWorker = failureShape(createBenchReplier()(world).findings!);

    expect(inThread).toHaveLength(1);
    expect(inThread[0].failedRuleId).toBe('entity-no-code-name');
    expect(inThread).toEqual(inWorker);
  });
});
