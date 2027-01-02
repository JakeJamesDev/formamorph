import { describe, expect, it } from 'vitest';
import type { SkillOutcome, SkillOutcomeTable } from '@/lib/skillOutcomes';
import type { Skill } from '@/types';
import { computeTurnCommit } from './computeTurnCommit';
import { planTurn } from './planTurn';
import { runTurn } from './turnRunner';
import { testInput } from './turnTestInputs';
import { emptyTurnMaterial, type TurnPassRequest, type TurnSettings } from './turnPlan';

/** The Skill pass through the turn runner and the commit: a fake adapter stands in for the model. */

const SETTINGS: Partial<TurnSettings> = {
  thinkingMode: 'off', locationChangeEnabled: false, memoryDigests: false, characterDiaries: false,
  describeCharacters: false, aiClock: false, statUpdatesEnabled: false, skillUsesDue: true,
};
const NARRATION = 'You lay your hand on Bram and the wound closes.';
const HIT: SkillOutcome = { kind: 'rolled', hit: true };
const tableOf = (outcome: SkillOutcome): SkillOutcomeTable => [{
  user: { kind: 'you' }, name: 'Player Character',
  rows: [{ skill: { id: 'mend', name: 'Mend', description: '', target: 'one', rows: [] } as Skill, name: 'Mend', description: 'Closes a wound.', reach: 'one other', outcome }],
}];
const FOUND = '{"uses":[{"skill":"Player Character/Mend","targets":["Bram"]}]}';
const SCENE = { locationId: 'dock', present: [{ id: 'bram', name: 'Bram' }] };

async function run({ reply = FOUND, table = tableOf(HIT), concurrent = true, settings = {} }: {
  reply?: string | (() => never); table?: SkillOutcomeTable; concurrent?: boolean; settings?: Partial<TurnSettings>;
} = {}) {
  const sent: TurnPassRequest[] = [];
  const plan = planTurn(testInput({}, { ...SETTINGS, concurrentTurnRequests: concurrent, ...settings }));
  const result = await runTurn({
    plan,
    material: {
      ...emptyTurnMaterial({ action: 'I mend Bram.', effectiveAction: 'I mend Bram.', turnId: 't', baseCtx: {}, destinations: [] }),
      skillOutcomes: table, skillScene: SCENE,
    },
    request: async (request) => {
      sent.push(request);
      await Promise.resolve();
      if (request.type === 'narration') return NARRATION;
      if (request.type === 'skillUses') return typeof reply === 'function' ? reply() : reply;
      return request.type;
    },
    signal: new AbortController().signal,
  });
  const commit = computeTurnCommit({
    result, plan,
    context: { participants: [], cast: [], locationId: 'dock', discoveryLocationId: 'dock', knownDiscoveredNames: [], notes: '', reasoning: { text: '', ms: 0 }, gameTime: 10 },
  });
  if (!commit) throw new Error(`The turn did not finish: ${result.status}`);
  return { sent, pass: sent.find((request) => request.type === 'skillUses'), commit };
}

describe.each([true, false])('the Skill pass, concurrent requests %s', (concurrent) => {
  it('reads the narration and gives the commit each use with its outcome', async () => {
    const { pass, commit } = await run({ concurrent });
    const text = JSON.stringify(pass?.messages);
    expect(pass?.systemPrompt).toContain('Player Character/Mend: Closes a wound.');
    expect(text).toContain(NARRATION);
    expect(text).toContain('I mend Bram.');
    expect(commit.skillUses).toMatchObject({ found: [{ skill: { id: 'mend' }, targets: ['Bram'], outcome: HIT }], scene: SCENE });
  });

  it.each<[string, SkillOutcomeTable]>([
    ['no one here has a Skill', []],
    ['every Skill is refused', tableOf({ kind: 'refused', refusal: { reason: 'noTarget' } })],
    ['every Skill was used already', tableOf({ kind: 'used', hit: true })],
  ])('sends nothing when %s', async (_case, table) => {
    const { pass, commit } = await run({ concurrent, table });
    expect(pass).toBeUndefined();
    expect(commit.skillUses).toBeUndefined();
  });

  it.each<[string, string | (() => never)]>([
    ['fails', () => { throw new Error('the endpoint is down'); }],
    ['is malformed', '{"uses":[{"skill":'],
    ['names no use', '{"uses":[]}'],
  ])('lands no use and finishes the turn when the reply %s', async (_case, reply) => {
    const { pass, commit } = await run({ concurrent, reply });
    expect(pass).toBeDefined();
    expect(commit.skillUses).toBeUndefined();
    expect(commit.turn.narration).toBe(NARRATION);
  });
});

describe('the Skill pass request', () => {
  it('sends the schema with a text request behind it, and the text alone where no schema is taken', async () => {
    const schema = (await run()).pass;
    expect(schema?.responseSchema).toBeDefined();
    const text = (await run({ settings: { skillUsesTextPass: true } })).pass;
    expect(text?.responseSchema).toBeUndefined();
    expect(JSON.stringify(text?.messages)).toContain(' | ');
  });
});
