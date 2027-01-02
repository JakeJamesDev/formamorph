import { describe, expect, it } from 'vitest';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import type { ToldAction } from '@/lib/actionList';
import { narrationPass } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial } from '@/lib/turnPipeline/turnPlan';
import { TEST_PROMPTS, testInput } from '@/lib/turnPipeline/turnTestInputs';
import type { ChatMessage } from '@/types';
import { copiedRuns, narrationMessages, readPage } from './thinkingMessages';

const TOLD: ToldAction[] = [{ count: 1, facts: { kind: 'use', item: { key: 'item:draught', name: 'Healing Draught' }, instanceId: 'draught-1' } }];
const turn = { action: 'I wait. [it rains]', toldActions: TOLD };
const material = (mode: ThinkingMode) => ({
  ...emptyTurnMaterial({ action: turn.action, effectiveAction: turn.action, turnId: 't', baseCtx: {}, destinations: [] }),
  narrationSystemPrompt: 'SYSTEM', trimmedHistory: [{ role: 'user', content: 'Before.' }] as ChatMessage[],
  playerEffects: 'Chilled.', ...(mode !== 'inline' && { turnPlan: 'Bram waits.' }),
});
const appRequest = (mode: ThinkingMode) => {
  const request = narrationPass.buildRequest(testInput({ ...turn, prompts: TEST_PROMPTS }, { thinkingMode: mode }), material(mode));
  return [{ role: 'system', content: request.systemPrompt }, ...request.messages];
};

describe('narrationMessages', () => {
  it.each(['inline', 'precall', 'staged'] as const)('the full arm is the request the app sends in %s', (mode) => {
    expect(narrationMessages(mode, 'full', turn, TEST_PROMPTS, material(mode))).toEqual(appRequest(mode));
  });

  it('the full arm puts the four messages before the plan message, and the bare arm the action alone', () => {
    const sent = (mode: ThinkingMode, arm: 'bare' | 'full' = 'full') => narrationMessages(mode, arm, turn, TEST_PROMPTS, material(mode)).at(-1)!.content;
    const four = 'Player: I wait. [it rains]\n\nOOC RIDER\n\nACTION LIST\n- Used Healing Draught\n\nEFFECTS\nChilled.';
    expect(sent('precall')).toBe(`${four}\n\nTURN PLAN\nBram waits.`);
    expect(sent('inline')).toBe(`${four}\n\nPLAN INLINE`);
    expect(sent('precall', 'bare')).toBe('I wait. [it rains]\n\nTURN PLAN\nBram waits.');
    expect(sent('inline', 'bare')).toBe('I wait. [it rains]\n\nPLAN INLINE');
  });
});

describe('copiedRuns', () => {
  const plan = 'Bram drops the rope and walks to the far end of the dock.';
  it('finds a run of eight words through other punctuation and case, as one span', () => {
    const page = 'At last Bram drops the rope, and walks to the far end. He spits.';
    const [span, ...rest] = copiedRuns(page, plan);
    expect(page.slice(span.start, span.end)).toBe('Bram drops the rope, and walks to the far end');
    expect(rest).toEqual([]);
  });

  it('lets seven shared words pass', () => {
    expect(copiedRuns('Bram drops the rope and walks to you.', plan)).toEqual([]);
  });
});

describe('readPage', () => {
  it('counts the speakers apart, and lets a spoken line of the plan reach the page', () => {
    const line = 'The river has been running wrong since the night of the storm.';
    const page = `"When will it settle?" you ask.\n\nBram shrugs. "${line}"`;
    expect(readPage(page, `Beats: Bram says "${line}"`, ['Bram'])).toMatchObject({ player: 1, others: 1, scaffold: [], copied: [] });
  });

  it.each([
    'Beats: Bram waits.', '**Cast:** two people', 'You wait.\n- Bram ties the rope.', '# The dock', 'The player character waits.', '[It rains.] You wait.', '<think>Bram waits.',
  ])('finds the scaffolding in %j', (page) => {
    expect(readPage(page, '', []).scaffold.length).toBeGreaterThan(0);
  });

  it('reads plain prose as clean', () => {
    const page = 'You notice the cast of the light. The scene is still: nothing moves.\n\n*Wait*, you think - and Bram plans nothing.';
    expect(readPage(page, '', ['Bram']).scaffold).toEqual([]);
  });
});
