import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openPlanningRun, readPlanned, resumePlanningRun } from './run';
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

describe('resumePlanningRun', () => {
  const prompts = { narration: 'Write.', offer: 'Offer.' };
  const header = { mode: 'test', model: 'none', part: 'main' };
  const start = () => {
    const out = openPlanningRun(header, ['off', 'planner-new'], { root, prompts, git: () => ({ commit: 'abc', dirty: false, dirtyFiles: [] }) });
    out.write(planned);
    return out.dir;
  };

  it('adds to what the folder holds', () => {
    const dir = start();
    resumePlanningRun(dir, header, ['planner-new', 'off'], prompts).write({ ...planned, run: 2 });
    expect(readPlanned(dir).map((p) => p.run)).toEqual([1, 2]);
    expect(readFileSync(path.join(dir, 'records.jsonl'), 'utf8').trim().split('\n')).toHaveLength(4);
  });

  it('stops when a prompt, the arms or the header changed since the run started', () => {
    const dir = start();
    expect(() => resumePlanningRun(dir, header, ['off', 'planner-new'], { ...prompts, offer: 'Offer two.' })).toThrow('started with other prompts: offer');
    expect(() => resumePlanningRun(dir, header, ['off'], prompts)).toThrow('started with other arms');
    expect(() => resumePlanningRun(dir, { ...header, part: 'heldout', model: 'other' }, ['off', 'planner-new'], prompts)).toThrow('started with another model, part');
  });

  it('holds no turn before the first one is written', () => {
    expect(readPlanned(root)).toEqual([]);
  });
});
