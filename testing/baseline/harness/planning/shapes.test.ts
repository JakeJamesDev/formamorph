import { describe, expect, it } from 'vitest';
import { viewerRecords, type PlannedTurn, type PlanningTurn } from './shapes';

const turn: PlanningTurn = {
  id: 'vane-hollow/mill#2', part: 'main', source: 'scripted', world: 'vane-hollow', mood: 'tense', action: 'I run to Tobin.',
  past: [{ action: 'START GAME', narration: 'The wheel cracks.', digest: null }], locationId: 'mill', hereIds: [],
  records: [
    { key: 'l:Mill', id: 'mill', status: 'used', named: false }, { key: 'e:Tobin', id: 'tobin', status: 'unused', named: true },
    { key: 'd:Tithe', id: 'tithe', status: 'unused', named: false }, { key: 'd:War', id: 'war', status: 'off', named: false },
  ],
};
const planned = (over: Partial<PlannedTurn> = {}): PlannedTurn => ({
  turn, arm: 'off', run: null, planner: [], picked: [], repeatedTokens: null, request: { messages: [{ role: 'user', content: 'Go.' }] }, narration: null,
  narrationCost: { promptTokens: null, replyTokens: null, ms: null }, ...over,
});

describe('viewerRecords', () => {
  it('writes a requests-only turn as one record with its tags and its records by status', () => {
    const [record, ...rest] = viewerRecords(planned());
    expect(rest).toEqual([]);
    expect(record).toMatchObject({
      case: 'vane-hollow/mill#2', arm: 'off', output: '', request: { messages: [{ role: 'user', content: 'Go.' }] },
      input: { tags: 'tense, named', 'latest narration': 'The wheel cracks.', 'named in the action': 'e:Tobin', unused: 'e:Tobin, d:Tithe', used: 'l:Mill', off: 'd:War' },
      metrics: { unused: 1, used: 1, picked: 0, promptTokens: null },
    });
  });

  it('gives each planner call its own case and adds its cost to the turn', () => {
    const call = { step: 'plan' as const, request: { messages: [] }, reply: 'Tobin falls.', unreadable: null, named: null, cut: false, plan: 'Tobin falls.', promptTokens: 10, replyTokens: 2, ms: 100 };
    const [scene, plan] = viewerRecords(planned({
      arm: 'planner-new', run: 2, planner: [call], picked: [{ key: 'd:Tithe', by: 'planner' }], narration: 'He falls.', narrationCost: { promptTokens: 30, replyTokens: 5, ms: 200 },
    }));
    expect(scene).toMatchObject({ case: 'vane-hollow/mill#2 r2', output: 'He falls.', input: { picked: 'd:Tithe (planner)', plan: 'Tobin falls.' }, metrics: { picked: 1, promptTokens: 40, replyTokens: 7, ms: 300 } });
    expect(plan).toMatchObject({ case: 'vane-hollow/mill#2 r2 · plan', arm: 'planner-new', output: 'Tobin falls.', metrics: { promptTokens: 10 } });
  });

  it('gives both calls of a two-call turn their own case, and shows both replies on the scene', () => {
    const call = { request: { messages: [] }, unreadable: null, named: null, cut: false, promptTokens: 10, replyTokens: 2, ms: 100 };
    const records = viewerRecords(planned({
      arm: 'planner-two', run: 1, narration: 'He falls.', narrationCost: { promptTokens: 30, replyTokens: 5, ms: 200 },
      planner: [{ ...call, step: 'direction', reply: 'Direction: Tobin falls.', plan: 'Tobin falls.' }, { ...call, step: 'scene', reply: '1. The plank breaks.', plan: '1. The plank breaks.' }],
    }));
    expect(records.map((r) => [r.case, r.output])).toEqual([
      ['vane-hollow/mill#2 r1', 'He falls.'], ['vane-hollow/mill#2 r1 · direction', 'Direction: Tobin falls.'], ['vane-hollow/mill#2 r1 · scene', '1. The plank breaks.'],
    ]);
    expect(records[0]).toMatchObject({ input: { plan: 'Direction: Tobin falls.\n\n1. The plank breaks.' }, metrics: { promptTokens: 50, replyTokens: 9, ms: 400 } });
  });

  it('leaves a cost empty when one call did not report it', () => {
    const call = { step: 'plan' as const, request: { messages: [] }, reply: '', unreadable: 'no beats', named: null, cut: false, plan: null, promptTokens: null, replyTokens: 2, ms: 100 };
    const [scene, plan] = viewerRecords(planned({ run: 1, planner: [call], narrationCost: { promptTokens: 30, replyTokens: 5, ms: 200 } }));
    expect(scene.metrics).toMatchObject({ promptTokens: null, replyTokens: 7 });
    expect(plan.input).toMatchObject({ unreadable: 'no beats' });
  });
});
