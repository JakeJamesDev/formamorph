import { describe, expect, it } from 'vitest';
import { BLIND_SCRIPTS, loadScript, loadTwins, storyRequest, systemPromptOf } from './memory-story';
import { compare, difference, gradeTwin, npcSentences, repeated, speaks, value, type PlayedChain } from './memory-story-play';

const CAST = ['Nell Hargrove', 'Silas Venn'];

describe('the speech bar', () => {
  it('counts every sentence of one quote', () => {
    expect(npcSentences('Nell laughs. "The tide is wrong. We wait an hour."', CAST)).toBe(2);
    expect(speaks('"Well," Nell says.', CAST)).toBe(false);
  });
  it('gives the player their own words, also after a tag in the middle', () => {
    expect(npcSentences('"Nell," you began slowly, letting it hang, "I cannot swim. It is an oversight." You met her gaze. "Swear to tell no one."', CAST)).toBe(0);
    expect(npcSentences('You turn to Silas and say, "I need a loan. Twenty-five will do."', CAST)).toBe(0);
  });
  it('gives a character theirs when the player speaks in the same paragraph', () => {
    expect(npcSentences('"What do I owe?" you ask. Silas counts. "Twenty-five dollars. Not a cent less."', CAST)).toBe(2);
    expect(npcSentences('"What do I owe?" you ask.\n\n"Twenty-five dollars," Silas replies, "and I am patient. Take your time."', CAST)).toBeGreaterThanOrEqual(2);
  });
});

it('counts a phrase again only when an earlier turn had it', () => {
  const line = 'the lamp on the quay throws a long yellow light across the water tonight';
  expect(repeated([line, 'nothing of that sort is said here at all by any of them'])).toBe(0);
  expect(repeated([line, line])).toBe(50);
  expect(repeated([line + ' ' + line])).toBe(0);
});

it('pairs by run, weights scripts the same, and drops an incomplete run', () => {
  const d = difference([{ script: 'a', diffs: [1, 3] }, { script: 'b', diffs: [10, 10, 10, 10] }]);
  expect(d.mean).toBe(6);
  expect(d.low).toBeLessThan(6);
  const story = loadScript('harbor');
  const chain = (arm: string, run: number, text: string): PlayedChain => ({ arm, run, aged: 1, dropped: 0, turns: [{ action: '', narration: '', summary: '', riding: 0 }, { action: '', narration: text, summary: '', riding: 0 }] });
  const loud = 'Nell grins. "Come along. The boat is ready."';
  const chains = [chain('keep', 1, loud), chain('today', 1, 'Quiet.'), chain('today-b', 1, loud), chain('keep', 2, loud)];
  expect(compare([{ script: 'harbor', story, twins: [], chains }], 'dialogue', 'keep', ['today', 'today-b'])).toMatchObject({ mean: 50, n: 1 });
});

it('rates cues only up to the turns that were played', () => {
  const story = loadScript('harbor');
  const c: PlayedChain = { arm: 'keep', run: 1, aged: 0, dropped: 0, turns: [] };
  expect(value('recall', story, [], c)).toBeNaN();
});

it('sends the app message around the action only in the shipped form', () => {
  const system = systemPromptOf(loadScript('harbor'));
  expect(storyRequest(system, [], null, 'I wait.').messages.at(-1)!.content).toBe('I wait.');
  const sent = storyRequest(system, [], null, 'I wait.', { user: 'shipped' }).messages.at(-1)!.content;
  expect(sent.startsWith('I wait.\n\nThe player\'s action is')).toBe(true);
});

describe.each(BLIND_SCRIPTS)('the %s twin cues', (name) => {
  const story = loadScript(name);
  const twins = loadTwins(name);

  it('cover every open thread whose ended twin is asked at the same turn', () => {
    const want = story.checks.filter((c) => c.kind === 'pair-open').flatMap((c) => c.ask!.filter((at) =>
      story.checks.some((t) => t.kind === 'pair-ended' && t.pair === c.pair && t.ask!.includes(at))).map((at) => `${c.key}@${at}`));
    expect(twins.flatMap((t) => t.at.map((at) => `${t.key}@${at}`)).sort()).toEqual(want.sort());
    for (const t of twins) expect(story.checks.find((c) => c.key === t.twin)).toMatchObject({ kind: 'pair-ended', pair: t.pair });
  });
  it.each(twins.map((t) => [t.key, t] as const))('%s: its patterns grade its examples', (_, t) => {
    for (const grade of ['open', 'ended', 'other'] as const) for (const text of t.examples[grade]) expect([text, gradeTwin(t, text)]).toEqual([text, grade]);
    expect(gradeTwin(t, t.action)).toBe('other');
  });
});
