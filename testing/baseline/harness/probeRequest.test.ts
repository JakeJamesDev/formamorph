import { describe, expect, it } from 'vitest';
import { defaultNarrationUserPrompt, defaultSystemPrompt } from '@/components/game/GamePrompts';
import { ALL_PROMPT_VARIABLES } from '@/lib/promptVariables';
import { choicesRequest, narrationRequest, type ProbeStage } from './probeRequest';
import { assertRendered, leftoverTags } from './promptTags';

const stage: ProbeStage = { world: 'A quiet river hamlet.', playerTrait: 'A travel-worn mapmaker.', location: 'The Landing - a rickety dock.' };
const entities = [{ name: 'Tomas', description: 'The barkeep.', type: 'Person' }];
const turn = { entities, prevNarration: 'The barkeep wipes a mug.', action: 'I cross to the bar.' };

describe('leftoverTags', () => {
  it.each(ALL_PROMPT_VARIABLES.map((v) => v.token))('finds %s bare and with options', (token) => {
    const opening = token.slice(0, -1);
    expect(leftoverTags(`before ${token} after`)).toEqual([opening]);
    expect(leftoverTags(`${opening}|markdown|pre="Two\n\nlines > here"|header="The scene">`)).toEqual([opening]);
  });

  it('finds a tag no registry lists, and a placeholder chip', () => {
    expect(leftoverTags('<RETIRED CHIP|markdown>')).toEqual(['<RETIRED CHIP']);
    expect(leftoverTags('I greet {{char}}.')).toHaveLength(1);
  });

  it('passes prose, markdown and html-like text', () => {
    expect(leftoverTags('**Bold** 3 < 4 > 2, <b>x</b>, <I>')).toEqual([]);
  });
});

describe('assertRendered', () => {
  it('names each tag and the message that holds it', () => {
    expect(() => assertRendered([{ role: 'system', content: 'ok' }, { role: 'user', content: '<NARRATION|header="The scene">' }]))
      .toThrow('<NARRATION in message 1 (user)');
  });
});

describe('the probe requests', () => {
  it('sends the shipped narration prompts with the case in them', () => {
    const [system, page, user] = narrationRequest(stage, turn, { maxTokens: 380 });
    for (const text of [stage.world, stage.playerTrait, 'The Landing', 'a rickety dock.', 'Tomas', 'The barkeep.', '**Resolve:** steady', 'displays text in bold']) {
      expect(system.content).toContain(text);
    }
    expect(page).toEqual({ role: 'assistant', content: turn.prevNarration });
    expect(user.content).toContain(turn.action);
    expect(user.content).not.toBe(turn.action);
    expect(narrationRequest(stage, turn, { maxTokens: 380, bare: true })[2].content).toBe(turn.action);
  });

  it('sends the shipped choices prompts with the passage in them', () => {
    const [system, user] = choicesRequest(stage, { entities, narration: 'Tomas slams the mug down.' });
    for (const text of [stage.world, 'The Landing', 'Tomas', '**Guile:** sharp']) expect(system.content).toContain(text);
    expect(user.content).toContain('Tomas slams the mug down.');
  });

  it('throws when a prompt places a chip the stage has no value for', () => {
    const user = defaultNarrationUserPrompt;
    expect(() => narrationRequest(stage, turn, { maxTokens: 380, prompts: { system: `${defaultSystemPrompt}\n<IN FRAME>`, user } })).toThrow('<IN FRAME in message 0');
    expect(() => choicesRequest(stage, { entities, narration: 'x' }, { system: 'ok', user: '<PLAYER ACTION|header="What I did">' })).toThrow('<PLAYER ACTION in message 1');
  });
});
