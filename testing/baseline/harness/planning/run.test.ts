import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openPlanningRun, readPlanned } from './run';
import type { PlannedTurn } from './shapes';

let root = '';
beforeEach(() => { root = mkdtempSync(path.join(tmpdir(), 'planning-run-')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

const call = { step: 'plan' as const, request: { messages: [] }, reply: 'The wheel breaks.', unreadable: null, named: null, cut: false, plan: 'The wheel breaks.', promptTokens: 10, replyTokens: 2, ms: 100 };
const planned: PlannedTurn = {
  turn: {
    id: 'vane-hollow/mill#1', part: 'main', source: 'scripted', world: 'vane-hollow', mood: 'slow', action: 'I wait.',
    past: [{ action: 'START GAME', narration: 'The wheel turns.', digest: null }], locationId: 'mill', hereIds: ['tobin'], records: [],
  },
  arm: 'planner-new', run: 1, planner: [call], picked: [{ key: 'd:Tithe', by: 'planner' }], repeatedTokens: null, request: { messages: [] }, narration: 'It breaks.',
  narrationCost: { promptTokens: 30, replyTokens: 5, ms: 200 },
};

describe('openPlanningRun', () => {
  it('writes the viewer records and keeps the planned turn whole for the scorer', () => {
    const out = openPlanningRun({ mode: 'test', model: 'none' }, ['off', 'planner-new'], { root, git: () => ({ commit: 'abc', dirty: false, dirtyFiles: [] }) });
    out.write(planned);
    expect(readPlanned(out.dir)).toEqual([planned]);
    const records = readFileSync(path.join(out.dir, 'records.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { case: string });
    expect(records.map((r) => r.case)).toEqual(['vane-hollow/mill#1 r1', 'vane-hollow/mill#1 r1 · plan']);
    const header = JSON.parse(readFileSync(path.join(out.dir, 'run.json'), 'utf8')) as { probe: string; arms: { id: string }[] };
    expect([header.probe, ...header.arms.map((a) => a.id)]).toEqual(['planning', 'off', 'planner-new']);
  });
});
